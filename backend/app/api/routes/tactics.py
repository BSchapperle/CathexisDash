"""API routes for tactical calculations and course management."""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional, List
from ...calculations.tactics import (
    Position, calculate_laylines, calculate_mark_info,
    calculate_lift_header, normalize_angle
)

router = APIRouter()


# In-memory storage for marks (would be database in production)
_marks: dict = {}
_course_config: dict = {
    "windward_mark": None,
    "leeward_mark": None,
    "reference_twd": None,  # For lift/header calculation
}


class MarkPosition(BaseModel):
    """Mark position input."""
    name: str
    lat: float
    lon: float


class MarkResponse(BaseModel):
    """Mark position response."""
    name: str
    lat: float
    lon: float


class TacticalRequest(BaseModel):
    """Request for tactical calculations."""
    boat_lat: float
    boat_lon: float
    hdg: float
    stw: float
    twa: float
    twd: float
    tws: float
    optimal_twa: Optional[float] = None  # From polar, or will use default
    current_set: Optional[float] = None
    current_drift: Optional[float] = None


class LaylineResponse(BaseModel):
    """Layline calculation response."""
    port_layline: float
    starboard_layline: float
    port_distance: float
    starboard_distance: float
    time_to_port: Optional[float]
    time_to_starboard: Optional[float]
    on_port_layline: bool
    on_starboard_layline: bool
    closer_layline: str  # "port" or "starboard"


class MarkInfoResponse(BaseModel):
    """Mark info response."""
    name: str
    bearing: float
    distance: float
    vmg_to_mark: Optional[float]
    time_to_mark: Optional[float]


class LiftHeaderResponse(BaseModel):
    """Lift/header response."""
    shift_degrees: float
    direction: str  # "lift" or "header"
    reference_twd: float
    current_twd: float


class TacticalSummary(BaseModel):
    """Complete tactical summary."""
    # Mark info
    windward_mark: Optional[MarkInfoResponse] = None
    leeward_mark: Optional[MarkInfoResponse] = None
    
    # Laylines (if windward mark set)
    laylines: Optional[LaylineResponse] = None
    
    # Lift/header
    lift_header: Optional[LiftHeaderResponse] = None
    
    # Current tack info
    is_upwind: bool
    tack: str  # "port" or "starboard"


@router.get("/marks", response_model=List[MarkResponse])
async def list_marks():
    """Get all marks."""
    return [MarkResponse(name=name, lat=pos["lat"], lon=pos["lon"]) 
            for name, pos in _marks.items()]


@router.post("/marks", response_model=MarkResponse)
async def set_mark(mark: MarkPosition):
    """Set or update a mark position."""
    _marks[mark.name] = {"lat": mark.lat, "lon": mark.lon}
    
    # Update course config if this is windward or leeward mark
    if mark.name.lower() in ["windward", "windward_mark", "wm"]:
        _course_config["windward_mark"] = mark.name
    elif mark.name.lower() in ["leeward", "leeward_mark", "lm", "gate"]:
        _course_config["leeward_mark"] = mark.name
    
    return MarkResponse(name=mark.name, lat=mark.lat, lon=mark.lon)


@router.delete("/marks/{name}")
async def delete_mark(name: str):
    """Delete a mark."""
    if name not in _marks:
        raise HTTPException(status_code=404, detail="Mark not found")
    del _marks[name]
    return {"message": f"Mark '{name}' deleted"}


@router.post("/marks/drop")
async def drop_mark_at_position(name: str, lat: float, lon: float):
    """Quick mark drop at current position."""
    _marks[name] = {"lat": lat, "lon": lon}
    return MarkResponse(name=name, lat=lat, lon=lon)


@router.post("/tactics/laylines", response_model=LaylineResponse)
async def calculate_laylines_endpoint(req: TacticalRequest):
    """Calculate laylines to windward mark."""
    # Get windward mark
    wm_name = _course_config.get("windward_mark")
    if not wm_name or wm_name not in _marks:
        raise HTTPException(status_code=400, detail="Windward mark not set")
    
    wm = _marks[wm_name]
    mark_pos = Position(lat=wm["lat"], lon=wm["lon"])
    boat_pos = Position(lat=req.boat_lat, lon=req.boat_lon)
    
    # Use provided optimal TWA or default based on wind speed
    optimal_twa = req.optimal_twa
    if optimal_twa is None:
        # Default upwind TWA varies with wind speed
        if req.tws < 8:
            optimal_twa = 48
        elif req.tws < 12:
            optimal_twa = 45
        elif req.tws < 16:
            optimal_twa = 42
        else:
            optimal_twa = 40
    
    result = calculate_laylines(
        boat_pos=boat_pos,
        mark_pos=mark_pos,
        twd=req.twd,
        optimal_twa=optimal_twa,
        stw=req.stw,
        current_set=req.current_set,
        current_drift=req.current_drift
    )
    
    closer = "port" if result.port_distance_to_layline < result.starboard_distance_to_layline else "starboard"
    
    return LaylineResponse(
        port_layline=result.port_layline,
        starboard_layline=result.starboard_layline,
        port_distance=result.port_distance_to_layline,
        starboard_distance=result.starboard_distance_to_layline,
        time_to_port=result.time_to_port_layline,
        time_to_starboard=result.time_to_starboard_layline,
        on_port_layline=result.on_port_layline,
        on_starboard_layline=result.on_starboard_layline,
        closer_layline=closer
    )


@router.post("/tactics/mark-info/{mark_name}", response_model=MarkInfoResponse)
async def get_mark_info(mark_name: str, req: TacticalRequest):
    """Get bearing, distance, and time to a specific mark."""
    if mark_name not in _marks:
        raise HTTPException(status_code=404, detail=f"Mark '{mark_name}' not found")
    
    mark = _marks[mark_name]
    mark_pos = Position(lat=mark["lat"], lon=mark["lon"])
    boat_pos = Position(lat=req.boat_lat, lon=req.boat_lon)
    
    result = calculate_mark_info(
        boat_pos=boat_pos,
        mark_pos=mark_pos,
        hdg=req.hdg,
        stw=req.stw,
        twa=req.twa
    )
    
    return MarkInfoResponse(
        name=mark_name,
        bearing=result.bearing,
        distance=result.distance,
        vmg_to_mark=result.vmg_to_mark,
        time_to_mark=result.time_to_mark
    )


@router.post("/tactics/lift-header", response_model=LiftHeaderResponse)
async def get_lift_header(twd: float, twa: float, reference_twd: Optional[float] = None):
    """Calculate lift/header from reference wind direction."""
    # Use stored reference or provided one
    ref_twd = reference_twd or _course_config.get("reference_twd") or twd
    
    shift_degrees, direction = calculate_lift_header(twd, ref_twd, twa)
    
    return LiftHeaderResponse(
        shift_degrees=shift_degrees,
        direction=direction,
        reference_twd=ref_twd,
        current_twd=twd
    )


@router.post("/tactics/set-reference-twd")
async def set_reference_twd(twd: float):
    """Set reference TWD for lift/header calculations."""
    _course_config["reference_twd"] = twd
    return {"message": "Reference TWD set", "twd": twd}


@router.post("/tactics/summary", response_model=TacticalSummary)
async def get_tactical_summary(req: TacticalRequest):
    """Get complete tactical summary including marks, laylines, and lift/header."""
    boat_pos = Position(lat=req.boat_lat, lon=req.boat_lon)
    
    # Determine tack
    tack = "starboard" if req.twa > 0 else "port"
    is_upwind = abs(req.twa) < 90
    
    result = TacticalSummary(
        is_upwind=is_upwind,
        tack=tack
    )
    
    # Windward mark info and laylines
    wm_name = _course_config.get("windward_mark")
    if wm_name and wm_name in _marks:
        wm = _marks[wm_name]
        mark_pos = Position(lat=wm["lat"], lon=wm["lon"])
        
        mark_info = calculate_mark_info(boat_pos, mark_pos, req.hdg, req.stw, req.twa)
        result.windward_mark = MarkInfoResponse(
            name=wm_name,
            bearing=mark_info.bearing,
            distance=mark_info.distance,
            vmg_to_mark=mark_info.vmg_to_mark,
            time_to_mark=mark_info.time_to_mark
        )
        
        # Calculate laylines if upwind
        if is_upwind:
            optimal_twa = req.optimal_twa or 45  # Default
            layline_result = calculate_laylines(
                boat_pos, mark_pos, req.twd, optimal_twa, req.stw,
                req.current_set, req.current_drift
            )
            closer = "port" if layline_result.port_distance_to_layline < layline_result.starboard_distance_to_layline else "starboard"
            result.laylines = LaylineResponse(
                port_layline=layline_result.port_layline,
                starboard_layline=layline_result.starboard_layline,
                port_distance=layline_result.port_distance_to_layline,
                starboard_distance=layline_result.starboard_distance_to_layline,
                time_to_port=layline_result.time_to_port_layline,
                time_to_starboard=layline_result.time_to_starboard_layline,
                on_port_layline=layline_result.on_port_layline,
                on_starboard_layline=layline_result.on_starboard_layline,
                closer_layline=closer
            )
    
    # Leeward mark info
    lm_name = _course_config.get("leeward_mark")
    if lm_name and lm_name in _marks:
        lm = _marks[lm_name]
        mark_pos = Position(lat=lm["lat"], lon=lm["lon"])
        mark_info = calculate_mark_info(boat_pos, mark_pos, req.hdg, req.stw, req.twa)
        result.leeward_mark = MarkInfoResponse(
            name=lm_name,
            bearing=mark_info.bearing,
            distance=mark_info.distance,
            vmg_to_mark=mark_info.vmg_to_mark,
            time_to_mark=mark_info.time_to_mark
        )
    
    # Lift/header
    ref_twd = _course_config.get("reference_twd")
    if ref_twd is not None:
        shift, direction = calculate_lift_header(req.twd, ref_twd, req.twa)
        result.lift_header = LiftHeaderResponse(
            shift_degrees=shift,
            direction=direction,
            reference_twd=ref_twd,
            current_twd=req.twd
        )
    
    return result
