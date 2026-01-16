-- Initial database schema for Sail Performance Analytics Platform
-- Version: 1
-- Description: Core tables for boats, polars, races, and data storage

-- ============================================================================
-- BOATS
-- ============================================================================

CREATE TABLE IF NOT EXISTS boats (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    class TEXT,
    sail_number TEXT,
    hull_number TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    settings_json TEXT,
    notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_boats_name ON boats(name);

-- ============================================================================
-- POLARS
-- ============================================================================

CREATE TABLE IF NOT EXISTS polars (
    id TEXT PRIMARY KEY,
    boat_id TEXT NOT NULL REFERENCES boats(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    source TEXT,
    is_active INTEGER DEFAULT 0,
    created_at INTEGER NOT NULL,
    notes TEXT,
    raw_file_content TEXT,
    raw_file_format TEXT
);

CREATE INDEX IF NOT EXISTS idx_polars_boat ON polars(boat_id);
CREATE INDEX IF NOT EXISTS idx_polars_active ON polars(boat_id, is_active);

CREATE TABLE IF NOT EXISTS polar_points (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    polar_id TEXT NOT NULL REFERENCES polars(id) ON DELETE CASCADE,
    tws REAL NOT NULL,
    twa REAL NOT NULL,
    target_speed REAL NOT NULL,
    target_vmg REAL,
    target_heel REAL,
    UNIQUE(polar_id, tws, twa)
);

CREATE INDEX IF NOT EXISTS idx_polar_points_lookup ON polar_points(polar_id, tws, twa);

-- ============================================================================
-- RACES
-- ============================================================================

CREATE TABLE IF NOT EXISTS races (
    id TEXT PRIMARY KEY,
    boat_id TEXT NOT NULL REFERENCES boats(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    event TEXT,
    race_date DATE,
    start_time INTEGER,
    end_time INTEGER,
    location TEXT,
    latitude REAL,
    longitude REAL,
    result_place INTEGER,
    result_fleet_size INTEGER,
    data_status TEXT DEFAULT 'recording',
    full_res_until INTEGER,
    notes TEXT,
    tags_json TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_races_boat ON races(boat_id);
CREATE INDEX IF NOT EXISTS idx_races_date ON races(race_date);
CREATE INDEX IF NOT EXISTS idx_races_event ON races(event);

CREATE TABLE IF NOT EXISTS race_legs (
    id TEXT PRIMARY KEY,
    race_id TEXT NOT NULL REFERENCES races(id) ON DELETE CASCADE,
    leg_number INTEGER NOT NULL,
    name TEXT,
    start_mark TEXT,
    end_mark TEXT,
    leg_type TEXT,
    planned_course_json TEXT,
    planned_distance REAL,
    planned_bearing REAL,
    start_time INTEGER,
    end_time INTEGER,
    actual_distance REAL,
    UNIQUE(race_id, leg_number)
);

CREATE INDEX IF NOT EXISTS idx_race_legs_race ON race_legs(race_id);

-- ============================================================================
-- TIME SERIES DATA
-- ============================================================================

-- Full resolution data (recent, typically 30 days)
CREATE TABLE IF NOT EXISTS data_full (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    race_id TEXT NOT NULL REFERENCES races(id) ON DELETE CASCADE,
    timestamp INTEGER NOT NULL,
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
    rudder REAL,
    depth REAL,
    twa_delta REAL,
    quality_flags INTEGER DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_data_full_race_time ON data_full(race_id, timestamp);
CREATE INDEX IF NOT EXISTS idx_data_full_timestamp ON data_full(timestamp);

-- Downsampled data (archive, 1-second resolution)
CREATE TABLE IF NOT EXISTS data_sampled (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    race_id TEXT NOT NULL REFERENCES races(id) ON DELETE CASCADE,
    timestamp INTEGER NOT NULL,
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
    stw_min REAL,
    stw_max REAL,
    tws_min REAL,
    tws_max REAL,
    UNIQUE(race_id, timestamp)
);

CREATE INDEX IF NOT EXISTS idx_data_sampled_race_time ON data_sampled(race_id, timestamp);

-- ============================================================================
-- SNAPSHOTS
-- ============================================================================

CREATE TABLE IF NOT EXISTS snapshots (
    id TEXT PRIMARY KEY,
    race_id TEXT NOT NULL REFERENCES races(id) ON DELETE CASCADE,
    timestamp INTEGER NOT NULL,
    snapshot_type TEXT NOT NULL,
    trigger_source TEXT,
    metrics_json TEXT NOT NULL,
    pre_window_seconds INTEGER DEFAULT 30,
    post_window_seconds INTEGER DEFAULT 120,
    title TEXT,
    notes TEXT,
    tags_json TEXT,
    rating INTEGER,
    sea_state TEXT,
    wind_quality TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_snapshots_race ON snapshots(race_id);
CREATE INDEX IF NOT EXISTS idx_snapshots_type ON snapshots(snapshot_type);
CREATE INDEX IF NOT EXISTS idx_snapshots_time ON snapshots(timestamp);

CREATE TABLE IF NOT EXISTS configurations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    snapshot_id TEXT NOT NULL REFERENCES snapshots(id) ON DELETE CASCADE,
    category TEXT NOT NULL,
    setting_name TEXT NOT NULL,
    setting_value TEXT,
    setting_unit TEXT,
    notes TEXT,
    UNIQUE(snapshot_id, category, setting_name)
);

CREATE INDEX IF NOT EXISTS idx_configurations_snapshot ON configurations(snapshot_id);

-- ============================================================================
-- POLAR SAMPLES (for enhancement)
-- ============================================================================

CREATE TABLE IF NOT EXISTS polar_samples (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    boat_id TEXT NOT NULL REFERENCES boats(id) ON DELETE CASCADE,
    tws_bucket_low REAL NOT NULL,
    tws_bucket_high REAL NOT NULL,
    twa_bucket_low REAL NOT NULL,
    twa_bucket_high REAL NOT NULL,
    avg_speed REAL NOT NULL,
    std_dev REAL,
    min_speed REAL,
    max_speed REAL,
    sample_count INTEGER NOT NULL,
    speed_sum REAL NOT NULL,
    speed_sum_sq REAL NOT NULL,
    avg_heel REAL,
    avg_performance_pct REAL,
    first_sample_time INTEGER,
    last_sample_time INTEGER,
    updated_at INTEGER NOT NULL,
    sail_config TEXT,
    UNIQUE(boat_id, tws_bucket_low, tws_bucket_high, twa_bucket_low, twa_bucket_high, sail_config)
);

CREATE INDEX IF NOT EXISTS idx_polar_samples_boat ON polar_samples(boat_id);
CREATE INDEX IF NOT EXISTS idx_polar_samples_conditions ON polar_samples(boat_id, tws_bucket_low, twa_bucket_low);

-- ============================================================================
-- CONDITION PROFILES
-- ============================================================================

CREATE TABLE IF NOT EXISTS condition_profiles (
    id TEXT PRIMARY KEY,
    boat_id TEXT NOT NULL REFERENCES boats(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    conditions_json TEXT NOT NULL,
    configuration_json TEXT NOT NULL,
    performance_summary_json TEXT,
    source_snapshot_ids TEXT,
    source_race_ids TEXT,
    user_rating INTEGER,
    notes TEXT,
    times_referenced INTEGER DEFAULT 0,
    last_referenced_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_condition_profiles_boat ON condition_profiles(boat_id);

-- ============================================================================
-- PLANNED ROUTES
-- ============================================================================

CREATE TABLE IF NOT EXISTS planned_routes (
    id TEXT PRIMARY KEY,
    race_id TEXT REFERENCES races(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    source TEXT,
    imported_at INTEGER NOT NULL,
    waypoints_json TEXT NOT NULL,
    expected_conditions_json TEXT,
    total_distance_nm REAL,
    notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_planned_routes_race ON planned_routes(race_id);

-- ============================================================================
-- W/L COURSES
-- ============================================================================

CREATE TABLE IF NOT EXISTS wl_courses (
    id TEXT PRIMARY KEY,
    boat_id TEXT NOT NULL REFERENCES boats(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    course_json TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    last_used_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_wl_courses_boat ON wl_courses(boat_id);

CREATE TABLE IF NOT EXISTS race_courses (
    id TEXT PRIMARY KEY,
    race_id TEXT NOT NULL REFERENCES races(id) ON DELETE CASCADE,
    course_id TEXT REFERENCES wl_courses(id) ON DELETE SET NULL,
    actual_course_json TEXT NOT NULL,
    pre_race_estimates_json TEXT
);

CREATE INDEX IF NOT EXISTS idx_race_courses_race ON race_courses(race_id);

-- ============================================================================
-- CURRENT OBSERVATIONS
-- ============================================================================

CREATE TABLE IF NOT EXISTS current_observations (
    id TEXT PRIMARY KEY,
    race_id TEXT NOT NULL REFERENCES races(id) ON DELETE CASCADE,
    timestamp INTEGER NOT NULL,
    lat REAL,
    lon REAL,
    current_set REAL NOT NULL,
    current_drift REAL NOT NULL,
    source TEXT,
    notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_current_observations_race ON current_observations(race_id);
CREATE INDEX IF NOT EXISTS idx_current_observations_time ON current_observations(race_id, timestamp);

-- ============================================================================
-- LEG SUMMARIES (pre-computed analysis)
-- ============================================================================

CREATE TABLE IF NOT EXISTS leg_summaries (
    id TEXT PRIMARY KEY,
    leg_id TEXT NOT NULL REFERENCES race_legs(id) ON DELETE CASCADE,
    actual_time_seconds INTEGER,
    actual_distance_nm REAL,
    avg_stw REAL,
    avg_sog REAL,
    avg_tws REAL,
    avg_performance_pct REAL,
    gap_analysis_json TEXT,
    time_upwind_seconds INTEGER,
    time_reaching_seconds INTEGER,
    time_downwind_seconds INTEGER,
    tack_count INTEGER,
    gybe_count INTEGER,
    total_maneuver_loss_seconds INTEGER,
    created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_leg_summaries_leg ON leg_summaries(leg_id)
