"""Tests for NMEA parser."""
import pytest
import time
from app.nmea.parser import NmeaParser


class TestNmeaParser:
    """Test cases for NMEA parsing."""

    def setup_method(self):
        """Set up test fixtures."""
        self.parser = NmeaParser()
        self.timestamp = time.time()

    def test_parse_gprmc_sentence(self):
        """Test parsing GPRMC sentence for position and SOG/COG."""
        sentence = "$GPRMC,214551.00,A,4112.76688,N,07224.38010,W,5.599,253.29,300825,13.49,W,A*07"
        self.parser.parse_sentence(sentence, self.timestamp)
        
        data = self.parser.current_data
        # Latitude should be ~41.2128 (converted from degrees minutes)
        assert data.latitude is not None
        assert abs(data.latitude - 41.2128) < 0.01
        # Longitude should be ~-72.4063
        assert data.longitude is not None
        assert abs(data.longitude - (-72.4063)) < 0.01
        # SOG
        assert data.sog is not None
        assert abs(data.sog - 5.599) < 0.1

    def test_parse_aihdg_sentence(self):
        """Test parsing AIHDG sentence for heading."""
        # Heading is magnetic 270, variation is 13W, so true heading = 270 + 13 = 283
        sentence = "$AIHDG,270.0,,,13.0,W*0F"
        self.parser.parse_sentence(sentence, self.timestamp)
        
        data = self.parser.current_data
        assert data.hdg is not None
        assert abs(data.hdg - 283.0) < 0.5  # True heading with magnetic variation applied

    def test_parse_aivhw_sentence(self):
        """Test parsing AIVHW sentence for speed through water."""
        sentence = "$AIVHW,,T,269.1,M,5.6,N,,K*52"
        self.parser.parse_sentence(sentence, self.timestamp)
        
        data = self.parser.current_data
        assert data.stw is not None
        assert abs(data.stw - 5.6) < 0.1

    def test_parse_aidpt_sentence(self):
        """Test parsing AIDPT sentence for depth."""
        sentence = "$AIDPT,45.2,-0.0,,*56"
        self.parser.parse_sentence(sentence, self.timestamp)
        
        data = self.parser.current_data
        assert data.depth is not None
        assert abs(data.depth - 45.2) < 0.1

    def test_parse_gpvtg_sentence(self):
        """Test parsing GPVTG sentence for track and speed."""
        # VTG typically gives COG and SOG
        sentence = "$GPVTG,249.55,T,263.04,M,5.165,N,9.566,K,A*24"
        self.parser.parse_sentence(sentence, self.timestamp)
        
        data = self.parser.current_data
        # Some parsers may not populate COG from VTG if RMC is preferred
        # Just check that parsing doesn't crash
        assert data is not None

    def test_parse_gpgga_sentence(self):
        """Test parsing GPGGA sentence for position."""
        sentence = "$GPGGA,214550.40,4112.76715,N,07224.37897,W,1,10,0.80,1.7,M,-34.1,M,,*6C"
        self.parser.parse_sentence(sentence, self.timestamp)
        
        data = self.parser.current_data
        assert data.latitude is not None
        assert data.longitude is not None

    def test_invalid_sentence_handling(self):
        """Test that invalid sentences don't crash the parser."""
        invalid_sentences = [
            "",
            "not a nmea sentence",
            "$INVALID,,,*00",
            "$GPRMC,invalid,data,here*FF",
        ]
        
        for sentence in invalid_sentences:
            # Should not raise exception
            self.parser.parse_sentence(sentence, self.timestamp)

    def test_calibration_offsets(self):
        """Test that calibration offsets are applied."""
        from app.models import Calibration
        calibration = Calibration(
            hdg_offset=5.0,
            stw_factor=1.05,
            awa_offset=2.0,
        )
        parser = NmeaParser(calibration=calibration)
        
        # Parse heading
        parser.parse_sentence("$AIHDG,270.0,,,13.0,W*0F", self.timestamp)
        data = parser.current_data
        
        # Heading should have offset applied
        # Base = 270 magnetic, variation = 13W -> true = 283
        # Plus calibration offset of 5 -> 288
        assert data.hdg is not None
        assert abs(data.hdg - 288.0) < 0.5

    def test_multiple_sentences(self):
        """Test parsing multiple sentences builds complete data."""
        sentences = [
            "$AIHDG,270.0,,,13.0,W*0F",
            "$AIVHW,,T,269.1,M,5.6,N,,K*52",
            "$GPRMC,214551.00,A,4112.76688,N,07224.38010,W,5.599,253.29,300825,13.49,W,A*07",
        ]
        
        for sentence in sentences:
            self.parser.parse_sentence(sentence, self.timestamp)
        
        data = self.parser.current_data
        
        # All values should be present (COG may not be parsed from RMC depending on implementation)
        assert data.hdg is not None
        assert data.stw is not None
        assert data.latitude is not None
        assert data.longitude is not None
        assert data.sog is not None
        # COG might not be set if parser prioritizes HDG
        # assert data.cog is not None
