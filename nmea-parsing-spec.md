# NMEA Parsing Specification

## Overview

This document specifies the NMEA sentence parsing requirements for the Sail Performance Analytics Platform, with specific focus on the Vesper XB8000 AIS transponder as the primary data gateway.

## Vesper XB8000 Connection

### Network Configuration

The Vesper XB8000 provides NMEA data over WiFi TCP connection:

| Parameter | Value |
|-----------|-------|
| Default IP | 192.168.1.1 (when connected to Vesper's AP) |
| TCP Port | 39150 (NMEA output) |
| Protocol | Raw NMEA 0183 sentences, newline delimited |
| Encoding | ASCII |

When connected to boat's main WiFi network, the Vesper will have a DHCP-assigned IP. The application should support:
- Manual IP configuration
- mDNS/Bonjour discovery (Vesper advertises as `_nmea-0183._tcp`)
- Connection retry with exponential backoff

### Data Flow

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│  NMEA 2000 Bus  │────▶│  Vesper XB8000  │────▶│  WiFi (TCP)     │
│  (instruments)  │     │  (gateway)      │     │  Port 39150     │
└─────────────────┘     └─────────────────┘     └─────────────────┘
                                                        │
┌─────────────────┐                                     │
│  NMEA 0183      │─────────────────────────────────────┤
│  (legacy)       │                                     │
└─────────────────┘                                     │
                                                        ▼
                                                ┌─────────────────┐
                                                │  Application    │
                                                │  TCP Client     │
                                                └─────────────────┘
```

### Vesper Output Sentences

The XB8000 converts NMEA 2000 PGNs to NMEA 0183 sentences. Based on typical marine instrument configurations, expect these sentences:

**Navigation:**
- `$GPGGA` / `$GNGGA` - GPS Fix
- `$GPRMC` / `$GNRMC` - Recommended Minimum Navigation
- `$GPGLL` - Geographic Position
- `$GPVTG` - Course Over Ground and Ground Speed

**Wind:**
- `$WIMWV` - Wind Speed and Angle (Apparent and True)
- `$WIMWD` - Wind Direction and Speed (True)
- `$WIMWR` - Relative Wind Direction and Speed

**Speed/Depth:**
- `$VWVHW` - Water Speed and Heading
- `$SDDPT` / `$SDDBS` - Depth
- `$SDMTW` - Water Temperature

**Heading:**
- `$HCHDG` / `$HCHDT` - Heading (Magnetic/True)
- `$HEROT` - Rate of Turn

**Performance (if available from chartplotter):**
- `$IIVPW` - Speed measured parallel to wind (VMG)

**AIS (from Vesper itself):**
- `!AIVDM` / `!AIVDO` - AIS Messages

## Sentence Parsing Specifications

### General NMEA 0183 Format

```
$TTSSS,field1,field2,...,fieldN*CC<CR><LF>

Where:
  $ = Start delimiter
  TT = Talker ID (2 chars)
  SSS = Sentence type (3 chars)  
  , = Field delimiter
  * = Checksum delimiter
  CC = Checksum (XOR of all chars between $ and *)
  <CR><LF> = Sentence terminator
```

### Talker IDs

The application should accept data from any talker ID for each sentence type:

| Talker ID | Source |
|-----------|--------|
| GP | GPS |
| GN | GNSS (Multi-constellation) |
| WI | Weather Instruments |
| VW | Velocity (Water) |
| SD | Depth Sounder |
| HC | Heading Compass |
| HE | Heading Gyro |
| II | Integrated Instrumentation |
| IN | Integrated Navigation |

### Critical Sentences

#### RMC - Recommended Minimum Navigation

**Priority: CRITICAL** - Primary source for position, SOG, COG, time

```
$GPRMC,hhmmss.ss,A,llll.lll,a,yyyyy.yyy,a,x.x,x.x,ddmmyy,x.x,a,a*hh

Fields:
1. UTC Time (hhmmss.ss)
2. Status (A=Valid, V=Warning)
3. Latitude (ddmm.mmmm)
4. N/S Indicator
5. Longitude (dddmm.mmmm)
6. E/W Indicator
7. Speed over ground (knots)
8. Course over ground (degrees true)
9. Date (ddmmyy)
10. Magnetic variation (degrees)
11. E/W variation indicator
12. Mode indicator (A/D/E/N)

Example:
$GPRMC,123519.00,A,3254.1234,N,11712.5678,W,5.2,045.3,110324,13.5,E,A*2B
```

**Parsing Rules:**
- Reject if Status != 'A'
- Convert lat/lon from ddmm.mmmm format to decimal degrees
- SOG in knots (no conversion needed)
- COG in degrees true (no conversion needed)
- Use UTC time for synchronization

#### MWV - Wind Speed and Angle

**Priority: CRITICAL** - Primary wind data

```
$WIMWV,x.x,a,x.x,a,A*hh

Fields:
1. Wind angle (0-360 degrees)
2. Reference (R=Relative/Apparent, T=True)
3. Wind speed
4. Wind speed units (K=km/h, M=m/s, N=knots, S=statute mph)
5. Status (A=Valid, V=Invalid)

Example (Apparent):
$WIMWV,045.0,R,12.5,N,A*1F

Example (True):
$WIMWV,315.0,T,10.2,N,A*23
```

**Parsing Rules:**
- Expect TWO MWV sentences per cycle: one R (apparent), one T (true)
- Convert wind speed to knots if different unit provided
- For apparent (R): angle is relative to bow, + is starboard
- For true (T): angle is relative to bow, + is starboard
- Reject if Status != 'A'

#### VHW - Water Speed and Heading

**Priority: CRITICAL** - Boat speed through water

```
$VWVHW,x.x,T,x.x,M,x.x,N,x.x,K*hh

Fields:
1. Heading true (degrees)
2. T (true indicator)
3. Heading magnetic (degrees)
4. M (magnetic indicator)
5. Speed through water (knots)
6. N (knots indicator)
7. Speed through water (km/h)
8. K (km/h indicator)

Example:
$VWVHW,045.5,T,058.5,M,6.25,N,11.58,K*52
```

**Parsing Rules:**
- Use STW from field 5 (knots)
- Can use heading if HDT/HDG not available
- Empty fields are valid (paddle wheel may not always read)

#### HDT - Heading True

**Priority: HIGH** - True heading from compass

```
$HCHDT,x.x,T*hh

Fields:
1. Heading (degrees true)
2. T (true indicator)

Example:
$HCHDT,045.5,T*1C
```

#### HDG - Heading with Deviation/Variation

**Priority: HIGH** - Magnetic heading with corrections

```
$HCHDG,x.x,x.x,a,x.x,a*hh

Fields:
1. Heading (degrees magnetic)
2. Deviation (degrees)
3. Deviation direction (E/W)
4. Variation (degrees)
5. Variation direction (E/W)

Example:
$HCHDG,045.5,2.0,E,13.0,E*2F
```

**Parsing Rules:**
- Calculate true heading: Mag + Variation + Deviation
- East is positive, West is negative

#### DPT - Depth

**Priority: MEDIUM** - Water depth

```
$SDDPT,x.x,x.x,x.x*hh

Fields:
1. Depth (meters)
2. Offset from transducer (meters, + means add to depth for waterline)
3. Maximum range scale (optional)

Example:
$SDDPT,12.5,0.5,100*4A
```

#### ROT - Rate of Turn

**Priority: MEDIUM** - Useful for detecting tacks/gybes

```
$HEROT,x.x,A*hh

Fields:
1. Rate of turn (degrees/minute, + is starboard)
2. Status (A=Valid)

Example:
$HEROT,-15.5,A*12
```

#### VPW - Speed Measured Parallel to Wind (VMG)

**Priority: MEDIUM** - Direct VMG if available

```
$IIVPW,x.x,N,x.x,M*hh

Fields:
1. Speed parallel to wind (knots)
2. N (knots indicator)
3. Speed parallel to wind (m/s)
4. M (m/s indicator)

Example:
$IIVPW,4.2,N,2.16,M*45
```

**Note:** This sentence is not always available. If absent, calculate VMG from STW and TWA.

### Additional Sentences

#### GGA - GPS Fix Quality

```
$GPGGA,hhmmss.ss,llll.lll,a,yyyyy.yyy,a,x,xx,x.x,x.x,M,x.x,M,x.x,xxxx*hh

Fields of interest:
6. Fix quality (0=invalid, 1=GPS, 2=DGPS, 4=RTK Fixed, 5=RTK Float)
7. Number of satellites
8. HDOP

Use: Quality metrics for position confidence
```

#### MWD - Wind Direction and Speed (True, Referenced to North)

```
$WIMWD,x.x,T,x.x,M,x.x,N,x.x,M*hh

Fields:
1. Wind direction true (degrees)
2. T indicator
3. Wind direction magnetic (degrees)
4. M indicator
5. Wind speed (knots)
6. N indicator
7. Wind speed (m/s)
8. M indicator

Example:
$WIMWD,270.5,T,283.5,M,12.5,N,6.43,M*4B
```

**Note:** This gives TWD directly (direction wind is coming FROM, referenced to true north).

#### XTE - Cross Track Error

```
$GPXTE,A,A,x.x,a,N,a*hh

Fields:
1. General warning flag
2. Lock flag
3. Cross track error magnitude
4. Direction to steer (L/R)
5. Units (N=nautical miles)
6. Mode indicator

May be useful for measuring how well helmsman holds course.
```

## Derived Calculations

Several critical metrics must be calculated from raw NMEA data:

### True Wind Calculation

If only apparent wind is available:

```
TWS = sqrt((AWS * cos(AWA) + STW)² + (AWS * sin(AWA))²)
TWA = atan2(AWS * sin(AWA), AWS * cos(AWA) + STW)
TWD = HDG + TWA (normalized to 0-360)
```

Where:
- AWS = Apparent Wind Speed
- AWA = Apparent Wind Angle (+ starboard)
- STW = Speed Through Water
- HDG = Heading (true)

### Current Set and Drift

```
Current Vector = SOG Vector - STW Vector

Where:
  SOG Vector = (SOG * sin(COG), SOG * cos(COG))
  STW Vector = (STW * sin(HDG), STW * cos(HDG))

Drift = magnitude(Current Vector)
Set = atan2(Current Vector) -- direction current flows TO
```

### VMG Calculation

**Upwind/Downwind VMG (relative to wind):**
```
VMG = STW * cos(TWA)
```

**VMG to Mark (if bearing to mark known):**
```
VMG_to_mark = SOG * cos(COG - BTM)
```

Where BTM = Bearing to Mark

### Target Speed Lookup

1. Round TWS to nearest polar column (e.g., 6, 8, 10, 12 knots)
2. Interpolate between TWA rows
3. If between TWS columns, interpolate between columns
4. Handle edge cases:
   - TWS below minimum: extrapolate or use minimum
   - TWS above maximum: extrapolate or cap
   - TWA < minimum upwind angle: use minimum
   - TWA > maximum downwind angle: use maximum

### Performance Percentage

```
Performance % = (STW / Target_Speed) * 100
VMG Performance % = (VMG / Target_VMG) * 100
```

### Lift/Header Detection

Track TWD over time with smoothing:

```
Smoothed_TWD = EMA(TWD, alpha)  // Exponential moving average

Delta = current_TWD - Smoothed_TWD

If on starboard tack (TWA > 0):
  Delta > 0 → Lift
  Delta < 0 → Header
  
If on port tack (TWA < 0):
  Delta > 0 → Header
  Delta < 0 → Lift
```

Configurable smoothing window (default: 30 seconds for alpha calculation).

## Data Quality Flags

Each data point should have a quality bitmask:

```rust
bitflags! {
    pub struct QualityFlags: u32 {
        const VALID = 0;
        const GPS_INVALID = 1 << 0;
        const WIND_INVALID = 1 << 1;
        const SPEED_INVALID = 1 << 2;
        const HEADING_INVALID = 1 << 3;
        const MANEUVERING = 1 << 4;      // High ROT detected
        const INTERPOLATED = 1 << 5;      // Values interpolated from neighbors
        const STALE_GPS = 1 << 6;         // GPS data > 2 seconds old
        const STALE_WIND = 1 << 7;        // Wind data > 2 seconds old
        const CALCULATED_TRUE_WIND = 1 << 8;  // TWS/TWA calculated, not from sensor
    }
}
```

## State Machine for Maneuver Detection

Automatically detect tacks, gybes, and sail changes:

```
States:
  SAILING_STEADY - Normal sailing, TWA stable
  TACKING - TWA crossing through head-to-wind
  GYBING - TWA crossing through dead downwind
  BEARING_AWAY - TWA increasing significantly
  HEADING_UP - TWA decreasing significantly
  
Transitions:
  SAILING_STEADY → TACKING
    When: |ROT| > 10°/min AND |TWA| decreasing toward 0
    
  TACKING → SAILING_STEADY  
    When: |ROT| < 5°/min AND |TWA| stable on opposite sign
    Record: Tack event with time loss calculation
    
  SAILING_STEADY → GYBING
    When: |ROT| > 10°/min AND |TWA| approaching 180°
    
  GYBING → SAILING_STEADY
    When: |ROT| < 5°/min AND |TWA| stable on opposite sign
    Record: Gybe event with time loss calculation
```

## Calibration Support

The application should support instrument calibrations:

```rust
struct Calibration {
    // Speed
    stw_multiplier: f64,     // Default 1.0
    stw_offset: f64,         // Default 0.0
    
    // Wind
    awa_offset: f64,         // Masthead unit alignment
    aws_multiplier: f64,     // Anemometer calibration
    
    // Heading
    heading_offset: f64,     // Compass deviation
    
    // Heel correction for wind
    // (masthead moves to leeward when heeled)
    heel_wind_correction: bool,
}
```

## Parser Implementation Notes

### Rust Parsing Strategy

Use a streaming parser that:
1. Buffers incoming TCP data
2. Splits on newline
3. Validates checksum
4. Parses sentence type
5. Dispatches to type-specific parser
6. Emits parsed data to processing pipeline

```rust
pub enum NmeaSentence {
    Rmc(RmcData),
    Mwv(MwvData),
    Vhw(VhwData),
    Hdt(HdtData),
    Hdg(HdgData),
    Dpt(DptData),
    Rot(RotData),
    Vpw(VpwData),
    Mwd(MwdData),
    Unknown(String),
}

pub struct NmeaParser {
    buffer: String,
    calibration: Calibration,
}

impl NmeaParser {
    pub fn feed(&mut self, data: &[u8]) -> Vec<NmeaSentence> {
        // Append to buffer, parse complete sentences
    }
    
    fn validate_checksum(&self, sentence: &str) -> bool {
        // XOR validation
    }
    
    fn parse_sentence(&self, sentence: &str) -> Option<NmeaSentence> {
        // Type dispatch
    }
}
```

### Error Handling

- Checksum failures: Log and discard
- Parse errors: Log, increment error counter, discard
- Missing fields: Use None/NaN, set quality flag
- Out of range values: Log warning, apply limits or discard

### Timestamp Synchronization

GPS provides UTC time. All other sentences should be timestamped with:
1. Local system time at receipt
2. Associated GPS time from most recent RMC

This allows for accurate replay and analysis even if system clock drifts.

## Testing

### Sentence Validation Test Cases

```rust
#[test]
fn test_rmc_parsing() {
    let sentence = "$GPRMC,123519.00,A,3254.1234,N,11712.5678,W,5.2,045.3,110324,13.5,E,A*2B";
    let result = parse_rmc(sentence);
    assert_eq!(result.lat, 32.902057);  // Decimal degrees
    assert_eq!(result.lon, -117.209463);
    assert_eq!(result.sog, 5.2);
    assert_eq!(result.cog, 45.3);
}

#[test]
fn test_mwv_apparent() {
    let sentence = "$WIMWV,045.0,R,12.5,N,A*1F";
    let result = parse_mwv(sentence);
    assert_eq!(result.angle, 45.0);
    assert_eq!(result.reference, WindReference::Apparent);
    assert_eq!(result.speed, 12.5);
}

#[test]
fn test_checksum_validation() {
    let valid = "$GPRMC,123519.00,A,3254.1234,N,11712.5678,W,5.2,045.3,110324,13.5,E,A*2B";
    let invalid = "$GPRMC,123519.00,A,3254.1234,N,11712.5678,W,5.2,045.3,110324,13.5,E,A*FF";
    
    assert!(validate_checksum(valid));
    assert!(!validate_checksum(invalid));
}
```

### Integration Testing

Create mock NMEA data streams for:
1. Normal sailing (upwind, reaching, downwind)
2. Tacking sequences
3. Gybing sequences
4. Data dropout scenarios
5. Mixed valid/invalid sentences

## QTVLM Integration

QTVLM can push additional data via NMEA sentences. Document any custom sentences used for:
- Target bearings
- Layline calculations
- Route waypoints
- Mark positions

This integration should be configurable and optional.
