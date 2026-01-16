//! Database query implementations

use super::models::*;
use crate::error::AppError;
use sqlx::{Pool, Sqlite};
use uuid::Uuid;

/// Boat queries
pub struct BoatQueries;

impl BoatQueries {
    /// List all boats
    pub async fn list(pool: &Pool<Sqlite>) -> Result<Vec<Boat>, AppError> {
        let boats = sqlx::query_as::<_, Boat>("SELECT * FROM boats ORDER BY name")
            .fetch_all(pool)
            .await?;
        Ok(boats)
    }
    
    /// Get a boat by ID
    pub async fn get(pool: &Pool<Sqlite>, id: &str) -> Result<Option<Boat>, AppError> {
        let boat = sqlx::query_as::<_, Boat>("SELECT * FROM boats WHERE id = ?")
            .bind(id)
            .fetch_optional(pool)
            .await?;
        Ok(boat)
    }
    
    /// Create a new boat
    pub async fn create(pool: &Pool<Sqlite>, input: CreateBoat) -> Result<Boat, AppError> {
        let id = Uuid::new_v4().to_string();
        let now = chrono::Utc::now().timestamp();
        
        sqlx::query(
            "INSERT INTO boats (id, name, class, sail_number, hull_number, created_at, updated_at, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
        )
        .bind(&id)
        .bind(&input.name)
        .bind(&input.class)
        .bind(&input.sail_number)
        .bind(&input.hull_number)
        .bind(now)
        .bind(now)
        .bind(&input.notes)
        .execute(pool)
        .await?;
        
        Self::get(pool, &id).await?.ok_or(AppError::Internal("Failed to create boat".to_string()))
    }
    
    /// Update a boat
    pub async fn update(pool: &Pool<Sqlite>, id: &str, input: UpdateBoat) -> Result<Boat, AppError> {
        let existing = Self::get(pool, id).await?
            .ok_or_else(|| AppError::NotFound(format!("Boat {} not found", id)))?;
        
        let now = chrono::Utc::now().timestamp();
        
        sqlx::query(
            "UPDATE boats SET 
                name = COALESCE(?, name),
                class = COALESCE(?, class),
                sail_number = COALESCE(?, sail_number),
                hull_number = COALESCE(?, hull_number),
                notes = COALESCE(?, notes),
                updated_at = ?
             WHERE id = ?"
        )
        .bind(&input.name.unwrap_or(existing.name))
        .bind(&input.class)
        .bind(&input.sail_number)
        .bind(&input.hull_number)
        .bind(&input.notes)
        .bind(now)
        .bind(id)
        .execute(pool)
        .await?;
        
        Self::get(pool, id).await?.ok_or(AppError::Internal("Failed to update boat".to_string()))
    }
    
    /// Delete a boat
    pub async fn delete(pool: &Pool<Sqlite>, id: &str) -> Result<(), AppError> {
        sqlx::query("DELETE FROM boats WHERE id = ?")
            .bind(id)
            .execute(pool)
            .await?;
        Ok(())
    }
}

/// Race queries
pub struct RaceQueries;

impl RaceQueries {
    /// List races for a boat
    pub async fn list_for_boat(
        pool: &Pool<Sqlite>,
        boat_id: &str,
        limit: i32,
        offset: i32,
    ) -> Result<Vec<Race>, AppError> {
        let races = sqlx::query_as::<_, Race>(
            "SELECT * FROM races WHERE boat_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?"
        )
        .bind(boat_id)
        .bind(limit)
        .bind(offset)
        .fetch_all(pool)
        .await?;
        Ok(races)
    }
    
    /// Get a race by ID
    pub async fn get(pool: &Pool<Sqlite>, id: &str) -> Result<Option<Race>, AppError> {
        let race = sqlx::query_as::<_, Race>("SELECT * FROM races WHERE id = ?")
            .bind(id)
            .fetch_optional(pool)
            .await?;
        Ok(race)
    }
    
    /// Create a new race (start recording)
    pub async fn create(
        pool: &Pool<Sqlite>,
        boat_id: &str,
        input: CreateRace,
    ) -> Result<Race, AppError> {
        let id = Uuid::new_v4().to_string();
        let now = chrono::Utc::now().timestamp();
        
        sqlx::query(
            "INSERT INTO races (id, boat_id, name, event, location, data_status, start_time, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, 'recording', ?, ?, ?)"
        )
        .bind(&id)
        .bind(boat_id)
        .bind(&input.name)
        .bind(&input.event)
        .bind(&input.location)
        .bind(now * 1000) // milliseconds
        .bind(now)
        .bind(now)
        .execute(pool)
        .await?;
        
        Self::get(pool, &id).await?.ok_or(AppError::Internal("Failed to create race".to_string()))
    }
    
    /// End a race (stop recording)
    pub async fn end(pool: &Pool<Sqlite>, id: &str) -> Result<Race, AppError> {
        let now = chrono::Utc::now().timestamp();
        
        sqlx::query(
            "UPDATE races SET data_status = 'complete', end_time = ?, updated_at = ? WHERE id = ?"
        )
        .bind(now * 1000)
        .bind(now)
        .bind(id)
        .execute(pool)
        .await?;
        
        Self::get(pool, id).await?.ok_or(AppError::Internal("Failed to end race".to_string()))
    }
}

/// Data queries (time-series instrument data)
pub struct DataQueries;

impl DataQueries {
    /// Insert a batch of data points
    pub async fn insert_batch(
        pool: &Pool<Sqlite>,
        race_id: &str,
        points: &[crate::state::DataPoint],
    ) -> Result<(), AppError> {
        let mut tx = pool.begin().await?;
        
        for point in points {
            sqlx::query(
                "INSERT INTO data_full (
                    race_id, timestamp, lat, lon, sog, stw, cog, hdg,
                    tws, twa, twd, aws, awa, vmg, target_speed, performance_pct,
                    current_set, current_drift, heel, depth, twa_delta, quality_flags
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
            )
            .bind(race_id)
            .bind(point.timestamp)
            .bind(point.lat)
            .bind(point.lon)
            .bind(point.sog)
            .bind(point.stw)
            .bind(point.cog)
            .bind(point.hdg)
            .bind(point.tws)
            .bind(point.twa)
            .bind(point.twd)
            .bind(point.aws)
            .bind(point.awa)
            .bind(point.vmg)
            .bind(point.target_speed)
            .bind(point.performance_pct)
            .bind(point.current_set)
            .bind(point.current_drift)
            .bind(point.heel)
            .bind(point.depth)
            .bind(point.twa_delta)
            .bind(point.quality_flags as i32)
            .execute(&mut *tx)
            .await?;
        }
        
        tx.commit().await?;
        Ok(())
    }
    
    /// Get data for a time range
    pub async fn get_range(
        pool: &Pool<Sqlite>,
        race_id: &str,
        from_ts: i64,
        to_ts: i64,
    ) -> Result<Vec<DataFull>, AppError> {
        let data = sqlx::query_as::<_, DataFull>(
            "SELECT * FROM data_full 
             WHERE race_id = ? AND timestamp >= ? AND timestamp <= ?
             ORDER BY timestamp"
        )
        .bind(race_id)
        .bind(from_ts)
        .bind(to_ts)
        .fetch_all(pool)
        .await?;
        Ok(data)
    }
    
    /// Get downsampled data (1-second resolution)
    pub async fn get_sampled_range(
        pool: &Pool<Sqlite>,
        race_id: &str,
        from_ts: i64,
        to_ts: i64,
    ) -> Result<Vec<DataFull>, AppError> {
        // First try sampled table, fall back to full if not available
        let data = sqlx::query_as::<_, DataFull>(
            "SELECT * FROM data_sampled 
             WHERE race_id = ? AND timestamp >= ? AND timestamp <= ?
             ORDER BY timestamp"
        )
        .bind(race_id)
        .bind(from_ts / 1000) // Sampled uses seconds
        .bind(to_ts / 1000)
        .fetch_all(pool)
        .await?;
        
        if data.is_empty() {
            // Fall back to full resolution with subsampling
            Self::get_range(pool, race_id, from_ts, to_ts).await
        } else {
            Ok(data)
        }
    }
}

/// Snapshot queries
pub struct SnapshotQueries;

impl SnapshotQueries {
    /// List snapshots for a race
    pub async fn list_for_race(pool: &Pool<Sqlite>, race_id: &str) -> Result<Vec<Snapshot>, AppError> {
        let snapshots = sqlx::query_as::<_, Snapshot>(
            "SELECT * FROM snapshots WHERE race_id = ? ORDER BY timestamp"
        )
        .bind(race_id)
        .fetch_all(pool)
        .await?;
        Ok(snapshots)
    }
    
    /// Create a snapshot
    pub async fn create(
        pool: &Pool<Sqlite>,
        race_id: &str,
        input: CreateSnapshot,
        metrics: serde_json::Value,
    ) -> Result<Snapshot, AppError> {
        let id = Uuid::new_v4().to_string();
        let now = chrono::Utc::now().timestamp();
        let now_ms = now * 1000;
        
        let tags_json = input.tags.map(|t| serde_json::to_string(&t).unwrap_or_default());
        
        sqlx::query(
            "INSERT INTO snapshots (
                id, race_id, timestamp, snapshot_type, trigger_source,
                metrics_json, pre_window_seconds, post_window_seconds,
                title, notes, tags_json, sea_state, wind_quality,
                created_at, updated_at
            ) VALUES (?, ?, ?, ?, 'manual', ?, 30, 120, ?, ?, ?, ?, ?, ?, ?)"
        )
        .bind(&id)
        .bind(race_id)
        .bind(now_ms)
        .bind(&input.snapshot_type)
        .bind(serde_json::to_string(&metrics).unwrap_or_default())
        .bind(&input.title)
        .bind(&input.notes)
        .bind(&tags_json)
        .bind(&input.sea_state)
        .bind(&input.wind_quality)
        .bind(now)
        .bind(now)
        .execute(pool)
        .await?;
        
        // Insert configuration if provided
        if let Some(config) = input.configuration {
            Self::insert_configuration(pool, &id, config).await?;
        }
        
        Self::get(pool, &id).await?.ok_or(AppError::Internal("Failed to create snapshot".to_string()))
    }
    
    /// Get a snapshot by ID
    pub async fn get(pool: &Pool<Sqlite>, id: &str) -> Result<Option<Snapshot>, AppError> {
        let snapshot = sqlx::query_as::<_, Snapshot>("SELECT * FROM snapshots WHERE id = ?")
            .bind(id)
            .fetch_optional(pool)
            .await?;
        Ok(snapshot)
    }
    
    /// Insert configuration for a snapshot
    async fn insert_configuration(
        pool: &Pool<Sqlite>,
        snapshot_id: &str,
        config: serde_json::Value,
    ) -> Result<(), AppError> {
        if let serde_json::Value::Object(categories) = config {
            for (category, settings) in categories {
                if let serde_json::Value::Object(items) = settings {
                    for (name, value) in items {
                        let value_str = match value {
                            serde_json::Value::String(s) => s,
                            _ => value.to_string(),
                        };
                        
                        sqlx::query(
                            "INSERT INTO configurations (snapshot_id, category, setting_name, setting_value)
                             VALUES (?, ?, ?, ?)"
                        )
                        .bind(snapshot_id)
                        .bind(&category)
                        .bind(&name)
                        .bind(&value_str)
                        .execute(pool)
                        .await?;
                    }
                }
            }
        }
        Ok(())
    }
}

/// Polar queries
pub struct PolarQueries;

impl PolarQueries {
    /// Get active polar for a boat
    pub async fn get_active(pool: &Pool<Sqlite>, boat_id: &str) -> Result<Option<Polar>, AppError> {
        let polar = sqlx::query_as::<_, Polar>(
            "SELECT * FROM polars WHERE boat_id = ? AND is_active = 1"
        )
        .bind(boat_id)
        .fetch_optional(pool)
        .await?;
        Ok(polar)
    }
    
    /// Get polar points for a polar
    pub async fn get_points(pool: &Pool<Sqlite>, polar_id: &str) -> Result<Vec<PolarPoint>, AppError> {
        let points = sqlx::query_as::<_, PolarPoint>(
            "SELECT * FROM polar_points WHERE polar_id = ? ORDER BY tws, twa"
        )
        .bind(polar_id)
        .fetch_all(pool)
        .await?;
        Ok(points)
    }
    
    /// Import a polar from CSV data
    pub async fn import_csv(
        pool: &Pool<Sqlite>,
        boat_id: &str,
        name: &str,
        tws_columns: &[f64],
        data: &[(f64, Vec<f64>)], // (TWA, [speeds for each TWS])
    ) -> Result<Polar, AppError> {
        let id = Uuid::new_v4().to_string();
        let now = chrono::Utc::now().timestamp();
        
        // Deactivate existing polars
        sqlx::query("UPDATE polars SET is_active = 0 WHERE boat_id = ?")
            .bind(boat_id)
            .execute(pool)
            .await?;
        
        // Create polar
        sqlx::query(
            "INSERT INTO polars (id, boat_id, name, source, is_active, created_at)
             VALUES (?, ?, ?, 'csv', 1, ?)"
        )
        .bind(&id)
        .bind(boat_id)
        .bind(name)
        .bind(now)
        .execute(pool)
        .await?;
        
        // Insert points
        for (twa, speeds) in data {
            for (i, speed) in speeds.iter().enumerate() {
                if i < tws_columns.len() {
                    sqlx::query(
                        "INSERT INTO polar_points (polar_id, tws, twa, target_speed)
                         VALUES (?, ?, ?, ?)"
                    )
                    .bind(&id)
                    .bind(tws_columns[i])
                    .bind(twa)
                    .bind(speed)
                    .execute(pool)
                    .await?;
                }
            }
        }
        
        Self::get(pool, &id).await?.ok_or(AppError::Internal("Failed to import polar".to_string()))
    }
    
    /// Get a polar by ID
    pub async fn get(pool: &Pool<Sqlite>, id: &str) -> Result<Option<Polar>, AppError> {
        let polar = sqlx::query_as::<_, Polar>("SELECT * FROM polars WHERE id = ?")
            .bind(id)
            .fetch_optional(pool)
            .await?;
        Ok(polar)
    }
}

/// Course queries
pub struct CourseQueries;

impl CourseQueries {
    /// List courses for a boat
    pub async fn list_for_boat(pool: &Pool<Sqlite>, boat_id: &str) -> Result<Vec<Course>, AppError> {
        let courses = sqlx::query_as::<_, Course>(
            "SELECT * FROM courses WHERE boat_id = ? ORDER BY updated_at DESC"
        )
        .bind(boat_id)
        .fetch_all(pool)
        .await?;
        Ok(courses)
    }
    
    /// Create a course
    pub async fn create(
        pool: &Pool<Sqlite>,
        boat_id: &str,
        input: CreateCourse,
    ) -> Result<Course, AppError> {
        let id = Uuid::new_v4().to_string();
        let now = chrono::Utc::now().timestamp();
        
        let marks_json = serde_json::to_string(&input.marks)?;
        let leg_sequence_json = input.leg_sequence.map(|s| serde_json::to_string(&s).unwrap_or_default());
        let current_estimate_json = input.current_estimate.map(|c| serde_json::to_string(&c).unwrap_or_default());
        
        sqlx::query(
            "INSERT INTO courses (id, boat_id, name, course_type, marks_json, leg_sequence_json, current_estimate_json, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
        )
        .bind(&id)
        .bind(boat_id)
        .bind(&input.name)
        .bind(&input.course_type)
        .bind(&marks_json)
        .bind(&leg_sequence_json)
        .bind(&current_estimate_json)
        .bind(now)
        .bind(now)
        .execute(pool)
        .await?;
        
        Self::get(pool, &id).await?.ok_or(AppError::Internal("Failed to create course".to_string()))
    }
    
    /// Get a course by ID
    pub async fn get(pool: &Pool<Sqlite>, id: &str) -> Result<Option<Course>, AppError> {
        let course = sqlx::query_as::<_, Course>("SELECT * FROM courses WHERE id = ?")
            .bind(id)
            .fetch_optional(pool)
            .await?;
        Ok(course)
    }
}
