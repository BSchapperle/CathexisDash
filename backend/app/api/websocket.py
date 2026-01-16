"""WebSocket endpoint for live data streaming."""
from fastapi import WebSocket, WebSocketDisconnect
from app.services.broadcast import BroadcastManager
import logging

logger = logging.getLogger(__name__)


async def websocket_endpoint(websocket: WebSocket, broadcast: BroadcastManager):
    """WebSocket endpoint for live data."""
    await broadcast.connect(websocket)
    
    try:
        # Send initial status
        await websocket.send_json({
            "type": "status",
            "message": "connected"
        })
        
        # Keep connection alive
        while True:
            # Wait for any message (ping/pong or subscription)
            try:
                data = await websocket.receive_json()
                
                # Handle subscription requests
                if data.get("type") == "subscribe":
                    channels = data.get("channels", [])
                    await websocket.send_json({
                        "type": "subscribed",
                        "channels": channels
                    })
            
            except WebSocketDisconnect:
                break
            except Exception as e:
                logger.error(f"WebSocket error: {e}")
                break
    
    except WebSocketDisconnect:
        pass
    finally:
        await broadcast.disconnect(websocket)
