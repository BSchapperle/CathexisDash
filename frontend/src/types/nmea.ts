/** TypeScript types for NMEA data. */

export interface DataPoint {
  timestamp: number;
  
  // Navigation
  latitude?: number | null;
  longitude?: number | null;
  sog?: number | null;  // Speed over ground (knots)
  cog?: number | null;  // Course over ground (degrees true)
  
  // Speed/Heading
  stw?: number | null;  // Speed through water (knots)
  hdg?: number | null;  // Heading (degrees true)
  
  // Wind (Apparent)
  awa?: number | null;  // Apparent wind angle (degrees, + starboard)
  aws?: number | null;  // Apparent wind speed (knots)
  
  // Wind (True) - calculated
  twa?: number | null;  // True wind angle (degrees)
  tws?: number | null;  // True wind speed (knots)
  twd?: number | null;  // True wind direction (degrees true)
  
  // Depth
  depth?: number | null;  // Depth (meters)
  
  // Current (calculated)
  current_set?: number | null;  // Current direction (degrees true)
  current_drift?: number | null;  // Current speed (knots)
  
  // Quality flags
  gps_valid?: boolean;
  wind_valid?: boolean;
  speed_valid?: boolean;
  heading_valid?: boolean;
}

export interface StatusResponse {
  nmea_connected: boolean;
  nmea_mode: string;
  recording: boolean;
  last_update?: number | null;
}

export interface WebSocketMessage {
  type: 'data' | 'status' | 'subscribed';
  timestamp?: number;
  data?: DataPoint;
  [key: string]: any;
}
