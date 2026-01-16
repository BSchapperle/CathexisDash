"""Current set and drift calculations."""
import math
from typing import Optional, Tuple


def calculate_current(
    sog: float,
    cog: float,
    stw: float,
    hdg: float
) -> Tuple[Optional[float], Optional[float]]:
    """
    Calculate current set and drift from SOG/COG vs STW/HDG.
    
    The current vector is the difference between the ground-referenced
    velocity (SOG/COG) and the water-referenced velocity (STW/HDG).
    
    Args:
        sog: Speed Over Ground in knots
        cog: Course Over Ground in degrees (True)
        stw: Speed Through Water in knots
        hdg: Heading in degrees (True)
        
    Returns:
        Tuple of (set, drift) or (None, None) if calculation fails
        - set: Current direction in degrees (direction current flows TO)
        - drift: Current speed in knots
    """
    if any(v is None for v in [sog, cog, stw, hdg]):
        return None, None
    
    try:
        # Convert to radians
        cog_rad = math.radians(cog)
        hdg_rad = math.radians(hdg)
        
        # Calculate velocity vectors (x = east, y = north)
        sog_x = sog * math.sin(cog_rad)
        sog_y = sog * math.cos(cog_rad)
        stw_x = stw * math.sin(hdg_rad)
        stw_y = stw * math.cos(hdg_rad)
        
        # Current vector = SOG vector - STW vector
        current_x = sog_x - stw_x
        current_y = sog_y - stw_y
        
        # Calculate drift (magnitude) and set (direction)
        drift = math.sqrt(current_x ** 2 + current_y ** 2)
        
        # Set is the direction the current flows TO
        set_rad = math.atan2(current_x, current_y)
        current_set = math.degrees(set_rad)
        
        # Normalize to 0-360
        if current_set < 0:
            current_set += 360
        
        return current_set, drift
        
    except (ValueError, ZeroDivisionError):
        return None, None


def leeway_estimate(
    heel: Optional[float],
    stw: float,
    boat_type: str = "keelboat"
) -> float:
    """
    Estimate leeway angle based on heel and speed.
    
    This is a rough approximation. Actual leeway depends on
    hull shape, keel design, and sea state.
    
    Args:
        heel: Heel angle in degrees (optional, assumed 15 if None)
        stw: Speed through water in knots
        boat_type: Type of boat ("keelboat", "dinghy", "multihull")
        
    Returns:
        Estimated leeway angle in degrees
    """
    if heel is None:
        heel = 15.0  # Default assumption
    
    if stw <= 0:
        return 0.0
    
    # Leeway coefficient depends on boat type
    # Higher coefficient = more leeway
    coefficients = {
        "keelboat": 10.0,
        "dinghy": 15.0,
        "multihull": 5.0
    }
    k = coefficients.get(boat_type, 10.0)
    
    # Simple leeway formula: Leeway = k * heel / STW²
    # Clamped to reasonable values
    leeway = k * abs(heel) / (stw ** 2)
    return min(max(leeway, 0), 15)  # Clamp between 0 and 15 degrees
