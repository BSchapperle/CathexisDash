"""Application state manager for current data and history."""
import asyncio
from typing import Optional, List
from collections import deque
from app.models import DataPoint
import time

# Keep last 10 seconds of data at 10Hz = 100 points
HISTORY_SIZE = 100


class StateManager:
    """Manages current data state and recent history."""
    
    def __init__(self):
        self.current: Optional[DataPoint] = None
        self.history: deque = deque(maxlen=HISTORY_SIZE)
        self.last_update: Optional[float] = None
        self._lock = asyncio.Lock()
    
    async def update(self, data: DataPoint):
        """Update current data and add to history."""
        async with self._lock:
            self.current = data
            self.history.append(data)
            self.last_update = time.time()
    
    async def get_current(self) -> Optional[DataPoint]:
        """Get current data point."""
        async with self._lock:
            return self.current
    
    async def get_history(self, seconds: float = 10.0) -> List[DataPoint]:
        """Get recent history (last N seconds)."""
        async with self._lock:
            cutoff_time = time.time() - seconds
            return [
                point for point in self.history
                if point.timestamp >= cutoff_time
            ]
