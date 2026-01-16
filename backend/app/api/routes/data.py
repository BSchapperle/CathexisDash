"""REST API routes for data."""
from fastapi import APIRouter, Request
from app.services.state import StateManager
from app.models import CurrentDataResponse, StatusResponse
from app.nmea.connection import NmeaConnection
from app.storage.recording import get_recording_service
import time

router = APIRouter()


@router.get("/status", response_model=StatusResponse)
async def get_status(request: Request):
    """Get system status."""
    state = request.app.state.state_manager
    nmea_conn = request.app.state.nmea_connection
    recording_service = get_recording_service()
    
    # Get recording status
    is_recording = False
    recording_race_id = None
    recording_race_name = None
    
    if recording_service:
        is_recording = recording_service.is_recording
        recording_race_id = recording_service.race_id
        if is_recording and recording_race_id:
            race = await recording_service.get_race(recording_race_id)
            if race:
                recording_race_name = race.get("name")
    
    return StatusResponse(
        nmea_connected=nmea_conn.connected,
        nmea_mode=nmea_conn.mode,
        recording=is_recording,
        recording_race_id=recording_race_id,
        recording_race_name=recording_race_name,
        last_update=state.last_update
    )


@router.get("/current", response_model=CurrentDataResponse)
async def get_current(request: Request):
    """Get current data point."""
    state = request.app.state.state_manager
    current = await state.get_current()
    if current is None:
        # Return empty data point
        from app.models import DataPoint
        current = DataPoint(timestamp=time.time())
    
    return CurrentDataResponse(data=current)
