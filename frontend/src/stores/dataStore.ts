/** Zustand store for live instrument data. */
import { create } from 'zustand';

export interface DataPoint {
  timestamp: number;
  
  // Navigation
  latitude?: number | null;
  longitude?: number | null;
  sog?: number | null;
  cog?: number | null;
  
  // Speed/Heading
  stw?: number | null;
  hdg?: number | null;
  
  // Wind (Apparent)
  awa?: number | null;
  aws?: number | null;
  
  // Wind (True)
  twa?: number | null;
  tws?: number | null;
  twd?: number | null;
  
  // Depth
  depth?: number | null;
  
  // Current
  current_set?: number | null;
  current_drift?: number | null;
  
  // Performance metrics
  target_speed?: number | null;
  performance_pct?: number | null;
  vmg?: number | null;
  target_vmg?: number | null;
  vmg_pct?: number | null;
  optimal_twa?: number | null;
  twa_delta?: number | null;
  
  // Quality flags
  gps_valid?: boolean;
  wind_valid?: boolean;
  speed_valid?: boolean;
  heading_valid?: boolean;
}

interface DataStore {
  current: DataPoint | null;
  status: {
    nmea_connected: boolean;
    nmea_mode: string;
    recording: boolean;
    recording_race_id: string | null;
    recording_race_name: string | null;
    last_update: number | null;
    polar_loaded: boolean;
    polar_name: string | null;
  };
  updateData: (data: DataPoint) => void;
  updateStatus: (status: Partial<DataStore['status']>) => void;
}

export const useDataStore = create<DataStore>((set) => ({
  current: null,
  status: {
    nmea_connected: false,
    nmea_mode: 'disconnected',
    recording: false,
    recording_race_id: null,
    recording_race_name: null,
    last_update: null,
    polar_loaded: false,
    polar_name: null,
  },
  updateData: (data) => set({ current: data }),
  updateStatus: (status) => set((state) => ({
    status: { ...state.status, ...status }
  })),
}));
