# API Design Specification

## Overview

The application uses a hybrid communication model:
- **WebSocket** for real-time streaming data during racing
- **REST API** for historical data queries, configuration, and analysis

## WebSocket Protocol

### Connection

```
ws://localhost:8080/ws/live
```

### Message Format

All WebSocket messages use JSON with a standard envelope:

```typescript
interface WsMessage {
  type: MessageType;
  timestamp: number;      // Unix timestamp in milliseconds
  payload: any;
}

type MessageType = 
  | 'data'              // Real-time instrument data
  | 'snapshot'          // Snapshot created
  | 'event'             // Tack, gybe, mark rounding, etc.
  | 'alert'             // System alert
  | 'state'             // Connection/recording state change
  | 'subscribe'         // Client subscription request
  | 'unsubscribe'       // Client unsubscription request
  | 'error';            // Error message
```

### Real-Time Data Messages

Sent at instrument rate (typically 1-10Hz):

```typescript
interface DataMessage {
  type: 'data';
  timestamp: number;
  payload: {
    // Position
    lat?: number;
    lon?: number;
    
    // Speed
    sog?: number;           // Speed over ground (kn)
    stw?: number;           // Speed through water (kn)
    
    // Course/Heading
    cog?: number;           // Course over ground (°)
    hdg?: number;           // Heading true (°)
    
    // Wind
    tws?: number;           // True wind speed (kn)
    twa?: number;           // True wind angle (°, signed)
    twd?: number;           // True wind direction (°)
    aws?: number;           // Apparent wind speed (kn)
    awa?: number;           // Apparent wind angle (°, signed)
    
    // Performance (calculated)
    vmg?: number;           // Velocity made good (kn)
    target_speed?: number;  // Polar target (kn)
    performance_pct?: number;
    vmg_pct?: number;
    twa_delta?: number;     // Actual - target TWA
    lift_header?: number;   // Degrees of lift (+) or header (-)
    
    // Derived
    current_set?: number;   // Current direction (°)
    current_drift?: number; // Current speed (kn)
    
    // Boat state
    heel?: number;          // Heel angle (°)
    depth?: number;         // Water depth (m)
    
    // Data quality
    quality_flags?: number;
  };
}
```

### Event Messages

Sent when significant events are detected:

```typescript
interface EventMessage {
  type: 'event';
  timestamp: number;
  payload: {
    event_type: 'tack' | 'gybe' | 'mark_rounding' | 'sail_change' | 'start' | 'finish';
    details: {
      // For tack/gybe
      from_twa?: number;
      to_twa?: number;
      speed_loss?: number;
      time_loss?: number;
      
      // For mark rounding
      mark_name?: string;
      mark_position?: { lat: number; lon: number };
      
      // For sail change
      old_sail?: string;
      new_sail?: string;
    };
  };
}
```

### Snapshot Messages

Sent when a snapshot is created:

```typescript
interface SnapshotMessage {
  type: 'snapshot';
  timestamp: number;
  payload: {
    snapshot_id: string;
    snapshot_type: string;
    trigger: string;
    metrics: Record<string, number>;
    annotations?: {
      title?: string;
      notes?: string;
      tags?: string[];
    };
  };
}
```

### Client Subscriptions

Clients can subscribe to specific data channels to reduce bandwidth:

```typescript
// Subscribe to specific channels
{
  type: 'subscribe',
  payload: {
    channels: ['position', 'wind', 'performance']
  }
}

// Available channels:
// - 'all': Everything (default)
// - 'position': lat, lon, sog, cog
// - 'speed': stw, sog
// - 'wind': tws, twa, twd, aws, awa
// - 'heading': hdg, cog
// - 'performance': target_speed, performance_pct, vmg_pct, twa_delta
// - 'derived': current_set, current_drift, lift_header
// - 'depth': depth
// - 'events': Event messages only
// - 'snapshots': Snapshot messages only
```

### State Messages

Inform clients of system state changes:

```typescript
interface StateMessage {
  type: 'state';
  timestamp: number;
  payload: {
    state: 'connected' | 'disconnected' | 'recording' | 'paused' | 'stopped';
    details?: {
      race_id?: string;
      race_name?: string;
      connected_instruments?: string[];
      error?: string;
    };
  };
}
```

## REST API

### Base URL

```
http://localhost:8080/api/v1
```

### Authentication

For local deployment, authentication is optional. If enabled:

```
Authorization: Bearer <token>
```

### Response Format

All responses follow a standard format:

```typescript
interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
  meta?: {
    total?: number;
    page?: number;
    per_page?: number;
  };
}
```

---

## Endpoints

### Boats

#### List Boats
```
GET /boats
```

Response:
```json
{
  "success": true,
  "data": [
    {
      "id": "boat_123",
      "name": "El Sueno",
      "class": "J/105",
      "sail_number": "USA 123",
      "created_at": 1699123456,
      "race_count": 45,
      "last_race": 1699000000
    }
  ]
}
```

#### Get Boat
```
GET /boats/{boatId}
```

#### Create Boat
```
POST /boats
Content-Type: application/json

{
  "name": "El Sueno",
  "class": "J/105",
  "sail_number": "USA 123"
}
```

#### Update Boat
```
PATCH /boats/{boatId}
Content-Type: application/json

{
  "name": "El Sueno II"
}
```

#### Delete Boat
```
DELETE /boats/{boatId}
```

#### Get Boat Settings
```
GET /boats/{boatId}/settings
```

Response:
```json
{
  "success": true,
  "data": {
    "nmea": {
      "host": "192.168.1.100",
      "port": 39150,
      "protocol": "tcp"
    },
    "calibration": {
      "stw_multiplier": 1.02,
      "stw_offset": 0,
      "awa_offset": -2,
      "heading_offset": 0
    },
    "polar_id": "polar_456",
    "sail_inventory": [
      { "id": "sail_1", "name": "#1 Genoa", "type": "headsail" },
      { "id": "sail_2", "name": "#2 Genoa", "type": "headsail" },
      { "id": "sail_3", "name": "A1", "type": "spinnaker" }
    ]
  }
}
```

#### Update Boat Settings
```
PUT /boats/{boatId}/settings
```

---

### Polars

#### List Polars for Boat
```
GET /boats/{boatId}/polars
```

#### Get Active Polar
```
GET /boats/{boatId}/polars/active
```

Response:
```json
{
  "success": true,
  "data": {
    "id": "polar_456",
    "name": "ORC 2024",
    "source": "orc",
    "is_active": true,
    "created_at": 1699123456,
    "tws_columns": [6, 8, 10, 12, 14, 16, 20],
    "points": [
      { "twa": 40, "speeds": [4.2, 5.1, 5.8, 6.2, 6.5, 6.7, 6.9] },
      { "twa": 45, "speeds": [4.5, 5.4, 6.1, 6.5, 6.8, 7.0, 7.2] },
      // ...
    ]
  }
}
```

#### Import Polar
```
POST /boats/{boatId}/polars/import
Content-Type: multipart/form-data

file: <polar file>
name: "ORC 2024"
source: "orc"
```

Supported formats: CSV, Expedition .pol, JSON

#### Set Active Polar
```
POST /boats/{boatId}/polars/{polarId}/activate
```

#### Get Polar Target
```
GET /boats/{boatId}/polars/target?tws=10.5&twa=42
```

Response:
```json
{
  "success": true,
  "data": {
    "target_speed": 5.95,
    "target_vmg": 4.43,
    "optimal_twa": 40,
    "optimal_vmg": 4.51,
    "interpolated": true
  }
}
```

#### Get Polar Enhancement Suggestions
```
GET /boats/{boatId}/polars/suggestions
```

Response:
```json
{
  "success": true,
  "data": {
    "suggestions": [
      {
        "tws_range": [8, 10],
        "twa_range": [40, 45],
        "current_target": 5.8,
        "suggested_target": 6.0,
        "delta_percent": 3.4,
        "sample_count": 47,
        "confidence": "high",
        "avg_achieved": 6.1,
        "std_dev": 0.15
      }
    ],
    "last_updated": 1699123456,
    "total_samples": 1250
  }
}
```

---

### Races

#### List Races
```
GET /boats/{boatId}/races?limit=20&offset=0&event=Hot%20Rum
```

Query parameters:
- `limit`: Max results (default 20)
- `offset`: Pagination offset
- `event`: Filter by event name
- `from_date`: Filter races after date
- `to_date`: Filter races before date
- `status`: Filter by status (recording, complete, archived)

#### Get Race
```
GET /races/{raceId}
```

Response:
```json
{
  "success": true,
  "data": {
    "id": "race_789",
    "boat_id": "boat_123",
    "name": "Hot Rum Race 1",
    "event": "Hot Rum Series 2024",
    "race_date": "2024-11-09",
    "start_time": 1699545600,
    "end_time": 1699556400,
    "duration_seconds": 10800,
    "location": "San Diego Bay",
    "result_place": 2,
    "result_fleet_size": 15,
    "data_status": "complete",
    "stats": {
      "distance_nm": 12.4,
      "avg_speed": 5.8,
      "max_speed": 8.2,
      "avg_performance": 102.3,
      "tack_count": 12,
      "gybe_count": 4
    },
    "legs": [
      {
        "id": "leg_1",
        "leg_number": 1,
        "name": "Start to WX",
        "leg_type": "upwind",
        "distance_nm": 3.2
      }
    ]
  }
}
```

#### Create Race (Start Recording)
```
POST /boats/{boatId}/races
Content-Type: application/json

{
  "name": "Hot Rum Race 1",
  "event": "Hot Rum Series 2024"
}
```

#### Update Race
```
PATCH /races/{raceId}
Content-Type: application/json

{
  "name": "Hot Rum Race 1 - Pursuit",
  "result_place": 2,
  "notes": "Light air at the start, built throughout"
}
```

#### End Race (Stop Recording)
```
POST /races/{raceId}/end
```

#### Delete Race
```
DELETE /races/{raceId}
```

---

### Race Data

#### Get Race Data (Time Series)
```
GET /races/{raceId}/data?from=1699545600&to=1699548600&resolution=1s
```

Query parameters:
- `from`: Start timestamp (default: race start)
- `to`: End timestamp (default: race end)
- `resolution`: Data resolution (100ms, 1s, 10s, 1m)
- `metrics`: Comma-separated list of metrics to include

Response:
```json
{
  "success": true,
  "data": {
    "timestamps": [1699545600, 1699545601, 1699545602],
    "metrics": {
      "stw": [5.2, 5.3, 5.4],
      "tws": [10.1, 10.2, 10.0],
      "twa": [42, 41, 43],
      "performance_pct": [98, 99, 101]
    }
  },
  "meta": {
    "resolution": "1s",
    "point_count": 3
  }
}
```

#### Get Race Track
```
GET /races/{raceId}/track?metric=speed_perf&resolution=100
```

Query parameters:
- `metric`: Coloring metric (speed_perf, vmg_perf, twa_delta, lift_header)
- `resolution`: Approximate number of points

Response:
```json
{
  "success": true,
  "data": {
    "segments": [
      {
        "start": { "lat": 32.123, "lon": -117.456, "time": 1699545600 },
        "end": { "lat": 32.124, "lon": -117.457, "time": 1699545660 },
        "metric_value": 102.3,
        "point_of_sail": "upwind",
        "avg_tws": 10.5,
        "avg_twa": 42
      }
    ],
    "bounds": {
      "north": 32.5,
      "south": 32.1,
      "east": -117.2,
      "west": -117.6
    }
  }
}
```

#### Get Wind Barbs
```
GET /races/{raceId}/wind-barbs?interval=60
```

Response:
```json
{
  "success": true,
  "data": {
    "barbs": [
      {
        "lat": 32.123,
        "lon": -117.456,
        "time": 1699545600,
        "twd": 270,
        "tws": 10.5
      }
    ]
  }
}
```

---

### Race Analysis

#### Get Race Analysis Summary
```
GET /races/{raceId}/analysis
```

Response includes overall stats and leg summaries.

#### Get Leg Gap Analysis
```
GET /races/{raceId}/legs/{legId}/gap-analysis
```

Response:
```json
{
  "success": true,
  "data": {
    "leg": {
      "id": "leg_1",
      "name": "Start to WX",
      "leg_type": "upwind"
    },
    "planned": {
      "distance_nm": 3.2,
      "expected_tws": 12,
      "expected_target_speed": 6.2,
      "expected_time_seconds": 1858
    },
    "actual": {
      "distance_nm": 3.5,
      "avg_tws": 10.5,
      "avg_target_speed": 5.8,
      "avg_speed": 5.65,
      "actual_time_seconds": 2230
    },
    "breakdown": {
      "total_delta_seconds": 372,
      "routing_delta_seconds": 186,
      "conditions_delta_seconds": 124,
      "execution_delta_seconds": 62,
      "routing_explanation": "Extra 0.3nm sailed, 2 additional tacks",
      "conditions_explanation": "Wind 1.5kt lighter than forecast",
      "execution_explanation": "97.4% average performance"
    }
  }
}
```

#### Get Playback Frame
```
GET /races/{raceId}/playback?time=1699545600
```

Response: All metrics at the specified timestamp for synchronized playback.

---

### Snapshots

#### List Snapshots
```
GET /races/{raceId}/snapshots
```

#### Create Snapshot
```
POST /races/{raceId}/snapshots
Content-Type: application/json

{
  "snapshot_type": "manual",
  "title": "Eased halyard 2 inches",
  "notes": "Trying to power up in the lull",
  "tags": ["trim", "halyard"],
  "sea_state": "choppy",
  "wind_quality": "puffy",
  "configuration": {
    "headsail": {
      "sail": "#1 Genoa",
      "halyard_tension": "mark 2",
      "lead_position": "hole 4"
    }
  }
}
```

#### Update Snapshot
```
PATCH /snapshots/{snapshotId}
```

#### Delete Snapshot
```
DELETE /snapshots/{snapshotId}
```

#### Get Snapshot Comparison
```
GET /snapshots/{snapshotId}/comparison
```

Response: Pre/post performance metrics around the snapshot.

---

### Condition Profiles

#### List Condition Profiles
```
GET /boats/{boatId}/profiles
```

#### Get Similar Profiles
```
GET /boats/{boatId}/profiles/similar?tws_min=8&tws_max=12&sea_state=choppy
```

Query parameters match condition fingerprint fields.

#### Create Profile
```
POST /boats/{boatId}/profiles
Content-Type: application/json

{
  "name": "Light air choppy",
  "conditions": {
    "tws_range": [6, 10],
    "tws_trend": "steady",
    "sea_state": "choppy",
    "wind_quality": ["steady"]
  },
  "configuration": {
    "headsail": {
      "sail": "#1 Genoa",
      "lead_position": "hole 3"
    }
  },
  "notes": "Works well when wind is steady but chop from powerboats"
}
```

#### Update Profile
```
PATCH /profiles/{profileId}
```

#### Delete Profile
```
DELETE /profiles/{profileId}
```

---

### Planned Routes

#### Import Route
```
POST /races/{raceId}/planned-route
Content-Type: multipart/form-data

file: <gpx or qtvlm file>
name: "Vineyard Race 2024 Route"
```

#### Get Planned Route
```
GET /races/{raceId}/planned-route
```

#### Update Expected Conditions
```
PATCH /races/{raceId}/planned-route/conditions
Content-Type: application/json

{
  "legs": [
    {
      "start_mark": "Start",
      "end_mark": "Castle Hill",
      "expected_tws": 12,
      "expected_twd": 225
    }
  ]
}
```

---

### Connection Management

#### Get Connection Status
```
GET /connection/status
```

Response:
```json
{
  "success": true,
  "data": {
    "nmea_connected": true,
    "nmea_host": "192.168.1.100",
    "nmea_port": 39150,
    "sentences_per_second": 12,
    "last_sentence_time": 1699545600123,
    "active_sentences": ["RMC", "MWV", "VHW", "HDT"],
    "recording": true,
    "current_race_id": "race_789"
  }
}
```

#### Connect to NMEA Source
```
POST /connection/connect
Content-Type: application/json

{
  "host": "192.168.1.100",
  "port": 39150
}
```

#### Disconnect
```
POST /connection/disconnect
```

#### Get Diagnostics
```
GET /connection/diagnostics
```

Response: Detailed sentence counts, error rates, timing stats.

---

### System

#### Get System Info
```
GET /system/info
```

Response:
```json
{
  "success": true,
  "data": {
    "version": "1.0.0",
    "database_size_mb": 256,
    "uptime_seconds": 3600,
    "active_boat_id": "boat_123"
  }
}
```

#### Export Data
```
POST /system/export
Content-Type: application/json

{
  "boat_id": "boat_123",
  "format": "sqlite",
  "include_full_resolution": false
}
```

Response: Download link for export file.

#### Import Data
```
POST /system/import
Content-Type: multipart/form-data

file: <export file>
merge_strategy: "replace" | "merge"
```

---

## Error Codes

| Code | HTTP Status | Description |
|------|-------------|-------------|
| `invalid_request` | 400 | Malformed request body |
| `validation_error` | 400 | Field validation failed |
| `not_found` | 404 | Resource not found |
| `conflict` | 409 | Resource conflict (e.g., duplicate) |
| `nmea_connection_failed` | 503 | Cannot connect to NMEA source |
| `recording_in_progress` | 409 | Cannot perform action while recording |
| `internal_error` | 500 | Unexpected server error |

## Rate Limiting

For local deployment, no rate limiting by default.

For cloud deployment:
- 1000 requests/minute for data queries
- 10 requests/minute for exports
- WebSocket: No limit on received messages, 100 messages/second outbound

## Versioning

API version is included in the URL path (`/api/v1/`). Breaking changes will increment the version number. Non-breaking additions (new fields, new endpoints) will not change the version.
