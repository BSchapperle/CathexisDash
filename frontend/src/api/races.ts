/** API functions for race management. */

const API_BASE = 'http://localhost:8000/api';

export type Race = {
  id: string;
  boat_id?: string;
  name: string;
  event?: string;
  location?: string;
  start_time?: number;
  end_time?: number;
  data_status: string;
  notes?: string;
  data_points: number;
  created_at: number;
};

export type RaceCreate = {
  name: string;
  boat_id?: string;
  event?: string;
  location?: string;
  notes?: string;
};

export type RecordingStatus = {
  is_recording: boolean;
  race_id?: string;
  race_name?: string;
};

export type RaceSummary = Race & {
  first_timestamp?: number;
  last_timestamp?: number;
  avg_stw?: number;
  avg_tws?: number;
  avg_performance?: number;
};

export async function listRaces(limit = 50, offset = 0): Promise<Race[]> {
  const response = await fetch(`${API_BASE}/races?limit=${limit}&offset=${offset}`);
  if (!response.ok) {
    throw new Error('Failed to fetch races');
  }
  return response.json();
}

export async function getRace(raceId: string): Promise<RaceSummary> {
  const response = await fetch(`${API_BASE}/races/${raceId}`);
  if (!response.ok) {
    throw new Error('Failed to fetch race');
  }
  return response.json();
}

export async function createRace(race: RaceCreate): Promise<Race> {
  const response = await fetch(`${API_BASE}/races`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(race),
  });
  if (!response.ok) {
    throw new Error('Failed to create race');
  }
  return response.json();
}

export async function deleteRace(raceId: string): Promise<void> {
  const response = await fetch(`${API_BASE}/races/${raceId}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.detail || 'Failed to delete race');
  }
}

export async function startRecording(raceId: string): Promise<void> {
  const response = await fetch(`${API_BASE}/races/${raceId}/start`, {
    method: 'POST',
  });
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.detail || 'Failed to start recording');
  }
}

export async function stopRecording(raceId: string): Promise<RaceSummary> {
  const response = await fetch(`${API_BASE}/races/${raceId}/stop`, {
    method: 'POST',
  });
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.detail || 'Failed to stop recording');
  }
  const result = await response.json();
  return result.summary;
}

export async function getRecordingStatus(): Promise<RecordingStatus> {
  const response = await fetch(`${API_BASE}/recording/status`);
  if (!response.ok) {
    throw new Error('Failed to get recording status');
  }
  return response.json();
}
