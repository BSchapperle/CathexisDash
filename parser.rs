//! NMEA sentence parser

use super::sentences::*;
use crate::error::AppError;

/// NMEA parser with calibration support
pub struct NmeaParser {
    /// Speed through water calibration
    pub stw_multiplier: f64,
    pub stw_offset: f64,
    
    /// Apparent wind angle offset
    pub awa_offset: f64,
    
    /// Heading offset
    pub hdg_offset: f64,
}

impl NmeaParser {
    pub fn new() -> Self {
        Self {
            stw_multiplier: 1.0,
            stw_offset: 0.0,
            awa_offset: 0.0,
            hdg_offset: 0.0,
        }
    }
    
    /// Parse a single NMEA sentence
    pub fn parse_sentence(&self, sentence: &str) -> Result<Option<NmeaSentence>, AppError> {
        let sentence = sentence.trim();
        
        // Validate checksum
        if !self.validate_checksum(sentence) {
            return Err(AppError::NmeaParse("Invalid checksum".to_string()));
        }
        
        // Extract sentence type (skip talker ID, get 3-char sentence type)
        if sentence.len() < 7 || !sentence.starts_with('$') {
            return Err(AppError::NmeaParse("Invalid sentence format".to_string()));
        }
        
        let sentence_type = &sentence[3..6];
        let data = self.extract_data(sentence)?;
        
        match sentence_type {
            "RMC" => Ok(Some(NmeaSentence::Rmc(self.parse_rmc(&data)?))),
            "MWV" => Ok(Some(NmeaSentence::Mwv(self.parse_mwv(&data)?))),
            "MWD" => Ok(Some(NmeaSentence::Mwd(self.parse_mwd(&data)?))),
            "VHW" => Ok(Some(NmeaSentence::Vhw(self.parse_vhw(&data)?))),
            "HDT" => Ok(Some(NmeaSentence::Hdt(self.parse_hdt(&data)?))),
            "HDG" => Ok(Some(NmeaSentence::Hdg(self.parse_hdg(&data)?))),
            "DPT" | "DBS" => Ok(Some(NmeaSentence::Dpt(self.parse_dpt(&data)?))),
            "ROT" => Ok(Some(NmeaSentence::Rot(self.parse_rot(&data)?))),
            "VPW" => Ok(Some(NmeaSentence::Vpw(self.parse_vpw(&data)?))),
            _ => Ok(None), // Unknown sentence type
        }
    }
    
    /// Validate NMEA checksum
    fn validate_checksum(&self, sentence: &str) -> bool {
        // Find checksum delimiter
        let parts: Vec<&str> = sentence.split('*').collect();
        if parts.len() != 2 {
            return false;
        }
        
        // Calculate XOR checksum
        let data = &parts[0][1..]; // Skip '$'
        let calculated: u8 = data.bytes().fold(0, |acc, b| acc ^ b);
        
        // Parse expected checksum
        if let Ok(expected) = u8::from_str_radix(parts[1].trim(), 16) {
            calculated == expected
        } else {
            false
        }
    }
    
    /// Extract data fields from sentence
    fn extract_data<'a>(&self, sentence: &'a str) -> Result<Vec<&'a str>, AppError> {
        // Remove checksum
        let without_checksum = sentence.split('*').next()
            .ok_or_else(|| AppError::NmeaParse("No data".to_string()))?;
        
        // Split by commas, skip the sentence identifier
        let fields: Vec<&str> = without_checksum.split(',').collect();
        if fields.is_empty() {
            return Err(AppError::NmeaParse("No fields".to_string()));
        }
        
        Ok(fields[1..].to_vec())
    }
    
    /// Parse RMC sentence
    fn parse_rmc(&self, fields: &[&str]) -> Result<RmcData, AppError> {
        if fields.len() < 9 {
            return Err(AppError::NmeaParse("RMC: insufficient fields".to_string()));
        }
        
        let status = fields[1].chars().next().unwrap_or('V');
        if status != 'A' {
            return Err(AppError::NmeaParse("RMC: invalid status".to_string()));
        }
        
        let latitude = self.parse_latitude(fields[2], fields[3])?;
        let longitude = self.parse_longitude(fields[4], fields[5])?;
        let sog = self.parse_f64(fields[6])?;
        let cog = self.parse_f64(fields[7]).unwrap_or(0.0);
        
        let variation = if fields.len() > 10 && !fields[9].is_empty() {
            let var = self.parse_f64(fields[9])?;
            let dir = fields[10].chars().next().unwrap_or('E');
            Some(if dir == 'W' { -var } else { var })
        } else {
            None
        };
        
        Ok(RmcData {
            utc_time: fields[0].to_string(),
            status,
            latitude,
            longitude,
            sog,
            cog,
            date: fields[8].to_string(),
            variation,
        })
    }
    
    /// Parse MWV sentence
    fn parse_mwv(&self, fields: &[&str]) -> Result<MwvData, AppError> {
        if fields.len() < 5 {
            return Err(AppError::NmeaParse("MWV: insufficient fields".to_string()));
        }
        
        let status = fields[4].chars().next().unwrap_or('V');
        if status != 'A' {
            return Err(AppError::NmeaParse("MWV: invalid status".to_string()));
        }
        
        let mut angle = self.parse_f64(fields[0])?;
        let reference = match fields[1].chars().next() {
            Some('R') => {
                // Apply AWA calibration offset for apparent wind
                angle += self.awa_offset;
                WindReference::Apparent
            }
            Some('T') => WindReference::True,
            _ => return Err(AppError::NmeaParse("MWV: invalid reference".to_string())),
        };
        
        let speed_raw = self.parse_f64(fields[2])?;
        let speed = self.convert_wind_speed(speed_raw, fields[3]);
        
        Ok(MwvData {
            angle,
            reference,
            speed,
            status,
        })
    }
    
    /// Parse MWD sentence
    fn parse_mwd(&self, fields: &[&str]) -> Result<MwdData, AppError> {
        if fields.len() < 8 {
            return Err(AppError::NmeaParse("MWD: insufficient fields".to_string()));
        }
        
        let direction_true = self.parse_f64(fields[0])?;
        let direction_magnetic = self.parse_f64(fields[2]).unwrap_or(direction_true);
        let speed = self.parse_f64(fields[4])?; // Already in knots
        
        Ok(MwdData {
            direction_true,
            direction_magnetic,
            speed,
        })
    }
    
    /// Parse VHW sentence
    fn parse_vhw(&self, fields: &[&str]) -> Result<VhwData, AppError> {
        if fields.len() < 8 {
            return Err(AppError::NmeaParse("VHW: insufficient fields".to_string()));
        }
        
        let heading_true = self.parse_f64(fields[0]).ok().map(|h| h + self.hdg_offset);
        let heading_magnetic = self.parse_f64(fields[2]).ok();
        
        let speed_knots = self.parse_f64(fields[4]).unwrap_or(0.0);
        let speed_knots = speed_knots * self.stw_multiplier + self.stw_offset;
        
        let speed_kmh = self.parse_f64(fields[6]).unwrap_or(speed_knots * 1.852);
        
        Ok(VhwData {
            heading_true,
            heading_magnetic,
            speed_knots,
            speed_kmh,
        })
    }
    
    /// Parse HDT sentence
    fn parse_hdt(&self, fields: &[&str]) -> Result<HdtData, AppError> {
        if fields.is_empty() {
            return Err(AppError::NmeaParse("HDT: insufficient fields".to_string()));
        }
        
        let heading = self.parse_f64(fields[0])? + self.hdg_offset;
        
        Ok(HdtData { heading })
    }
    
    /// Parse HDG sentence
    fn parse_hdg(&self, fields: &[&str]) -> Result<HdgData, AppError> {
        if fields.is_empty() {
            return Err(AppError::NmeaParse("HDG: insufficient fields".to_string()));
        }
        
        let heading_magnetic = self.parse_f64(fields[0])?;
        
        let deviation = if fields.len() > 2 && !fields[1].is_empty() {
            let dev = self.parse_f64(fields[1])?;
            let dir = fields[2].chars().next().unwrap_or('E');
            Some(if dir == 'W' { -dev } else { dev })
        } else {
            None
        };
        
        let variation = if fields.len() > 4 && !fields[3].is_empty() {
            let var = self.parse_f64(fields[3])?;
            let dir = fields[4].chars().next().unwrap_or('E');
            Some(if dir == 'W' { -var } else { var })
        } else {
            None
        };
        
        Ok(HdgData {
            heading_magnetic,
            deviation,
            variation,
        })
    }
    
    /// Parse DPT sentence
    fn parse_dpt(&self, fields: &[&str]) -> Result<DptData, AppError> {
        if fields.is_empty() {
            return Err(AppError::NmeaParse("DPT: insufficient fields".to_string()));
        }
        
        let depth = self.parse_f64(fields[0])?;
        let offset = if fields.len() > 1 {
            self.parse_f64(fields[1]).unwrap_or(0.0)
        } else {
            0.0
        };
        
        Ok(DptData { depth, offset })
    }
    
    /// Parse ROT sentence
    fn parse_rot(&self, fields: &[&str]) -> Result<RotData, AppError> {
        if fields.len() < 2 {
            return Err(AppError::NmeaParse("ROT: insufficient fields".to_string()));
        }
        
        let rate = self.parse_f64(fields[0])?;
        let status = fields[1].chars().next().unwrap_or('V');
        
        Ok(RotData { rate, status })
    }
    
    /// Parse VPW sentence
    fn parse_vpw(&self, fields: &[&str]) -> Result<VpwData, AppError> {
        if fields.len() < 4 {
            return Err(AppError::NmeaParse("VPW: insufficient fields".to_string()));
        }
        
        let speed_knots = self.parse_f64(fields[0])?;
        let speed_ms = self.parse_f64(fields[2]).unwrap_or(speed_knots * 0.5144);
        
        Ok(VpwData {
            speed_knots,
            speed_ms,
        })
    }
    
    // Helper methods
    
    fn parse_f64(&self, s: &str) -> Result<f64, AppError> {
        if s.is_empty() {
            return Err(AppError::NmeaParse("Empty field".to_string()));
        }
        s.parse::<f64>()
            .map_err(|e| AppError::NmeaParse(format!("Float parse error: {}", e)))
    }
    
    fn parse_latitude(&self, value: &str, hemisphere: &str) -> Result<f64, AppError> {
        if value.len() < 4 {
            return Err(AppError::NmeaParse("Invalid latitude".to_string()));
        }
        
        let degrees: f64 = value[..2].parse()
            .map_err(|_| AppError::NmeaParse("Invalid latitude degrees".to_string()))?;
        let minutes: f64 = value[2..].parse()
            .map_err(|_| AppError::NmeaParse("Invalid latitude minutes".to_string()))?;
        
        let mut decimal = degrees + (minutes / 60.0);
        
        if hemisphere == "S" {
            decimal = -decimal;
        }
        
        Ok(decimal)
    }
    
    fn parse_longitude(&self, value: &str, hemisphere: &str) -> Result<f64, AppError> {
        if value.len() < 5 {
            return Err(AppError::NmeaParse("Invalid longitude".to_string()));
        }
        
        let degrees: f64 = value[..3].parse()
            .map_err(|_| AppError::NmeaParse("Invalid longitude degrees".to_string()))?;
        let minutes: f64 = value[3..].parse()
            .map_err(|_| AppError::NmeaParse("Invalid longitude minutes".to_string()))?;
        
        let mut decimal = degrees + (minutes / 60.0);
        
        if hemisphere == "W" {
            decimal = -decimal;
        }
        
        Ok(decimal)
    }
    
    fn convert_wind_speed(&self, speed: f64, unit: &str) -> f64 {
        match unit {
            "N" => speed,                    // Already knots
            "K" => speed / 1.852,            // km/h to knots
            "M" => speed * 1.94384,          // m/s to knots
            "S" => speed / 1.15078,          // statute mph to knots
            _ => speed,                       // Assume knots
        }
    }
}

impl Default for NmeaParser {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    
    #[test]
    fn test_checksum_validation() {
        let parser = NmeaParser::new();
        
        // Valid checksum
        assert!(parser.validate_checksum("$GPRMC,123519,A,4807.038,N,01131.000,E,022.4,084.4,230394,003.1,W*6A"));
        
        // Invalid checksum
        assert!(!parser.validate_checksum("$GPRMC,123519,A,4807.038,N,01131.000,E,022.4,084.4,230394,003.1,W*FF"));
    }
    
    #[test]
    fn test_parse_mwv_apparent() {
        let parser = NmeaParser::new();
        let result = parser.parse_sentence("$WIMWV,045.0,R,12.5,N,A*27");
        
        assert!(result.is_ok());
        if let Ok(Some(NmeaSentence::Mwv(mwv))) = result {
            assert_eq!(mwv.angle, 45.0);
            assert_eq!(mwv.reference, WindReference::Apparent);
            assert_eq!(mwv.speed, 12.5);
        } else {
            panic!("Expected MWV sentence");
        }
    }
    
    #[test]
    fn test_parse_vhw() {
        let parser = NmeaParser::new();
        let result = parser.parse_sentence("$VWVHW,045.5,T,058.5,M,6.25,N,11.58,K*52");
        
        assert!(result.is_ok());
        if let Ok(Some(NmeaSentence::Vhw(vhw))) = result {
            assert_eq!(vhw.speed_knots, 6.25);
        } else {
            panic!("Expected VHW sentence");
        }
    }
    
    #[test]
    fn test_latitude_parsing() {
        let parser = NmeaParser::new();
        
        // San Diego area
        let lat = parser.parse_latitude("3254.1234", "N").unwrap();
        assert!((lat - 32.90205666).abs() < 0.0001);
        
        // Southern hemisphere
        let lat = parser.parse_latitude("3354.0000", "S").unwrap();
        assert!(lat < 0.0);
    }
}
