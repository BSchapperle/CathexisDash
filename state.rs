//! Application state management

use crate::calculation::PerformanceCalculator;
use crate::config::Config;
use crate::nmea::NmeaConnectionStatus;
use crate::storage::Database;
use std::collections::HashMap;
use tokio::sync::broadcast;

/// Real-time instrument data point
#[derive(Debug, Clone, serde::Serialize)]
pub struct DataPoint {
    pub timestamp: i64,
    
    // Position
    pub lat: Option<f64>,
    pub lon: Option<f64>,
    
    // Speed
    pub sog: Option<f64>,
    pub stw: Option<f64>,
    
    // Course/Heading
    pub cog: Option<f64>,
    pub hdg: Option<f64>,
    
    // Wind
    pub tws: Option<f64>,
    pub twa: Option<f64>,
    pub twd: Option<f64>,
    pub aws: Option<f64>,
    pub awa: Option<f64>,
    
    // Performance (calculated)
    pub vmg: Option<f64>,
    pub target_speed: Option<f64>,
    pub performance_pct: Option<f64>,
    pub vmg_pct: Option<f64>,
    pub twa_delta: Option<f64>,
    pub lift_header: Option<f64>,
    
    // Derived
    pub current_set: Option<f64>,
    pub current_drift: Option<f64>,
    
    // Boat state
    pub heel: Option<f64>,
    pub depth: Option<f64>,
    
    // Data quality
    pub quality_flags: u32,
}

impl Default for DataPoint {
    fn default() -> Self {
        Self {
            timestamp: chrono::Utc::now().timestamp_millis(),
            lat: None,
            lon: None,
            sog: None,
            stw: None,
            cog: None,
            hdg: None,
            tws: None,
            twa: None,
            twd: None,
            aws: None,
            awa: None,
            vmg: None,
            target_speed: None,
            performance_pct: None,
            vmg_pct: None,
            twa_delta: None,
            lift_header: None,
            current_set: None,
            current_drift: None,
            heel: None,
            depth: None,
            quality_flags: 0,
        }
    }
}

/// Recording state for a race
#[derive(Debug, Clone)]
pub struct RecordingState {
    pub race_id: String,
    pub race_name: String,
    pub start_time: i64,
    pub data_point_count: u64,
}

/// Main application state
pub struct AppState {
    /// Database connection
    pub db: Database,
    
    /// Application configuration
    pub config: Config,
    
    /// Current NMEA connection status
    pub nmea_status: NmeaConnectionStatus,
    
    /// Active boat ID
    pub active_boat_id: Option<String>,
    
    /// Current recording state (if recording)
    pub recording: Option<RecordingState>,
    
    /// Latest data point (for quick access)
    pub current_data: DataPoint,
    
    /// Recent data history (for smoothing calculations)
    pub data_history: Vec<DataPoint>,
    pub history_max_size: usize,
    
    /// Performance calculator
    pub calculator: PerformanceCalculator,
    
    /// Broadcast channel for real-time updates
    pub data_broadcast: broadcast::Sender<DataPoint>,
    
    /// Active WebSocket client count
    pub ws_client_count: usize,
    
    /// Cached polar data for active boat
    pub polar_cache: Option<PolarCache>,
}

/// Cached polar data for fast target lookups
#[derive(Debug, Clone)]
pub struct PolarCache {
    pub polar_id: String,
    pub tws_columns: Vec<f64>,
    pub points: HashMap<(i32, i32), f64>, // (tws_idx, twa_idx) -> target_speed
}

impl AppState {
    pub fn new(db: Database, config: Config) -> Self {
        let (tx, _) = broadcast::channel(1024);
        
        Self {
            db,
            config,
            nmea_status: NmeaConnectionStatus::Disconnected,
            active_boat_id: None,
            recording: None,
            current_data: DataPoint::default(),
            data_history: Vec::with_capacity(300), // 30 seconds at 10Hz
            history_max_size: 300,
            calculator: PerformanceCalculator::new(),
            data_broadcast: tx,
            ws_client_count: 0,
            polar_cache: None,
        }
    }
    
    /// Update the current data point and broadcast to clients
    pub fn update_data(&mut self, data: DataPoint) {
        // Add to history
        self.data_history.push(data.clone());
        if self.data_history.len() > self.history_max_size {
            self.data_history.remove(0);
        }
        
        // Update current
        self.current_data = data.clone();
        
        // Broadcast to WebSocket clients (ignore errors if no receivers)
        let _ = self.data_broadcast.send(data);
    }
    
    /// Start recording a new race
    pub fn start_recording(&mut self, race_id: String, race_name: String) {
        self.recording = Some(RecordingState {
            race_id,
            race_name,
            start_time: chrono::Utc::now().timestamp_millis(),
            data_point_count: 0,
        });
    }
    
    /// Stop recording
    pub fn stop_recording(&mut self) -> Option<RecordingState> {
        self.recording.take()
    }
    
    /// Check if currently recording
    pub fn is_recording(&self) -> bool {
        self.recording.is_some()
    }
    
    /// Increment data point count during recording
    pub fn increment_data_count(&mut self) {
        if let Some(ref mut recording) = self.recording {
            recording.data_point_count += 1;
        }
    }
    
    /// Get recent history for a specific metric
    pub fn get_history(&self, metric: &str, seconds: usize) -> Vec<(i64, f64)> {
        let count = seconds * 10; // Assuming 10Hz
        let start = self.data_history.len().saturating_sub(count);
        
        self.data_history[start..]
            .iter()
            .filter_map(|dp| {
                let value = match metric {
                    "tws" => dp.tws,
                    "twa" => dp.twa,
                    "twd" => dp.twd,
                    "stw" => dp.stw,
                    "sog" => dp.sog,
                    "hdg" => dp.hdg,
                    "cog" => dp.cog,
                    "performance_pct" => dp.performance_pct,
                    "vmg" => dp.vmg,
                    "heel" => dp.heel,
                    "current_drift" => dp.current_drift,
                    _ => None,
                }?;
                Some((dp.timestamp, value))
            })
            .collect()
    }
}

/// Quality flag bits
pub mod quality_flags {
    pub const VALID: u32 = 0;
    pub const GPS_INVALID: u32 = 1 << 0;
    pub const WIND_INVALID: u32 = 1 << 1;
    pub const SPEED_INVALID: u32 = 1 << 2;
    pub const HEADING_INVALID: u32 = 1 << 3;
    pub const MANEUVERING: u32 = 1 << 4;
    pub const INTERPOLATED: u32 = 1 << 5;
    pub const STALE_GPS: u32 = 1 << 6;
    pub const STALE_WIND: u32 = 1 << 7;
    pub const CALCULATED_TRUE_WIND: u32 = 1 << 8;
}
