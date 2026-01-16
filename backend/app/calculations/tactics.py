"""Tactical calculations for windward/leeward racing."""
import math
from typing import Optional, Tuple
from dataclasses import dataclass


@dataclass
class Position:
    """Geographic position."""
    lat: float  # degrees
    lon: float  # degrees


@dataclass
class LaylineResult:
    """Layline calculation result."""
    port_layline: float  # bearing in degrees
    starboard_layline: float  # bearing in degrees
    port_distance_to_layline: float  # nm
    starboard_distance_to_layline: float  # nm
    time_to_port_layline: Optional[float]  # seconds
    time_to_starboard_layline: Optional[float]  # seconds
    on_port_layline: bool
    on_starboard_layline: bool


@dataclass
class MarkResult:
    """Mark bearing/distance result."""
    bearing: float  # degrees true
    distance: float  # nm
    vmg_to_mark: Optional[float]  # knots
    time_to_mark: Optional[float]  # seconds


def normalize_angle(angle: float) -> float:
    """Normalize angle to 0-360 range."""
    while angle < 0:
        angle += 360
    while angle >= 360:
        angle -= 360
    return angle


def angle_diff(a: float, b: float) -> float:
    """Calculate the signed difference between two angles."""
    diff = normalize_angle(a) - normalize_angle(b)
    if diff > 180:
        diff -= 360
    elif diff < -180:
        diff += 360
    return diff


def haversine_distance(pos1: Position, pos2: Position) -> float:
    """
    Calculate distance between two positions in nautical miles.
    Uses Haversine formula.
    """
    R = 3440.065  # Earth radius in nautical miles
    
    lat1 = math.radians(pos1.lat)
    lat2 = math.radians(pos2.lat)
    dlat = math.radians(pos2.lat - pos1.lat)
    dlon = math.radians(pos2.lon - pos1.lon)
    
    a = math.sin(dlat/2)**2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon/2)**2
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1-a))
    
    return R * c


def calculate_bearing(pos1: Position, pos2: Position) -> float:
    """
    Calculate bearing from pos1 to pos2 in degrees true.
    """
    lat1 = math.radians(pos1.lat)
    lat2 = math.radians(pos2.lat)
    dlon = math.radians(pos2.lon - pos1.lon)
    
    x = math.sin(dlon) * math.cos(lat2)
    y = math.cos(lat1) * math.sin(lat2) - math.sin(lat1) * math.cos(lat2) * math.cos(dlon)
    
    bearing = math.degrees(math.atan2(x, y))
    return normalize_angle(bearing)


def calculate_mark_info(
    boat_pos: Position,
    mark_pos: Position,
    hdg: float,
    stw: float,
    twa: float
) -> MarkResult:
    """
    Calculate bearing, distance, VMG to mark, and time to mark.
    """
    bearing = calculate_bearing(boat_pos, mark_pos)
    distance = haversine_distance(boat_pos, mark_pos)
    
    # VMG to mark = STW * cos(angle between heading and bearing to mark)
    angle_to_mark = abs(angle_diff(hdg, bearing))
    vmg_to_mark = stw * math.cos(math.radians(angle_to_mark)) if stw else None
    
    # Time to mark based on VMG
    time_to_mark = None
    if vmg_to_mark and vmg_to_mark > 0:
        time_to_mark = (distance / vmg_to_mark) * 3600  # Convert hours to seconds
    
    return MarkResult(
        bearing=bearing,
        distance=distance,
        vmg_to_mark=vmg_to_mark,
        time_to_mark=time_to_mark
    )


def calculate_laylines(
    boat_pos: Position,
    mark_pos: Position,
    twd: float,
    optimal_twa: float,
    stw: float,
    current_set: Optional[float] = None,
    current_drift: Optional[float] = None
) -> LaylineResult:
    """
    Calculate laylines to a windward mark.
    
    Args:
        boat_pos: Current boat position
        mark_pos: Mark position
        twd: True wind direction (degrees)
        optimal_twa: Optimal TWA from polar (degrees, positive)
        stw: Speed through water (knots)
        current_set: Current direction flowing TO (degrees)
        current_drift: Current speed (knots)
    
    Returns:
        LaylineResult with layline bearings and distances
    """
    # Base laylines from wind direction
    # Port layline: wind direction minus optimal TWA (sailing on starboard tack TO the layline)
    # Starboard layline: wind direction plus optimal TWA (sailing on port tack TO the layline)
    port_layline = normalize_angle(twd - optimal_twa)
    starboard_layline = normalize_angle(twd + optimal_twa)
    
    # Adjust for current if provided
    if current_drift and current_drift > 0 and current_set is not None:
        # Current adjustment shifts the effective laylines
        # This is a simplified calculation
        current_factor = current_drift / max(stw, 1) * 0.5
        
        # Calculate how current affects each layline
        # Current pushes the layline toward/away from current direction
        port_current_effect = angle_diff(current_set, port_layline) * current_factor
        starboard_current_effect = angle_diff(current_set, starboard_layline) * current_factor
        
        port_layline = normalize_angle(port_layline + port_current_effect * 0.3)
        starboard_layline = normalize_angle(starboard_layline - starboard_current_effect * 0.3)
    
    # Calculate bearing to mark
    bearing_to_mark = calculate_bearing(boat_pos, mark_pos)
    distance_to_mark = haversine_distance(boat_pos, mark_pos)
    
    # Calculate distance to each layline
    # Distance to layline = distance_to_mark * sin(angle between bearing to mark and layline)
    port_angle = abs(angle_diff(bearing_to_mark, port_layline))
    starboard_angle = abs(angle_diff(bearing_to_mark, starboard_layline))
    
    # Check if we're past the layline (angle > 90 means we've crossed it)
    on_port_layline = port_angle < 5 or port_angle > 175
    on_starboard_layline = starboard_angle < 5 or starboard_angle > 175
    
    # Distance to layline perpendicular
    port_distance = distance_to_mark * math.sin(math.radians(port_angle)) if not on_port_layline else 0
    starboard_distance = distance_to_mark * math.sin(math.radians(starboard_angle)) if not on_starboard_layline else 0
    
    # Time to layline based on VMG toward the layline
    # Using component of boat speed toward the layline
    time_to_port = None
    time_to_starboard = None
    
    if stw and stw > 0:
        # VMG toward layline (simplified - assumes sailing at optimal TWA)
        vmg_to_layline = stw * math.sin(math.radians(optimal_twa))
        
        if vmg_to_layline > 0 and port_distance > 0:
            time_to_port = (port_distance / vmg_to_layline) * 3600
        if vmg_to_layline > 0 and starboard_distance > 0:
            time_to_starboard = (starboard_distance / vmg_to_layline) * 3600
    
    return LaylineResult(
        port_layline=port_layline,
        starboard_layline=starboard_layline,
        port_distance_to_layline=port_distance,
        starboard_distance_to_layline=starboard_distance,
        time_to_port_layline=time_to_port,
        time_to_starboard_layline=time_to_starboard,
        on_port_layline=on_port_layline,
        on_starboard_layline=on_starboard_layline
    )


def detect_tack(
    prev_twa: float,
    curr_twa: float,
    threshold: float = 60
) -> bool:
    """
    Detect if a tack occurred between two TWA readings.
    A tack is when TWA changes sign and crosses through head-to-wind.
    """
    if prev_twa is None or curr_twa is None:
        return False
    
    # Tack: TWA crosses zero (changes sign) and magnitude is reasonable
    prev_sign = 1 if prev_twa >= 0 else -1
    curr_sign = 1 if curr_twa >= 0 else -1
    
    if prev_sign != curr_sign:
        # Check if it's a proper tack (went through head-to-wind, not through dead downwind)
        if abs(prev_twa) < threshold and abs(curr_twa) < threshold:
            return True
    
    return False


def detect_gybe(
    prev_twa: float,
    curr_twa: float,
    threshold: float = 60
) -> bool:
    """
    Detect if a gybe occurred between two TWA readings.
    A gybe is when TWA changes sign and crosses through dead downwind.
    """
    if prev_twa is None or curr_twa is None:
        return False
    
    # Gybe: TWA crosses ±180 (changes sign near downwind)
    prev_sign = 1 if prev_twa >= 0 else -1
    curr_sign = 1 if curr_twa >= 0 else -1
    
    if prev_sign != curr_sign:
        # Check if it's a proper gybe (went through dead downwind)
        if abs(prev_twa) > (180 - threshold) and abs(curr_twa) > (180 - threshold):
            return True
    
    return False


def calculate_lift_header(
    current_twd: float,
    reference_twd: float,
    twa: float
) -> Tuple[float, str]:
    """
    Calculate lift/header amount and direction.
    
    Args:
        current_twd: Current true wind direction
        reference_twd: Reference TWD (e.g., average over last few minutes)
        twa: Current true wind angle (+ starboard, - port)
    
    Returns:
        Tuple of (shift_degrees, "lift" | "header")
        Positive shift_degrees with "lift" means we can point higher
        Positive shift_degrees with "header" means we need to fall off
    """
    shift = angle_diff(current_twd, reference_twd)
    
    # On starboard tack (positive TWA), a right shift (positive) is a lift
    # On port tack (negative TWA), a left shift (negative) is a lift
    on_starboard = twa > 0
    
    if on_starboard:
        # Right shift = lift, left shift = header
        if shift > 0:
            return (abs(shift), "lift")
        else:
            return (abs(shift), "header")
    else:
        # Left shift = lift, right shift = header
        if shift < 0:
            return (abs(shift), "lift")
        else:
            return (abs(shift), "header")


def is_upwind(twa: float, threshold: float = 90) -> bool:
    """Check if sailing upwind based on TWA."""
    return abs(twa) < threshold


def is_downwind(twa: float, threshold: float = 90) -> bool:
    """Check if sailing downwind based on TWA."""
    return abs(twa) > threshold
