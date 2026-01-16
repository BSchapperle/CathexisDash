"""WebSocket broadcast manager for pub/sub pattern."""
import asyncio
from typing import Set
from fastapi import WebSocket
from app.models import DataPoint
import json
import logging

logger = logging.getLogger(__name__)


class BroadcastManager:
    """Manages WebSocket connections and broadcasts."""
    
    def __init__(self):
        self.connections: Set[WebSocket] = set()
        self._lock = asyncio.Lock()
    
    async def connect(self, websocket: WebSocket):
        """Add a WebSocket connection."""
        await websocket.accept()
        async with self._lock:
            self.connections.add(websocket)
        logger.info(f"WebSocket connected. Total connections: {len(self.connections)}")
    
    async def disconnect(self, websocket: WebSocket):
        """Remove a WebSocket connection."""
        async with self._lock:
            self.connections.discard(websocket)
        logger.info(f"WebSocket disconnected. Total connections: {len(self.connections)}")
    
    async def broadcast_data(self, data: DataPoint):
        """Broadcast data point to all connected clients."""
        if not self.connections:
            return
        
        logger.info(f"Broadcasting to {len(self.connections)} connections")
        
        # Convert to JSON
        message = {
            "type": "data",
            "timestamp": data.timestamp,
            "data": data.model_dump(exclude_none=True)
        }
        
        # Send to all connections (remove dead ones)
        dead_connections = set()
        
        async with self._lock:
            connections_copy = self.connections.copy()
        
        for websocket in connections_copy:
            try:
                await websocket.send_json(message)
            except Exception as e:
                logger.warning(f"Error sending to WebSocket: {e}")
                dead_connections.add(websocket)
        
        # Remove dead connections
        if dead_connections:
            async with self._lock:
                self.connections -= dead_connections
    
    async def broadcast_status(self, status: dict):
        """Broadcast status update to all connected clients."""
        if not self.connections:
            return
        
        message = {
            "type": "status",
            **status
        }
        
        dead_connections = set()
        
        async with self._lock:
            connections_copy = self.connections.copy()
        
        for websocket in connections_copy:
            try:
                await websocket.send_json(message)
            except Exception as e:
                logger.warning(f"Error sending status to WebSocket: {e}")
                dead_connections.add(websocket)
        
        if dead_connections:
            async with self._lock:
                self.connections -= dead_connections
