# Live Tactical Display & Windward-Leeward Course Module

## Overview

This module provides real-time tactical visualization during racing, answering two key questions:
1. **"How are we doing against our plan?"** - Live comparison of sailed track vs intended route
2. **"Where should we be going?"** - Dynamic course visualization with laylines and optimal tracks

This is distinct from post-race replay - it's a **live tactical tool** that updates in real-time.

## Feature 1: Live Plan vs Actual Display

### Concept

During a race, overlay your pre-race plan (imported route, expected wind, target times) with your actual sailed track in real-time. See at a glance if you're ahead or behind, and where the gains/losses are happening.

```
┌────────────────────────────────────────────────────────────────────────┐
│  LIVE RACE PROGRESS                           Race Time: 01:23:45     │
├────────────────────────────────────────────────────────────────────────┤
│                                                                        │
│                          ▲ WX Mark                                     │
│                         ╱│                                             │
│                        ╱ │                                             │
│        [planned]  - -╱- -│- - - - [layline]                           │
│                     ╱    │                                             │
│                    ╱     │                                             │
│                   ╱      │                                             │
│        [actual]  ╱       │                                             │
│                 ●────────┤  ← You are here                            │
│                ╱╲        │                                             │
│               ╱  ╲       │    Planned arrival: 01:45:00               │
│              ╱    ╲      │    Current ETA:     01:42:30               │
│             ╱      ╲     │    Delta: -2:30 (AHEAD)                    │
│            ╱        ╲    │                                             │
│           ╱          ╲   │                                             │
│    ─────●─────────────●──┤                                             │
│    Start              Pin                                              │
│                                                                        │
│  [Leg 1: Start → WX]  Progress: 68%   Performance: 103%               │
│                                                                        │
└────────────────────────────────────────────────────────────────────────┘
```

### Data Inputs

**Pre-Race Setup:**
- Import route from QTVLM (waypoints + expected conditions)
- Or manually define: start line, marks, expected TWD/TWS per leg
- Expected leg times (from routing or manual entry)

**During Race:**
- Real-time position, speed, wind from instruments
- Automatic leg detection (when you round a mark)
- Running calculation of ETA vs planned

### Key Metrics

For each leg, continuously calculate and display:

| Metric | Description |
|--------|-------------|
| Progress % | Distance made good toward mark / total leg distance |
| ETA | Estimated time of arrival at next mark |
| Delta vs Plan | Current ETA minus planned arrival time |
| Performance % | Current boat speed vs polar target |
| VMG to Mark | Actual VMG toward the mark |
| Optimal VMG | What VMG should be at current conditions |
| Layline Time | Time until reaching layline |

### Implementation

```typescript
interface LiveRaceState {
  // Route definition
  route: {
    legs: RouteLeg[];
    startTime: number;
  };
  
  // Current state
  currentLeg: number;
  legStartTime: number;
  
  // Progress tracking
  distanceToMark: number;
  bearingToMark: number;
  progressPercent: number;
  
  // Time tracking
  plannedArrival: number;
  currentEta: number;
  deltaSeconds: number;  // Negative = ahead
  
  // Recent track for display
  recentTrack: Position[];  // Last N minutes of positions
}

interface RouteLeg {
  startMark: Mark;
  endMark: Mark;
  legType: 'upwind' | 'downwind' | 'reaching';
  plannedDistance: number;
  plannedDuration: number;  // seconds
  expectedTws: number;
  expectedTwd: number;
}
```

---

## Feature 2: Windward-Leeward Course Display

### Concept

A purpose-built visualization for W/L racing that shows:
- The course geometry
- Laylines based on current wind and polars
- Your position and track
- Optimal vs actual path comparison

This is **not** a nav chart - it's a tactical diagram that updates with wind shifts.

### Course Setup

Quick input form before the race:

```
┌────────────────────────────────────────────────────────────────────────┐
│  WINDWARD-LEEWARD COURSE SETUP                                        │
├────────────────────────────────────────────────────────────────────────┤
│                                                                        │
│  START LINE                                                           │
│  ┌──────────────────────────────────────┐                             │
│  │ Pin Position:  [32.7123] [−117.234]  │  ← GPS or pin boat         │
│  │ RC Position:   [32.7125] [−117.233]  │  ← GPS or enter manually   │
│  │ -- OR --                              │                             │
│  │ Pin Bearing from RC: [245]° Range: [0.08] nm                       │
│  └──────────────────────────────────────┘                             │
│                                                                        │
│  WINDWARD MARK                                                        │
│  ┌──────────────────────────────────────┐                             │
│  │ Bearing from start: [355]°           │                             │
│  │ Distance: [1.2] nm                   │                             │
│  │ -- OR --                              │                             │
│  │ Position: [32.7245] [−117.236]       │                             │
│  └──────────────────────────────────────┘                             │
│                                                                        │
│  LEEWARD MARK                                                         │
│  ┌──────────────────────────────────────┐                             │
│  │ ○ Use Pin (gate at start line)       │                             │
│  │ ● Offset Mark                         │                             │
│  │   Bearing from WX: [175]°            │                             │
│  │   Distance: [1.1] nm                 │                             │
│  └──────────────────────────────────────┘                             │
│                                                                        │
│  CURRENT ESTIMATE (Pre-Race)                                          │
│  ┌──────────────────────────────────────┐                             │
│  │ Set: [185]° (direction flowing TO)   │                             │
│  │ Drift: [0.4] kt                      │                             │
│  │ ☑ Log actual current during race     │                             │
│  └──────────────────────────────────────┘                             │
│                                                                        │
│  [Preview Course]  [Start Race]                                       │
│                                                                        │
└────────────────────────────────────────────────────────────────────────┘
```

### Course Visualization

The main tactical display:

```
┌────────────────────────────────────────────────────────────────────────┐
│  W/L TACTICAL DISPLAY          TWD: 358°  TWS: 12.4kt  Leg: Beat 1   │
├────────────────────────────────────────────────────────────────────────┤
│                                                                        │
│                    [Port Layline]    [Stbd Layline]                   │
│                           ╲    ▲ WX    ╱                              │
│                            ╲   │      ╱                               │
│                             ╲  │     ╱                                │
│                              ╲ │    ╱                                 │
│                               ╲│   ╱   Zone: 0:45 to port layline    │
│                                │  ╱                                   │
│                               ╱│ ╱                                    │
│                              ╱ │╱                                     │
│                      [track]╱  ●  ← You (STB tack)                   │
│                            ╱  ╱│                                      │
│                           ╱  ╱ │                                      │
│                          ╱  ╱  │                                      │
│                         ╱  ╱   │                                      │
│                        ╱  ╱    │   [Optimal track shown dashed]      │
│                       ╱  ╱     │                                      │
│                      ╱  ╱      │                                      │
│    Pin ●───────────────────────● RC                                   │
│                     START                                              │
│                                                                        │
│  ┌─────────────────────────────────────────────────────────────────┐  │
│  │ To WX Mark: 0.74nm @ 002°   VMG: 4.2kt   ETA: 10:32            │  │
│  │ Optimal TWA: 42°  Actual: 44° (+2° low)   Perf: 101%           │  │
│  │ Current effect: +0.1kt VMG (favorable)                          │  │
│  └─────────────────────────────────────────────────────────────────┘  │
│                                                                        │
└────────────────────────────────────────────────────────────────────────┘
```

### Layline Calculation

Laylines are calculated dynamically based on:

1. **Current TWD** (smoothed)
2. **Optimal upwind/downwind TWA** from polar
3. **Current set/drift** (if provided or measured)

```python
def calculate_laylines(mark_position, boat_position, twd, optimal_twa, current_set, current_drift):
    """
    Calculate port and starboard laylines to a mark.
    
    Returns two lines (as bearing from mark) and distances.
    """
    
    # Base layline angles (no current)
    port_layline_bearing = twd - optimal_twa  # Wind from 360, TWA 42 → layline at 318
    stbd_layline_bearing = twd + optimal_twa  # Wind from 360, TWA 42 → layline at 42
    
    # Adjust for current
    if current_drift > 0:
        # Current pushes you - need to adjust layline
        # This is simplified - proper calculation uses vector math
        current_effect_angle = calculate_current_layline_shift(
            optimal_twa, 
            target_speed,  # From polar
            current_set, 
            current_drift
        )
        
        # Current from behind and to windward helps port tack, hurts starboard
        # (This is course-specific - needs full vector calculation)
        port_layline_bearing += current_effect_angle
        stbd_layline_bearing -= current_effect_angle
    
    return {
        'port_layline': normalize_angle(port_layline_bearing),
        'stbd_layline': normalize_angle(stbd_layline_bearing),
    }


def calculate_current_layline_shift(twa, boat_speed, current_set, current_drift):
    """
    Calculate how much current shifts the effective layline.
    
    When current is perpendicular to your track, it shifts the layline.
    When current is along your track, it changes your VMG but not the layline angle.
    """
    
    # This is a simplified model
    # Full implementation would solve the velocity triangle
    
    # Maximum shift occurs when current is beam-on to the course
    max_shift = math.degrees(math.atan(current_drift / boat_speed))
    
    return max_shift  # Adjust sign based on geometry
```

### Optimal Track Calculation

Show the "ideal" path based on:
- Sailing the laylines (no extra distance)
- Hitting shifts optimally
- Accounting for current

```python
def calculate_optimal_track(start_pos, mark_pos, twd, optimal_twa, current):
    """
    Calculate the optimal sailing track from start to mark.
    
    For a beat, this is two legs: tack to layline, then to mark.
    """
    
    laylines = calculate_laylines(mark_pos, start_pos, twd, optimal_twa, 
                                   current['set'], current['drift'])
    
    # Determine which tack to start on
    bearing_to_mark = calculate_bearing(start_pos, mark_pos)
    wind_angle = angle_difference(bearing_to_mark, twd)
    
    if wind_angle > 0:
        # Mark is to the right of wind - start on starboard
        first_tack = 'starboard'
        first_heading = twd + optimal_twa
        layline_to_hit = laylines['port_layline']
    else:
        # Mark is to the left of wind - start on port
        first_tack = 'port'
        first_heading = twd - optimal_twa
        layline_to_hit = laylines['stbd_layline']
    
    # Calculate intersection point with layline
    tack_point = line_intersection(
        start_pos, first_heading,
        mark_pos, layline_to_hit + 180  # Layline extends back from mark
    )
    
    return {
        'segments': [
            {'from': start_pos, 'to': tack_point, 'tack': first_tack},
            {'from': tack_point, 'to': mark_pos, 'tack': opposite_tack(first_tack)}
        ],
        'total_distance': distance(start_pos, tack_point) + distance(tack_point, mark_pos),
        'tack_point': tack_point
    }
```

### Real-Time Updates

The display updates continuously:

1. **Laylines shift with wind** - As TWD changes, laylines rotate
2. **Position updates** - Your boat icon moves
3. **Track history** - Shows your sailed path
4. **Metrics recalculate** - ETA, VMG, performance all update

### "Ghost Boat" Optimal Track

Show where you *would* be if sailing the optimal track:

```python
def calculate_ghost_position(race_start_time, current_time, optimal_track, target_vmg):
    """
    Calculate where a boat would be if sailing perfectly.
    """
    
    elapsed = current_time - race_start_time
    distance_made_good = target_vmg * (elapsed / 3600)  # Convert to nm
    
    # Walk along the optimal track segments
    remaining = distance_made_good
    for segment in optimal_track['segments']:
        segment_length = distance(segment['from'], segment['to'])
        if remaining <= segment_length:
            # Ghost is on this segment
            fraction = remaining / segment_length
            return interpolate_position(segment['from'], segment['to'], fraction)
        remaining -= segment_length
    
    # Past the mark
    return optimal_track['segments'][-1]['to']
```

---

## Feature 3: Current Logging & Learning

### Pre-Race Current Estimate

Enter your expected current before the race:
- From tide tables
- From local knowledge
- From pre-race observations

```typescript
interface CurrentEstimate {
  set: number;      // Direction current flows TO (degrees)
  drift: number;    // Speed (knots)
  source: 'tide_table' | 'observation' | 'manual';
  confidence: 'low' | 'medium' | 'high';
  timestamp: number;
}
```

### In-Race Current Measurement

The system continuously calculates actual current from:
- SOG/COG vs STW/HDG vectors

Log these measurements for:
1. **Real-time display updates** - Adjust laylines as you learn the actual current
2. **Next lap planning** - Use measured current for subsequent laps

```typescript
interface CurrentMeasurement {
  timestamp: number;
  position: Position;
  
  // Measured values
  set: number;
  drift: number;
  
  // Conditions during measurement
  tws: number;
  sog: number;
  stw: number;
  
  // Quality
  confidence: number;  // Based on stable conditions
}
```

### Current History Display

Show current measurements around the course:

```
┌────────────────────────────────────────────────────────────────────────┐
│  CURRENT LOG                                    Lap 2                  │
├────────────────────────────────────────────────────────────────────────┤
│                                                                        │
│                         ▲ WX                                          │
│                   0.3kt ↗                                             │
│                        ╱│╲                                            │
│                       ╱ │ ╲                                           │
│               0.4kt ↗╱  │  ╲↖ 0.3kt                                  │
│                     ╱   │   ╲                                         │
│                    ╱    │    ╲                                        │
│            0.5kt ↗╱     │     ╲↖ 0.4kt                               │
│                  ╱      │      ╲                                      │
│                 ╱       │       ╲                                     │
│         0.5kt ↗╱        │        ╲↖ 0.4kt                            │
│               ╱         │         ╲                                   │
│    Pin ●───────────────────────────● RC                               │
│              0.4kt →                                                   │
│                                                                        │
│  Current Summary:                                                      │
│  Left side:  0.45kt avg @ 195° (slightly favorable)                   │
│  Right side: 0.35kt avg @ 190° (neutral)                              │
│  Start area: 0.40kt @ 185° (as predicted)                             │
│                                                                        │
│  [Export for Next Lap]  [Reset]                                       │
│                                                                        │
└────────────────────────────────────────────────────────────────────────┘
```

### Current Zones

Define zones around the course where current differs:

```typescript
interface CurrentZone {
  id: string;
  name: string;  // "Left side of beat", "Start area"
  polygon: Position[];  // Boundary
  
  // Estimated current in this zone
  estimate: CurrentEstimate;
  
  // Measurements taken in this zone
  measurements: CurrentMeasurement[];
  
  // Computed average
  averageSet: number;
  averageDrift: number;
  confidence: number;
}
```

---

## Data Model Additions

### Course Definition Table

```sql
CREATE TABLE courses (
    id TEXT PRIMARY KEY,
    boat_id TEXT NOT NULL REFERENCES boats(id),
    
    -- Course identification
    name TEXT NOT NULL,
    course_type TEXT NOT NULL,  -- 'windward_leeward', 'triangle', 'custom'
    
    -- Marks (JSON array)
    marks_json TEXT NOT NULL,
    /*
    [
        {"id": "start_pin", "name": "Pin", "lat": 32.7123, "lon": -117.234, "type": "start"},
        {"id": "start_rc", "name": "RC Boat", "lat": 32.7125, "lon": -117.233, "type": "start"},
        {"id": "wx", "name": "Windward", "lat": 32.7245, "lon": -117.236, "type": "windward"},
        {"id": "lx", "name": "Leeward", "lat": 32.7100, "lon": -117.235, "type": "leeward"}
    ]
    */
    
    -- Course sequence for multi-lap
    leg_sequence_json TEXT,  -- ["start", "wx", "lx", "wx", "finish"]
    
    -- Pre-race current estimate
    current_estimate_json TEXT,
    
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);
```

### Current Measurements Table

```sql
CREATE TABLE current_measurements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    race_id TEXT NOT NULL REFERENCES races(id),
    
    timestamp INTEGER NOT NULL,
    lat REAL NOT NULL,
    lon REAL NOT NULL,
    
    -- Measured current
    current_set REAL NOT NULL,
    current_drift REAL NOT NULL,
    
    -- Conditions during measurement
    tws REAL,
    sog REAL,
    stw REAL,
    
    -- Quality indicator (0-1)
    confidence REAL,
    
    -- Optional zone assignment
    zone_id TEXT
);

CREATE INDEX idx_current_measurements_race ON current_measurements(race_id);
CREATE INDEX idx_current_measurements_time ON current_measurements(timestamp);
```

### Live Race State Table

```sql
CREATE TABLE live_race_state (
    race_id TEXT PRIMARY KEY REFERENCES races(id),
    
    -- Current leg
    current_leg INTEGER NOT NULL DEFAULT 0,
    leg_start_time INTEGER,
    
    -- Course reference
    course_id TEXT REFERENCES courses(id),
    
    -- Plan vs actual tracking
    planned_leg_times_json TEXT,  -- [3600, 1800, 3600, ...]  seconds per leg
    actual_leg_times_json TEXT,   -- Filled in as legs complete
    
    -- Live metrics (updated frequently)
    distance_to_mark REAL,
    bearing_to_mark REAL,
    eta_seconds REAL,
    time_delta_seconds REAL,  -- vs plan, negative = ahead
    
    updated_at INTEGER NOT NULL
);
```

---

## API Additions

### Course Management

```
POST /boats/{boatId}/courses
    Create a new course definition

GET /boats/{boatId}/courses
    List saved courses

GET /courses/{courseId}
    Get course details

PUT /courses/{courseId}
    Update course

DELETE /courses/{courseId}
    Delete course
```

### Live Race Tactical Data

```
GET /races/{raceId}/tactical
    Get current tactical state (live race)
    
Response:
{
    "course": { ... },
    "currentLeg": 1,
    "position": {"lat": 32.72, "lon": -117.23},
    "mark": {"name": "WX", "bearing": 2, "distance": 0.74},
    "laylines": {
        "port": {"bearing": 318, "timeToReach": 45},
        "starboard": {"bearing": 42, "timeToReach": 180}
    },
    "optimalTrack": { ... },
    "ghostPosition": {"lat": 32.725, "lon": -117.232},
    "deltaVsGhost": -0.05,  // nm ahead of ghost
    "current": {
        "estimated": {"set": 185, "drift": 0.4},
        "measured": {"set": 190, "drift": 0.45}
    },
    "eta": {
        "planned": 1699545600,
        "current": 1699545450,
        "delta": -150
    }
}

POST /races/{raceId}/tactical/round-mark
    Manually trigger mark rounding (if auto-detect misses)

POST /races/{raceId}/current-measurement
    Log a manual current observation
```

### WebSocket Tactical Stream

```typescript
// Subscribe to tactical updates
{
    type: 'subscribe',
    payload: { channels: ['tactical'] }
}

// Tactical update message (sent every second)
{
    type: 'tactical',
    timestamp: 1699545600000,
    payload: {
        leg: 1,
        distanceToMark: 0.74,
        bearingToMark: 2,
        vmgToMark: 4.2,
        etaSeconds: 632,
        laylines: {
            port: { bearing: 318, timeSeconds: 45, distance: 0.12 },
            starboard: { bearing: 42, timeSeconds: 180, distance: 0.48 }
        },
        current: { set: 190, drift: 0.45 },
        ghostDelta: -0.05  // nm, negative = ahead
    }
}
```

---

## UI Components

### Course Setup Widget

Quick course entry form with visual preview:
- Drag marks on mini-map to position
- Enter bearing/distance or lat/lon
- Preview course with current wind

### Tactical Display Widget

The main W/L visualization:
- Course outline with marks
- Dynamic laylines
- Boat position with heading indicator
- Sailed track
- Ghost position (optional)
- Current vectors

### ETA/Delta Display Widget

Simple numeric display:
```
┌─────────────────────────┐
│  TO MARK: WX           │
│  Dist: 0.74nm @ 002°   │
│                        │
│  ETA: 10:32            │
│  vs Plan: -2:30        │
│  (AHEAD)               │
└─────────────────────────┘
```

### Current Display Widget

Show current around the course:
- Arrow vectors on mini-course
- Summary statistics
- Trend (increasing/decreasing)

---

## Implementation Priority

1. **Course Setup** - Define and save W/L courses
2. **Layline Calculation** - Core algorithm with current support
3. **Tactical Display** - Visual course representation
4. **Live ETA Tracking** - Plan vs actual timing
5. **Current Logging** - Measurement and averaging
6. **Ghost Boat** - Optimal position tracking
7. **Multi-Lap Learning** - Use lap 1 data to improve lap 2 predictions
