"""Tests for calculation modules."""
import pytest
import math
from app.calculations.true_wind import calculate_true_wind
from app.calculations.current import calculate_current
from app.calculations.performance import calculate_vmg
from app.calculations.tactics import (
    normalize_angle, angle_diff, haversine_distance, Position,
    calculate_bearing, detect_tack, detect_gybe,
    calculate_lift_header, is_upwind
)


class TestTrueWind:
    """Test cases for true wind calculations."""

    def test_true_wind_close_hauled_port(self):
        """Test true wind calculation when close-hauled on port."""
        # Apparent wind from starboard, sailing on port tack
        aws = 15.0  # knots
        awa = -45   # degrees (starboard)
        stw = 6.5   # knots
        hdg = 270   # degrees
        
        # Function signature: calculate_true_wind(awa, aws, stw, hdg)
        # Returns: (twa, tws, twd)
        result = calculate_true_wind(awa, aws, stw, hdg)
        
        assert result is not None
        twa, tws, twd = result
        
        # TWS should be close to AWS but can be less or slightly more
        assert tws > 0
        # TWA should be a reasonable value
        assert -180 <= twa <= 180
        # TWD should be reasonable (hdg + twa approx)
        assert 0 <= twd <= 360

    def test_true_wind_running(self):
        """Test true wind calculation when running."""
        aws = 10.0
        awa = 170   # near dead downwind
        stw = 7.0
        hdg = 180
        
        # Function signature: calculate_true_wind(awa, aws, stw, hdg)
        result = calculate_true_wind(awa, aws, stw, hdg)
        
        assert result is not None
        twa, tws, twd = result
        
        # TWS should be positive and reasonable
        assert tws > 0
        # TWA should be near downwind
        assert abs(twa) > 90

    def test_true_wind_zero_boat_speed(self):
        """Test true wind equals apparent wind when stationary."""
        aws = 12.0
        awa = 90
        stw = 0.0
        hdg = 0
        
        # Function signature: calculate_true_wind(awa, aws, stw, hdg)
        result = calculate_true_wind(awa, aws, stw, hdg)
        
        assert result is not None
        twa, tws, twd = result
        
        # Should be approximately equal to apparent
        assert abs(tws - aws) < 0.5
        assert abs(twa - awa) < 5


class TestCurrent:
    """Test cases for current calculations."""

    def test_current_calculation(self):
        """Test basic current calculation from vectors."""
        sog = 6.0   # Speed over ground
        cog = 270   # Course over ground
        stw = 5.5   # Speed through water
        hdg = 275   # Heading
        
        result = calculate_current(sog, cog, stw, hdg)
        
        assert result is not None
        current_set, current_drift = result
        
        # Current should be reasonable
        assert 0 <= current_set <= 360
        assert current_drift >= 0

    def test_no_current(self):
        """Test when there's no current (COG=HDG, SOG=STW)."""
        sog = 6.0
        cog = 270
        stw = 6.0
        hdg = 270
        
        result = calculate_current(sog, cog, stw, hdg)
        
        if result:
            current_set, current_drift = result
            # Drift should be very small
            assert current_drift < 0.5


class TestVMG:
    """Test cases for VMG calculations."""

    def test_vmg_upwind(self):
        """Test VMG calculation when sailing upwind."""
        stw = 6.0
        twa = 45  # Close hauled
        
        vmg = calculate_vmg(stw, twa)
        
        # VMG = STW * cos(TWA)
        expected = 6.0 * math.cos(math.radians(45))
        assert abs(vmg - expected) < 0.01

    def test_vmg_downwind(self):
        """Test VMG calculation when sailing downwind."""
        stw = 7.0
        twa = 150  # Running
        
        vmg = calculate_vmg(stw, twa)
        
        # VMG = STW * cos(TWA) - negative for downwind
        expected = 7.0 * math.cos(math.radians(150))
        assert abs(vmg - expected) < 0.01

    def test_vmg_beam_reach(self):
        """Test VMG is zero on beam reach."""
        stw = 7.0
        twa = 90
        
        vmg = calculate_vmg(stw, twa)
        
        assert abs(vmg) < 0.01


class TestTactics:
    """Test cases for tactical calculations."""

    def test_normalize_angle(self):
        """Test angle normalization to 0-360."""
        assert normalize_angle(0) == 0
        assert normalize_angle(360) == 0
        assert normalize_angle(-90) == 270
        assert normalize_angle(450) == 90

    def test_angle_diff(self):
        """Test signed angle difference."""
        assert abs(angle_diff(350, 10) - (-20)) < 0.01
        assert abs(angle_diff(10, 350) - 20) < 0.01
        assert abs(angle_diff(90, 270) - (-180)) < 0.01

    def test_haversine_distance(self):
        """Test distance calculation between two points."""
        # Known distance: roughly 1nm
        pos1 = Position(lat=41.0, lon=-72.0)
        pos2 = Position(lat=41.0167, lon=-72.0)  # ~1nm north
        
        distance = haversine_distance(pos1, pos2)
        
        # Should be approximately 1nm
        assert abs(distance - 1.0) < 0.1

    def test_calculate_bearing(self):
        """Test bearing calculation."""
        pos1 = Position(lat=41.0, lon=-72.0)
        pos2 = Position(lat=42.0, lon=-72.0)  # Due north
        
        bearing = calculate_bearing(pos1, pos2)
        
        # Should be approximately 0 (north)
        assert bearing < 5 or bearing > 355

    def test_detect_tack(self):
        """Test tack detection."""
        # Crossing from port to starboard
        assert detect_tack(-40, 40) == True
        # Not crossing
        assert detect_tack(-40, -45) == False
        # Gybe, not tack
        assert detect_tack(150, -150) == False

    def test_detect_gybe(self):
        """Test gybe detection."""
        # Crossing dead downwind
        assert detect_gybe(150, -150) == True
        # Not crossing
        assert detect_gybe(140, 145) == False
        # Tack, not gybe
        assert detect_tack(-40, 40) == True
        assert detect_gybe(-40, 40) == False

    def test_lift_header(self):
        """Test lift/header calculation."""
        # Right shift (clockwise)
        result = calculate_lift_header(current_twd=10, reference_twd=0, twa=40)
        assert result is not None
        shift, is_lift = result
        assert abs(shift - 10) < 0.5
        
        # Left shift (counter-clockwise)
        result = calculate_lift_header(current_twd=350, reference_twd=0, twa=40)
        assert result is not None
        shift, is_lift = result
        assert abs(shift - 10) < 0.5


class TestIsUpwind:
    """Test is_upwind helper."""

    def test_upwind(self):
        """Test upwind detection."""
        assert is_upwind(40) == True
        assert is_upwind(-45) == True
        assert is_upwind(60) == True

    def test_downwind(self):
        """Test downwind detection."""
        assert is_upwind(140) == False
        assert is_upwind(-150) == False
        assert is_upwind(180) == False

    def test_reaching(self):
        """Test reaching detection."""
        assert is_upwind(90) == False
        assert is_upwind(100) == False
