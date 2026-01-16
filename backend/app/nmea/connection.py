"""Async NMEA connection with TCP and file replay support."""
import asyncio
import time
from typing import Optional, Callable, AsyncIterator
from pathlib import Path
from app.config import settings
from app.nmea.parser import NmeaParser
from app.models import DataPoint, Calibration
import logging

logger = logging.getLogger(__name__)


class NmeaConnection:
    """Manages NMEA data connection (TCP or file replay)."""
    
    def __init__(
        self,
        on_data: Callable[[DataPoint], None],
        calibration: Optional[Calibration] = None
    ):
        self.on_data = on_data
        self.parser = NmeaParser(calibration)
        self.connected = False
        self.mode: str = "disconnected"  # "live", "replay", "disconnected"
        self._reader: Optional[asyncio.StreamReader] = None
        self._writer: Optional[asyncio.StreamWriter] = None
        self._replay_task: Optional[asyncio.Task] = None
        self._reconnect_task: Optional[asyncio.Task] = None
        self._stop_event = asyncio.Event()
    
    async def connect(self) -> bool:
        """Connect to NMEA source (TCP or file replay)."""
        if settings.nmea_replay_file:
            return await self._connect_file_replay()
        else:
            return await self._connect_tcp()
    
    async def _connect_tcp(self) -> bool:
        """Connect to TCP NMEA stream."""
        try:
            self._reader, self._writer = await asyncio.wait_for(
                asyncio.open_connection(settings.nmea_host, settings.nmea_port),
                timeout=5.0
            )
            self.connected = True
            self.mode = "live"
            logger.info(f"Connected to NMEA TCP {settings.nmea_host}:{settings.nmea_port}")
            
            # Start reading task
            asyncio.create_task(self._read_tcp_loop())
            
            return True
        except (asyncio.TimeoutError, OSError) as e:
            logger.error(f"Failed to connect to NMEA TCP: {e}")
            self.connected = False
            self.mode = "disconnected"
            
            # Schedule reconnection
            if settings.nmea_auto_connect:
                asyncio.create_task(self._reconnect_loop())
            
            return False
    
    async def _connect_file_replay(self) -> bool:
        """Connect to file replay mode."""
        file_path = Path(settings.nmea_replay_file)
        if not file_path.exists():
            logger.error(f"NMEA replay file not found: {file_path}")
            return False
        
        self.connected = True
        self.mode = "replay"
        logger.info(f"Starting NMEA file replay: {file_path}")
        
        # Start replay task
        self._replay_task = asyncio.create_task(self._replay_file_loop(file_path))
        
        return True
    
    async def _read_tcp_loop(self):
        """Read loop for TCP connection."""
        buffer = b""
        try:
            while self.connected and not self._stop_event.is_set():
                try:
                    data = await asyncio.wait_for(
                        self._reader.read(4096),
                        timeout=1.0
                    )
                    if not data:
                        break
                    
                    buffer += data
                    
                    # Process complete sentences
                    while b'\n' in buffer or b'\r' in buffer:
                        # Find line ending
                        if b'\r\n' in buffer:
                            line_end = buffer.find(b'\r\n')
                            line = buffer[:line_end].decode('ascii', errors='ignore')
                            buffer = buffer[line_end + 2:]
                        elif b'\n' in buffer:
                            line_end = buffer.find(b'\n')
                            line = buffer[:line_end].decode('ascii', errors='ignore')
                            buffer = buffer[line_end + 1:]
                        elif b'\r' in buffer:
                            line_end = buffer.find(b'\r')
                            line = buffer[:line_end].decode('ascii', errors='ignore')
                            buffer = buffer[line_end + 1:]
                        else:
                            break
                        
                        # Process sentence
                        if line.startswith('$') or line.startswith('!'):
                            await self._process_sentence(line)
                
                except asyncio.TimeoutError:
                    continue
                except Exception as e:
                    logger.error(f"Error reading TCP data: {e}")
                    break
        
        except Exception as e:
            logger.error(f"TCP read loop error: {e}")
        finally:
            self.connected = False
            self.mode = "disconnected"
            if self._writer:
                self._writer.close()
                await self._writer.wait_closed()
    
    async def _replay_file_loop(self, file_path: Path):
        """Replay NMEA file at approximately real-time rate (loops continuously)."""
        try:
            with open(file_path, 'r') as f:
                lines = f.readlines()
            
            # Calculate timing (assume 10Hz = 0.1s per line)
            delay = 0.1
            loop_count = 0
            
            while not self._stop_event.is_set():
                loop_count += 1
                logger.info(f"Starting NMEA file replay loop {loop_count}")
                start_time = time.time()
                
                for i, line in enumerate(lines):
                    if self._stop_event.is_set():
                        break
                    
                    line = line.strip()
                    if line and (line.startswith('$') or line.startswith('!')):
                        await self._process_sentence(line)
                        
                        # Maintain timing
                        elapsed = time.time() - start_time
                        expected = i * delay
                        sleep_time = max(0, expected - elapsed)
                        await asyncio.sleep(sleep_time)
                
                # Small delay before looping
                await asyncio.sleep(1.0)
            
            logger.info("NMEA file replay stopped")
            self.connected = False
            self.mode = "disconnected"
        
        except Exception as e:
            logger.error(f"File replay error: {e}")
            self.connected = False
            self.mode = "disconnected"
    
    async def _process_sentence(self, sentence: str):
        """Process a single NMEA sentence."""
        timestamp = time.time()
        data_point = self.parser.parse_sentence(sentence, timestamp)
        
        if data_point:
            # Calculate derived values
            self.parser.calculate_true_wind()
            self.parser.calculate_current()
            
            # Call callback (await if it's a coroutine)
            import asyncio
            result = self.on_data(self.parser.current_data)
            if asyncio.iscoroutine(result):
                await result
    
    async def _reconnect_loop(self):
        """Reconnection loop with exponential backoff."""
        if self._reconnect_task and not self._reconnect_task.done():
            return  # Already reconnecting
        
        self._reconnect_task = asyncio.create_task(self._do_reconnect())
    
    async def _do_reconnect(self):
        """Perform reconnection attempts."""
        wait_time = settings.nmea_reconnect_interval
        
        while not self.connected and not self._stop_event.is_set():
            await asyncio.sleep(wait_time)
            logger.info(f"Attempting to reconnect to NMEA...")
            
            if await self._connect_tcp():
                break
            
            # Exponential backoff (max 60 seconds)
            wait_time = min(wait_time * 2, 60)
    
    async def disconnect(self):
        """Disconnect from NMEA source."""
        self._stop_event.set()
        self.connected = False
        self.mode = "disconnected"
        
        if self._writer:
            self._writer.close()
            await self._writer.wait_closed()
        
        if self._replay_task:
            self._replay_task.cancel()
            try:
                await self._replay_task
            except asyncio.CancelledError:
                pass
        
        if self._reconnect_task:
            self._reconnect_task.cancel()
            try:
                await self._reconnect_task
            except asyncio.CancelledError:
                pass
