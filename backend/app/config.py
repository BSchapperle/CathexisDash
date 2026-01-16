"""Configuration management using Pydantic settings."""
from pydantic import BaseModel
from typing import Optional
import os


class Settings(BaseModel):
    """Application settings."""
    
    # Server
    server_host: str = "0.0.0.0"
    server_port: int = 8000
    
    # NMEA
    nmea_host: str = "192.168.1.1"
    nmea_port: int = 39150
    nmea_auto_connect: bool = True
    nmea_reconnect_interval: int = 5
    
    # File replay mode (for development)
    nmea_replay_file: Optional[str] = None  # Path to NMEA file for replay
    
    # Database
    database_path: str = "./data/sailing.db"
    
    # Calibration
    stw_multiplier: float = 1.0
    stw_offset: float = 0.0
    awa_offset: float = 0.0
    hdg_offset: float = 0.0
    
    @classmethod
    def from_env(cls):
        """Load settings from environment variables."""
        return cls(
            server_host=os.getenv("SERVER_HOST", "0.0.0.0"),
            server_port=int(os.getenv("SERVER_PORT", "8000")),
            nmea_host=os.getenv("NMEA_HOST", "192.168.1.1"),
            nmea_port=int(os.getenv("NMEA_PORT", "39150")),
            nmea_auto_connect=os.getenv("NMEA_AUTO_CONNECT", "true").lower() == "true",
            nmea_reconnect_interval=int(os.getenv("NMEA_RECONNECT_INTERVAL", "5")),
            nmea_replay_file=os.getenv("NMEA_REPLAY_FILE"),
            database_path=os.getenv("DATABASE_PATH", "./data/sailing.db"),
            stw_multiplier=float(os.getenv("STW_MULTIPLIER", "1.0")),
            stw_offset=float(os.getenv("STW_OFFSET", "0.0")),
            awa_offset=float(os.getenv("AWA_OFFSET", "0.0")),
            hdg_offset=float(os.getenv("HDG_OFFSET", "0.0")),
        )


settings = Settings.from_env()
