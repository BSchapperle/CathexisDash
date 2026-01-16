# Database Schema Design

## Overview

The database uses SQLite for portability and single-file simplicity. The schema is designed around three principles:

1. **Time-series efficiency** - Optimized for sequential writes and range queries
2. **Tiered storage** - Full resolution for recent data, downsampled for archive
3. **Lightweight summaries** - Pre-computed statistics for fast correlation queries

## Entity Relationship Diagram

```
┌─────────────┐       ┌─────────────┐       ┌─────────────────┐
│    Boats    │       │   Polars    │       │  Polar Points   │
├─────────────┤       ├─────────────┤       ├─────────────────┤
│ id (PK)     │──────<│ id (PK)     │──────<│ id (PK)         │
│ name        │       │ boat_id(FK) │       │ polar_id (FK)   │
│ class       │       │ name        │       │ tws             │
│ sail_number │       │ source      │       │ twa             │
│ created_at  │       │ is_active   │       │ target_speed    │
│ settings    │       │ created_at  │       └─────────────────┘
└─────────────┘       │ notes       │
       │              └─────────────┘
       │
       │              ┌─────────────┐       ┌─────────────────┐
       │              │   Races     │       │    Race Legs    │
       └─────────────<├─────────────┤──────<├─────────────────┤
                      │ id (PK)     │       │ id (PK)         │
                      │ boat_id(FK) │       │ race_id (FK)    │
                      │ name        │       │ leg_number      │
                      │ event       │       │ start_mark      │
                      │ start_time  │       │ end_mark        │
                      │ end_time    │       │ start_time      │
                      │ location    │       │ end_time        │
                      │ notes       │       │ planned_course  │
                      └─────────────┘       │ planned_distance│
                             │              └─────────────────┘
                             │
       ┌─────────────────────┼─────────────────────┐
       │                     │                     │
       ▼                     ▼                     ▼
┌─────────────┐       ┌─────────────┐       ┌─────────────────┐
│  Data Full  │       │ Data Sample │       │   Snapshots     │
├─────────────┤       ├─────────────┤       ├─────────────────┤
│ id (PK)     │       │ id (PK)     │       │ id (PK)         │
│ race_id(FK) │       │ race_id(FK) │       │ race_id (FK)    │
│ timestamp   │       │ timestamp   │       │ timestamp       │
│ [metrics]   │       │ [metrics]   │       │ snapshot_type   │
└─────────────┘       └─────────────┘       │ metrics_json    │
                                            │ annotations     │
                                            │ tags            │
                                            └─────────────────┘
                                                   │
                                                   ▼
                                            ┌─────────────────┐
                                            │ Configurations  │
                                            ├─────────────────┤
                                            │ id (PK)         │
                                            │ snapshot_id(FK) │
                                            │ category        │
                                            │ setting_name    │
                                            │ setting_value   │
                                            │ notes           │
                                            └─────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                    STATISTICAL SUMMARIES                         │
├─────────────────┐  ┌─────────────────┐  ┌─────────────────────┐ │
│ Polar Samples   │  │ Leg Summaries   │  │ Condition Profiles  │ │
├─────────────────┤  ├─────────────────┤  ├─────────────────────┤ │
│ id (PK)         │  │ id (PK)         │  │ id (PK)             │ │
│ boat_id (FK)    │  │ leg_id (FK)     │  │ boat_id (FK)        │ │
│ tws_bucket      │  │ actual_distance │  │ name                │ │
│ twa_bucket      │  │ actual_time     │  │ conditions_json     │ │
│ avg_speed       │  │ avg_tws         │  │ configuration_json  │ │
│ std_dev         │  │ avg_performance │  │ performance_summary │ │
│ sample_count    │  │ time_breakdown  │  │ source_snapshots    │ │
│ updated_at      │  │ gap_analysis    │  │ created_at          │ │
└─────────────────┘  └─────────────────┘  └─────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
```

## Table Definitions

### Boats

Stores boat profiles for multi-boat support.

```sql
CREATE TABLE boats (
    id TEXT PRIMARY KEY,  -- UUID
    name TEXT NOT NULL,
    class TEXT,
    sail_number TEXT,
    hull_number TEXT,
    created_at INTEGER NOT NULL,  -- Unix timestamp
    updated_at INTEGER NOT NULL,
    
    -- JSON blob for boat-specific settings
    -- Includes: instrument calibrations, NMEA mappings, display preferences
    settings_json TEXT,
    
    -- Metadata
    notes TEXT
);

CREATE INDEX idx_boats_name ON boats(name);
```

### Polars

Polar file management - supports multiple polars per boat (different configs, evolving data).

```sql
CREATE TABLE polars (
    id TEXT PRIMARY KEY,
    boat_id TEXT NOT NULL REFERENCES boats(id) ON DELETE CASCADE,
    name TEXT NOT NULL,  -- e.g., "ORC 2024", "Empirical v2", "Light Air Optimized"
    source TEXT,  -- 'orc', 'designer', 'empirical', 'manual'
    is_active INTEGER DEFAULT 0,  -- Boolean: currently used for targets
    created_at INTEGER NOT NULL,
    notes TEXT,
    
    -- Optional: store the raw polar file content for export
    raw_file_content TEXT,
    raw_file_format TEXT  -- 'csv', 'pol', 'json'
);

CREATE INDEX idx_polars_boat ON polars(boat_id);
CREATE INDEX idx_polars_active ON polars(boat_id, is_active);
```

### Polar Points

Individual polar data points (target speeds at TWS/TWA combinations).

```sql
CREATE TABLE polar_points (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    polar_id TEXT NOT NULL REFERENCES polars(id) ON DELETE CASCADE,
    tws REAL NOT NULL,  -- True wind speed in knots
    twa REAL NOT NULL,  -- True wind angle in degrees (0-180)
    target_speed REAL NOT NULL,  -- Target boat speed in knots
    
    -- Optional: additional targets
    target_vmg REAL,  -- VMG at this point
    target_heel REAL,  -- Expected heel angle
    
    UNIQUE(polar_id, tws, twa)
);

CREATE INDEX idx_polar_points_lookup ON polar_points(polar_id, tws, twa);
```

### Races

Individual race/sailing sessions.

```sql
CREATE TABLE races (
    id TEXT PRIMARY KEY,
    boat_id TEXT NOT NULL REFERENCES boats(id) ON DELETE CASCADE,
    
    -- Race identification
    name TEXT NOT NULL,  -- "Hot Rum Race 1"
    event TEXT,  -- "Hot Rum Series 2024"
    race_date DATE,
    
    -- Time bounds
    start_time INTEGER,  -- Unix timestamp
    end_time INTEGER,
    
    -- Location
    location TEXT,  -- "San Diego Bay"
    latitude REAL,  -- Approximate center
    longitude REAL,
    
    -- Race metadata
    result_place INTEGER,
    result_fleet_size INTEGER,
    
    -- Data management
    data_status TEXT DEFAULT 'recording',  -- 'recording', 'complete', 'archived'
    full_res_until INTEGER,  -- Timestamp until which full-res data is retained
    
    -- Notes and tags
    notes TEXT,
    tags_json TEXT,  -- Array of tags for filtering
    
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE INDEX idx_races_boat ON races(boat_id);
CREATE INDEX idx_races_date ON races(race_date);
CREATE INDEX idx_races_event ON races(event);
```

### Race Legs

Defined legs within a race (for gap analysis).

```sql
CREATE TABLE race_legs (
    id TEXT PRIMARY KEY,
    race_id TEXT NOT NULL REFERENCES races(id) ON DELETE CASCADE,
    leg_number INTEGER NOT NULL,
    
    -- Leg definition
    name TEXT,  -- "Beat to Weather Mark", "Spinnaker Run"
    start_mark TEXT,
    end_mark TEXT,
    leg_type TEXT,  -- 'upwind', 'downwind', 'reaching', 'mixed'
    
    -- Planned route (from QTVLM export)
    planned_course_json TEXT,  -- Array of waypoints
    planned_distance REAL,  -- nm
    planned_bearing REAL,  -- degrees
    
    -- Actual results
    start_time INTEGER,
    end_time INTEGER,
    actual_distance REAL,
    
    UNIQUE(race_id, leg_number)
);

CREATE INDEX idx_race_legs_race ON race_legs(race_id);
```

### Data Full Resolution

High-frequency instrument data. This is the hot table during racing and recent analysis.

```sql
CREATE TABLE data_full (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    race_id TEXT NOT NULL REFERENCES races(id) ON DELETE CASCADE,
    timestamp INTEGER NOT NULL,  -- Unix timestamp in milliseconds
    
    -- Position
    lat REAL,
    lon REAL,
    
    -- Speed
    sog REAL,  -- Speed over ground (knots)
    stw REAL,  -- Speed through water (knots)
    
    -- Course/Heading
    cog REAL,  -- Course over ground (degrees true)
    hdg REAL,  -- Heading (degrees true)
    
    -- Wind
    tws REAL,  -- True wind speed (knots)
    twa REAL,  -- True wind angle (degrees, +/- from bow)
    twd REAL,  -- True wind direction (degrees true)
    aws REAL,  -- Apparent wind speed
    awa REAL,  -- Apparent wind angle
    
    -- Derived/Calculated
    vmg REAL,  -- Velocity made good (upwind/downwind)
    target_speed REAL,  -- From polar lookup
    performance_pct REAL,  -- stw / target_speed * 100
    
    -- Current (derived)
    current_set REAL,  -- Direction current is flowing TO
    current_drift REAL,  -- Speed of current (knots)
    
    -- Boat state
    heel REAL,  -- Heel angle (degrees)
    rudder REAL,  -- Rudder angle if available
    depth REAL,  -- Water depth
    
    -- Performance deltas
    twa_delta REAL,  -- Actual TWA vs target TWA
    
    -- Data quality flags
    quality_flags INTEGER DEFAULT 0  -- Bitmask for data issues
);

-- Critical indexes for time-series queries
CREATE INDEX idx_data_full_race_time ON data_full(race_id, timestamp);
CREATE INDEX idx_data_full_timestamp ON data_full(timestamp);

-- Partial index for recent data queries
CREATE INDEX idx_data_full_recent ON data_full(timestamp) 
    WHERE timestamp > (strftime('%s', 'now') - 86400) * 1000;
```

### Data Sampled

Downsampled data for long-term storage. 1-second resolution.

```sql
CREATE TABLE data_sampled (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    race_id TEXT NOT NULL REFERENCES races(id) ON DELETE CASCADE,
    timestamp INTEGER NOT NULL,  -- Unix timestamp (seconds)
    
    -- All the same fields as data_full, but averaged over 1 second
    lat REAL,
    lon REAL,
    sog REAL,
    stw REAL,
    cog REAL,
    hdg REAL,
    tws REAL,
    twa REAL,
    twd REAL,
    aws REAL,
    awa REAL,
    vmg REAL,
    target_speed REAL,
    performance_pct REAL,
    current_set REAL,
    current_drift REAL,
    heel REAL,
    depth REAL,
    twa_delta REAL,
    
    -- Additional stats for the sample period
    stw_min REAL,
    stw_max REAL,
    tws_min REAL,
    tws_max REAL,
    
    UNIQUE(race_id, timestamp)
);

CREATE INDEX idx_data_sampled_race_time ON data_sampled(race_id, timestamp);
```

### Snapshots

User-triggered or automatic snapshots for trim testing and annotation.

```sql
CREATE TABLE snapshots (
    id TEXT PRIMARY KEY,
    race_id TEXT NOT NULL REFERENCES races(id) ON DELETE CASCADE,
    timestamp INTEGER NOT NULL,
    
    -- Snapshot type
    snapshot_type TEXT NOT NULL,  -- 'manual', 'tack', 'gybe', 'sail_change', 'mark_rounding', 'auto'
    
    -- Trigger info
    trigger_source TEXT,  -- 'button', 'automatic', 'voice', 'post_race'
    
    -- Metrics at snapshot time (JSON for flexibility)
    metrics_json TEXT NOT NULL,
    
    -- Context window
    pre_window_seconds INTEGER DEFAULT 30,
    post_window_seconds INTEGER DEFAULT 120,
    
    -- Annotations
    title TEXT,
    notes TEXT,
    tags_json TEXT,  -- Array of tags
    
    -- User ratings
    rating INTEGER,  -- 1-5 scale for "how well did this work"
    
    -- Condition tags
    sea_state TEXT,  -- 'flat', 'choppy', 'moderate', 'rough'
    wind_quality TEXT,  -- 'steady', 'puffy', 'oscillating', 'sheered', 'dying', 'building'
    
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE INDEX idx_snapshots_race ON snapshots(race_id);
CREATE INDEX idx_snapshots_type ON snapshots(snapshot_type);
CREATE INDEX idx_snapshots_time ON snapshots(timestamp);
```

### Configurations

Detailed configuration settings associated with snapshots.

```sql
CREATE TABLE configurations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    snapshot_id TEXT NOT NULL REFERENCES snapshots(id) ON DELETE CASCADE,
    
    -- Categorized settings
    category TEXT NOT NULL,  -- 'headsail', 'mainsail', 'spinnaker', 'rig', 'other'
    setting_name TEXT NOT NULL,
    setting_value TEXT,  -- Could be numeric or descriptive
    setting_unit TEXT,  -- 'inches', 'turns', 'holes', 'marks', etc.
    
    notes TEXT,
    
    UNIQUE(snapshot_id, category, setting_name)
);

CREATE INDEX idx_configurations_snapshot ON configurations(snapshot_id);
CREATE INDEX idx_configurations_category ON configurations(snapshot_id, category);
```

### Polar Samples

Aggregated data for polar enhancement suggestions.

```sql
CREATE TABLE polar_samples (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    boat_id TEXT NOT NULL REFERENCES boats(id) ON DELETE CASCADE,
    
    -- Bucketed conditions
    tws_bucket_low REAL NOT NULL,  -- e.g., 8.0
    tws_bucket_high REAL NOT NULL,  -- e.g., 10.0
    twa_bucket_low REAL NOT NULL,  -- e.g., 40.0
    twa_bucket_high REAL NOT NULL,  -- e.g., 45.0
    
    -- Statistics
    avg_speed REAL NOT NULL,
    std_dev REAL,
    min_speed REAL,
    max_speed REAL,
    sample_count INTEGER NOT NULL,
    
    -- Quality metrics
    avg_heel REAL,
    avg_performance_pct REAL,  -- Avg performance against current polar
    
    -- Temporal tracking
    first_sample_time INTEGER,
    last_sample_time INTEGER,
    updated_at INTEGER NOT NULL,
    
    UNIQUE(boat_id, tws_bucket_low, tws_bucket_high, twa_bucket_low, twa_bucket_high)
);

CREATE INDEX idx_polar_samples_boat ON polar_samples(boat_id);
CREATE INDEX idx_polar_samples_conditions ON polar_samples(boat_id, tws_bucket_low, twa_bucket_low);
```

### Leg Summaries

Pre-computed leg analysis for gap analysis queries.

```sql
CREATE TABLE leg_summaries (
    id TEXT PRIMARY KEY,
    leg_id TEXT NOT NULL REFERENCES race_legs(id) ON DELETE CASCADE,
    
    -- Actual performance
    actual_time_seconds INTEGER,
    actual_distance_nm REAL,
    avg_stw REAL,
    avg_sog REAL,
    avg_tws REAL,
    avg_performance_pct REAL,
    
    -- Gap analysis breakdown (stored as JSON for flexibility)
    gap_analysis_json TEXT,
    /*
    {
        "planned_time": 7200,
        "actual_time": 8100,
        "total_delta": 900,
        "routing_delta": 405,  -- Extra distance
        "conditions_delta": 320,  -- Wind different than expected
        "execution_delta": 175,  -- Below polar performance
        "notes": "Wind was 2kt lighter than forecast"
    }
    */
    
    -- Time distribution by point of sail
    time_upwind_seconds INTEGER,
    time_reaching_seconds INTEGER,
    time_downwind_seconds INTEGER,
    
    -- Maneuver summary
    tack_count INTEGER,
    gybe_count INTEGER,
    total_maneuver_loss_seconds INTEGER,
    
    created_at INTEGER NOT NULL
);

CREATE INDEX idx_leg_summaries_leg ON leg_summaries(leg_id);
```

### Condition Profiles

The "wisdom" storage - learned configurations for specific conditions.

```sql
CREATE TABLE condition_profiles (
    id TEXT PRIMARY KEY,
    boat_id TEXT NOT NULL REFERENCES boats(id) ON DELETE CASCADE,
    
    -- Profile identification
    name TEXT NOT NULL,
    description TEXT,
    
    -- Condition fingerprint (JSON)
    conditions_json TEXT NOT NULL,
    /*
    {
        "tws_range": [8, 12],
        "tws_trend": "building",  -- or "steady", "dying"
        "twd_behavior": "oscillating",
        "twd_oscillation_range": 8,
        "sea_state": "choppy",
        "wind_quality": ["sheered"],
        "wave_direction_relative": "beam"
    }
    */
    
    -- Configuration (JSON)
    configuration_json TEXT NOT NULL,
    /*
    {
        "headsail": {
            "sail": "#2 Genoa",
            "lead_position": "4th hole aft",
            "halyard_tension": "mark 3",
            "sheet_tension": "2 inches from spreader"
        },
        "mainsail": {
            "outhaul": "2 inches from band",
            "cunningham": "off",
            "backstay": "18 turns",
            "traveler": "2 inches above centerline"
        }
    }
    */
    
    -- Performance summary
    performance_summary_json TEXT,
    /*
    {
        "upwind_performance": 103,
        "reaching_performance": 98,
        "downwind_performance": 101,
        "sample_time_minutes": 45,
        "confidence": "high"
    }
    */
    
    -- Source tracking
    source_snapshot_ids TEXT,  -- JSON array of snapshot IDs that contributed
    source_race_ids TEXT,  -- JSON array of race IDs
    
    -- User ratings and notes
    user_rating INTEGER,  -- 1-5
    notes TEXT,
    
    -- Usage tracking
    times_referenced INTEGER DEFAULT 0,
    last_referenced_at INTEGER,
    
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE INDEX idx_condition_profiles_boat ON condition_profiles(boat_id);

-- Full-text search on conditions for similarity matching
CREATE VIRTUAL TABLE condition_profiles_fts USING fts5(
    name, 
    description, 
    conditions_json, 
    content='condition_profiles',
    content_rowid='rowid'
);
```

### Planned Routes

Imported routes from QTVLM for comparison.

```sql
CREATE TABLE planned_routes (
    id TEXT PRIMARY KEY,
    race_id TEXT REFERENCES races(id) ON DELETE SET NULL,
    
    name TEXT NOT NULL,
    source TEXT,  -- 'qtvlm', 'expedition', 'manual', 'gpx'
    imported_at INTEGER NOT NULL,
    
    -- Route data
    waypoints_json TEXT NOT NULL,
    /*
    [
        {"name": "Start", "lat": 32.xxx, "lon": -117.xxx, "type": "start"},
        {"name": "WX", "lat": 32.xxx, "lon": -117.xxx, "type": "mark"},
        {"name": "Finish", "lat": 32.xxx, "lon": -117.xxx, "type": "finish"}
    ]
    */
    
    -- Expected conditions (from routing)
    expected_conditions_json TEXT,
    /*
    {
        "forecast_source": "ECMWF",
        "forecast_time": 1699123456,
        "legs": [
            {"start": "Start", "end": "WX", "expected_tws": 12, "expected_twd": 270}
        ]
    }
    */
    
    total_distance_nm REAL,
    
    notes TEXT
);

CREATE INDEX idx_planned_routes_race ON planned_routes(race_id);
```

## Data Lifecycle Management

### Downsampling Process

Run periodically (e.g., nightly) to move old full-resolution data to sampled:

```sql
-- Insert averaged data into sampled table
INSERT INTO data_sampled (
    race_id, timestamp, lat, lon, sog, stw, cog, hdg,
    tws, twa, twd, aws, awa, vmg, target_speed, performance_pct,
    current_set, current_drift, heel, depth, twa_delta,
    stw_min, stw_max, tws_min, tws_max
)
SELECT
    race_id,
    (timestamp / 1000) as timestamp,  -- Convert ms to seconds
    AVG(lat), AVG(lon),
    AVG(sog), AVG(stw),
    AVG(cog), AVG(hdg),  -- Note: Circular average needed for angles
    AVG(tws), AVG(twa), AVG(twd),
    AVG(aws), AVG(awa),
    AVG(vmg), AVG(target_speed), AVG(performance_pct),
    AVG(current_set), AVG(current_drift),
    AVG(heel), AVG(depth), AVG(twa_delta),
    MIN(stw), MAX(stw), MIN(tws), MAX(tws)
FROM data_full
WHERE race_id = ?
  AND timestamp < ?  -- Cutoff for archival
GROUP BY race_id, (timestamp / 1000);

-- Then delete the full-res data
DELETE FROM data_full WHERE race_id = ? AND timestamp < ?;
```

### Retention Policy

Configurable per boat, suggested defaults:

| Data Type | Retention |
|-----------|-----------|
| Full resolution (data_full) | 30 days |
| Sampled (data_sampled) | Forever |
| Snapshots | Forever |
| Polar samples | Forever |
| Condition profiles | Forever |

## Indexes Summary

The schema includes indexes optimized for:

1. **Time-series queries**: Finding data within time ranges
2. **Race-scoped queries**: All data for a specific race
3. **Condition lookups**: Finding similar conditions in polar_samples
4. **Full-text search**: Finding condition profiles by description

## Migration Strategy

The schema should be versioned. Store version in a simple metadata table:

```sql
CREATE TABLE schema_version (
    version INTEGER PRIMARY KEY,
    applied_at INTEGER NOT NULL,
    description TEXT
);
```

## Notes on SQLite Optimization

For time-series performance:

1. Use `PRAGMA journal_mode=WAL` for concurrent reads during writes
2. Use `PRAGMA synchronous=NORMAL` for better write performance (acceptable for this use case)
3. Consider `PRAGMA cache_size=-64000` (64MB cache) for large dataset queries
4. Run `ANALYZE` periodically for query optimizer statistics
