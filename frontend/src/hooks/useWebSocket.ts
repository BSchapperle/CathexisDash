/** WebSocket connection hook for live data. */
import { useEffect, useRef } from 'react';
import { useDataStore } from '../stores/dataStore';

interface DataPoint {
  timestamp: number;
  latitude?: number | null;
  longitude?: number | null;
  sog?: number | null;
  cog?: number | null;
  stw?: number | null;
  hdg?: number | null;
  awa?: number | null;
  aws?: number | null;
  twa?: number | null;
  tws?: number | null;
  twd?: number | null;
  depth?: number | null;
  current_set?: number | null;
  current_drift?: number | null;
  gps_valid?: boolean;
  wind_valid?: boolean;
  speed_valid?: boolean;
  heading_valid?: boolean;
}

interface WebSocketMessage {
  type: 'data' | 'status' | 'subscribed';
  timestamp?: number;
  data?: DataPoint;
  nmea_connected?: boolean;
  nmea_mode?: string;
  recording?: boolean;
}

const WS_URL = import.meta.env.VITE_WS_URL || 'ws://localhost:8000/api/ws/live';

export function useWebSocket() {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const { updateData, updateStatus } = useDataStore();
  const reconnectAttempts = useRef(0);
  const maxReconnectAttempts = 10;
  const baseReconnectDelay = 1000;

  const connect = () => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      return;
    }

    try {
      const ws = new WebSocket(WS_URL);
      
      ws.onopen = () => {
        console.log('WebSocket connected');
        reconnectAttempts.current = 0;
        updateStatus({ nmea_connected: true });
        
        ws.send(JSON.stringify({
          type: 'subscribe',
          channels: ['instruments', 'performance']
        }));
      };

      ws.onmessage = (event) => {
        try {
          const message: WebSocketMessage = JSON.parse(event.data);
          
          if (message.type === 'data' && message.data) {
            updateData(message.data);
            updateStatus({ last_update: message.timestamp || Date.now() });
          } else if (message.type === 'status') {
            updateStatus({
              nmea_connected: message.nmea_connected ?? false,
              nmea_mode: message.nmea_mode || 'disconnected',
              recording: message.recording ?? false,
            });
          }
        } catch (error) {
          console.error('Error parsing WebSocket message:', error);
        }
      };

      ws.onerror = (error) => {
        console.error('WebSocket error:', error);
      };

      ws.onclose = () => {
        console.log('WebSocket disconnected');
        updateStatus({ nmea_connected: false });
        
        if (reconnectAttempts.current < maxReconnectAttempts) {
          const delay = baseReconnectDelay * Math.pow(2, reconnectAttempts.current);
          reconnectAttempts.current++;
          
          reconnectTimeoutRef.current = window.setTimeout(() => {
            connect();
          }, delay);
        }
      };

      wsRef.current = ws;
    } catch (error) {
      console.error('Failed to create WebSocket:', error);
    }
  };

  useEffect(() => {
    connect();

    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  return {
    connected: wsRef.current?.readyState === WebSocket.OPEN,
  };
}
