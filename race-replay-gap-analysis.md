# Race Replay and Gap Analysis Module

## Overview

This module provides post-race analysis capabilities, allowing sailors to understand not just *what* happened, but *why* - specifically decomposing time gained or lost into controllable factors (execution, routing) vs uncontrollable factors (conditions different from forecast).

## Core Concept: The Attribution Problem

When you finish a race slower than planned, there are three possible causes:

1. **Routing Delta** - You sailed more distance than necessary (tactical decisions, current effects, suboptimal VMG angles)

2. **Conditions Delta** - The wind was different than expected (lighter, stronger, different direction) so your polar targets themselves were different than planned

3. **Execution Delta** - Given the actual conditions, you sailed below your polar potential (helming, trim, crew work)

This module separates these factors so you can focus your debrief on what matters.

## Data Requirements

### Required Inputs

**From QTVLM or routing software:**
- Planned route (waypoints/marks)
- Expected conditions at routing time (TWS, TWD per leg or time segment)
- Planned timing/ETA

**From recorded race data:**
- Actual track (GPS positions)
- Actual conditions (TWS, TWD, TWA)
- Actual boat speed (STW, SOG)
- Polar targets at actual conditions

### Import Formats

**GPX Route Import:**
```xml
<gpx>
  <rte>
    <name>Vineyard Race 2024</name>
    <rtept lat="41.123" lon="-71.456">
      <name>Start</name>
      <type>start</type>
    </rtept>
    <rtept lat="41.234" lon="-71.567">
      <name>Buzzards Tower</name>
      <type>mark</type>
    </rtept>
    <!-- ... -->
  </rte>
</gpx>
```

**QTVLM Route Export:**
The application should support QTVLM's native export format. Key data:
- Waypoint positions
- Forecasted wind at each waypoint
- Optimal headings/TWA
- Expected arrival times

**CSV Forecast Data:**
```csv
timestamp,lat,lon,tws,twd,current_set,current_drift
2024-07-15T18:00:00Z,41.123,-71.456,12.5,225,45,0.8
2024-07-15T19:00:00Z,41.180,-71.520,14.0,230,40,0.6
```

## Gap Analysis Algorithm

### Step 1: Leg Definition

Either user-defined or auto-detected from mark roundings:

```
Leg {
  start_mark: Position,
  end_mark: Position,
  start_time: Timestamp,
  end_time: Timestamp,
  leg_type: 'upwind' | 'reaching' | 'downwind' | 'mixed'
}
```

### Step 2: Calculate Reference Metrics

For each leg, calculate:

```
Planned:
  - rhumb_line_distance: Great circle distance start to end
  - planned_route_distance: If waypoints provided, sum of segments
  - expected_tws: From forecast
  - expected_twd: From forecast  
  - expected_target_speed: From polar at expected conditions
  - expected_time: planned_distance / expected_target_speed

Actual:
  - actual_distance: Sum of all track segments (what you actually sailed)
  - avg_tws: Mean TWS experienced
  - avg_twd: Mean TWD experienced
  - avg_target_speed: Mean polar target at actual conditions
  - avg_actual_speed: Mean STW achieved
  - actual_time: end_time - start_time
```

### Step 3: Decompose the Gap

```python
def calculate_gap_breakdown(planned, actual):
    total_delta = actual.time - planned.expected_time
    
    # Component 1: Routing/Distance Delta
    # Extra time due to sailing more distance than planned
    extra_distance = actual.distance - planned.distance
    routing_delta = extra_distance / actual.avg_target_speed
    
    # Component 2: Conditions Delta  
    # Time difference due to wind being different than forecast
    # (even if sailing perfect polar, conditions changed our potential)
    condition_speed_diff = actual.avg_target_speed - planned.expected_target_speed
    conditions_delta = -1 * (condition_speed_diff / actual.avg_target_speed) * actual.time
    
    # Component 3: Execution Delta
    # Time lost sailing below polar (this is what we control)
    performance_ratio = actual.avg_actual_speed / actual.avg_target_speed
    if performance_ratio < 1.0:
        execution_delta = actual.time * (1 - performance_ratio)
    else:
        execution_delta = -1 * actual.time * (performance_ratio - 1)  # Negative = gained time
    
    # Sanity check: components should roughly sum to total
    # (won't be exact due to non-linear interactions)
    
    return {
        'total_delta': total_delta,
        'routing_delta': routing_delta,
        'conditions_delta': conditions_delta,
        'execution_delta': execution_delta,
        'residual': total_delta - (routing_delta + conditions_delta + execution_delta)
    }
```

### Step 4: Segment-Level Analysis

For detailed track coloring, analyze at finer granularity (every 30 seconds or 100 meters):

```python
def analyze_segment(segment):
    """Analyze a small track segment for visualization coloring."""
    
    # Determine segment type
    twa = segment.avg_twa
    if abs(twa) < 60:
        point_of_sail = 'upwind'
    elif abs(twa) > 120:
        point_of_sail = 'downwind'
    else:
        point_of_sail = 'reaching'
    
    # Calculate performance metrics
    target = lookup_polar(segment.avg_tws, abs(segment.avg_twa))
    performance_pct = (segment.avg_stw / target) * 100
    
    # Calculate VMG performance (upwind/downwind only)
    if point_of_sail in ['upwind', 'downwind']:
        target_vmg = calculate_target_vmg(segment.avg_tws, point_of_sail)
        actual_vmg = segment.avg_stw * cos(radians(segment.avg_twa))
        vmg_performance_pct = (actual_vmg / target_vmg) * 100
    else:
        vmg_performance_pct = None
    
    # Determine color based on selected metric
    return {
        'start': segment.start_pos,
        'end': segment.end_pos,
        'performance_pct': performance_pct,
        'vmg_performance_pct': vmg_performance_pct,
        'twa_delta': segment.avg_twa - target_twa_for_conditions,
        'lift_header': segment.lift_header_value,
        'point_of_sail': point_of_sail
    }
```

## Visualization Components

### Race Track Map

**Layer Stack (bottom to top):**

1. **Base Map** - Optional nautical chart or satellite imagery
2. **Planned Route** - Dashed line showing intended course
3. **Current Vectors** - Arrows showing set/drift if available
4. **Sailed Track** - Solid line colored by selected metric
5. **Wind Barbs** - Show TWD/TWS along track at intervals
6. **Mark Markers** - Waypoints with labels
7. **Snapshot Markers** - User annotations along track
8. **Playback Cursor** - Current position during replay

**Track Coloring:**

```
Performance-based coloring:
  < 85%:  #ef4444 (red-500)      - Struggling
  85-92%: #f97316 (orange-500)   - Below target
  92-98%: #eab308 (yellow-500)   - Near target  
  98-102%: #22c55e (green-500)   - On target
  > 102%: #3b82f6 (blue-500)     - Exceeding (verify data)
```

**Interactive Features:**

- **Hover**: Show tooltip with point-in-time data
- **Click**: Open detail panel with full metrics
- **Drag Selection**: Select time range for detailed analysis
- **Zoom**: Mouse wheel or pinch to zoom
- **Pan**: Drag to move map
- **Wind Field Toggle**: Show/hide wind barbs
- **Compare Mode**: Side-by-side with another race or boat

### Gap Analysis Panel

```
┌────────────────────────────────────────────────────────────────────┐
│  LEG 2: Castle Hill → Buzzards Tower                               │
│  Beat to weather, 8.4nm rhumb line                                │
├────────────────────────────────────────────────────────────────────┤
│                                                                    │
│  PLANNED                          ACTUAL                          │
│  ────────                         ──────                          │
│  Distance:    8.4 nm              Distance:    9.1 nm (+0.7nm)    │
│  TWS:         12-14 kt            TWS:         10-12 kt           │
│  Target BSP:  6.2 kt              Target BSP:  5.8 kt             │
│  Expected:    1:21:18             Actual:      1:34:45            │
│                                                                    │
│  ════════════════════════════════════════════════════════════════ │
│  TOTAL TIME DELTA: +13:27 (behind plan)                           │
│  ════════════════════════════════════════════════════════════════ │
│                                                                    │
│  BREAKDOWN:                                                        │
│  ┌──────────────────────────────────────────────────────────────┐ │
│  │                                                              │ │
│  │  Routing (+0.7nm extra distance)                            │ │
│  │  ████████████████░░░░░░░░░░░░░░░░░░░░  +7:15 (54%)         │ │
│  │  → Pinched too high approaching the layline                 │ │
│  │  → Two extra tacks in the left side shift                   │ │
│  │                                                              │ │
│  │  Conditions (wind lighter than forecast)                    │ │
│  │  ████████████░░░░░░░░░░░░░░░░░░░░░░░░  +4:30 (33%)         │ │
│  │  → Forecast: 12-14kt, Actual: 10-12kt                       │ │
│  │  → Not your fault - targets were lower                      │ │
│  │                                                              │ │
│  │  Execution (below polar performance)                        │ │
│  │  ████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░  +1:42 (13%)         │ │
│  │  → Avg performance: 97.2% of polar                          │ │
│  │  → Worst segment: 91% (after 2nd tack)                      │ │
│  │                                                              │ │
│  └──────────────────────────────────────────────────────────────┘ │
│                                                                    │
│  KEY INSIGHTS:                                                     │
│  • Most time lost was routing, not boatspeed                      │
│  • The two extra tacks cost ~4:30 combined                        │
│  • Execution was actually solid (97%+) - focus on tactics         │
│                                                                    │
│  [View Track Detail]  [Compare to Fleet]  [Export Analysis]       │
│                                                                    │
└────────────────────────────────────────────────────────────────────┘
```

### Segment Detail Panel

When clicking on a track segment:

```
┌────────────────────────────────────────────────────────────────────┐
│  SEGMENT DETAIL                              14:32:15 - 14:33:45  │
├────────────────────────────────────────────────────────────────────┤
│                                                                    │
│  CONDITIONS                    PERFORMANCE                        │
│  ──────────                    ───────────                        │
│  TWS:    11.2 kt               BSP:     5.85 kt                   │
│  TWD:    267°                  Target:  5.92 kt                   │
│  TWA:    -42° (port)           Perf:    98.8%                     │
│  Trend:  Lifting (+3°)         VMG:     4.35 kt                   │
│                                VMG Tgt: 4.42 kt                   │
│  Current: 0.4kt @ 185°         VMG %:   98.4%                     │
│                                                                    │
│  ┌────────────────────────────────────────────────────────────┐   │
│  │     Mini polar showing position relative to target         │   │
│  │                    ●                                       │   │
│  │                   / \                                      │   │
│  │                  /   \                                     │   │
│  │                 /  ×  \  ← You were here                  │   │
│  │                /   │   \    (slightly pinched)            │   │
│  │               /    │    \                                 │   │
│  └────────────────────────────────────────────────────────────┘   │
│                                                                    │
│  NOTES ON THIS SEGMENT:                                           │
│  [Add note...]                                                    │
│                                                                    │
│  NEARBY SNAPSHOTS:                                                │
│  • 14:32:30 - "Eased backstay 2 turns" [View]                    │
│                                                                    │
└────────────────────────────────────────────────────────────────────┘
```

### Performance Timeline

A horizontal timeline view showing performance over the race:

```
┌────────────────────────────────────────────────────────────────────────────┐
│  PERFORMANCE TIMELINE                                                      │
├────────────────────────────────────────────────────────────────────────────┤
│                                                                            │
│  120% ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─  │
│       │                              ╱╲                                    │
│  110% ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─╱──╲─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─  │
│       │          ╱╲    ╱╲         ╱    ╲        ╱╲                        │
│  100% ═══════════════════════════════════════════════════════════════════ │
│       │    ╱╲  ╱  ╲  ╱  ╲  ╱╲   ╱      ╲  ╱╲  ╱  ╲   ╱╲                 │
│   90% ─ ─ ╱──╲╱────╲╱────╲╱──╲─╱────────╲╱──╲╱────╲─╱──╲─ ─ ─ ─ ─ ─ ─ ─  │
│       │  ╱                    ╲                          ╲                 │
│   80% ─ ╱─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─╲─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─╲─ ─ ─ ─ ─ ─ ─ │
│       │╱                       ╲                          ╲                │
│   70% ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─  │
│       Start    │    Mk1    │    Mk2    │    Mk3    │    Finish            │
│       ─────────┼───────────┼───────────┼───────────┼──────────            │
│                ▼           ▼           ▼           ▼                       │
│              Tack       Gybe       Tack        Sail                       │
│                                               Change                       │
│                                                                            │
│  ● Snapshots   ▼ Maneuvers   ─── Target (100%)                           │
│                                                                            │
│  [Zoom: Race ▼]  [Show: Speed Perf ▼]  [Filter Events ▼]                 │
│                                                                            │
└────────────────────────────────────────────────────────────────────────────┘
```

### Conditions Comparison Panel

Show planned vs actual conditions:

```
┌────────────────────────────────────────────────────────────────────┐
│  CONDITIONS: FORECAST vs ACTUAL                                    │
├────────────────────────────────────────────────────────────────────┤
│                                                                    │
│  TRUE WIND SPEED                                                   │
│  ┌──────────────────────────────────────────────────────────────┐ │
│  │  16 ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─  │ │
│  │     │         ╱╲ ╱╲                                          │ │
│  │  14 ─ ─ ─ ─ ─╱──╳──╲─ ─ [forecast]─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ │ │
│  │     │       ╱       ╲         ╱──────────────                │ │
│  │  12 ─ ─ ─ ╱─ ─ ─ ─ ─ ╲─ ─ ─ ╱─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ │ │
│  │     │    ╱            ╲    ╱                                 │ │
│  │  10 ─ ─╱─ ─ ─ ─ ─ ─ ─ ─╲──╱─[actual]─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ │ │
│  │     │ ╱                 ╲╱                                   │ │
│  │   8 ─╱─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─  │ │
│  │     Start              Mk1              Mk2          Finish  │ │
│  └──────────────────────────────────────────────────────────────┘ │
│                                                                    │
│  Impact: Wind was 2-3kt lighter than forecast                     │
│  Target speed reduced by avg 0.4kt across the race                │
│  Conditions cost: ~8 minutes vs plan                              │
│                                                                    │
│  TRUE WIND DIRECTION                                               │
│  ┌──────────────────────────────────────────────────────────────┐ │
│  │  280 ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ │ │
│  │      │                              ╱────[actual]            │ │
│  │  270 ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─╱─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ │ │
│  │      │  ────────[forecast]────────                           │ │
│  │  260 ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ │ │
│  │      │ ╱╲  ╱╲      ╱╲                                        │ │
│  │  250 ─╱──╲╱──╲────╱──╲─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ │ │
│  │      Start              Mk1              Mk2          Finish  │ │
│  └──────────────────────────────────────────────────────────────┘ │
│                                                                    │
│  Impact: 15° veer in second half - adjusted laylines well         │
│                                                                    │
└────────────────────────────────────────────────────────────────────┘
```

## Playback System

### Playback Controls

```
┌──────────────────────────────────────────────────────────────────┐
│  ◀◀  ◀  ▶▶  ▶▶  │  00:45:30 / 02:15:00  │  Speed: [2x ▼]       │
│                  │                        │                      │
│  [←─────────────●────────────────────────────────────────────→]  │
│                  │                        │                      │
│  Start        Current                                    Finish  │
│               Position                                           │
└──────────────────────────────────────────────────────────────────┘
```

**Playback Features:**
- Variable speed: 1x, 2x, 5x, 10x, 30x
- Frame-by-frame advance (keyboard arrows)
- Jump to marks/events
- Loop leg or selection
- Synchronized across all widgets (map, charts, gauges)

### Synchronized Display

During playback, all widgets update to show data at the playback time:

- **Map**: Current position cursor moves along track
- **Strip Charts**: Vertical cursor line shows current time
- **Gauges**: Show values at playback time
- **Polar**: Shows position at playback time

## Export and Sharing

### Report Generation

Generate PDF or HTML reports:

```
┌────────────────────────────────────────────────────────────────────┐
│  RACE ANALYSIS REPORT                                              │
│  Vineyard Race 2024 - El Sueno                                    │
│  July 15-16, 2024                                                  │
├────────────────────────────────────────────────────────────────────┤
│                                                                    │
│  EXECUTIVE SUMMARY                                                 │
│  Finished 3rd of 12 in class                                      │
│  Total time: 18:32:15 (1:15:30 behind winner)                     │
│                                                                    │
│  KEY FINDINGS:                                                     │
│  • Lost 45 minutes to routing decisions on Leg 3                  │
│  • Conditions were lighter than forecast by avg 2.5kt             │
│  • Execution was excellent at 101.2% average                      │
│  • Tack loss averaged 4.2 seconds (top 25% of fleet)              │
│                                                                    │
│  [Full Track Map]                                                  │
│  [Leg-by-Leg Analysis]                                            │
│  [Conditions Comparison]                                           │
│  [Maneuver Log]                                                    │
│  [Appendix: Raw Data Summary]                                      │
│                                                                    │
└────────────────────────────────────────────────────────────────────┘
```

### Data Export Formats

- **GPX**: Track with extensions for performance data
- **CSV**: Time-series data for external analysis
- **JSON**: Full race data for API consumption
- **KML**: For Google Earth visualization

## Implementation Architecture

### Data Processing Pipeline

```
Raw Race Data (SQLite)
         │
         ▼
┌─────────────────────┐
│  Leg Segmentation   │
│  - Mark detection   │
│  - Type classification│
└─────────────────────┘
         │
         ▼
┌─────────────────────┐
│  Metric Calculation │
│  - Performance %    │
│  - VMG analysis     │
│  - Current effects  │
└─────────────────────┘
         │
         ▼
┌─────────────────────┐
│  Gap Analysis       │
│  - Route comparison │
│  - Conditions delta │
│  - Execution delta  │
└─────────────────────┘
         │
         ▼
┌─────────────────────┐
│  Visualization      │
│  - Track coloring   │
│  - Chart generation │
│  - Report assembly  │
└─────────────────────┘
```

### API Endpoints

```
GET  /api/races/{raceId}/analysis
     Returns complete gap analysis for all legs

GET  /api/races/{raceId}/track?metric=speed_perf&resolution=100
     Returns track segments with selected metric for visualization

GET  /api/races/{raceId}/legs/{legId}/breakdown
     Returns detailed gap breakdown for specific leg

GET  /api/races/{raceId}/playback?time={timestamp}
     Returns all metrics at specific playback time

POST /api/races/{raceId}/import-route
     Import planned route from GPX/QTVLM

GET  /api/races/{raceId}/export?format=pdf
     Generate and download analysis report
```

### Frontend Components

```typescript
// Main race replay component
interface RaceReplayProps {
  raceId: string;
  initialLeg?: string;
  autoPlay?: boolean;
}

// Track map component
interface TrackMapProps {
  raceId: string;
  trackMetric: TrackMetric;
  showPlannedRoute: boolean;
  showWindBarbs: boolean;
  playbackTime?: number;  // Controlled playback
  onSegmentClick?: (segment: TrackSegment) => void;
}

// Gap analysis panel component
interface GapAnalysisPanelProps {
  raceId: string;
  legId: string;
  onClose?: () => void;
}

// Timeline component
interface PerformanceTimelineProps {
  raceId: string;
  metric: 'speed_perf' | 'vmg_perf' | 'twa_delta';
  showEvents: boolean;
  showSnapshots: boolean;
  playbackTime?: number;
  onTimeChange?: (time: number) => void;
}
```

## User Workflows

### Post-Race Debrief Workflow

1. **Import**: Load race data (auto from recording) and planned route (from QTVLM)
2. **Overview**: See full track with performance coloring, identify problem areas
3. **Leg Analysis**: Click on each leg to see gap breakdown
4. **Detail Dive**: Click on specific track segments to understand what happened
5. **Playback**: Replay key moments to understand sequence of events
6. **Document**: Add notes, link to snapshots, rate decisions
7. **Export**: Generate report for crew debrief

### Comparative Analysis Workflow

1. **Select Races**: Choose multiple races in similar conditions
2. **Overlay Tracks**: See how routing differed
3. **Compare Metrics**: Side-by-side performance stats
4. **Identify Patterns**: What worked consistently?
5. **Update Profiles**: Save successful configurations

## Performance Considerations

### Large Race Handling

For long distance races (200+ nm, 20+ hours):

- Lazy load track segments as user pans/zooms
- Downsample track for overview, full resolution on zoom
- Pre-compute leg summaries for instant display
- Progressive loading of gap analysis

### Caching Strategy

```typescript
interface RaceAnalysisCache {
  // Pre-computed on race completion
  legSummaries: LegSummary[];
  overallStats: RaceStats;
  
  // Computed on demand, cached
  trackSegments: Map<string, TrackSegment[]>;  // keyed by resolution
  gapBreakdowns: Map<string, GapBreakdown>;    // keyed by legId
  
  // TTL-based cache
  playbackFrames: LRUCache<number, PlaybackFrame>;  // keyed by timestamp
}
```:    8.4 nm              Distance:    9.1 nm (+0.7nm)    │
│  Avg TWS:     12.0 kn             Avg TWS:     10.2 kn            │
│  Avg TWD:     225°                Avg TWD:     218°               │
│  Target BSP:  6.2 kn              Target BSP:  5.8 kn             │
│  Expected:    1:21:18             Actual BSP:  5.6 kn             │
│                                   Actual:      1:37:30            │
│                                                                    │
├────────────────────────────────────────────────────────────────────┤
│  GAP BREAKDOWN                                     Total: +16:12   │
├────────────────────────────────────────────────────────────────────┤
│                                                                    │
│  ┌─────────────────────────────────────────────────────────────┐  │
│  │                                                             │  │
│  │  Extra Distance (+0.7nm)                                    │  │
│  │  ████████████████████░░░░░░░░░░░░░░░░░░░░░░░  +7:15 (45%)  │  │
│  │  Sailed 8% more distance than rhumb line.                   │  │
│  │  Consider: Layline overstand? Lee-bow current opportunity?  │  │
│  │                                                             │  │
│  │  Wind Lighter Than Forecast                                 │  │
│  │  ████████████████░░░░░░░░░░░░░░░░░░░░░░░░░░░  +5:45 (35%)  │  │
│  │  Actual 10.2kn vs forecast 12.0kn (-15%)                    │  │
│  │  Not controllable - forecast error                          │  │
│  │                                                             │  │
│  │  Below Polar Performance                                    │  │
│  │  ████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░  +3:12 (20%)  │  │
│  │  Averaged 96.5% of polar target                             │  │
│  │  Focus: First 15 min after rounding (lowest performance)    │  │
│  │                                                             │  │
│  └─────────────────────────────────────────────────────────────┘  │
│                                                                    │
│  [View on Track]  [Show Time Segments]  [Add Debrief Notes]       │
│                                                                    │
└────────────────────────────────────────────────────────────────────┘
```

**Segment Timeline View:**

Below the summary, show performance over time for the leg:

```
┌────────────────────────────────────────────────────────────────────┐
│  PERFORMANCE TIMELINE - Leg 2                                      │
├────────────────────────────────────────────────────────────────────┤
│                                                                    │
│  120% ─┬─────────────────────────────────────────────────────────  │
│        │                                                           │
│  110% ─┼─────────────────────────────────────────────────────────  │
│        │                    ╱╲       ╱╲                            │
│  100% ─┼───────────────────╱──╲─────╱──╲──────────────[target]──  │
│        │              ╱╲  ╱    ╲   ╱    ╲    ╱╲                    │
│   90% ─┼─────────────╱──╲╱──────╲─╱──────╲──╱──╲────────────────  │
│        │        ╱╲  ╱                          ╲  ╱                │
│   80% ─┼───────╱──╲╱────────────────────────────╲╱───────────────  │
│        │   ╱╲ ╱                                                    │
│   70% ─┼──╱──╲──────────────────────────────────────────────────  │
│        │ ╱ ← Slow after mark rounding                              │
│   60% ─┼╱────────────────────────────────────────────────────────  │
│        └────┬────┬────┬────┬────┬────┬────┬────┬────┬────┬────┬─  │
│           0:00 0:10 0:20 0:30 0:40 0:50 1:00 1:10 1:20 1:30       │
│             ●         ●                   ●                        │
│         [snapshots]                                                │
│                                                                    │
│  Click any point to see details | Drag to select range            │
└────────────────────────────────────────────────────────────────────┘
```

### Condition Comparison Panel

Show forecast vs actual conditions:

```
┌────────────────────────────────────────────────────────────────────┐
│  CONDITIONS: Forecast vs Actual                                    │
├────────────────────────────────────────────────────────────────────┤
│                                                                    │
│  TRUE WIND SPEED                                                   │
│  ───────────────                                                   │
│  16 ─┬─────────────────────────────────────────────────────────   │
│      │  ─ ─ ─ [forecast]                                          │
│  14 ─┼─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─   │
│      │            ╱╲                                               │
│  12 ─┼───────────╱──╲─────────────────[actual]──────────────────   │
│      │      ╱╲  ╱    ╲      ╱────────────────╲                     │
│  10 ─┼─────╱──╲╱──────╲────╱──────────────────╲────────────────   │
│      │╲   ╱            ╲  ╱                    ╲                   │
│   8 ─┼─╲─╱──────────────╲╱──────────────────────╲───────────────   │
│      │  ╲                                        ╲                 │
│   6 ─┼───────────────────────────────────────────────────────────  │
│      └────┬────┬────┬────┬────┬────┬────┬────┬────┬────┬────┬──   │
│         Start  Leg1  Leg2  Leg3  Leg4  Leg5                Finish  │
│                                                                    │
│  Forecast Accuracy: Wind was 15% lighter than predicted           │
│                     Direction was 7° left of forecast              │
│                                                                    │
└────────────────────────────────────────────────────────────────────┘
```

## Playback System

### Playback Controls

```
┌────────────────────────────────────────────────────────────────────┐
│  ◀◀  ◀  ▶▶  ⏸  ▶▶  ▶▶                                             │
│  │◀──────────●───────────────────────────────────────────▶│       │
│  00:00:00                                              02:15:30    │
│                                                                    │
│  Speed: [1x] [2x] [5x] [10x] [30x]     Jump to: [▼ Select Mark]   │
└────────────────────────────────────────────────────────────────────┘
```

**Playback Features:**
- Variable speed (1x to 30x real-time)
- Frame-by-frame stepping
- Jump to marks/waypoints
- Jump to snapshots
- Sync all widgets to playback time
- Ghost boat at "should have been" position (if sailing to polar)

### Time-Synced Widgets

During playback, all widgets update to show historical data:
- Strip charts show cursor at playback time
- Gauges show values at playback time
- Polar position shows where you were on polar
- Map shows boat icon at playback position

## Debrief Notes System

### Structured Debrief Template

```
┌────────────────────────────────────────────────────────────────────┐
│  RACE DEBRIEF                                                      │
│  Hot Rum Race 1 - November 9, 2024                                │
├────────────────────────────────────────────────────────────────────┤
│                                                                    │
│  OVERALL ASSESSMENT                                                │
│  ┌──────────────────────────────────────────────────────────────┐ │
│  │ Result: 2nd of 12 | Delta to winner: +3:45                   │ │
│  │                                                              │ │
│  │ What worked well:                                            │ │
│  │ [                                                          ] │ │
│  │                                                              │ │
│  │ What to improve:                                             │ │
│  │ [                                                          ] │ │
│  └──────────────────────────────────────────────────────────────┘ │
│                                                                    │
│  LEG-BY-LEG NOTES                                                  │
│  ┌──────────────────────────────────────────────────────────────┐ │
│  │ Leg 1 (Start → Mark 2):                     Perf: 103%       │ │
│  │ Good start at boat end. Port tack lift paid.                 │ │
│  │ [View Analysis]                                              │ │
│  ├──────────────────────────────────────────────────────────────┤ │
│  │ Leg 2 (Mark 2 → Mark 3):                    Perf: 96%        │ │
│  │ Slow out of mark - took too long to get A1.5 up.             │ │
│  │ Lost 45 seconds to boats around us.                          │ │
│  │ ACTION: Practice bear-away sets                              │ │
│  │ [View Analysis]                                              │ │
│  └──────────────────────────────────────────────────────────────┘ │
│                                                                    │
│  ACTION ITEMS                                                      │
│  ☐ Practice bear-away spinnaker sets                              │
│  ☐ Review current data for next Hot Rum                           │
│  ☐ Update polar for 8-10kt reaching - we're faster than targets  │
│                                                                    │
│  [Save Debrief]  [Export PDF]  [Share with Crew]                  │
│                                                                    │
└────────────────────────────────────────────────────────────────────┘
```

### Linking Notes to Track Segments

Notes can be attached to specific time ranges or track segments:

```typescript
interface DebriefNote {
  id: string;
  raceId: string;
  
  // Temporal scope
  startTime?: number;  // Unix timestamp
  endTime?: number;
  legId?: string;      // Or reference a whole leg
  
  // Spatial scope (alternative to temporal)
  startPosition?: [number, number];  // lat, lon
  endPosition?: [number, number];
  
  // Content
  category: 'observation' | 'action_item' | 'configuration' | 'conditions';
  title: string;
  body: string;
  
  // Follow-up
  isActionItem: boolean;
  actionItemStatus?: 'pending' | 'in_progress' | 'complete';
  
  createdAt: number;
  updatedAt: number;
}
```

## Export Capabilities

### PDF Race Report

Generate a printable race report:

```
┌────────────────────────────────────────────────────────────────────┐
│                                                                    │
│                    HOT RUM RACE 1 - ANALYSIS                       │
│                    November 9, 2024                                │
│                    Boat: El Sueño                                  │
│                                                                    │
├────────────────────────────────────────────────────────────────────┤
│                                                                    │
│  RACE SUMMARY                                                      │
│  ───────────                                                       │
│  Result: 2nd place (12 boats)                                     │
│  Elapsed Time: 1:38:45                                            │
│  Distance Sailed: 12.4 nm                                         │
│  Average Performance: 101%                                         │
│                                                                    │
│  [Track Map Image]                                                │
│                                                                    │
│  LEG ANALYSIS                                                      │
│  ────────────                                                      │
│  [Leg analysis table]                                             │
│                                                                    │
│  GAP BREAKDOWN                                                     │
│  ─────────────                                                     │
│  [Gap analysis charts]                                            │
│                                                                    │
│  KEY MOMENTS                                                       │
│  ────────────                                                      │
│  [Annotated snapshots with analysis]                              │
│                                                                    │
│  DEBRIEF NOTES                                                     │
│  ─────────────                                                     │
│  [Crew notes and action items]                                    │
│                                                                    │
└────────────────────────────────────────────────────────────────────┘
```

### Data Export Formats

**GPX Track Export:**
```xml
<gpx>
  <trk>
    <name>Hot Rum Race 1 - El Sueño</name>
    <trkseg>
      <trkpt lat="32.xxx" lon="-117.xxx">
        <time>2024-11-09T11:59:13Z</time>
        <extensions>
          <sail:tws>7.1</sail:tws>
          <sail:twa>-141</sail:twa>
          <sail:stw>6.2</sail:stw>
          <sail:performance>106</sail:performance>
        </extensions>
      </trkpt>
      <!-- ... -->
    </trkseg>
  </trk>
</gpx>
```

**CSV Export:**
```csv
timestamp,lat,lon,sog,cog,stw,hdg,tws,twa,twd,target_speed,performance_pct
2024-11-09T11:59:13Z,32.6543,-117.1234,6.1,315,6.2,312,7.1,-141,171,5.8,106.9
```

**KML Export (for Google Earth):**
Track colored by performance for visualization in external tools.

## API Endpoints

### Race Replay Endpoints

```
GET /api/races/{raceId}/replay
  Query params:
    - startTime: ISO timestamp
    - endTime: ISO timestamp
    - resolution: 'full' | 'sampled' | 'sparse'
  Returns: Array of data points for replay

GET /api/races/{raceId}/legs
  Returns: Array of leg definitions with summaries

GET /api/races/{raceId}/legs/{legId}/gap-analysis
  Returns: Detailed gap breakdown for leg

GET /api/races/{raceId}/track
  Query params:
    - metric: 'speed_perf' | 'vmg_perf' | 'twa_delta' | 'lift_header'
    - simplify: boolean (reduce points for rendering)
  Returns: GeoJSON track with metric values for coloring

POST /api/races/{raceId}/planned-route
  Body: GPX or JSON route definition
  Returns: Saved route ID

GET /api/races/{raceId}/conditions-comparison
  Query params:
    - forecastSource: ID of imported forecast
  Returns: Forecast vs actual comparison data
```

### Debrief Endpoints

```
GET /api/races/{raceId}/debrief
  Returns: Full debrief document

PUT /api/races/{raceId}/debrief
  Body: Debrief content
  Returns: Updated debrief

POST /api/races/{raceId}/debrief/notes
  Body: Note content with temporal/spatial scope
  Returns: Created note

GET /api/races/{raceId}/export/pdf
  Returns: Generated PDF report

GET /api/races/{raceId}/export/gpx
  Returns: GPX file with extended data
```

## Implementation Notes

### Performance Considerations

**Track Simplification:**
For rendering long races, use Douglas-Peucker algorithm to reduce point count while preserving shape:
- Full resolution: All points (for analysis)
- Display resolution: ~1000 points max (for smooth rendering)
- Thumbnail resolution: ~100 points (for race list previews)

**Lazy Loading:**
- Load leg summaries first
- Load detailed segment data on demand (when leg expanded)
- Stream track data for very long races

**Caching:**
- Cache computed gap analysis (invalidate if data or polar changes)
- Cache simplified tracks at multiple resolutions
- Cache rendered map tiles if using custom chart data

### Accuracy Limitations

The gap analysis is an approximation. Acknowledge limitations:

1. **Non-linear effects**: Wind gradient, current variation, wave state all interact
2. **Polar accuracy**: If polar is wrong, execution delta is wrong
3. **Forecast granularity**: Hourly forecasts miss short-term variations
4. **Current estimation**: Derived current has error margin

Present results as guidance, not ground truth. Use language like "approximately" and "estimated."

### Future Enhancements

**Multi-boat comparison:**
- Import competitor tracks (from AIS or shared data)
- Show relative performance overlay
- "What if" analysis: if we had tacked when they did

**Machine learning insights:**
- Pattern recognition for common mistakes
- Automated detection of "this looks like what happened in Race X"
- Predictive: "Based on your history, watch out for slow mark roundings"

**Integration with rating systems:**
- Import ORC/PHRF ratings
- Show corrected time analysis
- "You needed to sail 2% faster to beat Boat X on corrected"
