"""API routes for boats and polars."""
from fastapi import APIRouter, Request, HTTPException, UploadFile, File
from typing import List, Optional
import uuid
import time
import json

from app.models import (
    Boat, BoatCreate, Polar, PolarCreate, PolarUploadResponse
)
from app.polar.loader import PolarData, parse_expedition_pol
from app.polar.interpolation import PolarInterpolator

router = APIRouter()

# In-memory storage (would be database in production)
_boats: dict = {}
_polars: dict = {}


def get_default_boat() -> Boat:
    """Get or create the default boat."""
    if "default" not in _boats:
        _boats["default"] = Boat(
            id="default",
            name="Cathexis",
            boat_class="X-Yachts",
            sail_number="USA 114",
            active_polar_id=None,
            created_at=time.time()
        )
    return _boats["default"]


@router.get("/boats", response_model=List[Boat])
async def list_boats():
    """List all boats."""
    # Ensure default boat exists
    get_default_boat()
    return list(_boats.values())


@router.get("/boats/{boat_id}", response_model=Boat)
async def get_boat(boat_id: str):
    """Get a specific boat."""
    if boat_id not in _boats:
        if boat_id == "default":
            return get_default_boat()
        raise HTTPException(status_code=404, detail="Boat not found")
    return _boats[boat_id]


@router.post("/boats", response_model=Boat)
async def create_boat(boat: BoatCreate):
    """Create a new boat."""
    boat_id = str(uuid.uuid4())
    new_boat = Boat(
        id=boat_id,
        name=boat.name,
        boat_class=boat.boat_class,
        sail_number=boat.sail_number,
        active_polar_id=None,
        created_at=time.time()
    )
    _boats[boat_id] = new_boat
    return new_boat


@router.get("/boats/{boat_id}/polars", response_model=List[Polar])
async def list_polars(boat_id: str):
    """List all polars for a boat."""
    return [p for p in _polars.values() if p.boat_id == boat_id]


@router.get("/boats/{boat_id}/polars/active", response_model=Optional[Polar])
async def get_active_polar(boat_id: str):
    """Get the active polar for a boat."""
    boat = _boats.get(boat_id)
    if not boat:
        if boat_id == "default":
            boat = get_default_boat()
        else:
            raise HTTPException(status_code=404, detail="Boat not found")
    
    if not boat.active_polar_id:
        return None
    
    return _polars.get(boat.active_polar_id)


@router.post("/boats/{boat_id}/polars", response_model=PolarUploadResponse)
async def upload_polar(boat_id: str, polar: PolarCreate):
    """Upload a polar for a boat."""
    # Ensure boat exists
    if boat_id not in _boats:
        if boat_id == "default":
            get_default_boat()
        else:
            raise HTTPException(status_code=404, detail="Boat not found")
    
    polar_id = str(uuid.uuid4())
    new_polar = Polar(
        id=polar_id,
        boat_id=boat_id,
        name=polar.name,
        tws_columns=polar.tws_columns,
        twa_rows=polar.twa_rows,
        speeds=polar.speeds,
        source_format=polar.source_format,
        is_active=True,
        created_at=time.time()
    )
    
    # Deactivate other polars for this boat
    for p in _polars.values():
        if p.boat_id == boat_id:
            p.is_active = False
    
    _polars[polar_id] = new_polar
    
    # Set as active polar for boat
    _boats[boat_id].active_polar_id = polar_id
    
    return PolarUploadResponse(
        id=polar_id,
        name=polar.name,
        tws_columns=polar.tws_columns,
        twa_rows=polar.twa_rows,
        message=f"Polar uploaded successfully with {len(polar.twa_rows)} TWA rows and {len(polar.tws_columns)} TWS columns"
    )


@router.post("/boats/{boat_id}/polars/upload-file", response_model=PolarUploadResponse)
async def upload_polar_file(boat_id: str, file: UploadFile = File(...)):
    """Upload a polar file (.pol format)."""
    # Ensure boat exists
    if boat_id not in _boats:
        if boat_id == "default":
            get_default_boat()
        else:
            raise HTTPException(status_code=404, detail="Boat not found")
    
    # Read file content
    content = await file.read()
    content_str = content.decode('utf-8')
    
    # Parse the polar file
    name = file.filename.rsplit('.', 1)[0] if file.filename else "Uploaded Polar"
    polar_data = parse_expedition_pol(content_str, name)
    
    if not polar_data:
        raise HTTPException(status_code=400, detail="Failed to parse polar file")
    
    # Create polar record
    polar_id = str(uuid.uuid4())
    new_polar = Polar(
        id=polar_id,
        boat_id=boat_id,
        name=polar_data.name,
        tws_columns=polar_data.tws_columns,
        twa_rows=polar_data.twa_rows,
        speeds=polar_data.speeds,
        source_format=polar_data.source_format,
        is_active=True,
        created_at=time.time()
    )
    
    # Deactivate other polars for this boat
    for p in _polars.values():
        if p.boat_id == boat_id:
            p.is_active = False
    
    _polars[polar_id] = new_polar
    _boats[boat_id].active_polar_id = polar_id
    
    return PolarUploadResponse(
        id=polar_id,
        name=polar_data.name,
        tws_columns=polar_data.tws_columns,
        twa_rows=polar_data.twa_rows,
        message=f"Polar '{polar_data.name}' uploaded successfully"
    )


@router.post("/boats/{boat_id}/polars/{polar_id}/activate")
async def activate_polar(boat_id: str, polar_id: str):
    """Set a polar as active for a boat."""
    if boat_id not in _boats:
        raise HTTPException(status_code=404, detail="Boat not found")
    if polar_id not in _polars:
        raise HTTPException(status_code=404, detail="Polar not found")
    
    # Deactivate other polars
    for p in _polars.values():
        if p.boat_id == boat_id:
            p.is_active = False
    
    _polars[polar_id].is_active = True
    _boats[boat_id].active_polar_id = polar_id
    
    return {"message": "Polar activated", "polar_id": polar_id}


def get_active_interpolator(boat_id: str = "default") -> Optional[PolarInterpolator]:
    """Get the active polar interpolator for a boat."""
    boat = _boats.get(boat_id)
    if not boat or not boat.active_polar_id:
        return None
    
    polar = _polars.get(boat.active_polar_id)
    if not polar:
        return None
    
    # Create PolarData and interpolator
    polar_data = PolarData(
        name=polar.name,
        tws_columns=polar.tws_columns,
        twa_rows=polar.twa_rows,
        speeds=polar.speeds,
        source_format=polar.source_format
    )
    
    return PolarInterpolator(polar_data)


def load_default_polar(file_path: str):
    """Load a default polar file on startup."""
    from app.polar.loader import load_polar_file
    
    polar_data = load_polar_file(file_path)
    if polar_data:
        # Ensure default boat exists
        get_default_boat()
        
        polar_id = str(uuid.uuid4())
        new_polar = Polar(
            id=polar_id,
            boat_id="default",
            name=polar_data.name,
            tws_columns=polar_data.tws_columns,
            twa_rows=polar_data.twa_rows,
            speeds=polar_data.speeds,
            source_format=polar_data.source_format,
            is_active=True,
            created_at=time.time()
        )
        _polars[polar_id] = new_polar
        _boats["default"].active_polar_id = polar_id
        
        return polar_data
    return None
