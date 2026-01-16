# Windward/Leeward Tactical Display Specification

## Overview

A dedicated real-time tactical view for windward/leeward racing that shows:
- The course geometry (marks, laylines, gates)
- Your current position and track
- Optimal vs actual course comparison
- Live gap analysis ("how are we doing vs plan")
- Current estimates and actuals

This view works both **live during racing** and in **replay mode** for post-race analysis.

## Course Setup

### Pre-Race Configuration

Before the start, the user defines the course:

```
┌────────────────────────────────────────────────────────────────────────┐
│  COURSE SETUP                                                          │
├────────────────────────────────────────────────────────────────────────┤
│                                                                        │
│  COURSE TYPE: [Windward/Leeward ▼]                                    │
│                                                                        │
│  ─────────────────────────────────────────────────────────────────    │
│                                                                        │
│  START LINE                                                            │
│  ┌─────────────────────────────────────────────────────────────────┐  │
│  │ Pin End:     ○ [Drop Pin] or 32°54.123'N  117°12.456'W         │  │
│  │ Boat End:    ○ [Drop Pin] or 32°54.234'N  117°12.345'W         │  │
│  │                                                                  │  │
│  │ Line Length: 0.15 nm (calculated)                               │  │
│  │ Line Bearing: 085° / 265°                                       │  │
│  └─────────────────────────────────────────────────────────────────┘  │
│                                                                        │
│  WINDWARD MARK                                                         │
│  ┌─────────────────────────────────────────────────────────────────┐  │
│  │ Method:  ○ Range & Bearing   ● Position                         │  │
│  │                                                                  │  │
│  │ Range from Pin:  1.2 nm                                         │  │
│  │ Bearing from Pin: 355° (or "to wind" for auto-adjust)          │  │
│  │                                                                  │  │
│  │ OR Position: [Drop Pin] or ___°___'N  ___°___'W                │  │
│  └─────────────────────────────────────────────────────────────────┘  │
│                                                                        │
│  LEEWARD MARK / GATE                                                   │
│  ┌─────────────────────────────────────────────────────────────────┐  │
│  │ Type:  ● Same as Pin   ○ Offset   ○ Gate   ○ Custom Position   │  │
│  │                                                                  │  │
│  │ If Offset: Distance: 0.05 nm  Direction: [Downwind ▼]          │  │
│  │ If Gate: Gate Width: 0.08 nm                                    │  │
│  └─────────────────────────────────────────────────────────────────┘  │
│                                                                        │
│  COURSE PARAMETERS                                                     │
│  ┌─────────────────────────────────────────────────────────────────┐  │
│  │ Number of Legs: [4 ▼] (W-L-W-L-Finish)                         │  │
│  │ Finish:  ● At Leeward   ○ At Windward   ○ Separate Line        │  │
│  └─────────────────────────────────────────────────────────────────┘  │
│                                                                        │
│  [Save Course Template]                [Apply & Start]                 │
│                                                                        │
└────────────────────────────────────────────────────────────────────────┘
```

### Quick Setup Options

- **"Drop Pin"**: Tap current GPS position (useful when at the mark)
- **"To Wind"**: Auto-calculate windward mark bearing from current TWD
- **Course Templates**: Save and recall common courses (yacht club standard courses)

### Course Data Structure

```typescript
interface WLCourse {
  id: string;
  name: string;
  
  // Start line
  start: {
    pin: Position;        // Required
    boat: Position;       // Required
    bearing: number;      // Calculated from pin/boat
  };
  
  // Windward mark
  windward: {
    position?: Position;  // If known
    rangeFromPin?: number;  // nm
    bearingFromPin?: number;  // degrees, or null for "to wind"
  };
  
  // Leeward mark/gate
  leeward: {
    type: 'pin' | 'offset' | 'gate' | 'custom';
    position?: Position;
    offset?: { distance: number; direction: 'downwind' | 'left' | 'right' };
    gateWidth?: number;   // For gate type
  };
  
  // Course structure
  legs: number;           // Total legs
  finishAt: 'leeward' | 'windward' | 'separate';
  
  // Pre-race estimates
  estimates: {
    twd: number;          // Expected wind direction
    tws: number;          // Expected wind speed
    currentSet: number;   // Current direction
    currentDrift: number; // Current speed (knots)
  };
}
```

## Live Display

### Main Tactical View

```
┌────────────────────────────────────────────────────────────────────────────────┐
│  W/L TACTICAL                    Leg 1 of 4 (Beat)         TWD: 358° TWS: 12kt │
├────────────────────────────────────────────────────────────────────────────────┤
│                                                                                │
│                           ▲ WINDWARD                                           │
│                          /█\                                                   │
│                         / │ \                                                  │
│                        /  │  \                                                 │
│                       /   │   \                                                │
│              Port    /    │    \   Starboard                                   │
│             Layline /     │     \  Layline                                     │
│                    /      │      \                                             │
│                   /       │       \                                            │
│                  /    [optimal]    \                                           │
│                 /     [track]       \                                          │
│                /        ╱            \                                         │
│               /        ╱              \                                        │
│              /        ╱                \                                       │
│             /       ╱                   \                                      │
│            /      ╱ [you]                \                                     │
│           /     ●═══════════════          \                                    │
│          /      ↑ HDG 315°                 \                                   │
│         /       │                           \                                  │
│        /        │                            \                                 │
│       /         │                             \                                │
│      /          │                              \                               │
│     ────────────┼───────────────────────────────                              │
│    PIN ●────────┼────────────────────────● BOAT                               │
│                 │                                                              │
│              [wind]                                                            │
│                ↓                                                               │
│                                                                                │
├────────────────────────────────────────────────────────────────────────────────┤
│  To Layline: 2:15 (P)  │  To Mark: 0.82nm  │  Gain/Loss: +12s vs optimal      │
│  Current: 0.3kt @ 180° │  VMG: 4.2kt (98%) │  Leg Progress: 35%               │
└────────────────────────────────────────────────────────────────────────────────┘
```

### Key Display Elements

#### 1. Course Geometry
- **Marks**: Clear icons for windward mark, leeward mark/gate, start line
- **Laylines**: Calculated from current TWD and optimal VMG angle from polar
- **Wind indicator**: Arrow showing TWD at bottom of display

#### 2. Position & Track
- **Current position**: Boat icon with heading indicator
- **Sailed track**: Trail showing where you've been (colored by performance)
- **Optimal track**: Dashed line showing theoretical best path

#### 3. Layline Calculations

```python
def calculate_laylines(windward_mark, twd, optimal_twa, current_set, current_drift):
    """
    Calculate layline bearings accounting for current.
    
    Returns (port_layline_bearing, starboard_layline_bearing)
    """
    
    # Base laylines from wind
    port_layline = twd - optimal_twa
    starboard_layline = twd + optimal_twa
    
    # Adjust for current
    # Current pushes you sideways, effectively rotating the laylines
    if current_drift > 0:
        # Calculate the current's effect on COG vs HDG
        # This is a simplification - proper calc needs vector math
        current_effect = calculate_current_offset(
            stw=polar_target_speed,
            hdg=port_layline,
            current_set=current_set,
            current_drift=current_drift
        )
        
        port_layline += current_effect.port_adjustment
        starboard_layline += current_effect.starboard_adjustment
    
    return (normalize_angle(port_layline), normalize_angle(starboard_layline))
```

#### 4. Real-Time Metrics Bar

| Metric | Description |
|--------|-------------|
| To Layline | Time until you reach the layline (and which one) |
| To Mark | Distance to current target mark |
| Gain/Loss | Running comparison vs optimal theoretical track |
| Current | Latest current estimate (set/drift) |
| VMG | Current VMG and % of target |
| Leg Progress | % of leg completed |

### Optimal Track Calculation

The "optimal track" is the theoretical best path given:
- Starting position
- Mark position  
- Wind direction and speed
- Polar targets
- Current estimates

For a **windward leg**:
```python
def calculate_optimal_windward_track(start, mark, twd, polar, current):
    """
    Calculate optimal track for windward leg.
    
    Simple case: sail to layline, then tack to mark.
    More complex: multiple tacks for wind shifts, current.
    """
    
    # Get optimal VMG angle from polar
    optimal_twa = polar.get_optimal_vmg_angle(tws, upwind=True)
    
    # Calculate laylines
    port_layline, stbd_layline = calculate_laylines(
        mark, twd, optimal_twa, current.set, current.drift
    )
    
    # Determine which tack to start on
    bearing_to_mark = calculate_bearing(start, mark)
    
    # Simple strategy: sail the longer tack first
    port_distance = calculate_distance_to_layline(start, mark, port_layline)
    stbd_distance = calculate_distance_to_layline(start, mark, stbd_layline)
    
    if port_distance > stbd_distance:
        # Start on port, tack to starboard at layline
        tack_point = calculate_layline_intersection(start, port_layline, mark, stbd_layline)
        return [start, tack_point, mark]
    else:
        # Start on starboard, tack to port at layline
        tack_point = calculate_layline_intersection(start, stbd_layline, mark, port_layline)
        return [start, tack_point, mark]
```

For a **leeward leg**:
```python
def calculate_optimal_leeward_track(start, mark, twd, polar, current):
    """Similar but for downwind, with gybe instead of tack."""
    
    optimal_twa = polar.get_optimal_vmg_angle(tws, upwind=False)
    
    # Downwind laylines
    port_layline = twd + 180 - optimal_twa
    stbd_layline = twd + 180 + optimal_twa
    
    # ... similar logic
```

### Live Gain/Loss Calculation

This is the key "how are we doing" metric:

```python
def calculate_gain_loss(actual_track, optimal_track, mark, twd, polar):
    """
    Calculate cumulative gain or loss vs optimal track.
    
    Returns time in seconds (positive = ahead, negative = behind).
    """
    
    # Method 1: VMG comparison
    # Compare actual VMG achieved vs optimal VMG over time
    
    optimal_vmg = polar.get_target_vmg(current_tws, upwind=is_upwind)
    
    # Integrate actual VMG over sailed time
    actual_vmg_distance = integrate_vmg(actual_track)
    
    # What distance would optimal VMG have covered?
    elapsed_time = actual_track[-1].time - actual_track[0].time
    optimal_vmg_distance = optimal_vmg * elapsed_time
    
    # Convert distance delta to time delta
    distance_delta = actual_vmg_distance - optimal_vmg_distance
    time_delta = distance_delta / optimal_vmg * 3600  # seconds
    
    return time_delta
```

### Alternate Gain/Loss: Position-Based

```python
def calculate_position_based_gain_loss(current_pos, optimal_pos_at_same_time, mark):
    """
    Where should we be if we sailed optimal?
    How far ahead/behind that are we?
    """
    
    # Distance from optimal position to mark
    optimal_remaining = distance(optimal_pos_at_same_time, mark)
    
    # Distance from actual position to mark
    actual_remaining = distance(current_pos, mark)
    
    # Delta in distance
    distance_delta = optimal_remaining - actual_remaining  # Positive = closer to mark = good
    
    # Convert to time using current VMG
    time_delta = distance_delta / current_vmg * 3600
    
    return time_delta
```

## Current Tracking

### Pre-Race Current Estimate

User enters expected current before the race:

```
┌─────────────────────────────────────────────────────────────────┐
│  CURRENT ESTIMATE                                               │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Set (direction flowing TO): [180 °]                           │
│  Drift (speed):              [0.5 kt]                          │
│                                                                 │
│  Source: [Tidal prediction ▼]                                  │
│                                                                 │
│  ─── Or ───                                                    │
│                                                                 │
│  [Measure from instruments] (requires stationary period)       │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Live Current Logging

During racing, user can log actual current observations:

```
┌─────────────────────────────────────────────────────────────────┐
│  LOG CURRENT OBSERVATION                   [+ Quick Log]       │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Auto-calculated from instruments:                             │
│  Set: 175°   Drift: 0.4 kt                                     │
│                                                                 │
│  Location: Near windward mark (auto from GPS)                  │
│  Time: 14:32:15                                                │
│                                                                 │
│  [Confirm & Save]  [Edit Values]  [Cancel]                     │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Current Model for Multi-Lap

For multi-lap W/L races, the system builds a current model:

```typescript
interface CurrentObservation {
  timestamp: number;
  position: Position;
  set: number;
  drift: number;
  source: 'calculated' | 'manual' | 'pre-race';
  confidence: number;
}

interface CurrentModel {
  observations: CurrentObservation[];
  
  // Get best current estimate for a position/time
  getEstimate(position: Position, time: number): CurrentEstimate;
  
  // Spatial interpolation if we have multiple observations
  // Time weighting (recent observations weighted higher)
}
```

**Usage in lap 2+:**
```
"Last lap at the windward mark we measured 0.4kt at 175°.
 Adjusting laylines accordingly."
```

## Replay Mode

The same display works in replay mode with additional controls:

```
┌────────────────────────────────────────────────────────────────────────┐
│  REPLAY MODE                                    Race: Hot Rum Race 1   │
├────────────────────────────────────────────────────────────────────────┤
│                                                                        │
│  [Same tactical display as live mode, but showing historical data]    │
│                                                                        │
│                                                                        │
├────────────────────────────────────────────────────────────────────────┤
│  ◀◀   ◀   ▶   ▶▶  │  00:12:34 / 01:45:00  │  [1x ▼]  │  Leg [2 ▼]   │
│  ──────────────────●─────────────────────────────────────────────────  │
│                                                                        │
│  Showing: Leg 2 (Beat to Windward)                                    │
│  Gain/Loss at this point: -8 seconds                                  │
│                                                                        │
│  [Compare to Optimal]  [Show Wind Shifts]  [Export Leg Analysis]      │
└────────────────────────────────────────────────────────────────────────┘
```

### Replay Features

1. **Scrub through time**: Drag timeline to any point in the race
2. **Jump to legs**: Quick navigation between legs
3. **Overlay actual vs optimal**: Side-by-side or overlaid tracks
4. **Wind shift markers**: Show where significant shifts occurred
5. **Decision points**: Mark where different choices would have helped

## "How's It Going" Live Summary

A condensed view for quick situational awareness:

```
┌───────────────────────────────────────────────────────────┐
│  LEG STATUS                                               │
├───────────────────────────────────────────────────────────┤
│                                                           │
│  Beat to Windward Mark    Progress: ████████░░ 78%       │
│                                                           │
│  VMG:      4.2 kt (102% of target)     ✓ Above target    │
│  To Mark:  0.24 nm                                        │
│  ETA:      2:05 at current VMG                           │
│                                                           │
│  Layline Status:                                          │
│  ● Starboard layline in 0:45                             │
│  ○ Port layline: would require 2 extra tacks             │
│                                                           │
│  vs Optimal Track:                                        │
│  ┌───────────────────────────────────────────────────┐   │
│  │ Currently: +12 seconds ahead                       │   │
│  │ ████████████████████░░░░░░░░░░░░░░░░░░░          │   │
│  │ -60s        0s        +60s                        │   │
│  └───────────────────────────────────────────────────┘   │
│                                                           │
│  Recent Trend: Gaining 3 sec/min (good VMG, lifted)      │
│                                                           │
└───────────────────────────────────────────────────────────┘
```

## Data Requirements

### Inputs Needed

**From User (Pre-Race):**
- Course geometry (marks, start line)
- Current estimate
- Wind estimate (or use live)

**From Instruments (Live):**
- Position (GPS)
- TWD, TWS
- STW, SOG, COG, HDG
- Current (calculated from vectors)

**From Polar:**
- Optimal VMG angles for current TWS
- Target speeds

### Storage

```sql
-- Course definitions (reusable)
CREATE TABLE wl_courses (
    id TEXT PRIMARY KEY,
    boat_id TEXT NOT NULL,
    name TEXT NOT NULL,
    course_json TEXT NOT NULL,  -- Full WLCourse structure
    created_at INTEGER,
    last_used_at INTEGER
);

-- Course instances (used in races)
CREATE TABLE race_courses (
    id TEXT PRIMARY KEY,
    race_id TEXT NOT NULL,
    course_id TEXT,  -- Reference to template, if used
    actual_course_json TEXT NOT NULL,  -- Actual marks used
    pre_race_estimates_json TEXT,
    FOREIGN KEY (race_id) REFERENCES races(id)
);

-- Current observations
CREATE TABLE current_observations (
    id TEXT PRIMARY KEY,
    race_id TEXT NOT NULL,
    timestamp INTEGER NOT NULL,
    lat REAL,
    lon REAL,
    current_set REAL,
    current_drift REAL,
    source TEXT,  -- 'calculated', 'manual', 'pre-race'
    notes TEXT,
    FOREIGN KEY (race_id) REFERENCES races(id)
);

-- Leg analysis (computed)
CREATE TABLE leg_analysis (
    id TEXT PRIMARY KEY,
    race_id TEXT NOT NULL,
    leg_number INTEGER NOT NULL,
    leg_type TEXT,  -- 'beat', 'run', 'reach'
    start_time INTEGER,
    end_time INTEGER,
    
    -- Optimal track
    optimal_track_json TEXT,
    optimal_time_seconds REAL,
    
    -- Actual performance
    actual_time_seconds REAL,
    gain_loss_seconds REAL,
    
    -- Breakdown
    breakdown_json TEXT,
    
    FOREIGN KEY (race_id) REFERENCES races(id)
);
```

## Implementation Priority

### Phase 1: Basic Display
- [ ] Course setup UI
- [ ] Static course rendering (marks, laylines)
- [ ] Current position display
- [ ] Basic layline calculation (no current)

### Phase 2: Live Tracking
- [ ] Track rendering with performance coloring
- [ ] Gain/loss calculation
- [ ] Current adjustment to laylines
- [ ] Real-time metrics bar

### Phase 3: Current Tracking
- [ ] Pre-race current entry
- [ ] Live current calculation display
- [ ] Manual current logging
- [ ] Multi-lap current model

### Phase 4: Replay Integration
- [ ] Replay controls for W/L view
- [ ] Optimal track overlay
- [ ] Post-race leg analysis
- [ ] Export functionality

## UI Considerations

### On-Water Readability
- Large, high-contrast display
- Simple geometry (no cluttered chart underneath)
- Key metrics visible at a glance
- Touch-friendly controls

### Orientation
- Default: Wind at bottom, windward mark at top
- Option: North-up (standard chart orientation)
- Option: Heading-up (boat always pointing up)

### Scale
- Auto-scale to show current leg
- Option to zoom out to see full course
- Option to zoom in on mark approach
