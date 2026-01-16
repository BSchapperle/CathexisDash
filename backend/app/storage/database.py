"""SQLite database connection and setup using aiosqlite."""
import aiosqlite
import logging
from pathlib import Path
from typing import Optional

logger = logging.getLogger(__name__)

# Global database instance
_database: Optional['Database'] = None


class Database:
    """Async SQLite database wrapper."""
    
    def __init__(self, db_path: str):
        self.db_path = db_path
        self.connection: Optional[aiosqlite.Connection] = None
    
    async def connect(self) -> None:
        """Connect to the database and run migrations."""
        # Ensure directory exists
        Path(self.db_path).parent.mkdir(parents=True, exist_ok=True)
        
        self.connection = await aiosqlite.connect(self.db_path)
        
        # Enable foreign keys and WAL mode for better performance
        await self.connection.execute("PRAGMA foreign_keys = ON")
        await self.connection.execute("PRAGMA journal_mode = WAL")
        await self.connection.execute("PRAGMA synchronous = NORMAL")
        await self.connection.execute("PRAGMA cache_size = -64000")  # 64MB
        
        # Run migrations
        await self._run_migrations()
        
        logger.info(f"Connected to database: {self.db_path}")
    
    async def disconnect(self) -> None:
        """Close database connection."""
        if self.connection:
            await self.connection.close()
            self.connection = None
            logger.info("Database connection closed")
    
    async def _run_migrations(self) -> None:
        """Run database migrations."""
        # Create schema_version table if it doesn't exist
        await self.connection.execute("""
            CREATE TABLE IF NOT EXISTS schema_version (
                version INTEGER PRIMARY KEY,
                applied_at INTEGER NOT NULL,
                description TEXT
            )
        """)
        await self.connection.commit()
        
        # Get current version
        async with self.connection.execute(
            "SELECT MAX(version) FROM schema_version"
        ) as cursor:
            row = await cursor.fetchone()
            current_version = row[0] if row[0] else 0
        
        # Apply migrations
        migrations = self._get_migrations()
        for version, description, sql in migrations:
            if version > current_version:
                logger.info(f"Applying migration {version}: {description}")
                await self.connection.executescript(sql)
                await self.connection.execute(
                    "INSERT INTO schema_version (version, applied_at, description) VALUES (?, strftime('%s', 'now'), ?)",
                    (version, description)
                )
                await self.connection.commit()
                logger.info(f"Migration {version} applied successfully")
    
    def _get_migrations(self) -> list:
        """Return list of migrations as (version, description, sql) tuples."""
        return [
            (1, "Initial schema", MIGRATION_001_INITIAL),
        ]
    
    async def execute(self, sql: str, params: tuple = ()):
        """Execute a single SQL statement."""
        return await self.connection.execute(sql, params)
    
    async def executemany(self, sql: str, params_list: list):
        """Execute SQL statement with multiple parameter sets."""
        return await self.connection.executemany(sql, params_list)
    
    async def commit(self):
        """Commit the current transaction."""
        await self.connection.commit()
    
    async def fetchone(self, sql: str, params: tuple = ()):
        """Execute and fetch one result."""
        async with self.connection.execute(sql, params) as cursor:
            return await cursor.fetchone()
    
    async def fetchall(self, sql: str, params: tuple = ()):
        """Execute and fetch all results."""
        async with self.connection.execute(sql, params) as cursor:
            return await cursor.fetchall()


async def init_database(db_path: str) -> Database:
    """Initialize and return the database instance."""
    global _database
    _database = Database(db_path)
    await _database.connect()
    return _database


def get_database() -> Optional[Database]:
    """Get the current database instance."""
    return _database


async def close_database() -> None:
    """Close the database connection."""
    global _database
    if _database:
        await _database.disconnect()
        _database = None


# Migration SQL

MIGRATION_001_INITIAL = """
-- Boats table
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

-- Polars table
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

-- Polar points table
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

-- Races table
CREATE TABLE IF NOT EXISTS races (
    id TEXT PRIMARY KEY,
    boat_id TEXT REFERENCES boats(id) ON DELETE SET NULL,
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

-- Race legs table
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

-- Full resolution data table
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
    depth REAL,
    twa_delta REAL,
    quality_flags INTEGER DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_data_full_race_time ON data_full(race_id, timestamp);
CREATE INDEX IF NOT EXISTS idx_data_full_timestamp ON data_full(timestamp);

-- Sampled data table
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

-- Snapshots table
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

-- Configurations table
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

-- Polar samples table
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
    avg_heel REAL,
    avg_performance_pct REAL,
    first_sample_time INTEGER,
    last_sample_time INTEGER,
    updated_at INTEGER NOT NULL,
    UNIQUE(boat_id, tws_bucket_low, tws_bucket_high, twa_bucket_low, twa_bucket_high)
);

CREATE INDEX IF NOT EXISTS idx_polar_samples_boat ON polar_samples(boat_id);

-- Leg summaries table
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

CREATE INDEX IF NOT EXISTS idx_leg_summaries_leg ON leg_summaries(leg_id);

-- Condition profiles table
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

-- Planned routes table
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

-- Insert default boat
INSERT OR IGNORE INTO boats (id, name, class, sail_number, created_at, updated_at)
VALUES ('default', 'Cathexis', 'J/111', 'USA 111', strftime('%s', 'now'), strftime('%s', 'now'));
"""
