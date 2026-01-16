"""True wind calculations from apparent wind."""
import math
from typing import Optional, Tuple


def calculate_true_wind(
    awa: float,
    aws: float,
    stw: float,
    hdg: float
) -> Tuple[Optional[float], Optional[float], Optional[float]]:
    """
    Calculate true wind from apparent wind.
    
    Args:
        awa: Apparent Wind Angle in degrees (+ starboard, - port)
        aws: Apparent Wind Speed in knots
        stw: Speed Through Water in knots
        hdg: Heading (True) in degrees
        
    Returns:
        Tuple of (TWA, TWS, TWD) or (None, None, None) if calculation fails
        - TWA: True Wind Angle in degrees (+ starboard, - port)
        - TWS: True Wind Speed in knots
        - TWD: True Wind Direction in degrees (0-360, direction wind comes FROM)
    """
    if any(v is None for v in [awa, aws, stw, hdg]):
        return None, None, None
    
    try:
        # Convert AWA to radians
        awa_rad = math.radians(awa)
        
        # Calculate true wind speed
        # TWS = sqrt((AWS * cos(AWA) + STW)² + (AWS * sin(AWA))²)
        tws = math.sqrt(
            (aws * math.cos(awa_rad) + stw) ** 2 +
            (aws * math.sin(awa_rad)) ** 2
        )
        
        # Calculate true wind angle
        # TWA = atan2(AWS * sin(AWA), AWS * cos(AWA) + STW)
        twa_rad = math.atan2(
            aws * math.sin(awa_rad),
            aws * math.cos(awa_rad) + stw
        )
        twa = math.degrees(twa_rad)
        
        # Normalize TWA to -180 to 180
        if twa > 180:
            twa -= 360
        elif twa < -180:
            twa += 360
        
        # Calculate true wind direction
        # TWD = HDG + TWA (normalized to 0-360)
        twd = (hdg + twa) % 360
        
        return twa, tws, twd
        
    except (ValueError, ZeroDivisionError):
        return None, None, None


def apparent_from_true(
    twa: float,
    tws: float,
    stw: float
) -> Tuple[Optional[float], Optional[float]]:
    """
    Calculate apparent wind from true wind (inverse calculation).
    
    Args:
        twa: True Wind Angle in degrees
        tws: True Wind Speed in knots
        stw: Speed Through Water in knots
        
    Returns:
        Tuple of (AWA, AWS) or (None, None) if calculation fails
    """
    if any(v is None for v in [twa, tws, stw]):
        return None, None
    
    try:
        twa_rad = math.radians(twa)
        
        # AWS = sqrt((TWS * cos(TWA) - STW)² + (TWS * sin(TWA))²)
        # Note: subtract STW since we're going from true to apparent
        aws = math.sqrt(
            (tws * math.cos(twa_rad) - stw) ** 2 +
            (tws * math.sin(twa_rad)) ** 2
        )
        
        # AWA = atan2(TWS * sin(TWA), TWS * cos(TWA) - STW)
        awa_rad = math.atan2(
            tws * math.sin(twa_rad),
            tws * math.cos(twa_rad) - stw
        )
        awa = math.degrees(awa_rad)
        
        return awa, aws
        
    except (ValueError, ZeroDivisionError):
        return None, None
