//! Performance calculation engine
//!
//! Handles derived calculations like VMG, lift/header detection,
//! polar target lookups, and layline calculations.

use crate::state::DataPoint;

/// Performance calculator with configurable smoothing
pub struct PerformanceCalculator {
    /// EMA alpha for TWD smoothing (lift/header detection)
    pub twd_smoothing_alpha: f64,
    
    /// Smoothed TWD value
    smoothed_twd: Option<f64>,
    
    /// Minimum samples before calculating lift/header
    min_samples: usize,
}

impl PerformanceCalculator {
    pub fn new() -> Self {
        Self {
            twd_smoothing_alpha: 0.1, // ~10 second smoothing at 10Hz
            smoothed_twd: None,
            min_samples: 50,
        }
    }
    
    /// Calculate lift/header from TWD history
    /// Returns positive for lift, negative for header
    pub fn calculate_lift_header(
        &self,
        history: &[DataPoint],
        current_twa: Option<f64>,
    ) -> Option<f64> {
        if history.len() < self.min_samples {
            return None;
        }
        
        // Calculate smoothed TWD from recent history
        let recent_twd: Vec<f64> = history.iter()
            .rev()
            .take(100)
            .filter_map(|dp| dp.twd)
            .collect();
        
        if recent_twd.len() < 20 {
            return None;
        }
        
        // Calculate EMA of TWD
        let smoothed = self.calculate_ema(&recent_twd);
        
        // Get current TWD
        let current_twd = history.last()?.twd?;
        
        // Calculate delta (handling 360° wrap)
        let delta = self.angle_difference(current_twd, smoothed);
        
        // Interpret based on tack
        // On starboard (TWA > 0): TWD increase = lift
        // On port (TWA < 0): TWD increase = header
        let twa = current_twa?;
        
        if twa > 0.0 {
            Some(delta)  // Starboard: positive delta = lift
        } else {
            Some(-delta) // Port: positive delta = header
        }
    }
    
    /// Calculate exponential moving average
    fn calculate_ema(&self, values: &[f64]) -> f64 {
        if values.is_empty() {
            return 0.0;
        }
        
        let mut ema = values[0];
        for &value in &values[1..] {
            ema = self.twd_smoothing_alpha * value + (1.0 - self.twd_smoothing_alpha) * ema;
        }
        ema
    }
    
    /// Calculate the difference between two angles, handling wrap-around
    fn angle_difference(&self, a: f64, b: f64) -> f64 {
        let mut diff = a - b;
        while diff > 180.0 {
            diff -= 360.0;
        }
        while diff < -180.0 {
            diff += 360.0;
        }
        diff
    }
    
    /// Calculate VMG to wind (upwind/downwind)
    pub fn calculate_vmg(stw: f64, twa: f64) -> f64 {
        stw * twa.to_radians().cos()
    }
    
    /// Calculate VMG to a mark
    pub fn calculate_vmg_to_mark(sog: f64, cog: f64, bearing_to_mark: f64) -> f64 {
        let angle_diff = (cog - bearing_to_mark).to_radians();
        sog * angle_diff.cos()
    }
}

impl Default for PerformanceCalculator {
    fn default() -> Self {
        Self::new()
    }
}

/// Polar interpolation utilities
pub mod polar {
    /// Interpolate target speed from polar data
    pub fn interpolate(
        tws_columns: &[f64],
        twa_rows: &[f64],
        speeds: &[Vec<f64>], // speeds[twa_idx][tws_idx]
        tws: f64,
        twa: f64,
    ) -> Option<f64> {
        // Find surrounding TWS columns
        let tws_idx = find_bracket(tws_columns, tws)?;
        let twa_idx = find_bracket(twa_rows, twa)?;
        
        // Bilinear interpolation
        let tws_frac = if tws_idx.1 > tws_idx.0 {
            (tws - tws_columns[tws_idx.0]) / (tws_columns[tws_idx.1] - tws_columns[tws_idx.0])
        } else {
            0.0
        };
        
        let twa_frac = if twa_idx.1 > twa_idx.0 {
            (twa - twa_rows[twa_idx.0]) / (twa_rows[twa_idx.1] - twa_rows[twa_idx.0])
        } else {
            0.0
        };
        
        // Get the four surrounding speeds
        let s00 = speeds.get(twa_idx.0)?.get(tws_idx.0)?;
        let s01 = speeds.get(twa_idx.0)?.get(tws_idx.1)?;
        let s10 = speeds.get(twa_idx.1)?.get(tws_idx.0)?;
        let s11 = speeds.get(twa_idx.1)?.get(tws_idx.1)?;
        
        // Bilinear interpolation
        let s0 = s00 * (1.0 - tws_frac) + s01 * tws_frac;
        let s1 = s10 * (1.0 - tws_frac) + s11 * tws_frac;
        let result = s0 * (1.0 - twa_frac) + s1 * twa_frac;
        
        Some(result)
    }
    
    /// Find the bracket indices for interpolation
    fn find_bracket(values: &[f64], target: f64) -> Option<(usize, usize)> {
        if values.is_empty() {
            return None;
        }
        
        // Handle out of range
        if target <= values[0] {
            return Some((0, 0));
        }
        if target >= values[values.len() - 1] {
            let last = values.len() - 1;
            return Some((last, last));
        }
        
        // Find bracket
        for i in 0..values.len() - 1 {
            if values[i] <= target && target < values[i + 1] {
                return Some((i, i + 1));
            }
        }
        
        None
    }
}

/// Layline calculation utilities
pub mod layline {
    /// Calculate laylines to a mark
    pub fn calculate_laylines(
        mark_lat: f64,
        mark_lon: f64,
        boat_lat: f64,
        boat_lon: f64,
        twd: f64,
        optimal_twa: f64,
        current_set: Option<f64>,
        current_drift: Option<f64>,
        boat_speed: f64,
    ) -> LaylineResult {
        // Base layline angles (no current)
        let mut port_layline = normalize_angle(twd - optimal_twa);
        let mut stbd_layline = normalize_angle(twd + optimal_twa);
        
        // Adjust for current if provided
        if let (Some(set), Some(drift)) = (current_set, current_drift) {
            if drift > 0.01 && boat_speed > 0.1 {
                let shift = calculate_current_shift(optimal_twa, boat_speed, set, drift, twd);
                port_layline = normalize_angle(port_layline + shift);
                stbd_layline = normalize_angle(stbd_layline - shift);
            }
        }
        
        // Calculate bearing to mark
        let bearing_to_mark = calculate_bearing(boat_lat, boat_lon, mark_lat, mark_lon);
        let distance_to_mark = calculate_distance(boat_lat, boat_lon, mark_lat, mark_lon);
        
        // Calculate time to each layline
        let port_time = calculate_time_to_layline(
            bearing_to_mark, distance_to_mark, port_layline, twd - optimal_twa, boat_speed
        );
        let stbd_time = calculate_time_to_layline(
            bearing_to_mark, distance_to_mark, stbd_layline, twd + optimal_twa, boat_speed
        );
        
        LaylineResult {
            port_bearing: port_layline,
            port_time_seconds: port_time,
            starboard_bearing: stbd_layline,
            starboard_time_seconds: stbd_time,
            bearing_to_mark,
            distance_to_mark,
        }
    }
    
    #[derive(Debug, Clone, serde::Serialize)]
    pub struct LaylineResult {
        pub port_bearing: f64,
        pub port_time_seconds: Option<f64>,
        pub starboard_bearing: f64,
        pub starboard_time_seconds: Option<f64>,
        pub bearing_to_mark: f64,
        pub distance_to_mark: f64,
    }
    
    /// Calculate how current shifts the effective layline
    fn calculate_current_shift(
        twa: f64,
        boat_speed: f64,
        current_set: f64,
        current_drift: f64,
        twd: f64,
    ) -> f64 {
        // Simplified model: maximum shift when current is beam-on
        let max_shift = (current_drift / boat_speed).atan().to_degrees();
        
        // Scale by angle between current and course
        let course = twd + twa;
        let angle_to_current = angle_difference(current_set, course).abs();
        let scale = (angle_to_current.to_radians()).sin().abs();
        
        max_shift * scale
    }
    
    /// Calculate time to reach a layline
    fn calculate_time_to_layline(
        bearing_to_mark: f64,
        distance_to_mark: f64,
        layline_bearing: f64,
        boat_heading: f64,
        boat_speed: f64,
    ) -> Option<f64> {
        let angle_to_layline = angle_difference(layline_bearing, boat_heading).abs();
        
        if angle_to_layline < 5.0 {
            return Some(0.0);
        }
        
        if boat_speed > 0.1 {
            let vmg = boat_speed * (90.0 - angle_to_layline).to_radians().cos().abs();
            if vmg > 0.1 {
                let lateral_distance = distance_to_mark * angle_to_layline.to_radians().sin();
                let time_hours = lateral_distance / vmg;
                return Some(time_hours * 3600.0);
            }
        }
        
        None
    }
    
    /// Calculate bearing between two points (degrees true)
    pub fn calculate_bearing(lat1: f64, lon1: f64, lat2: f64, lon2: f64) -> f64 {
        let lat1_rad = lat1.to_radians();
        let lat2_rad = lat2.to_radians();
        let dlon_rad = (lon2 - lon1).to_radians();
        
        let x = dlon_rad.sin() * lat2_rad.cos();
        let y = lat1_rad.cos() * lat2_rad.sin() - lat1_rad.sin() * lat2_rad.cos() * dlon_rad.cos();
        
        let bearing = x.atan2(y).to_degrees();
        normalize_angle(bearing)
    }
    
    /// Calculate distance between two points (nautical miles)
    pub fn calculate_distance(lat1: f64, lon1: f64, lat2: f64, lon2: f64) -> f64 {
        let lat1_rad = lat1.to_radians();
        let lat2_rad = lat2.to_radians();
        let dlat_rad = (lat2 - lat1).to_radians();
        let dlon_rad = (lon2 - lon1).to_radians();
        
        let a = (dlat_rad / 2.0).sin().powi(2) 
            + lat1_rad.cos() * lat2_rad.cos() * (dlon_rad / 2.0).sin().powi(2);
        let c = 2.0 * a.sqrt().asin();
        
        let r = 3440.065; // Earth radius in nautical miles
        r * c
    }
    
    /// Normalize angle to 0-360 range
    fn normalize_angle(angle: f64) -> f64 {
        let mut result = angle % 360.0;
        if result < 0.0 {
            result += 360.0;
        }
        result
    }
    
    /// Calculate difference between two angles (-180 to 180)
    fn angle_difference(a: f64, b: f64) -> f64 {
        let mut diff = a - b;
        while diff > 180.0 {
            diff -= 360.0;
        }
        while diff < -180.0 {
            diff += 360.0;
        }
        diff
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    
    #[test]
    fn test_vmg_calculation() {
        let vmg = PerformanceCalculator::calculate_vmg(6.0, 45.0);
        assert!((vmg - 4.24).abs() < 0.1);
    }
    
    #[test]
    fn test_bearing_calculation() {
        let bearing = layline::calculate_bearing(32.7, -117.2, 34.0, -118.2);
        assert!(bearing > 300.0 && bearing < 340.0);
    }
    
    #[test]
    fn test_distance_calculation() {
        let dist = layline::calculate_distance(32.0, -117.0, 33.0, -117.0);
        assert!((dist - 60.0).abs() < 1.0);
    }
}
