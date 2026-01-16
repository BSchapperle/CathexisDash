//! Sail Performance Analytics Platform
//! 
//! A comprehensive sailing analytics application for real-time performance
//! monitoring, post-race analysis, and long-term boat optimization.

use anyhow::Result;
use std::sync::Arc;
use tokio::sync::RwLock;
use tracing::{info, Level};
use tracing_subscriber::FmtSubscriber;

mod api;
mod calculation;
mod nmea;
mod storage;
mod ws;
mod analysis;

pub mod config;
pub mod error;
pub mod state;

use config::Config;
use state::AppState;

#[tokio::main]
async fn main() -> Result<()> {
    // Initialize logging
    let subscriber = FmtSubscriber::builder()
        .with_max_level(Level::INFO)
        .with_target(false)
        .finish();
    tracing::subscriber::set_global_default(subscriber)?;

    info!("Starting Sail Performance Analytics Platform");

    // Load configuration
    let config = Config::load()?;
    info!("Configuration loaded: {:?}", config.server);

    // Initialize database
    let db = storage::Database::new(&config.database.path).await?;
    db.run_migrations().await?;
    info!("Database initialized");

    // Create shared application state
    let state = Arc::new(RwLock::new(AppState::new(db, config.clone())));

    // Start NMEA connection (if configured)
    if config.nmea.auto_connect {
        let state_clone = state.clone();
        tokio::spawn(async move {
            if let Err(e) = nmea::connect_and_stream(state_clone).await {
                tracing::error!("NMEA connection error: {}", e);
            }
        });
    }

    // Start the web server
    let addr = format!("{}:{}", config.server.host, config.server.port);
    info!("Starting server on {}", addr);
    
    let app = api::create_router(state);
    
    let listener = tokio::net::TcpListener::bind(&addr).await?;
    axum::serve(listener, app).await?;

    Ok(())
}
