//! NMEA sentence data structures

/// Parsed NMEA sentence types
#[derive(Debug, Clone)]
pub enum NmeaSentence {
    Rmc(RmcData),
    Mwv(MwvData),
    Mwd(MwdData),
    Vhw(VhwData),
    Hdt(HdtData),
    Hdg(HdgData),
    Dpt(DptData),
    Rot(RotData),
    Vpw(VpwData),
}

/// Wind reference (apparent or true)
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum WindReference {
    Apparent,
    True,
}

/// RMC - Recommended Minimum Navigation Information
#[derive(Debug, Clone)]
pub struct RmcData {
    pub utc_time: String,
    pub status: char,
    pub latitude: f64,
    pub longitude: f64,
    pub sog: f64,          // Speed over ground (knots)
    pub cog: f64,          // Course over ground (degrees true)
    pub date: String,
    pub variation: Option<f64>,
}

/// MWV - Wind Speed and Angle
#[derive(Debug, Clone)]
pub struct MwvData {
    pub angle: f64,        // Wind angle (degrees)
    pub reference: WindReference,
    pub speed: f64,        // Wind speed (knots after conversion)
    pub status: char,
}

/// MWD - Wind Direction and Speed (True, referenced to North)
#[derive(Debug, Clone)]
pub struct MwdData {
    pub direction_true: f64,    // Direction wind is coming FROM
    pub direction_magnetic: f64,
    pub speed: f64,             // Knots
}

/// VHW - Water Speed and Heading
#[derive(Debug, Clone)]
pub struct VhwData {
    pub heading_true: Option<f64>,
    pub heading_magnetic: Option<f64>,
    pub speed_knots: f64,
    pub speed_kmh: f64,
}

/// HDT - Heading True
#[derive(Debug, Clone)]
pub struct HdtData {
    pub heading: f64,
}

/// HDG - Heading with Deviation and Variation
#[derive(Debug, Clone)]
pub struct HdgData {
    pub heading_magnetic: f64,
    pub deviation: Option<f64>,
    pub variation: Option<f64>,
}

/// DPT - Depth
#[derive(Debug, Clone)]
pub struct DptData {
    pub depth: f64,        // Meters below transducer
    pub offset: f64,       // Transducer offset (+ means add for waterline depth)
}

/// ROT - Rate of Turn
#[derive(Debug, Clone)]
pub struct RotData {
    pub rate: f64,         // Degrees per minute (+ is starboard)
    pub status: char,
}

/// VPW - Speed Measured Parallel to Wind (VMG)
#[derive(Debug, Clone)]
pub struct VpwData {
    pub speed_knots: f64,
    pub speed_ms: f64,
}
