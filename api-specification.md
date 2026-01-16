# API Specification

## Overview

The Sail Performance Analytics Platform uses a hybrid communication architecture:

1. **WebSocket** - Real-time streaming data from instruments and live dashboard updates
2. **REST API** - Historical queries, configuration, and CRUD operations

All APIs use JSON for request/response bodies unless otherwise noted.

## WebSocket Protocol

### Connection

```
ws://localhost:8080/ws/live
```

**Query Parameters:**
- `boat_id` - Required. UUID of the boat profile to use
- `token` - Optional. Authentication token if security enabled

**Connection Lifecycle:**
1. Client connects with boat_id
2. Server sends `connected` message with server info
3. Client subscribes to desired channels
4. Server streams data on subscribed channels
5. Client can send commands (snapshot, config changes)
6. Connection maintained with ping/pong heartbeat

### Message Format

All WebSocket messages use this envelope:

```typescript
interface WsMessage {
  type: 'data' | 'event' | 'command' | 'response' | 'error';
  channel?: string;      // For data messages
  timestamp: number;     // Unix timestamp ms
  payload: any;
}
```

### Channels

**Instrument Data Channels:**

```typescript
// Subscribe message
{
  type: 'command',
  payload: {
    action: 'subscribe',
    channels: ['instruments', 'performance', 'wind', 'position']
  }
}
```

| Channel | Update Rate | Payload |
|---------|-------------|---------|
| `instruments` | 1 Hz | All raw instrument values |
| `instruments.fast` | 10 Hz | Speed/heading only |
| `wind` | 1 Hz | TWS, TWA, TWD, AWS, AWA |
| `position` | 1 Hz | Lat, lon, SOG, COG |
| `performance` | 1 Hz | Targets, percentages, deltas |
| `current` | 0.1 Hz | Set, drift (derived) |
| `polar` | 1 Hz | Current position on polar |
| `snapshots` | On event | New snapshot notifications |
| `maneuvers` | On event | Tack/gybe detection |

**Instrument Channel Payload:**

```typescript
interface InstrumentData {
  timestamp: number;
  
  // Position
  lat: number;
  lon: number;
  sog: number;       // knots
  cog: number;       // degrees true
  
  // Speed
  stw: number;       // knots
  
  // Heading
  hdg: number;       // degrees true
  hdgMag: number;    // degrees magnetic
  
  // Wind
  tws: number;       // knots
  twa: number;       // degrees, +/- from bow
  twd: number;       // degrees true
  aws: number;       // knots
  awa: number;       // degrees
  
  // Other
  depth: number;     // meters
  heel: number;      // degrees
  
  // Quality
  quality: number;   // Bitmask
}
```

**Performance Channel Payload:**

```typescript
interface PerformanceData {
  timestamp: number;
  
  // Targets
  targetSpeed: number;
  targetTwa: number;
  targetVmg: number;
  
  // Actuals vs targets
  speedPct: number;      // STW / targetSpeed * 100
  vmgPct: number;        // VMG / targetVmg * 100
  twaDelta: number;      // Actual TWA - target TWA
  
  // Lift/header
  liftHeader: number;    // Degrees, + is lift on current tack
  liftHeaderSmoothed: number;
  
  // Current
  currentSet: number;
  currentDrift: number;
}
```

### Commands

**Create Snapshot:**

```typescript
// Client sends
{
  type: 'command',
  payload: {
    action: 'snapshot',
    snapshotType: 'manual',
    title: 'Eased halyard 2 inches',
    tags: ['trim', 'halyard']
  }
}

// Server responds
{
  type: 'response',
  payload: {
    success: true,
    snapshotId: 'uuid-here',
    timestamp: 1699123456789
  }
}
```

**Update Sail Selection:**

```typescript
{
  type: 'command',
  payload: {
    action: 'set_sails',
    headsail: '#2 Genoa',
    mainsail: 'Full',
    spinnaker: null
  }
}
```

**Start/Stop Recording:**

```typescript
{
  type: 'command',
  payload: {
    action: 'start_race',
    raceName: 'Hot Rum Race 1',
    event: 'Hot Rum Series 2024'
  }
}

{
  type: 'command',
  payload: {
    action: 'end_race'
  }
}
```

### Events

**Maneuver Detected:**

```typescript
{
  type: 'event',
  channel: 'maneuvers',
  timestamp: 1699123456789,
  payload: {
    maneuverType: 'tack',
    startTime: 1699123450000,
    endTime: 1699123456789,
    speedLoss: 0.49,      // knots
    timeLoss: 5,          // seconds
    fromTack: 'starboard',
    toTack: 'port'
  }
}
```

**Snapshot Created:**

```typescript
{
  type: 'event',
  channel: 'snapshots',
  timestamp: 1699123456789,
  payload: {
    snapshotId: 'uuid',
    snapshotType: 'automatic',
    trigger: 'tack_detected'
  }
}
```

---

## REST API

Base URL: `http://localhost:8080/api/v1`

### Authentication

For local deployment, authentication is optional. If enabled:

```
Authorization: Bearer <token>
```

### Common Response Format

**Success:**
```json
{
  "success": true,
  "data": { ... }
}
```

**Error:**
```json
{
  "success": false,
  "error": {
    "code": "BOAT_NOT_FOUND",
    "message": "Boat with ID xyz not found"
  }
}
```

### Boats

#### List Boats

```
GET /boats
```

Response:
```json
{
  "success": true,
  "data": {
    "boats": [
      {
        "id": "uuid",
        "name": "El Sueño",
        "class": "J/105",
        "sailNumber": "123",
        "createdAt": 1699123456,
        "activePolarId": "polar-uuid"
      }
    ]
  }
}
```

#### Create Boat

```
POST /boats
Content-Type: application/json

{
  "name": "El Sueño",
  "class": "J/105",
  "sailNumber": "123",
  "hullNumber": "456"
}
```

#### Get Boat

```
GET /boats/{boatId}
```

#### Update Boat

```
PUT /boats/{boatId}
Content-Type: application/json

{
  "name": "New Name",
  "settings": {
    "calibration": {
      "stwMultiplier": 1.02,
      "awaOffset": -3
    }
  }
}
```

#### Delete Boat

```
DELETE /boats/{boatId}
```

### Polars

#### List Polars for Boat

```
GET /boats/{boatId}/polars
```

#### Upload Polar

```
POST /boats/{boatId}/polars
Content-Type: multipart/form-data

name: "ORC 2024"
source: "orc"
file: <polar file>
```

Supported formats: CSV, Expedition .pol, JSON

#### Get Polar

```
GET /boats/{boatId}/polars/{polarId}
```

Response includes full polar data:
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "name": "ORC 2024",
    "source": "orc",
    "isActive": true,
    "points": [
      {"tws": 6, "twa": 40, "targetSpeed": 4.8},
      {"tws": 6, "twa": 45, "targetSpeed": 5.1},
      ...
    ]
  }
}
```

#### Set Active Polar

```
POST /boats/{boatId}/polars/{polarId}/activate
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
        "twsBucket": [8, 10],
        "twaBucket": [40, 45],
        "currentTarget": 5.8,
        "suggestedTarget": 6.0,
        "avgActual": 6.1,
        "sampleCount": 47,
        "confidence": "high",
        "percentChange": 3.4
      }
    ]
  }
}
```

#### Export Polar

```
GET /boats/{boatId}/polars/{polarId}/export?format=csv
GET /boats/{boatId}/polars/{polarId}/export?format=expedition
GET /boats/{boatId}/polars/{polarId}/export?format=json
```

### Races

#### List Races

```
GET /boats/{boatId}/races
Query params:
  - limit: number (default 50)
  - offset: number (default 0)
  - event: string (filter by event name)
  - startDate: ISO date
  - endDate: ISO date
```

#### Create Race (Start Recording)

```
POST /boats/{boatId}/races
Content-Type: application/json

{
  "name": "Hot Rum Race 1",
  "event": "Hot Rum Series 2024",
  "location": "San Diego Bay"
}
```

#### Get Race

```
GET /boats/{boatId}/races/{raceId}
```

#### Update Race

```
PUT /boats/{boatId}/races/{raceId}
Content-Type: application/json

{
  "name": "Updated Name",
  "resultPlace": 2,
  "resultFleetSize": 12,
  "notes": "Great race, light air tactics paid off"
}
```

#### End Race (Stop Recording)

```
POST /boats/{boatId}/races/{raceId}/end
```

#### Delete Race

```
DELETE /boats/{boatId}/races/{raceId}
```

### Race Data

#### Get Race Track

```
GET /boats/{boatId}/races/{raceId}/track
Query params:
  - metric: 'speed_perf' | 'vmg_perf' | 'twa_delta' | 'lift_header'
  - simplify: boolean (default true)
  - maxPoints: number (default 1000)
```

Response (GeoJSON):
```json
{
  "success": true,
  "data": {
    "type": "FeatureCollection",
    "features": [
      {
        "type": "Feature",
        "geometry": {
          "type": "LineString",
          "coordinates": [[-117.12, 32.65], [-117.13, 32.66], ...]
        },
        "properties": {
          "timestamps": [1699123456, 1699123457, ...],
          "values": [103, 101, 98, ...],
          "metric": "speed_perf"
        }
      }
    ]
  }
}
```

#### Get Race Data (Time Series)

```
GET /boats/{boatId}/races/{raceId}/data
Query params:
  - startTime: ISO timestamp
  - endTime: ISO timestamp
  - resolution: 'full' | '1s' | '5s' | '30s' (default '1s')
  - fields: comma-separated list (default all)
```

Response:
```json
{
  "success": true,
  "data": {
    "timestamps": [1699123456000, 1699123457000, ...],
    "stw": [6.1, 6.2, 6.0, ...],
    "tws": [10.2, 10.1, 10.3, ...],
    ...
  }
}
```

#### Get Race Statistics

```
GET /boats/{boatId}/races/{raceId}/stats
```

Response:
```json
{
  "success": true,
  "data": {
    "duration": 5925,
    "distanceSailed": 12.4,
    "avgStw": 5.8,
    "avgTws": 10.2,
    "avgPerformance": 101,
    "timeUpwind": 2400,
    "timeReaching": 1800,
    "timeDownwind": 1725,
    "tackCount": 12,
    "gybeCount": 4,
    "avgTackLoss": 6.3,
    "avgGybeLoss": 3.1
  }
}
```

### Race Legs

#### List Legs

```
GET /boats/{boatId}/races/{raceId}/legs
```

#### Create Leg

```
POST /boats/{boatId}/races/{raceId}/legs
Content-Type: application/json

{
  "name": "Beat to WX",
  "startMark": "Start",
  "endMark": "WX",
  "startTime": 1699123456000,
  "endTime": 1699125000000,
  "legType": "upwind"
}
```

#### Get Leg with Gap Analysis

```
GET /boats/{boatId}/races/{raceId}/legs/{legId}
Query params:
  - includeGapAnalysis: boolean (default true)
```

Response:
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "name": "Beat to WX",
    "startMark": "Start",
    "endMark": "WX",
    "startTime": 1699123456000,
    "endTime": 1699125000000,
    "actualDistance": 4.2,
    "actualTime": 2544,
    "avgPerformance": 98,
    "gapAnalysis": {
      "plannedTime": 2400,
      "actualTime": 2544,
      "totalDelta": 144,
      "routingDelta": 60,
      "conditionsDelta": 45,
      "executionDelta": 39,
      "routingNotes": "Sailed 0.3nm extra distance",
      "conditionsNotes": "Wind 8% lighter than forecast",
      "executionNotes": "96% average performance"
    }
  }
}
```

### Planned Routes

#### Upload Planned Route

```
POST /boats/{boatId}/races/{raceId}/planned-route
Content-Type: multipart/form-data

file: <GPX file>
```

Or JSON:
```
POST /boats/{boatId}/races/{raceId}/planned-route
Content-Type: application/json

{
  "name": "Vineyard Race Route",
  "source": "qtvlm",
  "waypoints": [
    {"name": "Start", "lat": 41.123, "lon": -71.456, "type": "start"},
    {"name": "Buzzards", "lat": 41.234, "lon": -71.567, "type": "mark"},
    ...
  ],
  "expectedConditions": {
    "legs": [
      {"start": "Start", "end": "Buzzards", "expectedTws": 12, "expectedTwd": 225}
    ]
  }
}
```

#### Get Conditions Comparison

```
GET /boats/{boatId}/races/{raceId}/conditions-comparison
```

### Snapshots

#### List Snapshots

```
GET /boats/{boatId}/races/{raceId}/snapshots
Query params:
  - type: 'manual' | 'tack' | 'gybe' | 'sail_change' | 'mark_rounding'
  - limit: number
  - offset: number
```

#### Get Snapshot

```
GET /boats/{boatId}/races/{raceId}/snapshots/{snapshotId}
```

Response includes full context:
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "timestamp": 1699123456789,
    "snapshotType": "manual",
    "title": "Eased halyard 2 inches",
    "notes": "Boat felt faster immediately",
    "tags": ["trim", "halyard"],
    "seaState": "choppy",
    "windQuality": "puffy",
    "metrics": {
      "stw": 6.2,
      "tws": 10.5,
      "twa": -42,
      "performance": 103,
      ...
    },
    "configuration": {
      "headsail": {
        "sail": "#2 Genoa",
        "leadPosition": "4th hole",
        "halyardTension": "mark 3"
      },
      ...
    },
    "performanceWindow": {
      "preAvg": 98,
      "postAvg": 103,
      "delta": 5
    }
  }
}
```

#### Update Snapshot

```
PUT /boats/{boatId}/races/{raceId}/snapshots/{snapshotId}
Content-Type: application/json

{
  "title": "Updated title",
  "notes": "Additional observations",
  "rating": 4,
  "configuration": {
    "headsail": {
      "leadPosition": "5th hole"
    }
  }
}
```

#### Delete Snapshot

```
DELETE /boats/{boatId}/races/{raceId}/snapshots/{snapshotId}
```

### Condition Profiles

#### List Profiles

```
GET /boats/{boatId}/condition-profiles
Query params:
  - twsMin: number
  - twsMax: number
  - seaState: string
  - search: string (full text search)
```

#### Find Similar Conditions

```
POST /boats/{boatId}/condition-profiles/find-similar
Content-Type: application/json

{
  "currentConditions": {
    "twsRange": [8, 12],
    "twsTrend": "building",
    "seaState": "choppy",
    "windQuality": ["puffy"]
  },
  "limit": 5
}
```

Response:
```json
{
  "success": true,
  "data": {
    "matches": [
      {
        "profile": { ... },
        "matchScore": 0.85,
        "matchDetails": {
          "twsMatch": 0.9,
          "seaStateMatch": 0.8,
          "windQualityMatch": 0.85
        }
      }
    ]
  }
}
```

#### Create Profile from Snapshots

```
POST /boats/{boatId}/condition-profiles
Content-Type: application/json

{
  "name": "Light air choppy - #2 setup",
  "description": "Working setup for 8-12kt with chop",
  "sourceSnapshotIds": ["snap-1", "snap-2"],
  "conditions": {
    "twsRange": [8, 12],
    "seaState": "choppy"
  },
  "configuration": {
    "headsail": { ... },
    "mainsail": { ... }
  }
}
```

#### Update Profile

```
PUT /boats/{boatId}/condition-profiles/{profileId}
```

#### Delete Profile

```
DELETE /boats/{boatId}/condition-profiles/{profileId}
```

### Debrief

#### Get Race Debrief

```
GET /boats/{boatId}/races/{raceId}/debrief
```

#### Update Race Debrief

```
PUT /boats/{boatId}/races/{raceId}/debrief
Content-Type: application/json

{
  "overallNotes": "Good race overall...",
  "whatWorked": "Port tack approach paid off...",
  "whatToImprove": "Spinnaker sets need work...",
  "actionItems": [
    {
      "text": "Practice bear-away sets",
      "status": "pending"
    }
  ]
}
```

#### Add Debrief Note

```
POST /boats/{boatId}/races/{raceId}/debrief/notes
Content-Type: application/json

{
  "legId": "leg-uuid",
  "startTime": 1699123456000,
  "endTime": 1699123556000,
  "category": "observation",
  "title": "Slow after rounding",
  "body": "Took too long to get the kite up...",
  "isActionItem": true
}
```

### Export

#### Export Race Report (PDF)

```
GET /boats/{boatId}/races/{raceId}/export/pdf
```

Returns PDF file.

#### Export Race Data (CSV)

```
GET /boats/{boatId}/races/{raceId}/export/csv
Query params:
  - resolution: '1s' | '5s' | '30s'
  - fields: comma-separated list
```

#### Export Race Track (GPX)

```
GET /boats/{boatId}/races/{raceId}/export/gpx
Query params:
  - includeExtensions: boolean (include sailing data in extensions)
```

#### Export Race Track (KML)

```
GET /boats/{boatId}/races/{raceId}/export/kml
Query params:
  - colorBy: 'speed_perf' | 'vmg_perf' | 'twa_delta'
```

### System

#### Get System Status

```
GET /system/status
```

Response:
```json
{
  "success": true,
  "data": {
    "version": "1.0.0",
    "uptime": 3600,
    "nmeaConnected": true,
    "nmeaSource": "192.168.1.1:39150",
    "recording": true,
    "currentRaceId": "uuid",
    "dataPointsRecorded": 45230,
    "databaseSize": "124 MB"
  }
}
```

#### Get Connection Status

```
GET /system/nmea/status
```

#### Update NMEA Connection

```
PUT /system/nmea/connection
Content-Type: application/json

{
  "host": "192.168.1.1",
  "port": 39150,
  "autoReconnect": true
}
```

#### Get Calibration

```
GET /boats/{boatId}/calibration
```

#### Update Calibration

```
PUT /boats/{boatId}/calibration
Content-Type: application/json

{
  "stwMultiplier": 1.02,
  "stwOffset": 0,
  "awaOffset": -3,
  "awsMultiplier": 1.0,
  "headingOffset": 2
}
```

---

## Error Codes

| Code | HTTP Status | Description |
|------|-------------|-------------|
| `BOAT_NOT_FOUND` | 404 | Boat ID does not exist |
| `RACE_NOT_FOUND` | 404 | Race ID does not exist |
| `POLAR_NOT_FOUND` | 404 | Polar ID does not exist |
| `SNAPSHOT_NOT_FOUND` | 404 | Snapshot ID does not exist |
| `INVALID_REQUEST` | 400 | Request body validation failed |
| `INVALID_POLAR_FORMAT` | 400 | Uploaded polar file could not be parsed |
| `RECORDING_IN_PROGRESS` | 409 | Cannot delete race while recording |
| `NO_ACTIVE_RACE` | 409 | Command requires active race |
| `NMEA_NOT_CONNECTED` | 503 | NMEA data source not available |
| `INTERNAL_ERROR` | 500 | Unexpected server error |

---

## Rate Limits

For local deployment, no rate limits apply.

For cloud deployment:
- Standard endpoints: 100 requests/minute
- Data export endpoints: 10 requests/minute
- WebSocket connections: 5 per boat

---

## Versioning

API version is included in the URL path (`/api/v1/`). Breaking changes will increment the version number. Non-breaking additions (new fields, new endpoints) will not change the version.
