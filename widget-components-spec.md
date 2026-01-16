# Widget Component Specifications

## Overview

The dashboard is built from composable widget components that can be arranged in a customizable grid layout. Each widget is self-contained with its own data subscriptions, rendering logic, and configuration options.

## Widget Architecture

### Base Widget Interface

All widgets implement a common interface:

```typescript
interface Widget {
  id: string;
  type: WidgetType;
  title: string;
  
  // Grid positioning (CSS Grid)
  gridColumn: string;  // e.g., "1 / 3" or "span 2"
  gridRow: string;
  minWidth: number;    // Minimum pixels
  minHeight: number;
  
  // Data requirements
  dataSubscriptions: DataChannel[];
  updateFrequency: 'realtime' | '1s' | '5s' | 'manual';
  
  // Configuration
  config: WidgetConfig;
  
  // State
  isLoading: boolean;
  error: string | null;
}

type DataChannel = 
  | 'position'
  | 'speed'
  | 'wind'
  | 'heading'
  | 'performance'
  | 'depth'
  | 'current'
  | 'polar'
  | 'snapshots';
```

### Widget Categories

1. **Numeric Gauges** - Single value display with optional target/delta
2. **Strip Charts** - Time-series line charts with configurable window
3. **Polar Displays** - Circular diagrams for wind and performance
4. **Maps/Tracks** - Geographic visualization
5. **Tables/Lists** - Structured data display
6. **Controls** - Interactive elements (snapshot button, etc.)

---

## Numeric Gauge Widgets

### Single Value Gauge

**Purpose:** Display a single metric with large, readable numbers.

```
┌─────────────────────────┐
│  BOAT SPEED             │
│        6.05             │
│          KN             │
└─────────────────────────┘
```

**Configuration:**
```typescript
interface SingleValueConfig {
  metric: MetricType;
  decimals: number;
  unit: string;
  
  // Coloring
  colorMode: 'static' | 'threshold' | 'performance';
  thresholds?: {
    warning: number;
    critical: number;
    direction: 'above' | 'below';
  };
  
  // Size
  fontSize: 'small' | 'medium' | 'large' | 'xlarge';
}

type MetricType = 
  | 'stw' | 'sog' | 'vmg' | 'vmg_percent'
  | 'tws' | 'twa' | 'twd' | 'aws' | 'awa'
  | 'hdg' | 'cog'
  | 'heel' | 'depth'
  | 'target_speed' | 'target_twa'
  | 'performance_pct' | 'vmg_performance_pct'
  | 'current_drift' | 'current_set'
  | 'twa_delta' | 'lift_header';
```

### Delta Gauge

**Purpose:** Show current value with comparison to target.

```
┌─────────────────────────┐
│  SPEED PERFORMANCE      │
│       105 %             │
│     ▲ +0.32 kn          │
└─────────────────────────┘
```

**Configuration:**
```typescript
interface DeltaGaugeConfig extends SingleValueConfig {
  showDelta: boolean;
  deltaMetric: MetricType;  // What to compare against
  deltaFormat: 'absolute' | 'percentage';
  invertDeltaColor: boolean;  // Red=positive for some metrics
}
```

### Lift/Header Indicator

**Purpose:** Specialized gauge showing wind shift direction and magnitude.

```
┌─────────────────────────┐
│  LIFT/HEADER            │
│     ◀ 11°               │
│    LIFTED               │
│   [wind dial graphic]   │
└─────────────────────────┘
```

**Features:**
- Arrow indicating shift direction (relative to current tack)
- Color coding: Green for lift, Red for header
- Mini wind dial showing TWD trend
- Configurable smoothing period

**Configuration:**
```typescript
interface LiftHeaderConfig {
  smoothingSeconds: number;  // Default 30
  significantShift: number;  // Degrees to trigger color change
  showDial: boolean;
  dialHistorySeconds: number;
}
```

### Time to Layline

**Purpose:** Countdown/up to the layline crossing.

```
┌─────────────────────────┐
│  TIME TO LAYLINE        │
│       02:17             │
│    ◀ PORT               │
└─────────────────────────┘
```

**Note:** Requires bearing to mark input (from QTVLM or manual entry).

---

## Strip Chart Widgets

### Generic Strip Chart

**Purpose:** Scrolling time-series visualization for any metric.

This is the workhorse component - used for TWD, TWS, HDG, COG, STW, SOG, current, and more.

```
┌──────────────────────────────────────────────────────────────┐
│  TWD                    Min   Mean   Max                     │
│  5min • 250 samples     10    33     48          45         │
├──────────────────────────────────────────────────────────────┤
│    53 ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─  │
│       │                    ╱╲    ╱╲                          │
│    41 ─ ─ ─ ─ ─ ─ ─ ─ ─ ─╱──╲──╱──╲─────────────────────────│
│       │              ╱╲ ╱    ╲╱    ╲                         │
│    30 ─ ─ ─ ─ ─ ─ ─╱──╲╱──────────────────[smoothed avg]────│
│       │         ╱╲╱                                          │
│    18 ─ ─ ─ ─ ─╱────────────────────────────────────────────│
│       │   ╱╲  ╱                                              │
│     6 ─ ─╱──╲╱───────────────────────────────────────────── │
│       5:00    4:00    3:00    2:00    1:00    0:00           │
│       │         │         │         ●         │             │
│                           [snapshot marker]                  │
└──────────────────────────────────────────────────────────────┘
```

**Features:**
- Configurable time window (1min, 2min, 5min, 10min, 30min, 1hr)
- Real-time scrolling with new data appearing on right
- Smoothed trend line overlay (dashed)
- Min/Mean/Max statistics for visible window
- Current value displayed prominently
- Snapshot markers as vertical lines or dots
- Optional Y-axis auto-scaling or fixed range
- Optional horizontal reference lines (e.g., layline bearing)

**Configuration:**
```typescript
interface StripChartConfig {
  metric: MetricType;
  timeWindowMinutes: number;
  
  // Y-axis
  yAxisMode: 'auto' | 'fixed' | 'centered';
  yMin?: number;
  yMax?: number;
  yCenter?: number;  // For 'centered' mode
  yRange?: number;   // Range around center
  
  // Display options
  showSmoothedLine: boolean;
  smoothingAlpha: number;  // EMA alpha, 0-1
  showStats: boolean;
  showCurrentValue: boolean;
  showSnapshots: boolean;
  
  // Reference lines
  referenceLines: {
    value: number;
    label: string;
    color: string;
    style: 'solid' | 'dashed';
  }[];
  
  // Styling
  lineColor: string;
  smoothedLineColor: string;
  fillUnderLine: boolean;
  fillColor: string;
}
```

**Specialized Strip Chart Variants:**

#### Wind Direction Chart (TWD)
- Y-axis handling for angular wrap-around (359° → 1°)
- Auto-centering on current mean direction
- Range typically ±45° from mean

#### Heading Chart (HDG/COG)
- Same angular handling as TWD
- Optional overlay of COG on HDG chart to show current effect

#### Speed Charts (STW/SOG)
- Y-axis from 0 to max + 10%
- Optional polar target line overlay
- Performance coloring (green above target, red below)

#### Current Drift/Set
- Drift: 0-based Y-axis
- Set: Angular handling like TWD

### Multi-Metric Strip Chart

**Purpose:** Overlay multiple related metrics on one chart.

```
┌──────────────────────────────────────────────────────────────┐
│  SPEED COMPARISON                                            │
│  ── STW   ── SOG   ── Target                                │
├──────────────────────────────────────────────────────────────┤
│     8 ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─[target]─ ─ ─ ─ ─ ─ ─ ─ ─ │
│       │                     ╱╲                               │
│     6 ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─╱──╲─────────────────────────────│
│       │               ╱╲  ╱    ╲     ╱──────[STW]            │
│     4 ─ ─ ─ ─ ─ ─ ─ ─╱──╲╱──────╲───╱──────────────────────│
│       │          ╱╲ ╱            ╲ ╱                         │
│     2 ─ ─ ─ ─ ─ ─╱─╲╱─────────────╳────────[SOG]────────────│
│       │                                                      │
│     0 ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─  │
│       5:00    4:00    3:00    2:00    1:00    0:00           │
└──────────────────────────────────────────────────────────────┘
```

**Configuration:**
```typescript
interface MultiMetricChartConfig {
  metrics: {
    metric: MetricType;
    label: string;
    color: string;
    lineStyle: 'solid' | 'dashed' | 'dotted';
  }[];
  timeWindowMinutes: number;
  yAxisMode: 'auto' | 'fixed';
  // ... other options from StripChartConfig
}
```

---

## Polar Display Widgets

### Live Polar Position

**Purpose:** Show current position on the boat's polar diagram.

```
┌────────────────────────────────────────┐
│  POLAR POSITION         TWS: 10.2kn   │
├────────────────────────────────────────┤
│              0°                        │
│              │                         │
│         ╱    │    ╲                    │
│       ╱      │      ╲                  │
│     ╱   [polar curve]  ╲              │
│   ╱          │           ╲            │
│  │     ●     │            │  ← Current│
│  │   [trail] │            │    position│
│   ╲          │           ╱            │
│     ╲        │         ╱              │
│       ╲      │       ╱                │
│         ╲    │     ╱                  │
│           ╲  │   ╱                    │
│             ╲│ ╱                      │
│            180°                        │
└────────────────────────────────────────┘
```

**Features:**
- Polar curve for current TWS (interpolated)
- Current boat position (TWA, STW) as dot
- Trailing dots showing recent history (last 30-60 seconds)
- Color coding: green if at/above polar, red if below
- Optional: show target TWA markers

**Configuration:**
```typescript
interface PolarPositionConfig {
  showTrail: boolean;
  trailLengthSeconds: number;
  trailFadeout: boolean;
  showTargetMarkers: boolean;
  showOptimalVMGLine: boolean;
  polarLineColor: string;
  currentPositionColor: string;
  belowPolarColor: string;
}
```

### Sailing Time Distribution (Heat Map)

**Purpose:** Show where time has been spent on the polar diagram.

Based on Image 1 from your reference - the TactIQ style heat map.

```
┌────────────────────────────────────────────────────────────────┐
│  SAILING TIME DISTRIBUTION                    TWS 8-12kn     │
├────────────────────────────────────────────────────────────────┤
│                    0° 010° 020°                               │
│                   ╱│╲                                         │
│            14kn ╱  │  ╲ 030°                                  │
│              ╱ [  ]│[██]╲                                     │
│           ╱  [ ░░ ]│[████]╲ 040°                             │
│        ╱   [  ░░░ ]│[██████]╲                                │
│  TWS ╱    [   ░░░ ]│[████████]╲ 050°                         │
│    ╱     [    ░░░ ]│[████████]╲                              │
│   │     [      ░░ ]│[██████]   │ 060°                        │
│   │    [        ░ ]│[████]     │                             │
│   │   [           ]│[██]       │ 070°                        │
│   6kn[            ]│[░]        │                             │
│      └────────────────────────────                           │
│        TWA                                                   │
│                                                              │
│  ░ = 0-60sec  ▒ = 60-300sec  █ = 300+sec                    │
└────────────────────────────────────────────────────────────────┘
```

**Configuration:**
```typescript
interface SailingDistributionConfig {
  timeRange: 'race' | 'leg' | 'last30min' | 'custom';
  twsBuckets: number[];  // e.g., [6, 8, 10, 12, 14]
  twaBuckets: number;    // Number of divisions (e.g., 36 for 5° each)
  colorScale: 'time' | 'performance';
  showPolarOverlay: boolean;
}
```

### Wind Rose

**Purpose:** Show distribution of wind direction over time.

```
┌────────────────────────────────────┐
│  WIND ROSE (Last 30min)           │
├────────────────────────────────────┤
│            N                       │
│            │                       │
│     NW ────┼──── NE               │
│       ╲ [██]│    ╱                 │
│        ╲███│   ╱                   │
│    W ───███│──── E                │
│        ╱   │╲                      │
│       ╱    │ ╲                     │
│     SW ────┼──── SE               │
│            │                       │
│            S                       │
│                                    │
│  Mean: 315°  Std Dev: 8°          │
└────────────────────────────────────┘
```

---

## Map/Track Widgets

### Race Replay Track

**Purpose:** Show sailed track with performance overlay and comparison to plan.

```
┌────────────────────────────────────────────────────────────────────┐
│  RACE TRACK                                    [▶ Play] [Speed: 2x]│
├────────────────────────────────────────────────────────────────────┤
│    ┌─────────────────────────────────────────────────────────────┐ │
│    │                     ⚑ Finish                                │ │
│    │                    ╱                                        │ │
│    │                  ╱╱  [green = above polar]                 │ │
│    │                ╱╱                                          │ │
│    │              ╱╱    ▲ Mark 2                                │ │
│    │            ╱╱                                              │ │
│    │          ╱╱ ╲╲                                             │ │
│    │        ╱╱    ╲╲ [red = below polar]                       │ │
│    │      ╱╱       ╲╲                                          │ │
│    │    ╱╱          ╲╲                                         │ │
│    │   ▲ Mark 1      ╲╲                                        │ │
│    │  ╱╱              ╲╲                                       │ │
│    │ ╱╱ [planned route]╲╲                                      │ │
│    │⚐────────────────────╲╲                                    │ │
│    │ Start                 ●Current                            │ │
│    └─────────────────────────────────────────────────────────────┘ │
│                                                                    │
│  Track Metric: [Speed Perf ▼]  Time: 01:23:45  Performance: 103%  │
└────────────────────────────────────────────────────────────────────┘
```

**Features:**
- Sailed track colored by selected metric (Speed Perf, VMG Perf, TWA Delta, Lift/Header)
- Planned route overlay (dashed line)
- Mark/waypoint markers with labels
- Wind barbs along track showing conditions
- Playback controls for post-race review
- Click on track to see point-in-time data
- Snapshot markers with expandable detail
- Current position indicator (for live racing)

**Configuration:**
```typescript
interface RaceTrackConfig {
  // Data source
  raceId: string;
  showPlannedRoute: boolean;
  plannedRouteId?: string;
  
  // Visualization
  trackMetric: 'speed_perf' | 'vmg_perf' | 'twa_delta' | 'lift_header';
  colorScale: {
    low: string;     // e.g., red for <90%
    mid: string;     // e.g., yellow for 90-100%
    high: string;    // e.g., green for >100%
    lowThreshold: number;
    highThreshold: number;
  };
  trackWidth: number;
  
  // Overlays
  showWindBarbs: boolean;
  windBarbInterval: number;  // Seconds between barbs
  showCurrentVectors: boolean;
  showSnapshots: boolean;
  
  // Playback (post-race)
  enablePlayback: boolean;
  playbackSpeed: number;  // 1x, 2x, 5x, 10x
  
  // Interaction
  enableClickToInspect: boolean;
  showTooltipOnHover: boolean;
}
```

### Mini Map (Live Position)

**Purpose:** Small map showing current position for situational awareness.

```
┌──────────────────────┐
│  POSITION            │
│  ┌────────────────┐  │
│  │       ↑N       │  │
│  │   ╱╲           │  │
│  │  ╱  ╲ [trail]  │  │
│  │ ╱    ●         │  │
│  │       ↖ [hdg]  │  │
│  └────────────────┘  │
│  32°54.12'N          │
│  117°12.56'W         │
└──────────────────────┘
```

---

## Table/List Widgets

### Tack & Gybe Log

**Purpose:** Show maneuver history with performance metrics.

Based on Image 3 from your reference.

```
┌──────────────────────────────────────────────────────────────┐
│  TACKS & GYBES                                               │
├──────────────────────────────────────────────────────────────┤
│  Type   Time    Speed Loss   Time Loss                       │
│  ──────────────────────────────────────                      │
│  ◀ Tack  27:34   0.49kn        5s                            │
│  ▶ Tack  27:41   0.79kn       10s                            │
│  ◀ Tack  47:30   1.25kn        4s      ← Worst               │
│  ▲ Mark  52:13   [Hot Rum Mark 2]                            │
│  ◀ Gybe  69:42   0.32kn        3s      ← Best                │
│  ──────────────────────────────────────                      │
│  Totals: 4 tacks, 1 gybe                                     │
│  Avg tack loss: 6.3s    Avg gybe loss: 3.0s                  │
└──────────────────────────────────────────────────────────────┘
```

**Configuration:**
```typescript
interface ManeuverLogConfig {
  showSpeedLoss: boolean;
  showTimeLoss: boolean;
  showMarkRoundings: boolean;
  highlightBestWorst: boolean;
  maxRows: number;
  timeFormat: 'race' | 'clock';  // Race time or wall clock
}
```

### Leg Analysis Table

**Purpose:** Summary of performance by leg with gap analysis.

```
┌────────────────────────────────────────────────────────────────────┐
│  LEG ANALYSIS                                                      │
├────────────────────────────────────────────────────────────────────┤
│  Leg          Dist   Time     Perf%   Gap vs Plan                 │
│  ─────────────────────────────────────────────────────────────────│
│  Start→WX     3.2nm  0:32:15  103%    -1:45 (ahead)              │
│  WX→LX        4.1nm  0:45:30   98%    +2:30 (behind)             │
│  LX→Finish    2.8nm  0:28:45  101%    +0:15 (behind)             │
│  ─────────────────────────────────────────────────────────────────│
│  Total       10.1nm  1:46:30  101%    +1:00                       │
│                                                                    │
│  [View Gap Breakdown]                                              │
└────────────────────────────────────────────────────────────────────┘
```

### Snapshot List

**Purpose:** Quick access to all snapshots with preview.

```
┌──────────────────────────────────────────────────────────────┐
│  SNAPSHOTS                                    [+ New] [Filter]│
├──────────────────────────────────────────────────────────────┤
│  ● 14:32:15  "Eased halyard 2 inches"        +2.1% after     │
│  ● 14:28:00  Tack at WX Mark                 Auto-captured   │
│  ● 14:15:45  "Moved lead forward"            -0.8% after     │
│  ● 14:02:30  "Baseline setup for beat"       Manual          │
│  ──────────────────────────────────────────────────────────  │
│  [Load More...]                                              │
└──────────────────────────────────────────────────────────────┘
```

---

## Control Widgets

### Snapshot Button

**Purpose:** Large, easy-to-press button for capturing snapshots.

```
┌─────────────────────────┐
│                         │
│      [ 📸 SNAPSHOT ]    │
│                         │
│   Last: 2 min ago       │
└─────────────────────────┘
```

**Features:**
- Large touch target for use on water
- Visual feedback on press
- Quick annotation popup after capture
- Keyboard shortcut (e.g., 'S' key)

### Sail Selection

**Purpose:** Quick selection of current sail configuration.

```
┌─────────────────────────────────┐
│  SAIL SELECTION                 │
├─────────────────────────────────┤
│  Headsail: [#1 Genoa    ▼]     │
│  Main:     [Full         ]      │
│  Spin:     [A1.5       ▼]      │
│                                 │
│  [Save as Snapshot]             │
└─────────────────────────────────┘
```

**Note:** Updates the sail configuration metadata attached to incoming data points.

### Race/Session Controls

**Purpose:** Start/stop recording, manage race sessions.

```
┌────────────────────────────────────┐
│  RECORDING                         │
├────────────────────────────────────┤
│  ● Recording: Hot Rum Race 1      │
│  Duration: 01:23:45               │
│  Data points: 45,230              │
│                                    │
│  [⏸ Pause] [⏹ End Race] [📝 Notes]│
└────────────────────────────────────┘
```

---

## Dashboard Layout System

### Grid Configuration

Dashboards use CSS Grid for layout:

```typescript
interface DashboardLayout {
  id: string;
  name: string;
  
  // Grid definition
  columns: number;      // Number of columns
  rowHeight: number;    // Base row height in pixels
  gap: number;          // Gap between widgets in pixels
  
  // Responsive breakpoints
  breakpoints: {
    mobile: { columns: number; rowHeight: number };
    tablet: { columns: number; rowHeight: number };
    desktop: { columns: number; rowHeight: number };
  };
  
  // Widget placements
  widgets: WidgetPlacement[];
}

interface WidgetPlacement {
  widgetId: string;
  column: number;      // Start column (1-indexed)
  row: number;         // Start row (1-indexed)
  columnSpan: number;  // How many columns wide
  rowSpan: number;     // How many rows tall
}
```

### Default Layouts

**Racing Dashboard (Default):**
```
┌──────┬──────┬──────┬──────┬──────┬──────┬──────┬──────┐
│ SPEED│TARGET│VMG % │LIFT/ │      TWD Strip Chart     │
│      │DELTA │      │HEADER│                          │
├──────┴──────┴──────┴──────┼──────────────────────────┤
│                           │                          │
│    Polar Position         │      TWS Strip Chart     │
│                           │                          │
├───────────────────────────┼──────────────────────────┤
│                           │                          │
│    STW Strip Chart        │      HDG Strip Chart     │
│                           │                          │
├───────────────────────────┴──────────────────────────┤
│  Snapshot Timeline                          [📸]     │
└──────────────────────────────────────────────────────┘
```

**Post-Race Analysis Dashboard:**
```
┌──────────────────────────────────────┬───────────────┐
│                                      │ Leg Analysis  │
│         Race Track Map               │ Table         │
│         (large)                      │               │
│                                      ├───────────────┤
│                                      │ Tack/Gybe     │
├──────────────────────────────────────┤ Log           │
│                                      │               │
│    Sailing Time Distribution         ├───────────────┤
│                                      │ Gap Analysis  │
│                                      │               │
└──────────────────────────────────────┴───────────────┘
```

**Trim Testing Dashboard:**
```
┌──────┬──────┬──────────────────────────────────────┐
│SPEED │PERF %│        Performance Strip Chart       │
│      │      │        (with snapshot markers)       │
├──────┴──────┼──────────────────────────────────────┤
│             │                                      │
│   Polar     │        TWS Strip Chart               │
│   Position  │                                      │
│             ├──────────────────────────────────────┤
│             │        STW Strip Chart               │
│             │                                      │
├─────────────┴──────────────────────────────────────┤
│ Snapshot List (detailed, with config comparison)   │
│                                            [📸]    │
└────────────────────────────────────────────────────┘
```

### Widget Library Panel

Users can add widgets from a library panel:

```
┌────────────────────────────┐
│  ADD WIDGET                │
├────────────────────────────┤
│  Gauges                    │
│    ├─ Single Value         │
│    ├─ Delta Gauge          │
│    └─ Lift/Header          │
│                            │
│  Charts                    │
│    ├─ Strip Chart          │
│    ├─ Multi-Metric Chart   │
│    └─ Polar Position       │
│                            │
│  Maps                      │
│    ├─ Race Track           │
│    └─ Mini Map             │
│                            │
│  Tables                    │
│    ├─ Maneuver Log         │
│    ├─ Leg Analysis         │
│    └─ Snapshot List        │
│                            │
│  Controls                  │
│    ├─ Snapshot Button      │
│    └─ Sail Selection       │
└────────────────────────────┘
```

---

## Theming

### Color Palette

**Performance Colors:**
- Excellent (>105%): `#22c55e` (green-500)
- Good (100-105%): `#84cc16` (lime-500)  
- Target (95-100%): `#eab308` (yellow-500)
- Below (90-95%): `#f97316` (orange-500)
- Poor (<90%): `#ef4444` (red-500)

**UI Colors (Dark Theme - default for on-water use):**
- Background: `#0a0a0a`
- Surface: `#171717`
- Border: `#262626`
- Text Primary: `#fafafa`
- Text Secondary: `#a3a3a3`
- Accent: `#3b82f6` (blue-500)

**UI Colors (Light Theme):**
- Background: `#fafafa`
- Surface: `#ffffff`
- Border: `#e5e5e5`
- Text Primary: `#171717`
- Text Secondary: `#525252`
- Accent: `#2563eb` (blue-600)

### Typography

```css
:root {
  --font-display: 'JetBrains Mono', 'SF Mono', monospace;  /* Numbers */
  --font-body: 'Inter', system-ui, sans-serif;              /* Labels */
  
  --text-xs: 0.75rem;
  --text-sm: 0.875rem;
  --text-base: 1rem;
  --text-lg: 1.125rem;
  --text-xl: 1.25rem;
  --text-2xl: 1.5rem;
  --text-3xl: 1.875rem;
  --text-4xl: 2.25rem;
  --text-5xl: 3rem;      /* Large gauge numbers */
}
```

---

## Accessibility

- Minimum contrast ratio 4.5:1 for all text
- Large touch targets (minimum 44x44px) for on-water use
- Keyboard navigation support
- Screen reader labels for all widgets
- Color-blind friendly palette options (avoid red/green only distinctions)

## Performance Requirements

- Widget updates at 60fps for smooth animation
- Strip charts handle 10Hz data without frame drops
- Map rendering uses WebGL for performance
- Lazy loading for historical data in lists
- Virtual scrolling for long data tables
