"""FastAPI application main entry point."""
from contextlib import asynccontextmanager
from fastapi import FastAPI, WebSocket, Depends
from fastapi.middleware.cors import CORSMiddleware
from pathlib import Path
from app.config import settings
from app.nmea.connection import NmeaConnection
from app.services.state import StateManager
from app.services.broadcast import BroadcastManager
from app.api.websocket import websocket_endpoint
from app.api.routes.data import router as data_router
from app.api.routes.boats import router as boats_router, load_default_polar, get_active_interpolator
from app.api.routes.races import router as races_router
from app.api.routes.tactics import router as tactics_router
from app.api.routes.analysis import router as analysis_router
from app.api.routes.import_export import router as import_export_router
from app.storage.database import init_database, close_database
from app.storage.recording import init_recording_service, get_recording_service
from app.calculations import calculate_true_wind, calculate_current
from app.calculations.performance import calculate_vmg, calculate_performance, is_upwind
import logging

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Global state
state_manager: StateManager = None
broadcast_manager: BroadcastManager = None
nmea_connection: NmeaConnection = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan manager."""
    global state_manager, broadcast_manager, nmea_connection
    
    # Startup
    logger.info("Starting Sailing Analytics Platform...")
    
    # Initialize database
    database = await init_database(settings.database_path)
    logger.info(f"Database initialized: {settings.database_path}")
    
    # Initialize recording service
    recording_service = await init_recording_service(database)
    logger.info("Recording service initialized")
    
    state_manager = StateManager()
    broadcast_manager = BroadcastManager()
    
    # Load default polar if available
    polar_path = Path("../test_data/cathexis.pol")
    if polar_path.exists():
        polar_data = load_default_polar(str(polar_path))
        if polar_data:
            logger.info(f"Loaded default polar: {polar_data.name}")
    
    # Create NMEA connection
    async def on_nmea_data(data):
        """Callback for NMEA data - enriches with calculations."""
        # Calculate true wind if we have apparent wind
        if data.awa is not None and data.aws is not None and data.stw is not None and data.hdg is not None:
            twa, tws, twd = calculate_true_wind(data.awa, data.aws, data.stw, data.hdg)
            data.twa = twa
            data.tws = tws
            data.twd = twd
        
        # Calculate current if we have the required data
        if data.sog is not None and data.cog is not None and data.stw is not None and data.hdg is not None:
            current_set, current_drift = calculate_current(data.sog, data.cog, data.stw, data.hdg)
            data.current_set = current_set
            data.current_drift = current_drift
        
        # Calculate VMG
        if data.stw is not None and data.twa is not None:
            data.vmg = calculate_vmg(data.stw, data.twa)
        
        # Get polar interpolator and calculate performance metrics
        interpolator = get_active_interpolator("default")
        if interpolator and data.tws is not None and data.twa is not None:
            # Get target speed from polar
            target_speed = interpolator.get_target_speed(data.tws, data.twa)
            if target_speed:
                data.target_speed = target_speed
                
                # Calculate performance percentage
                if data.stw is not None and target_speed > 0:
                    data.performance_pct = calculate_performance(data.stw, target_speed)
            
            # Get optimal VMG
            upwind = is_upwind(data.twa)
            optimal = interpolator.get_optimal_vmg(data.tws, upwind)
            if optimal:
                data.optimal_twa = optimal[0]
                data.target_vmg = optimal[1]
                
                # Calculate TWA delta
                data.twa_delta = abs(data.twa) - optimal[0]
                
                # Calculate VMG percentage
                if data.vmg is not None and optimal[1] > 0:
                    data.vmg_pct = (abs(data.vmg) / optimal[1]) * 100
        
        # Record data if recording is active
        recording = get_recording_service()
        if recording and recording.is_recording:
            await recording.record_data(data)
        
        await state_manager.update(data)
        await broadcast_manager.broadcast_data(data)
    
    nmea_connection = NmeaConnection(on_nmea_data)
    
    # Connect to NMEA source
    if settings.nmea_auto_connect:
        await nmea_connection.connect()
    
    # Store in app state for dependency injection
    app.state.state_manager = state_manager
    app.state.broadcast_manager = broadcast_manager
    app.state.nmea_connection = nmea_connection
    app.state.database = database
    app.state.recording_service = recording_service
    
    logger.info("Application started")
    
    yield
    
    # Shutdown
    logger.info("Shutting down...")
    
    # Stop recording if active
    recording = get_recording_service()
    if recording and recording.is_recording:
        await recording.stop_recording()
    
    if nmea_connection:
        await nmea_connection.disconnect()
    
    # Close database
    await close_database()
    
    logger.info("Application stopped")


# Create FastAPI app
app = FastAPI(
    title="Sailing Analytics Platform",
    description="Real-time sailing performance analytics",
    version="0.1.0",
    lifespan=lifespan
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, specify actual origins
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Dependency injection helpers
async def get_state_manager() -> StateManager:
    """Get state manager from app state."""
    return app.state.state_manager


async def get_broadcast_manager() -> BroadcastManager:
    """Get broadcast manager from app state."""
    return app.state.broadcast_manager


async def get_nmea_connection() -> NmeaConnection:
    """Get NMEA connection from app state."""
    return app.state.nmea_connection


# WebSocket endpoint
@app.websocket("/api/ws/live")
async def websocket_live(
    websocket: WebSocket,
    broadcast: BroadcastManager = Depends(get_broadcast_manager)
):
    """WebSocket endpoint for live data streaming."""
    await websocket_endpoint(websocket, broadcast)


# REST API routes
app.include_router(data_router, prefix="/api", tags=["data"])
app.include_router(boats_router, prefix="/api", tags=["boats"])
app.include_router(races_router, prefix="/api", tags=["races"])
app.include_router(tactics_router, prefix="/api", tags=["tactics"])
app.include_router(analysis_router, prefix="/api", tags=["analysis"])
app.include_router(import_export_router, prefix="/api", tags=["import_export"])


@app.get("/")
async def root():
    """Root endpoint."""
    return {
        "name": "Sailing Analytics Platform",
        "version": "0.1.0",
        "status": "running"
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "app.main:app",
        host=settings.server_host,
        port=settings.server_port,
        reload=True
    )
