# Polar File Import Specification

## Overview

Polar files define target boat speeds for combinations of True Wind Speed (TWS) and True Wind Angle (TWA). This specification covers parsing and importing polar data from common formats.

## Supported Formats

### 1. Expedition .pol Format

The most common format, used by Expedition, qtVlm, and many other routing programs.

**Structure:**
```
twa/tws	6	8	10	12	14	16	20	25	30
0	0.00	0.00	0.00	0.00	0.00	0.00	0.00	0.00	0.00
52	4.99	5.76	6.33	6.75	6.95	7.03	7.04	6.72	6.26
60	5.25	6.05	6.59	6.98	7.22	7.35	7.44	7.29	6.93
75	5.52	6.40	6.98	7.38	7.64	7.84	8.04	8.05	7.82
90	5.56	6.50	7.14	7.56	7.88	8.13	8.47	8.66	8.55
110	5.40	6.40	7.08	7.56	7.92	8.22	8.69	9.04	9.07
120	5.24	6.28	7.02	7.56	7.95	8.28	8.82	9.27	9.38
135	4.75	5.82	6.60	7.23	7.70	8.10	8.75	9.38	9.66
150	4.07	5.12	5.95	6.65	7.20	7.68	8.50	9.37	9.90
165	3.40	4.35	5.15	5.85	6.42	6.95	7.92	9.04	9.87
180	3.07	3.90	4.62	5.28	5.84	6.37	7.38	8.64	9.66
```

**Parsing Rules:**
- First row: Header with TWS values (ignore first cell)
- First column: TWA values (0-180 degrees)
- Delimiter: Tab, but may be spaces or commas
- Decimal separator: Period (.)
- Lines starting with `!` or `#` are comments
- Empty lines are ignored
- TWA=0 and TWA=180 are typically 0 or very low values

**Parser Implementation:**
```rust
pub fn parse_expedition_pol(content: &str) -> Result<PolarData, ParseError> {
    let mut lines = content.lines()
        .filter(|l| !l.trim().is_empty())
        .filter(|l| !l.starts_with('!') && !l.starts_with('#'));
    
    // Parse header row for TWS values
    let header = lines.next().ok_or(ParseError::NoHeader)?;
    let tws_values: Vec<f64> = header
        .split(|c| c == '\t' || c == ',' || c == ' ')
        .filter(|s| !s.is_empty())
        .skip(1)  // Skip "twa/tws" label
        .map(|s| s.parse::<f64>())
        .collect::<Result<Vec<_>, _>>()?;
    
    // Parse data rows
    let mut twa_values: Vec<f64> = Vec::new();
    let mut speeds: Vec<Vec<f64>> = Vec::new();
    
    for line in lines {
        let parts: Vec<&str> = line
            .split(|c| c == '\t' || c == ',' || c == ' ')
            .filter(|s| !s.is_empty())
            .collect();
        
        if parts.len() < 2 {
            continue;
        }
        
        let twa: f64 = parts[0].parse()?;
        let row_speeds: Vec<f64> = parts[1..]
            .iter()
            .map(|s| s.parse::<f64>().unwrap_or(0.0))
            .collect();
        
        twa_values.push(twa);
        speeds.push(row_speeds);
    }
    
    Ok(PolarData {
        tws_columns: tws_values,
        twa_rows: twa_values,
        speeds,
        format: PolarFormat::Expedition,
    })
}
```

### 2. ORC Certificate (XML/JSON)

ORC certificates include VPP (Velocity Prediction Program) data.

**XML Structure (simplified):**
```xml
<ORC>
  <Certificate>
    <BoatName>El Sueno</BoatName>
    <SailNumber>52527</SailNumber>
  </Certificate>
  <VPP>
    <WindSpeeds>6,8,10,12,14,16,20</WindSpeeds>
    <BeatAngles>
      <Row TWS="6" TWA="42.5" VMG="3.12" BSP="4.21"/>
      <Row TWS="8" TWA="41.2" VMG="3.98" BSP="5.32"/>
      <!-- ... -->
    </BeatAngles>
    <RunAngles>
      <Row TWS="6" TWA="142.5" VMG="2.85" BSP="3.82"/>
      <!-- ... -->
    </RunAngles>
    <Speeds>
      <Row TWS="6">
        <TWA_52>4.15</TWA_52>
        <TWA_60>4.52</TWA_60>
        <TWA_75>4.89</TWA_75>
        <!-- ... -->
      </Row>
      <!-- ... -->
    </Speeds>
  </VPP>
</ORC>
```

**Parsing Notes:**
- Extract `<Speeds>` section for full polar grid
- Extract `<BeatAngles>` and `<RunAngles>` for optimal VMG data
- May need to interpolate between provided TWA values
- VMG is provided directly (useful for validation)

**Parser Implementation:**
```rust
pub fn parse_orc_certificate(content: &str) -> Result<PolarData, ParseError> {
    let doc = roxmltree::Document::parse(content)?;
    
    // Find VPP section
    let vpp = doc.descendants()
        .find(|n| n.tag_name().name() == "VPP")
        .ok_or(ParseError::NoVPPSection)?;
    
    // Parse wind speeds
    let wind_speeds_text = vpp.descendants()
        .find(|n| n.tag_name().name() == "WindSpeeds")
        .and_then(|n| n.text())
        .ok_or(ParseError::NoWindSpeeds)?;
    
    let tws_values: Vec<f64> = wind_speeds_text
        .split(',')
        .map(|s| s.trim().parse::<f64>())
        .collect::<Result<Vec<_>, _>>()?;
    
    // Parse speeds section
    // ... similar parsing for each row
    
    Ok(PolarData {
        tws_columns: tws_values,
        twa_rows,
        speeds,
        format: PolarFormat::ORC,
        metadata: Some(PolarMetadata {
            boat_name: extract_text(&doc, "BoatName"),
            sail_number: extract_text(&doc, "SailNumber"),
            certificate_date: extract_text(&doc, "IssueDate"),
        }),
    })
}
```

### 3. Excel Spreadsheet Format (.xlsx)

Common format from sailmakers, designers, or user-created spreadsheets.

**Example: Cathexis Polar Table**
```
         TWA/TWS   4 Kts   6 Kts   8 Kts   10 Kts  ...
         
         Beat Angle  43.4°   43.4°   41.1°   39.7°  ...
         Beat VMG    2.53    3.48    4.22    4.73   ...
         
         52          3.96    5.26    6.22    6.88   ...
         60          4.20    5.55    6.51    7.07   ...
         75          4.36    5.78    6.72    7.21   ...
         90          4.19    5.69    7.10    7.22   ...
         110         4.16    5.53    6.71    7.35   ...
         120         4.04    5.39    6.56    7.28   ...
         135         3.55    4.90    6.03    6.94   ...
         150         2.94    4.15    5.24    6.20   ...
         
         Run VMG     2.60    3.69    4.65    5.52   ...
         Run Angle   139.9°  139.9°  147.6°  147.8° ...
```

**Parsing Strategy:**
1. Find header row containing "TWA/TWS" or similar
2. Extract TWS values from header (look for "X Kts" or numeric columns)
3. Find rows with numeric TWA values (52, 60, 75, etc.)
4. Optionally extract Beat Angle/VMG and Run Angle/VMG rows
5. Handle degree symbols (°) in angle values

**Parser Implementation:**
```python
import pandas as pd

def parse_xlsx_polar(filepath: str) -> PolarData:
    df = pd.read_excel(filepath)
    
    # Find TWS header row
    tws_values = []
    for col in df.columns:
        val = df.iloc[0][col]
        if pd.notna(val) and 'Kts' in str(val):
            tws_values.append(int(str(val).replace(' Kts', '')))
    
    # Find polar data rows (TWA is numeric, between 30-180)
    polar_data = []
    for idx, row in df.iterrows():
        twa = row.iloc[1]  # TWA typically in second column
        if pd.notna(twa) and isinstance(twa, (int, float)) and 30 <= twa <= 180:
            speeds = []
            for col_idx in range(2, 2 + len(tws_values)):
                speed = row.iloc[col_idx]
                speeds.append(float(speed) if pd.notna(speed) else 0.0)
            polar_data.append({'twa': int(twa), 'speeds': speeds})
    
    # Extract optimal VMG data if present
    beat_data = extract_vmg_row(df, 'Beat')
    run_data = extract_vmg_row(df, 'Run')
    
    return PolarData(
        tws_columns=tws_values,
        twa_rows=[p['twa'] for p in polar_data],
        speeds=[p['speeds'] for p in polar_data],
        optimal_vmg={'upwind': beat_data, 'downwind': run_data}
    )
```

### 4. CSV Generic Format

Flexible format for manual entry or spreadsheet export.

**Format Options:**

**Option A: Wide format (like Expedition)**
```csv
twa,6,8,10,12,14,16,20
52,4.99,5.76,6.33,6.75,6.95,7.03,7.04
60,5.25,6.05,6.59,6.98,7.22,7.35,7.44
```

**Option B: Long format**
```csv
tws,twa,speed
6,52,4.99
6,60,5.25
8,52,5.76
8,60,6.05
```

**Detection and Parsing:**
```rust
pub fn parse_csv_polar(content: &str) -> Result<PolarData, ParseError> {
    let mut reader = csv::Reader::from_reader(content.as_bytes());
    let headers = reader.headers()?.clone();
    
    // Detect format
    if headers.iter().any(|h| h.to_lowercase() == "tws") 
        && headers.iter().any(|h| h.to_lowercase() == "twa")
        && headers.iter().any(|h| h.to_lowercase() == "speed") {
        // Long format
        parse_csv_long_format(reader)
    } else {
        // Wide format (first column is TWA, rest are TWS values)
        parse_csv_wide_format(reader, headers)
    }
}
```

### 4. JSON Format (Native)

Our internal format for storage and exchange.

```json
{
  "version": 1,
  "name": "El Sueno - ORC 2024",
  "source": "ORC Certificate",
  "boat": {
    "name": "El Sueno",
    "class": "J/105",
    "sail_number": "52527"
  },
  "tws_columns": [6, 8, 10, 12, 14, 16, 20, 25, 30],
  "data": [
    {"twa": 52, "speeds": [4.99, 5.76, 6.33, 6.75, 6.95, 7.03, 7.04, 6.72, 6.26]},
    {"twa": 60, "speeds": [5.25, 6.05, 6.59, 6.98, 7.22, 7.35, 7.44, 7.29, 6.93]},
    {"twa": 75, "speeds": [5.52, 6.40, 6.98, 7.38, 7.64, 7.84, 8.04, 8.05, 7.82]}
  ],
  "optimal_vmg": {
    "upwind": [
      {"tws": 6, "twa": 42.5, "vmg": 3.12, "speed": 4.21},
      {"tws": 8, "twa": 41.2, "vmg": 3.98, "speed": 5.32}
    ],
    "downwind": [
      {"tws": 6, "twa": 142.5, "vmg": 2.85, "speed": 3.82},
      {"tws": 8, "twa": 145.0, "vmg": 3.65, "speed": 4.95}
    ]
  },
  "notes": "Imported from ORC certificate dated 2024-01-15"
}
```

## Validation Rules

### Required Data

1. At least 3 TWS columns (e.g., 6, 10, 16)
2. At least 5 TWA rows covering upwind and downwind
3. All speed values must be non-negative

### Reasonable Ranges

```rust
pub fn validate_polar(polar: &PolarData) -> Result<(), ValidationError> {
    // TWS range check
    for &tws in &polar.tws_columns {
        if tws < 0.0 || tws > 60.0 {
            return Err(ValidationError::TwsOutOfRange(tws));
        }
    }
    
    // TWA range check
    for &twa in &polar.twa_rows {
        if twa < 0.0 || twa > 180.0 {
            return Err(ValidationError::TwaOutOfRange(twa));
        }
    }
    
    // Speed sanity check
    for (twa_idx, row) in polar.speeds.iter().enumerate() {
        for (tws_idx, &speed) in row.iter().enumerate() {
            let tws = polar.tws_columns[tws_idx];
            
            // Speed should not exceed TWS (theoretical limit for displacement hull)
            // Allow 150% for planing hulls
            if speed > tws * 1.5 {
                return Err(ValidationError::SpeedUnrealistic {
                    tws, twa: polar.twa_rows[twa_idx], speed
                });
            }
            
            // Speed should be positive (except at TWA=0 or TWA=180)
            if speed < 0.0 {
                return Err(ValidationError::NegativeSpeed {
                    tws, twa: polar.twa_rows[twa_idx]
                });
            }
        }
    }
    
    // Check monotonicity (speed should generally increase with TWS)
    for row in &polar.speeds {
        for window in row.windows(2) {
            // Allow some tolerance for light air anomalies
            if window[1] < window[0] * 0.8 {
                // Warning, not error - just log it
                warn!("Non-monotonic speed increase in polar");
            }
        }
    }
    
    Ok(())
}
```

### Gap Detection

```rust
pub fn detect_polar_gaps(polar: &PolarData) -> Vec<PolarGap> {
    let mut gaps = Vec::new();
    
    // Check for missing TWA values in critical ranges
    let critical_twas = vec![
        (35.0, 55.0, "Close-hauled"),
        (55.0, 70.0, "Close reach"),
        (70.0, 100.0, "Beam reach"),
        (100.0, 130.0, "Broad reach"),
        (130.0, 165.0, "Running"),
    ];
    
    for (low, high, name) in critical_twas {
        let count = polar.twa_rows.iter()
            .filter(|&&twa| twa >= low && twa <= high)
            .count();
        
        if count < 2 {
            gaps.push(PolarGap {
                range: (low, high),
                description: format!("Sparse data in {} range", name),
                severity: GapSeverity::Warning,
            });
        }
    }
    
    gaps
}
```

## Interpolation

For target speed lookups between grid points:

### Bilinear Interpolation

```rust
pub fn interpolate_speed(polar: &PolarData, tws: f64, twa: f64) -> Option<f64> {
    let twa = twa.abs();  // Polar is symmetric
    
    // Find bracketing indices
    let (tws_low, tws_high, tws_frac) = find_bracket(&polar.tws_columns, tws)?;
    let (twa_low, twa_high, twa_frac) = find_bracket(&polar.twa_rows, twa)?;
    
    // Get four corner values
    let s00 = polar.speeds[twa_low][tws_low];
    let s01 = polar.speeds[twa_low][tws_high];
    let s10 = polar.speeds[twa_high][tws_low];
    let s11 = polar.speeds[twa_high][tws_high];
    
    // Bilinear interpolation
    let s0 = s00 * (1.0 - tws_frac) + s01 * tws_frac;
    let s1 = s10 * (1.0 - tws_frac) + s11 * tws_frac;
    let speed = s0 * (1.0 - twa_frac) + s1 * twa_frac;
    
    Some(speed)
}

fn find_bracket(values: &[f64], target: f64) -> Option<(usize, usize, f64)> {
    if values.is_empty() {
        return None;
    }
    
    // Below range
    if target <= values[0] {
        return Some((0, 0, 0.0));
    }
    
    // Above range
    if target >= *values.last().unwrap() {
        let last = values.len() - 1;
        return Some((last, last, 0.0));
    }
    
    // Find bracket
    for i in 0..values.len() - 1 {
        if target >= values[i] && target <= values[i + 1] {
            let frac = (target - values[i]) / (values[i + 1] - values[i]);
            return Some((i, i + 1, frac));
        }
    }
    
    None
}
```

### Optimal VMG Calculation

If not provided in the polar file, calculate optimal VMG angles:

```rust
pub fn calculate_optimal_vmg(polar: &PolarData, tws: f64, upwind: bool) -> Option<(f64, f64)> {
    let twa_range = if upwind { 25.0..=60.0 } else { 120.0..=175.0 };
    
    let mut best_vmg = 0.0;
    let mut best_twa = 0.0;
    
    // Search in 1-degree increments
    let mut twa = *twa_range.start();
    while twa <= *twa_range.end() {
        if let Some(speed) = interpolate_speed(polar, tws, twa) {
            let vmg = speed * (twa * std::f64::consts::PI / 180.0).cos().abs();
            
            if vmg > best_vmg {
                best_vmg = vmg;
                best_twa = twa;
            }
        }
        twa += 1.0;
    }
    
    if best_vmg > 0.0 {
        Some((best_twa, best_vmg))
    } else {
        None
    }
}
```

## Import API

### Endpoint

```
POST /api/boats/{boatId}/polars/import
Content-Type: multipart/form-data

Parameters:
- file: The polar file (required)
- name: Display name for the polar (optional, derived from file if not provided)
- format: Force format detection (optional: "auto", "expedition", "orc", "csv")
- set_active: Make this the active polar (optional, default: true)
```

### Response

```json
{
  "success": true,
  "data": {
    "id": "polar_abc123",
    "name": "ORC 2024 Certificate",
    "tws_columns": [6, 8, 10, 12, 14, 16, 20, 25, 30],
    "twa_count": 11,
    "source_format": "orc",
    "validation": {
      "status": "valid",
      "warnings": [
        "Non-monotonic speed at TWA=135, TWS=6-8"
      ],
      "gaps": []
    },
    "is_active": true,
    "created_at": "2024-11-15T10:30:00Z"
  }
}
```

### Error Response

```json
{
  "success": false,
  "error": {
    "code": "polar_parse_error",
    "message": "Could not parse polar file",
    "details": {
      "line": 5,
      "reason": "Invalid speed value: 'N/A'"
    }
  }
}
```

## Export

### Endpoint

```
GET /api/boats/{boatId}/polars/{polarId}/export
Query Parameters:
- format: "expedition" | "csv" | "json" (default: "expedition")
```

### Expedition Export

```rust
pub fn export_expedition(polar: &PolarData) -> String {
    let mut output = String::new();
    
    // Comment header
    output.push_str(&format!("! Exported from Sail Analytics\n"));
    output.push_str(&format!("! {}\n", polar.name));
    output.push_str("!\n");
    
    // Header row
    output.push_str("twa/tws");
    for tws in &polar.tws_columns {
        output.push_str(&format!("\t{}", tws));
    }
    output.push('\n');
    
    // Data rows
    for (i, twa) in polar.twa_rows.iter().enumerate() {
        output.push_str(&format!("{}", twa));
        for speed in &polar.speeds[i] {
            output.push_str(&format!("\t{:.2}", speed));
        }
        output.push('\n');
    }
    
    output
}
```

## UI Considerations

### Import Wizard

1. **File Selection**
   - Drag-and-drop or file picker
   - Show detected format
   - Preview first few lines

2. **Validation Results**
   - Show any errors (blocking)
   - Show warnings (non-blocking)
   - Show detected gaps

3. **Preview**
   - Display polar diagram
   - Show optimal VMG angles
   - Compare to existing polar if present

4. **Confirmation**
   - Name the polar
   - Set as active?
   - Import button

### Polar Comparison View

When multiple polars exist, show overlay comparison:
- Different colors for each polar
- Highlight differences > 5%
- Table view of differences by TWS/TWA
