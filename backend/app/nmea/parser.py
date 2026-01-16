"""NMEA sentence parser using pynmea2 with calibration support."""
import pynmea2
from typing import Optional, Dict, Any
from app.models import Calibration, DataPoint
import math


class NmeaParser:
    """Parser for NMEA 0183 sentences with calibration."""
    
    def __init__(self, calibration: Optional[Calibration] = None):
        self.calibration = calibration or Calibration()
        self.current_data = DataPoint(timestamp=0.0)
        self.last_rmc_time: Optional[float] = None
        
    def validate_checksum(self, sentence: str) -> bool:
        """Validate NMEA checksum."""
        try:
            if '*' not in sentence:
                return False
            parts = sentence.split('*')
            if len(parts) != 2:
                return False
            data = parts[0][1:]  # Remove $ and get data
            checksum = int(parts[1][:2], 16)
            
            calculated = 0
            for char in data:
                calculated ^= ord(char)
            
            return calculated == checksum
        except (ValueError, IndexError):
            return False
    
    def parse_sentence(self, sentence: str, timestamp: float) -> Optional[DataPoint]:
        """Parse a single NMEA sentence and update current data."""
        if not self.validate_checksum(sentence):
            return None
        
        try:
            # pynmea2 can handle various talker IDs including "AI"
            msg = pynmea2.parse(sentence, check=False)  # check=False to allow custom talkers
            self.current_data.timestamp = timestamp
            
            # Handle different sentence types by sentence type, not talker
            sentence_type = sentence[3:6] if len(sentence) > 6 else ""
            
            # RMC - Recommended Minimum Navigation
            if sentence_type == "RMC" or isinstance(msg, pynmea2.types.talker.RMC):
                return self._parse_rmc(msg, timestamp)
            # MWV - Wind Speed and Angle
            elif sentence_type == "MWV" or isinstance(msg, pynmea2.types.talker.MWV):
                return self._parse_mwv(msg, timestamp)
            # VHW - Water Speed and Heading
            elif sentence_type == "VHW" or isinstance(msg, pynmea2.types.talker.VHW):
                return self._parse_vhw(msg, timestamp)
            # HDT - Heading True
            elif sentence_type == "HDT" or isinstance(msg, pynmea2.types.talker.HDT):
                return self._parse_hdt(msg, timestamp)
            # HDG - Heading with Deviation/Variation
            elif sentence_type == "HDG" or isinstance(msg, pynmea2.types.talker.HDG):
                return self._parse_hdg(msg, timestamp)
            # DPT - Depth
            elif sentence_type == "DPT" or isinstance(msg, pynmea2.types.talker.DPT):
                return self._parse_dpt(msg, timestamp)
            # GGA - GPS Fix Quality
            elif sentence_type == "GGA" or isinstance(msg, pynmea2.types.talker.GGA):
                return self._parse_gga(msg, timestamp)
            
        except (pynmea2.ParseError, ValueError, AttributeError, IndexError) as e:
            # Log error but don't crash - some sentences might not be parseable
            return None
        
        return None
    
    def _parse_rmc(self, msg: pynmea2.types.talker.RMC, timestamp: float) -> Optional[DataPoint]:
        """Parse RMC sentence (position, SOG, COG)."""
        if msg.status != 'A':
            return None
        
        if msg.latitude and msg.longitude:
            self.current_data.latitude = float(msg.latitude)
            self.current_data.longitude = float(msg.longitude)
            self.current_data.gps_valid = True
        
        if msg.spd_over_grnd:
            self.current_data.sog = float(msg.spd_over_grnd)
            self.current_data.speed_valid = True
        
        if msg.track_true:
            self.current_data.cog = float(msg.track_true)
        
        # Store RMC time for timestamp synchronization
        if msg.datetime:
            self.last_rmc_time = msg.datetime.timestamp()
        
        return self.current_data
    
    def _parse_mwv(self, msg: pynmea2.types.talker.MWV, timestamp: float) -> Optional[DataPoint]:
        """Parse MWV sentence (wind data)."""
        if msg.status != 'A':
            return None
        
        # Apply calibration
        angle = float(msg.wind_angle)
        speed = float(msg.wind_speed)
        
        # Convert speed to knots if needed
        if msg.wind_speed_units == 'M':  # m/s
            speed = speed * 1.944  # Convert to knots
        elif msg.wind_speed_units == 'K':  # km/h
            speed = speed * 0.539957  # Convert to knots
        
        if msg.reference == 'R':  # Apparent wind
            self.current_data.awa = angle + self.calibration.awa_offset
            self.current_data.aws = speed * self.calibration.aws_multiplier
            self.current_data.wind_valid = True
        elif msg.reference == 'T':  # True wind (if provided directly)
            self.current_data.twa = angle
            self.current_data.tws = speed
            self.current_data.wind_valid = True
        
        return self.current_data
    
    def _parse_vhw(self, msg, timestamp: float) -> Optional[DataPoint]:
        """Parse VHW sentence (speed through water, heading)."""
        try:
            # Try standard pynmea2 attributes first
            stw = None
            hdg = None
            
            # pynmea2 uses different attribute names depending on version
            for attr in ['spd_over_water_knots', 'water_speed_knots', 'knots']:
                if hasattr(msg, attr):
                    val = getattr(msg, attr)
                    if val:
                        stw = float(val)
                        break
            
            for attr in ['heading_true', 'true_course', 'hdg_true']:
                if hasattr(msg, attr):
                    val = getattr(msg, attr)
                    if val:
                        hdg = float(val)
                        break
            
            # If pynmea2 didn't parse it, try raw data field access
            if stw is None and hasattr(msg, 'data'):
                # VHW format: ,T,heading_mag,M,speed_kt,N,speed_kmh,K
                # Index: 0=hdg_true, 1=T, 2=hdg_mag, 3=M, 4=speed_kt, 5=N, 6=speed_kmh, 7=K
                data = msg.data
                if len(data) >= 5 and data[4]:
                    try:
                        stw = float(data[4])
                    except ValueError:
                        pass
            
            if stw is not None:
                stw = (stw * self.calibration.stw_multiplier) + self.calibration.stw_offset
                self.current_data.stw = stw
                self.current_data.speed_valid = True
            
            if hdg is not None:
                self.current_data.hdg = hdg + self.calibration.hdg_offset
                self.current_data.heading_valid = True
                
        except (ValueError, AttributeError, IndexError):
            pass
        
        return self.current_data
    
    def _parse_hdt(self, msg: pynmea2.types.talker.HDT, timestamp: float) -> Optional[DataPoint]:
        """Parse HDT sentence (heading true)."""
        if msg.heading:
            self.current_data.hdg = float(msg.heading) + self.calibration.hdg_offset
            self.current_data.heading_valid = True
        
        return self.current_data
    
    def _parse_hdg(self, msg, timestamp: float) -> Optional[DataPoint]:
        """Parse HDG sentence (heading with variation/deviation)."""
        try:
            if hasattr(msg, 'heading') and msg.heading:
                hdg_mag = float(msg.heading)
                # Apply deviation
                if hasattr(msg, 'deviation') and msg.deviation:
                    dev = float(msg.deviation)
                    dev_dir = getattr(msg, 'deviation_dir', 'E')
                    if dev_dir == 'E':
                        hdg_mag += dev
                    elif dev_dir == 'W':
                        hdg_mag -= dev
                
                # Apply variation
                if hasattr(msg, 'variation') and msg.variation:
                    var = float(msg.variation)
                    var_dir = getattr(msg, 'variation_dir', 'E')
                    if var_dir == 'E':
                        hdg_mag += var
                    elif var_dir == 'W':
                        hdg_mag -= var
                
                self.current_data.hdg = hdg_mag + self.calibration.hdg_offset
                self.current_data.heading_valid = True
        except (ValueError, AttributeError):
            pass
        
        return self.current_data
    
    def _parse_dpt(self, msg: pynmea2.types.talker.DPT, timestamp: float) -> Optional[DataPoint]:
        """Parse DPT sentence (depth)."""
        if msg.depth:
            depth = float(msg.depth)
            if msg.offset:
                depth += float(msg.offset)
            self.current_data.depth = depth
        
        return self.current_data
    
    def _parse_gga(self, msg: pynmea2.types.talker.GGA, timestamp: float) -> Optional[DataPoint]:
        """Parse GGA sentence (GPS fix quality)."""
        if msg.latitude and msg.longitude:
            self.current_data.latitude = float(msg.latitude)
            self.current_data.longitude = float(msg.longitude)
            self.current_data.gps_valid = (msg.gps_qual > 0)
        
        return self.current_data
    
    def calculate_true_wind(self) -> Optional[DataPoint]:
        """Calculate true wind from apparent wind, STW, and heading."""
        if (self.current_data.awa is None or 
            self.current_data.aws is None or 
            self.current_data.stw is None or 
            self.current_data.hdg is None):
            return None
        
        # Convert angles to radians
        awa_rad = math.radians(self.current_data.awa)
        hdg_rad = math.radians(self.current_data.hdg)
        
        # Calculate true wind speed and angle
        # TWS = sqrt((AWS * cos(AWA) + STW)² + (AWS * sin(AWA))²)
        tws = math.sqrt(
            (self.current_data.aws * math.cos(awa_rad) + self.current_data.stw) ** 2 +
            (self.current_data.aws * math.sin(awa_rad)) ** 2
        )
        
        # TWA = atan2(AWS * sin(AWA), AWS * cos(AWA) + STW)
        twa_rad = math.atan2(
            self.current_data.aws * math.sin(awa_rad),
            self.current_data.aws * math.cos(awa_rad) + self.current_data.stw
        )
        twa = math.degrees(twa_rad)
        
        # Normalize TWA to -180 to 180
        if twa > 180:
            twa -= 360
        elif twa < -180:
            twa += 360
        
        # TWD = HDG + TWA (normalized to 0-360)
        twd = (self.current_data.hdg + twa) % 360
        
        self.current_data.twa = twa
        self.current_data.tws = tws
        self.current_data.twd = twd
        
        return self.current_data
    
    def calculate_current(self) -> Optional[DataPoint]:
        """Calculate current set and drift from SOG/COG vs STW/HDG."""
        if (self.current_data.sog is None or 
            self.current_data.cog is None or 
            self.current_data.stw is None or 
            self.current_data.hdg is None):
            return None
        
        # Convert to radians
        cog_rad = math.radians(self.current_data.cog)
        hdg_rad = math.radians(self.current_data.hdg)
        
        # Calculate vectors
        sog_x = self.current_data.sog * math.sin(cog_rad)
        sog_y = self.current_data.sog * math.cos(cog_rad)
        stw_x = self.current_data.stw * math.sin(hdg_rad)
        stw_y = self.current_data.stw * math.cos(hdg_rad)
        
        # Current vector = SOG vector - STW vector
        current_x = sog_x - stw_x
        current_y = sog_y - stw_y
        
        # Calculate drift (magnitude) and set (direction)
        drift = math.sqrt(current_x ** 2 + current_y ** 2)
        set_rad = math.atan2(current_x, current_y)
        set_deg = math.degrees(set_rad)
        
        # Normalize to 0-360
        if set_deg < 0:
            set_deg += 360
        
        self.current_data.current_drift = drift
        self.current_data.current_set = set_deg
        
        return self.current_data
