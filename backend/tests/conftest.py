"""Pytest configuration and fixtures."""
import pytest
import sys
from pathlib import Path

# Add backend to path for imports
backend_path = Path(__file__).parent.parent
sys.path.insert(0, str(backend_path))


@pytest.fixture
def sample_nmea_file():
    """Return path to sample NMEA data."""
    return backend_path.parent / "test_data" / "cathexis_nmea_short.txt"


@pytest.fixture
def sample_polar_file():
    """Return path to sample polar file."""
    return backend_path.parent / "test_data" / "cathexis.pol"
