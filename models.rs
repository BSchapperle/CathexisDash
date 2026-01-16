//! Database model types

use serde::{Deserialize, Serialize};
use sqlx::FromRow;

/// Boat profile
#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Boat {
    pub id: String,
    pub name: String,
    pub class: Option<String>,
    pub sail_number: Option<String>,
    pub hull_number: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
    pub settings_json: Option<String>,
    pub notes: Option<String>,
}

/// Polar definition
#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Polar {
    pub id: String,
    pub boat_id: String,
    pub name: String,
    pub source: Option<String>,
    pub is_active: i32,
    pub created_at: i64,
    pub notes: Option<String>,
    pub raw_file_content: Option<String>,
    pub raw_file_format: Option<String>,
}

/// Polar data point
#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct PolarPoint {
    pub id: i64,
    pub polar_id: String,
    pub tws: f64,
    pub twa: f64,
    pub target_speed: f64,
    pub target_vmg: Option<f64>,
    pub target_heel: Option<f64>,
}

/// Race session
#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Race {
    pub id: String,
    pub boat_id: String,
    pub name: String,
    pub event: Option<String>,
    pub race_date: Option<String>,
    pub start_time: Option<i64>,
    pub end_time: Option<i64>,
    pub location: Option<String>,
    pub latitude: Option<f64>,
    pub longitude: Option<f64>,
    pub result_place: Option<i32>,
    pub result_fleet_size: Option<i32>,
    pub data_status: String,
    pub full_res_until: Option<i64>,
    pub notes: Option<String>,
    pub tags_json: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

/// Race leg
#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct RaceLeg {
    pub id: String,
    pub race_id: String,
    pub leg_number: i32,
    pub name: Option<String>,
    pub start_mark: Option<String>,
    pub end_mark: Option<String>,
    pub leg_type: Option<String>,
    pub planned_course_json: Option<String>,
    pub planned_distance: Option<f64>,
    pub planned_bearing: Option<f64>,
    pub start_time: Option<i64>,
    pub end_time: Option<i64>,
    pub actual_distance: Option<f64>,
}

/// Full resolution data point
#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct DataFull {
    pub id: i64,
    pub race_id: String,
    pub timestamp: i64,
    pub lat: Option<f64>,
    pub lon: Option<f64>,
    pub sog: Option<f64>,
    pub stw: Option<f64>,
    pub cog: Option<f64>,
    pub hdg: Option<f64>,
    pub tws: Option<f64>,
    pub twa: Option<f64>,
    pub twd: Option<f64>,
    pub aws: Option<f64>,
    pub awa: Option<f64>,
    pub vmg: Option<f64>,
    pub target_speed: Option<f64>,
    pub performance_pct: Option<f64>,
    pub current_set: Option<f64>,
    pub current_drift: Option<f64>,
    pub heel: Option<f64>,
    pub rudder: Option<f64>,
    pub depth: Option<f64>,
    pub twa_delta: Option<f64>,
    pub quality_flags: i32,
}

/// Snapshot
#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Snapshot {
    pub id: String,
    pub race_id: String,
    pub timestamp: i64,
    pub snapshot_type: String,
    pub trigger_source: Option<String>,
    pub metrics_json: String,
    pub pre_window_seconds: i32,
    pub post_window_seconds: i32,
    pub title: Option<String>,
    pub notes: Option<String>,
    pub tags_json: Option<String>,
    pub rating: Option<i32>,
    pub sea_state: Option<String>,
    pub wind_quality: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

/// Configuration setting for a snapshot
#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Configuration {
    pub id: i64,
    pub snapshot_id: String,
    pub category: String,
    pub setting_name: String,
    pub setting_value: Option<String>,
    pub setting_unit: Option<String>,
    pub notes: Option<String>,
}

/// Polar sample for enhancement
#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct PolarSample {
    pub id: i64,
    pub boat_id: String,
    pub tws_bucket_low: f64,
    pub tws_bucket_high: f64,
    pub twa_bucket_low: f64,
    pub twa_bucket_high: f64,
    pub avg_speed: f64,
    pub std_dev: Option<f64>,
    pub min_speed: Option<f64>,
    pub max_speed: Option<f64>,
    pub sample_count: i32,
    pub avg_heel: Option<f64>,
    pub avg_performance_pct: Option<f64>,
    pub first_sample_time: Option<i64>,
    pub last_sample_time: Option<i64>,
    pub updated_at: i64,
}

/// Condition profile
#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct ConditionProfile {
    pub id: String,
    pub boat_id: String,
    pub name: String,
    pub description: Option<String>,
    pub conditions_json: String,
    pub configuration_json: String,
    pub performance_summary_json: Option<String>,
    pub source_snapshot_ids: Option<String>,
    pub source_race_ids: Option<String>,
    pub user_rating: Option<i32>,
    pub notes: Option<String>,
    pub times_referenced: i32,
    pub last_referenced_at: Option<i64>,
    pub created_at: i64,
    pub updated_at: i64,
}

/// Course definition
#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Course {
    pub id: String,
    pub boat_id: String,
    pub name: String,
    pub course_type: String,
    pub marks_json: String,
    pub leg_sequence_json: Option<String>,
    pub current_estimate_json: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

/// Current measurement
#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct CurrentMeasurement {
    pub id: i64,
    pub race_id: String,
    pub timestamp: i64,
    pub lat: f64,
    pub lon: f64,
    pub current_set: f64,
    pub current_drift: f64,
    pub tws: Option<f64>,
    pub sog: Option<f64>,
    pub stw: Option<f64>,
    pub confidence: Option<f64>,
    pub zone_id: Option<String>,
}

// ============================================================================
// Input types for creating/updating records
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateBoat {
    pub name: String,
    pub class: Option<String>,
    pub sail_number: Option<String>,
    pub hull_number: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateBoat {
    pub name: Option<String>,
    pub class: Option<String>,
    pub sail_number: Option<String>,
    pub hull_number: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateRace {
    pub name: String,
    pub event: Option<String>,
    pub location: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateSnapshot {
    pub snapshot_type: String,
    pub title: Option<String>,
    pub notes: Option<String>,
    pub tags: Option<Vec<String>>,
    pub sea_state: Option<String>,
    pub wind_quality: Option<String>,
    pub configuration: Option<serde_json::Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateCourse {
    pub name: String,
    pub course_type: String,
    pub marks: Vec<Mark>,
    pub leg_sequence: Option<Vec<String>>,
    pub current_estimate: Option<CurrentEstimate>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Mark {
    pub id: String,
    pub name: String,
    pub lat: f64,
    pub lon: f64,
    pub mark_type: String,  // "start", "windward", "leeward", "finish", "gate"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CurrentEstimate {
    pub set: f64,
    pub drift: f64,
    pub source: String,
    pub confidence: String,
}
