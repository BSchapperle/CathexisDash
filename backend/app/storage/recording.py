"""Recording service for capturing race data."""
import asyncio
import logging
import time
import uuid
from typing import Optional, List
from collections import deque
from .database import Database, get_database
from ..models import DataPoint

logger = logging.getLogger(__name__)


class RecordingService:
    """Manages race recording with batch inserts."""
    
    def __init__(self, database: Database):
        self.database = database
        self.current_race_id: Optional[str] = None
        self.is_recording: bool = False
        self._buffer: deque = deque(maxlen=1000)  # Buffer up to 1000 data points
        self._batch_task: Optional[asyncio.Task] = None
        self._batch_interval: float = 0.1  # Batch insert every 100ms (10Hz)
    
    @property
    def recording(self) -> bool:
        """Check if currently recording."""
        return self.is_recording
    
    @property
    def race_id(self) -> Optional[str]:
        """Get current race ID."""
        return self.current_race_id
    
    async def create_race(
        self,
        name: str,
        boat_id: str = "default",
        event: Optional[str] = None,
        location: Optional[str] = None,
        notes: Optional[str] = None
    ) -> dict:
        """Create a new race record."""
        race_id = str(uuid.uuid4())
        now = int(time.time())
        
        await self.database.execute("""
            INSERT INTO races (id, boat_id, name, event, location, notes, data_status, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)
        """, (race_id, boat_id, name, event, location, notes, now, now))
        await self.database.commit()
        
        logger.info(f"Created race: {race_id} - {name}")
        
        return {
            "id": race_id,
            "boat_id": boat_id,
            "name": name,
            "event": event,
            "location": location,
            "notes": notes,
            "data_status": "pending",
            "created_at": now
        }
    
    async def start_recording(self, race_id: str) -> bool:
        """Start recording data for a race."""
        if self.is_recording:
            logger.warning("Already recording")
            return False
        
        # Verify race exists
        row = await self.database.fetchone(
            "SELECT id, data_status FROM races WHERE id = ?", (race_id,)
        )
        if not row:
            raise ValueError(f"Race not found: {race_id}")
        
        # Update race status
        now = int(time.time())
        await self.database.execute("""
            UPDATE races 
            SET data_status = 'recording', start_time = ?, updated_at = ?
            WHERE id = ?
        """, (now, now, race_id))
        await self.database.commit()
        
        self.current_race_id = race_id
        self.is_recording = True
        self._buffer.clear()
        
        # Start batch insert task
        self._batch_task = asyncio.create_task(self._batch_insert_loop())
        
        logger.info(f"Started recording race: {race_id}")
        return True
    
    async def stop_recording(self) -> Optional[dict]:
        """Stop recording and return race summary."""
        if not self.is_recording:
            logger.warning("Not currently recording")
            return None
        
        race_id = self.current_race_id
        
        # Stop batch insert task
        self.is_recording = False
        if self._batch_task:
            self._batch_task.cancel()
            try:
                await self._batch_task
            except asyncio.CancelledError:
                pass
            self._batch_task = None
        
        # Flush remaining buffer
        await self._flush_buffer()
        
        # Update race status
        now = int(time.time())
        await self.database.execute("""
            UPDATE races 
            SET data_status = 'complete', end_time = ?, updated_at = ?
            WHERE id = ?
        """, (now, now, race_id))
        await self.database.commit()
        
        self.current_race_id = None
        
        # Get race summary
        summary = await self.get_race_summary(race_id)
        
        logger.info(f"Stopped recording race: {race_id}")
        return summary
    
    async def record_data(self, data: DataPoint) -> None:
        """Add a data point to the recording buffer."""
        if not self.is_recording:
            return
        
        self._buffer.append(data)
    
    async def _batch_insert_loop(self) -> None:
        """Background task for batch inserting data."""
        while self.is_recording:
            await asyncio.sleep(self._batch_interval)
            await self._flush_buffer()
    
    async def _flush_buffer(self) -> None:
        """Insert buffered data points into database."""
        if not self._buffer:
            return
        
        # Extract all data points
        data_points = []
        while self._buffer:
            data_points.append(self._buffer.popleft())
        
        if not data_points:
            return
        
        # Prepare batch insert
        values = []
        for dp in data_points:
            values.append((
                self.current_race_id,
                int(dp.timestamp * 1000),  # Convert to milliseconds
                dp.latitude,
                dp.longitude,
                dp.sog,
                dp.stw,
                dp.cog,
                dp.hdg,
                dp.tws,
                dp.twa,
                dp.twd,
                dp.aws,
                dp.awa,
                dp.vmg,
                dp.target_speed,
                dp.performance_pct,
                dp.current_set,
                dp.current_drift,
                None,  # heel - not currently captured
                dp.depth,
                dp.twa_delta,
                0  # quality_flags
            ))
        
        await self.database.executemany("""
            INSERT INTO data_full (
                race_id, timestamp, lat, lon, sog, stw, cog, hdg,
                tws, twa, twd, aws, awa, vmg, target_speed, performance_pct,
                current_set, current_drift, heel, depth, twa_delta, quality_flags
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, values)
        await self.database.commit()
        
        logger.debug(f"Batch inserted {len(values)} data points")
    
    async def get_race_summary(self, race_id: str) -> Optional[dict]:
        """Get summary statistics for a race."""
        row = await self.database.fetchone("""
            SELECT 
                r.id, r.name, r.event, r.location, r.start_time, r.end_time,
                r.data_status, r.notes,
                COUNT(d.id) as data_points,
                MIN(d.timestamp) as first_timestamp,
                MAX(d.timestamp) as last_timestamp,
                AVG(d.stw) as avg_stw,
                AVG(d.tws) as avg_tws,
                AVG(d.performance_pct) as avg_performance
            FROM races r
            LEFT JOIN data_full d ON r.id = d.race_id
            WHERE r.id = ?
            GROUP BY r.id
        """, (race_id,))
        
        if not row:
            return None
        
        return {
            "id": row[0],
            "name": row[1],
            "event": row[2],
            "location": row[3],
            "start_time": row[4],
            "end_time": row[5],
            "data_status": row[6],
            "notes": row[7],
            "data_points": row[8] or 0,
            "first_timestamp": row[9],
            "last_timestamp": row[10],
            "avg_stw": round(row[11], 2) if row[11] else None,
            "avg_tws": round(row[12], 2) if row[12] else None,
            "avg_performance": round(row[13], 1) if row[13] else None
        }
    
    async def list_races(self, limit: int = 50, offset: int = 0) -> List[dict]:
        """List all races with summary info."""
        rows = await self.database.fetchall("""
            SELECT 
                r.id, r.boat_id, r.name, r.event, r.location, 
                r.start_time, r.end_time, r.data_status, r.created_at,
                (SELECT COUNT(*) FROM data_full WHERE race_id = r.id) as data_points
            FROM races r
            ORDER BY r.created_at DESC
            LIMIT ? OFFSET ?
        """, (limit, offset))
        
        return [{
            "id": row[0],
            "boat_id": row[1],
            "name": row[2],
            "event": row[3],
            "location": row[4],
            "start_time": row[5],
            "end_time": row[6],
            "data_status": row[7],
            "created_at": row[8],
            "data_points": row[9]
        } for row in rows]
    
    async def get_race(self, race_id: str) -> Optional[dict]:
        """Get a single race by ID."""
        return await self.get_race_summary(race_id)
    
    async def delete_race(self, race_id: str) -> bool:
        """Delete a race and all associated data."""
        row = await self.database.fetchone(
            "SELECT id FROM races WHERE id = ?", (race_id,)
        )
        if not row:
            return False
        
        # Delete race (cascades to data_full, snapshots, etc.)
        await self.database.execute("DELETE FROM races WHERE id = ?", (race_id,))
        await self.database.commit()
        
        logger.info(f"Deleted race: {race_id}")
        return True


# Global recording service instance
_recording_service: Optional[RecordingService] = None


async def init_recording_service(database: Database) -> RecordingService:
    """Initialize the recording service."""
    global _recording_service
    _recording_service = RecordingService(database)
    return _recording_service


def get_recording_service() -> Optional[RecordingService]:
    """Get the current recording service."""
    return _recording_service
