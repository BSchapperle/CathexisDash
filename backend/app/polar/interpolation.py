"""Bilinear interpolation for polar data."""
import math
from typing import Optional, Tuple, List
from .loader import PolarData
import logging

logger = logging.getLogger(__name__)


class PolarInterpolator:
    """
    Bilinear interpolation for polar data.
    
    Provides target speeds for any TWA/TWS combination by
    interpolating between the discrete polar points.
    """
    
    def __init__(self, polar: PolarData):
        self.polar = polar
        self._compute_optimal_vmg()
    
    def get_target_speed(self, tws: float, twa: float) -> Optional[float]:
        """
        Get interpolated target speed for given TWS and TWA.
        
        Args:
            tws: True Wind Speed in knots
            twa: True Wind Angle in degrees (uses absolute value)
            
        Returns:
            Target speed in knots, or None if outside polar range
        """
        if tws is None or twa is None:
            return None
        
        # Use absolute TWA (polars are symmetric)
        twa = abs(twa)
        
        # Find surrounding TWS indices
        tws_idx_low, tws_idx_high, tws_frac = self._find_bracketing_indices(
            tws, self.polar.tws_columns
        )
        
        # Find surrounding TWA indices
        twa_idx_low, twa_idx_high, twa_frac = self._find_bracketing_indices(
            twa, self.polar.twa_rows
        )
        
        if tws_idx_low is None or twa_idx_low is None:
            return None
        
        # Get the four corner speeds
        s00 = self.polar.get_speed(twa_idx_low, tws_idx_low)
        s01 = self.polar.get_speed(twa_idx_low, tws_idx_high)
        s10 = self.polar.get_speed(twa_idx_high, tws_idx_low)
        s11 = self.polar.get_speed(twa_idx_high, tws_idx_high)
        
        # Bilinear interpolation
        # First interpolate in TWS direction
        s0 = s00 * (1 - tws_frac) + s01 * tws_frac
        s1 = s10 * (1 - tws_frac) + s11 * tws_frac
        
        # Then interpolate in TWA direction
        speed = s0 * (1 - twa_frac) + s1 * twa_frac
        
        return speed
    
    def get_optimal_vmg(self, tws: float, upwind: bool = True) -> Optional[Tuple[float, float]]:
        """
        Get optimal VMG angle and speed for given TWS.
        
        Args:
            tws: True Wind Speed in knots
            upwind: True for upwind optimal, False for downwind
            
        Returns:
            Tuple of (optimal_twa, vmg) or None if not available
        """
        if tws is None:
            return None
        
        # Find bracketing TWS indices
        tws_idx_low, tws_idx_high, tws_frac = self._find_bracketing_indices(
            tws, self.polar.tws_columns
        )
        
        if tws_idx_low is None:
            return None
        
        # Get optimal data for bracketing TWS values
        key = "upwind" if upwind else "downwind"
        
        if tws_idx_low not in self._optimal_vmg or key not in self._optimal_vmg[tws_idx_low]:
            return None
        
        opt_low = self._optimal_vmg[tws_idx_low][key]
        opt_high = self._optimal_vmg.get(tws_idx_high, {}).get(key, opt_low)
        
        # Interpolate
        optimal_twa = opt_low[0] * (1 - tws_frac) + opt_high[0] * tws_frac
        optimal_vmg = opt_low[1] * (1 - tws_frac) + opt_high[1] * tws_frac
        
        return optimal_twa, optimal_vmg
    
    def _find_bracketing_indices(
        self, 
        value: float, 
        values: List[float]
    ) -> Tuple[Optional[int], Optional[int], float]:
        """
        Find indices that bracket the given value.
        
        Returns:
            Tuple of (low_idx, high_idx, fraction) where fraction is
            how far between low and high the value falls (0-1).
            Returns (None, None, 0) if value is outside range.
        """
        if not values or value is None:
            return None, None, 0.0
        
        # Handle edge cases
        if value <= values[0]:
            return 0, 0, 0.0
        if value >= values[-1]:
            return len(values) - 1, len(values) - 1, 0.0
        
        # Find bracketing indices
        for i in range(len(values) - 1):
            if values[i] <= value <= values[i + 1]:
                frac = (value - values[i]) / (values[i + 1] - values[i])
                return i, i + 1, frac
        
        return None, None, 0.0
    
    def _compute_optimal_vmg(self):
        """
        Pre-compute optimal VMG angles for each TWS column.
        
        For upwind: Find TWA < 90 with maximum VMG
        For downwind: Find TWA > 90 with maximum -VMG
        """
        self._optimal_vmg = {}
        
        for tws_idx, tws in enumerate(self.polar.tws_columns):
            best_upwind_vmg = 0.0
            best_upwind_twa = 0.0
            best_downwind_vmg = 0.0
            best_downwind_twa = 180.0
            
            for twa_idx, twa in enumerate(self.polar.twa_rows):
                speed = self.polar.get_speed(twa_idx, tws_idx)
                if speed <= 0:
                    continue
                
                # Calculate VMG for this angle
                twa_rad = math.radians(twa)
                vmg = speed * math.cos(twa_rad)
                
                if twa < 90:
                    # Upwind - maximize positive VMG
                    if vmg > best_upwind_vmg:
                        best_upwind_vmg = vmg
                        best_upwind_twa = twa
                else:
                    # Downwind - maximize negative VMG (most negative)
                    if vmg < best_downwind_vmg:
                        best_downwind_vmg = vmg
                        best_downwind_twa = twa
            
            self._optimal_vmg[tws_idx] = {
                "upwind": (best_upwind_twa, best_upwind_vmg),
                "downwind": (best_downwind_twa, abs(best_downwind_vmg))
            }
        
        logger.debug(f"Computed optimal VMG for {len(self._optimal_vmg)} TWS values")
    
    def get_polar_curve(self, tws: float) -> List[Tuple[float, float]]:
        """
        Get the polar curve (TWA, speed) points for a given TWS.
        
        Args:
            tws: True Wind Speed in knots
            
        Returns:
            List of (twa, speed) tuples
        """
        curve = []
        for twa in self.polar.twa_rows:
            speed = self.get_target_speed(tws, twa)
            if speed is not None:
                curve.append((twa, speed))
        return curve
