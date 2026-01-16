"""Tests for polar loading and interpolation."""
import pytest
from pathlib import Path
from app.polar.loader import load_polar_file, PolarData
from app.polar.interpolation import PolarInterpolator


# Sample polar data for testing
SAMPLE_POLAR_DATA = """! Test polar data
twa/tws\t6\t8\t10\t12\t16\t20
40\t4.5\t5.2\t5.8\t6.2\t6.5\t6.6
45\t4.8\t5.5\t6.1\t6.5\t6.8\t6.9
52\t5.2\t5.9\t6.5\t6.9\t7.2\t7.3
60\t5.5\t6.2\t6.8\t7.2\t7.5\t7.6
75\t5.8\t6.5\t7.1\t7.5\t7.8\t7.9
90\t5.9\t6.6\t7.2\t7.6\t7.9\t8.0
110\t6.0\t6.7\t7.3\t7.7\t8.0\t8.1
120\t6.1\t6.8\t7.4\t7.8\t8.1\t8.2
135\t5.8\t6.5\t7.1\t7.5\t7.8\t7.9
150\t5.2\t5.9\t6.5\t6.9\t7.2\t7.3
165\t4.6\t5.3\t5.9\t6.3\t6.6\t6.7
180\t4.0\t4.7\t5.3\t5.7\t6.0\t6.1
"""


class TestPolarLoader:
    """Test cases for polar file loading."""

    def test_parse_expedition_format(self, tmp_path):
        """Test parsing Expedition .pol format."""
        polar_file = tmp_path / "test.pol"
        polar_file.write_text(SAMPLE_POLAR_DATA)
        
        polar_data = load_polar_file(str(polar_file))
        
        assert polar_data is not None
        assert len(polar_data.tws_columns) == 6
        assert 6 in polar_data.tws_columns
        assert 20 in polar_data.tws_columns

    def test_parse_real_polar_file(self):
        """Test parsing the real Cathexis polar file."""
        polar_path = Path(__file__).parent.parent.parent / "test_data" / "cathexis.pol"
        
        if polar_path.exists():
            polar_data = load_polar_file(str(polar_path))
            
            assert polar_data is not None
            assert len(polar_data.tws_columns) > 0
            assert len(polar_data.twa_rows) > 0


class TestPolarInterpolation:
    """Test cases for polar interpolation."""

    def setup_method(self):
        """Set up interpolator with test data."""
        # Create polar data manually
        tws_columns = [6, 8, 10, 12, 16, 20]
        twa_rows = [40, 45, 52, 60, 75, 90, 110, 120, 135, 150, 165, 180]
        
        # speeds[twa_idx][tws_idx]
        speeds = [
            [4.5, 5.2, 5.8, 6.2, 6.5, 6.6],  # 40
            [4.8, 5.5, 6.1, 6.5, 6.8, 6.9],  # 45
            [5.2, 5.9, 6.5, 6.9, 7.2, 7.3],  # 52
            [5.5, 6.2, 6.8, 7.2, 7.5, 7.6],  # 60
            [5.8, 6.5, 7.1, 7.5, 7.8, 7.9],  # 75
            [5.9, 6.6, 7.2, 7.6, 7.9, 8.0],  # 90
            [6.0, 6.7, 7.3, 7.7, 8.0, 8.1],  # 110
            [6.1, 6.8, 7.4, 7.8, 8.1, 8.2],  # 120
            [5.8, 6.5, 7.1, 7.5, 7.8, 7.9],  # 135
            [5.2, 5.9, 6.5, 6.9, 7.2, 7.3],  # 150
            [4.6, 5.3, 5.9, 6.3, 6.6, 6.7],  # 165
            [4.0, 4.7, 5.3, 5.7, 6.0, 6.1],  # 180
        ]
        
        polar_data = PolarData(
            name="Test Polar",
            tws_columns=tws_columns,
            twa_rows=twa_rows,
            speeds=speeds
        )
        self.interpolator = PolarInterpolator(polar_data)

    def test_exact_lookup(self):
        """Test looking up exact values in polar."""
        target = self.interpolator.get_target_speed(10, 45)
        assert abs(target - 6.1) < 0.01

    def test_tws_interpolation(self):
        """Test interpolation between TWS values."""
        # Between 10 and 12 knots at 45 degrees
        target = self.interpolator.get_target_speed(11, 45)
        
        # Should be between 6.1 and 6.5
        assert 6.1 < target < 6.5

    def test_twa_interpolation(self):
        """Test interpolation between TWA values."""
        # Between 45 and 52 degrees at 10 knots
        target = self.interpolator.get_target_speed(10, 48)
        
        # Should be between 6.1 and 6.5
        assert 6.1 < target < 6.5

    def test_bilinear_interpolation(self):
        """Test interpolation in both dimensions."""
        target = self.interpolator.get_target_speed(11, 48)
        
        # Should be reasonable value
        assert 6.0 < target < 7.0

    def test_optimal_vmg_upwind(self):
        """Test finding optimal upwind VMG angle."""
        result = self.interpolator.get_optimal_vmg(10, upwind=True)
        
        # Should be a reasonable upwind angle
        assert result is not None
        optimal_twa, vmg = result
        assert 35 <= optimal_twa <= 65

    def test_optimal_vmg_downwind(self):
        """Test finding optimal downwind VMG angle."""
        result = self.interpolator.get_optimal_vmg(10, upwind=False)
        
        # Should be a reasonable downwind angle
        assert result is not None
        optimal_twa, vmg = result
        assert 130 <= optimal_twa <= 180

    def test_vmg_positive_upwind(self):
        """Test VMG is positive for upwind."""
        result = self.interpolator.get_optimal_vmg(10, upwind=True)
        
        assert result is not None
        optimal_twa, vmg = result
        # VMG should be positive for upwind
        assert vmg > 0

    def test_out_of_range_tws(self):
        """Test handling of TWS outside polar range."""
        # Below range
        target_low = self.interpolator.get_target_speed(4, 45)
        # Should clamp to first value
        assert target_low is not None
        
        # Above range
        target_high = self.interpolator.get_target_speed(25, 45)
        assert target_high is not None

    def test_out_of_range_twa(self):
        """Test handling of TWA outside polar range."""
        # Very close-hauled (below 40)
        target = self.interpolator.get_target_speed(10, 35)
        assert target is not None
    
    def test_polar_curve(self):
        """Test getting a polar curve for a TWS."""
        curve = self.interpolator.get_polar_curve(10)
        
        assert len(curve) > 0
        # All speeds should be positive
        for twa, speed in curve:
            assert speed > 0
