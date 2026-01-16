//! Error types for the application

use axum::{
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde_json::json;
use thiserror::Error;

/// Application error types
#[derive(Error, Debug)]
pub enum AppError {
    #[error("Database error: {0}")]
    Database(#[from] sqlx::Error),
    
    #[error("Configuration error: {0}")]
    Config(#[from] config::ConfigError),
    
    #[error("NMEA connection error: {0}")]
    NmeaConnection(String),
    
    #[error("NMEA parse error: {0}")]
    NmeaParse(String),
    
    #[error("Not found: {0}")]
    NotFound(String),
    
    #[error("Invalid request: {0}")]
    BadRequest(String),
    
    #[error("Conflict: {0}")]
    Conflict(String),
    
    #[error("Recording in progress")]
    RecordingInProgress,
    
    #[error("No active recording")]
    NoActiveRecording,
    
    #[error("Internal error: {0}")]
    Internal(String),
}

/// Convert AppError to HTTP response
impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let (status, code, message) = match &self {
            AppError::Database(e) => (
                StatusCode::INTERNAL_SERVER_ERROR,
                "database_error",
                e.to_string(),
            ),
            AppError::Config(e) => (
                StatusCode::INTERNAL_SERVER_ERROR,
                "config_error",
                e.to_string(),
            ),
            AppError::NmeaConnection(msg) => (
                StatusCode::SERVICE_UNAVAILABLE,
                "nmea_connection_failed",
                msg.clone(),
            ),
            AppError::NmeaParse(msg) => (
                StatusCode::BAD_REQUEST,
                "nmea_parse_error",
                msg.clone(),
            ),
            AppError::NotFound(msg) => (
                StatusCode::NOT_FOUND,
                "not_found",
                msg.clone(),
            ),
            AppError::BadRequest(msg) => (
                StatusCode::BAD_REQUEST,
                "invalid_request",
                msg.clone(),
            ),
            AppError::Conflict(msg) => (
                StatusCode::CONFLICT,
                "conflict",
                msg.clone(),
            ),
            AppError::RecordingInProgress => (
                StatusCode::CONFLICT,
                "recording_in_progress",
                "Cannot perform action while recording is in progress".to_string(),
            ),
            AppError::NoActiveRecording => (
                StatusCode::BAD_REQUEST,
                "no_active_recording",
                "No race is currently being recorded".to_string(),
            ),
            AppError::Internal(msg) => (
                StatusCode::INTERNAL_SERVER_ERROR,
                "internal_error",
                msg.clone(),
            ),
        };

        let body = Json(json!({
            "success": false,
            "error": {
                "code": code,
                "message": message
            }
        }));

        (status, body).into_response()
    }
}

/// Result type for API handlers
pub type ApiResult<T> = Result<T, AppError>;
