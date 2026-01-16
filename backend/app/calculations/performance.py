"""Performance calculations including VMG and polar-based metrics."""
import math
from typing import Optional, Tuple, TYPE_CHECKING

if TYPE_CHECKING:
    from app.polar.interpolation import PolarInterpolator


def calculate_vmg(stw: float, twa: float) -> Optional[float]:
    """
    Calculate Velocity Made Good (VMG) relative to wind.
    
    VMG is the component of boat speed in the direction of the wind
    (upwind) or away from the wind (downwind).
    
    Args:
        stw: Speed Through Water in knots
        twa: True Wind Angle in degrees (+ starboard, - port)
        
    Returns:
        VMG in knots (positive upwind, negative downwind)
    """
    if stw is None or twa is None:
        return None
    
    try:
        # VMG = STW * cos(TWA)
        # Positive when going upwind, negative when going downwind
        twa_rad = math.radians(twa)
        vmg = stw * math.cos(twa_rad)
        return vmg
    except (ValueError, ZeroDivisionError):
        return None


def calculate_vmg_to_mark(
    sog: float,
    cog: float,
    bearing_to_mark: float
) -> Optional[float]:
    """
    Calculate VMG towards a specific mark/waypoint.
    
    Args:
        sog: Speed Over Ground in knots
        cog: Course Over Ground in degrees (True)
        bearing_to_mark: Bearing to the mark in degrees (True)
        
    Returns:
        VMG to mark in knots
    """
    if any(v is None for v in [sog, cog, bearing_to_mark]):
        return None
    
    try:
        # VMG to mark = SOG * cos(COG - BTM)
        angle_diff = math.radians(cog - bearing_to_mark)
        vmg = sog * math.cos(angle_diff)
        return vmg
    except (ValueError, ZeroDivisionError):
        return None


def calculate_performance(
    stw: float,
    target_speed: float
) -> Optional[float]:
    """
    Calculate performance percentage (actual vs target).
    
    Args:
        stw: Actual Speed Through Water in knots
        target_speed: Target speed from polar in knots
        
    Returns:
        Performance as percentage (100 = on target)
    """
    if stw is None or target_speed is None or target_speed <= 0:
        return None
    
    return (stw / target_speed) * 100


def calculate_vmg_performance(
    vmg: float,
    target_vmg: float
) -> Optional[float]:
    """
    Calculate VMG performance percentage.
    
    Args:
        vmg: Actual VMG in knots
        target_vmg: Target VMG from polar in knots
        
    Returns:
        VMG performance as percentage (100 = on target)
    """
    if vmg is None or target_vmg is None:
        return None
    
    # Use absolute values since we're comparing magnitudes
    vmg_abs = abs(vmg)
    target_abs = abs(target_vmg)
    
    if target_abs <= 0:
        return None
    
    return (vmg_abs / target_abs) * 100


def calculate_twa_delta(
    twa: float,
    optimal_twa: float
) -> Optional[float]:
    """
    Calculate difference from optimal TWA.
    
    Args:
        twa: Current True Wind Angle in degrees
        optimal_twa: Optimal TWA from polar in degrees
        
    Returns:
        Delta in degrees (positive = sailing too high/wide)
    """
    if twa is None or optimal_twa is None:
        return None
    
    # Compare absolute values since optimal is always positive
    return abs(twa) - optimal_twa


def calculate_lift_header(
    current_twd: float,
    smoothed_twd: float,
    twa: float
) -> Optional[float]:
    """
    Calculate lift/header shift from smoothed average.
    
    Args:
        current_twd: Current True Wind Direction in degrees
        smoothed_twd: Smoothed/averaged TWD in degrees
        twa: True Wind Angle (to determine tack)
        
    Returns:
        Shift in degrees (positive = lift, negative = header)
    """
    if any(v is None for v in [current_twd, smoothed_twd, twa]):
        return None
    
    # Calculate angle difference (handle wrap-around)
    shift = current_twd - smoothed_twd
    
    # Normalize to -180 to 180
    if shift > 180:
        shift -= 360
    elif shift < -180:
        shift += 360
    
    # Interpret based on tack:
    # Starboard tack (twa > 0): positive shift = lift
    # Port tack (twa < 0): positive shift = header
    if twa < 0:
        shift = -shift
    
    return shift


def is_upwind(twa: float) -> bool:
    """Check if current TWA is upwind (within 90 degrees of wind)."""
    if twa is None:
        return False
    return abs(twa) < 90


def get_tack(twa: float) -> Optional[str]:
    """Get current tack based on TWA."""
    if twa is None:
        return None
    return "starboard" if twa > 0 else "port"
