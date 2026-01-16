"""Pydantic models for data validation."""
from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime


class Calibration(BaseModel):
    """Instrument calibration settings."""
    stw_multiplier: float = 1.0
    stw_offset: float = 0.0
    awa_offset: float = 0.0
    aws_multiplier: float = 1.0
    hdg_offset: float = 0.0
    heel_wind_correction: bool = False


class DataPoint(BaseModel):
    """Complete data point from NMEA stream."""
    timestamp: float  # Unix timestamp
    
    # Navigation
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    sog: Optional[float] = None  # Speed over ground (knots)
    cog: Optional[float] = None  # Course over ground (degrees true)
    
    # Speed/Heading
    stw: Optional[float] = None  # Speed through water (knots)
    hdg: Optional[float] = None  # Heading (degrees true)
    
    # Wind (Apparent)
    awa: Optional[float] = None  # Apparent wind angle (degrees, + starboard)
    aws: Optional[float] = None  # Apparent wind speed (knots)
    
    # Wind (True) - calculated
    twa: Optional[float] = None  # True wind angle (degrees)
    tws: Optional[float] = None  # True wind speed (knots)
    twd: Optional[float] = None  # True wind direction (degrees true)
    
    # Depth
    depth: Optional[float] = None  # Depth (meters)
    
    # Current (calculated)
    current_set: Optional[float] = None  # Current direction (degrees true)
    current_drift: Optional[float] = None  # Current speed (knots)
    
    # Performance metrics (calculated from polar)
    target_speed: Optional[float] = None  # Target speed from polar (knots)
    performance_pct: Optional[float] = None  # Actual/target * 100
    vmg: Optional[float] = None  # Velocity Made Good (knots)
    target_vmg: Optional[float] = None  # Target VMG from polar (knots)
    vmg_pct: Optional[float] = None  # VMG performance percentage
    optimal_twa: Optional[float] = None  # Optimal TWA for current conditions
    twa_delta: Optional[float] = None  # Difference from optimal TWA
    
    # Quality flags
    gps_valid: bool = False
    wind_valid: bool = False
    speed_valid: bool = False
    heading_valid: bool = False


class StatusResponse(BaseModel):
    """API status response."""
    nmea_connected: bool
    nmea_mode: str  # "live" or "replay"
    recording: bool = False
    recording_race_id: Optional[str] = None
    recording_race_name: Optional[str] = None
    last_update: Optional[float] = None
    polar_loaded: bool = False
    polar_name: Optional[str] = None


class CurrentDataResponse(BaseModel):
    """Current data response."""
    data: DataPoint


# Boat and Polar models

class BoatCreate(BaseModel):
    """Request body for creating a boat."""
    name: str
    boat_class: Optional[str] = None
    sail_number: Optional[str] = None


class Boat(BaseModel):
    """Boat configuration."""
    id: str
    name: str
    boat_class: Optional[str] = None
    sail_number: Optional[str] = None
    active_polar_id: Optional[str] = None
    created_at: float


class PolarCreate(BaseModel):
    """Request body for creating a polar (upload)."""
    name: str
    tws_columns: List[float]
    twa_rows: List[float]
    speeds: List[List[float]]
    source_format: str = "expedition"


class Polar(BaseModel):
    """Polar data."""
    id: str
    boat_id: str
    name: str
    tws_columns: List[float]
    twa_rows: List[float]
    speeds: List[List[float]]
    source_format: str = "expedition"
    is_active: bool = False
    created_at: float


class PolarUploadResponse(BaseModel):
    """Response after uploading polar."""
    id: str
    name: str
    tws_columns: List[float]
    twa_rows: List[float]
    message: str
