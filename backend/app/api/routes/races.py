"""API routes for race management."""
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import Optional, List
from ...storage.recording import get_recording_service, RecordingService

router = APIRouter()


class RaceCreate(BaseModel):
    """Request body for creating a race."""
    name: str
    boat_id: str = "default"
    event: Optional[str] = None
    location: Optional[str] = None
    notes: Optional[str] = None


class RaceResponse(BaseModel):
    """Race response model."""
    id: str
    boat_id: Optional[str] = None
    name: str
    event: Optional[str] = None
    location: Optional[str] = None
    start_time: Optional[int] = None
    end_time: Optional[int] = None
    data_status: str
    notes: Optional[str] = None
    data_points: int = 0
    created_at: int


class RaceSummaryResponse(BaseModel):
    """Race summary with statistics."""
    id: str
    name: str
    event: Optional[str] = None
    location: Optional[str] = None
    start_time: Optional[int] = None
    end_time: Optional[int] = None
    data_status: str
    notes: Optional[str] = None
    data_points: int = 0
    first_timestamp: Optional[int] = None
    last_timestamp: Optional[int] = None
    avg_stw: Optional[float] = None
    avg_tws: Optional[float] = None
    avg_performance: Optional[float] = None


class RecordingStatusResponse(BaseModel):
    """Recording status response."""
    is_recording: bool
    race_id: Optional[str] = None
    race_name: Optional[str] = None


def get_service() -> RecordingService:
    """Get recording service dependency."""
    service = get_recording_service()
    if not service:
        raise HTTPException(status_code=503, detail="Recording service not initialized")
    return service


@router.get("/races", response_model=List[RaceResponse])
async def list_races(
    limit: int = 50,
    offset: int = 0,
    service: RecordingService = Depends(get_service)
):
    """List all races."""
    races = await service.list_races(limit=limit, offset=offset)
    return races


@router.post("/races", response_model=RaceResponse)
async def create_race(
    race: RaceCreate,
    service: RecordingService = Depends(get_service)
):
    """Create a new race."""
    result = await service.create_race(
        name=race.name,
        boat_id=race.boat_id,
        event=race.event,
        location=race.location,
        notes=race.notes
    )
    return result


@router.get("/races/{race_id}", response_model=RaceSummaryResponse)
async def get_race(
    race_id: str,
    service: RecordingService = Depends(get_service)
):
    """Get a single race with summary statistics."""
    race = await service.get_race_summary(race_id)
    if not race:
        raise HTTPException(status_code=404, detail="Race not found")
    return race


@router.delete("/races/{race_id}")
async def delete_race(
    race_id: str,
    service: RecordingService = Depends(get_service)
):
    """Delete a race and all associated data."""
    if service.is_recording and service.race_id == race_id:
        raise HTTPException(status_code=400, detail="Cannot delete race while recording")
    
    deleted = await service.delete_race(race_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Race not found")
    
    return {"message": "Race deleted", "id": race_id}


@router.post("/races/{race_id}/start")
async def start_recording(
    race_id: str,
    service: RecordingService = Depends(get_service)
):
    """Start recording data for a race."""
    try:
        started = await service.start_recording(race_id)
        if not started:
            raise HTTPException(status_code=400, detail="Already recording")
        
        return {"message": "Recording started", "race_id": race_id}
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.post("/races/{race_id}/stop")
async def stop_recording(
    race_id: str,
    service: RecordingService = Depends(get_service)
):
    """Stop recording data for a race."""
    if not service.is_recording:
        raise HTTPException(status_code=400, detail="Not currently recording")
    
    if service.race_id != race_id:
        raise HTTPException(status_code=400, detail=f"Currently recording different race: {service.race_id}")
    
    summary = await service.stop_recording()
    return {"message": "Recording stopped", "summary": summary}


@router.get("/recording/status", response_model=RecordingStatusResponse)
async def get_recording_status(
    service: RecordingService = Depends(get_service)
):
    """Get current recording status."""
    race_name = None
    if service.is_recording and service.race_id:
        race = await service.get_race(service.race_id)
        if race:
            race_name = race.get("name")
    
    return {
        "is_recording": service.is_recording,
        "race_id": service.race_id,
        "race_name": race_name
    }
