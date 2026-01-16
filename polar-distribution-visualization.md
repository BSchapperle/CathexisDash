# Polar Distribution Visualization Specification

## Overview

One of the most valuable analysis features is visualizing **where you actually sailed** on the polar diagram. This shows the distribution of TWA/TWS combinations encountered during a race or session, overlaid on the target polar curve. This is inspired by Tactiqs.io's approach.

## Use Cases

1. **Race Analysis**: See which angles you sailed most, identify if you were pinching or footing
2. **Polar Validation**: Compare achieved speeds vs targets across the conditions you actually sailed
3. **Tactical Review**: Understand if you sailed optimal angles or were forced off-target
4. **Condition Profiling**: See typical wind range for your sailing area
5. **Training Focus**: Identify angles/conditions where you need more practice

## Visualization Types

### 1. Polar Heatmap (Primary)

A polar coordinate heatmap showing density of sailing time at each TWA/TWS combination.

```
                         0° (wind)
                          │
                    ┌─────┼─────┐
                   ╱      │      ╲
                 ╱   ░░░░░│       ╲
               ╱    ░▒▒▒░░│         ╲
             ╱     ░▒▓▓▒░░│           ╲        ← Upwind cluster
           ╱      ░░▒▒▒░░ │             ╲         (where you sailed most)
         ╱         ░░░░   │               ╲
        │                 │                 │
   270°─┼─────────────────┼─────────────────┼─90°
        │                 │                 │
         ╲               │               ╱
           ╲            │░░░░         ╱
             ╲          │░▒▒░░      ╱          ← Downwind cluster
               ╲        │░▒▓▒░   ╱
                 ╲      │░░░░  ╱
                   ╲    │    ╱
                    └───┼───┘
                        │
                      180°

Legend: ░ = low density, ▒ = medium, ▓ = high, █ = peak
```

**Elements:**
- **Polar curve**: Target speeds from polar file (line)
- **Heatmap**: Density of actual data points
- **Color scale**: Time spent at each TWA/TWS bucket
- **Current position**: Live indicator (during racing)
- **Optimal angles**: Beat/run VMG angles marked

### 2. Polar Scatter Plot

Individual data points colored by performance percentage.

```
                         0°
                          │
                    ●●●●●●│
                   ●  ●●●●│●●
                 ●   ●●●●●│● ●●
               ●    ●●●●●●│●   ●
             ●     ●●●●●● │●     ●
           ●      ●●●●●●  │       ●
         ●                │         ●
        │                 │          │
   270°─┼─────────────────┼──────────┼─90°
        │                 │          │
         ●               │          ●
           ●            │●●●●●    ●
             ●          │●●●●●  ●
               ●        │●●●● ●
                 ●      │●●●●
                   ●    │●●
                    ●●●●│
                        │
                      180°

● = data point, color = performance %
  Green (>100%) → Yellow (95-100%) → Red (<90%)
```

### 3. TWA Distribution Histogram

Bar chart showing time spent at each TWA range.

```
Time (min)
    │
 30 │    ████
    │    ████
 20 │    ████  ████
    │    ████  ████
 10 │ ██ ████  ████     ████
    │ ██ ████  ████ ██  ████ ██
  0 └──┴──┴──┴──┴──┴──┴──┴──┴──┴──┴──
      30  45  60  75  90 105 120 135 150
                    TWA (°)
      └── Upwind ──┘    └── Downwind ──┘
```

### 4. TWS Distribution Histogram

Bar chart showing time spent in each wind speed range.

```
Time (min)
    │
 40 │       ████████
    │       ████████
 30 │    ████████████████
    │    ████████████████
 20 │ ██████████████████████
    │ ██████████████████████  ████
 10 │ ██████████████████████  ████
    │ ██████████████████████  ████
  0 └──┴──┴──┴──┴──┴──┴──┴──┴──┴──┴──
       4   6   8  10  12  14  16  18  20
                    TWS (kt)
```

### 5. Performance Distribution by TWA

Box plots or violin plots showing performance % distribution at each TWA.

```
Performance %
    │
120 │           ┬
    │     ┬     │
110 │     │  ┬  │     ┬
    │  ┬  │  │  │     │  ┬
100 │──┼──┼──┼──┼──┬──┼──┼──── Target
    │  │  │  │  │  │  │  │
 90 │  ┴  │  │  ┴  │  │  │
    │     ┴  ┴     │  ┴  │
 80 │              ┴     ┴
    └──┴──┴──┴──┴──┴──┴──┴──
      40  50  60  90 120 135 150
                TWA (°)
```

## Data Model

### Polar Distribution Bucket

```typescript
interface PolarDistributionBucket {
  // Bucket boundaries
  twa_min: number;      // e.g., 40
  twa_max: number;      // e.g., 45
  tws_min: number;      // e.g., 8
  tws_max: number;      // e.g., 10
  
  // Statistics
  sample_count: number;
  total_time_seconds: number;
  
  // Speed statistics
  avg_stw: number;
  min_stw: number;
  max_stw: number;
  std_stw: number;
  
  // Performance statistics  
  avg_performance_pct: number;
  min_performance_pct: number;
  max_performance_pct: number;
  
  // Target from polar
  target_speed: number;
}
```

### Aggregation Query

```sql
-- Aggregate data into TWA/TWS buckets for a race
SELECT 
  FLOOR(ABS(twa) / 5) * 5 AS twa_bucket,
  FLOOR(tws / 2) * 2 AS tws_bucket,
  COUNT(*) AS sample_count,
  COUNT(*) * 0.1 AS time_seconds,  -- Assuming 10Hz data
  AVG(stw) AS avg_stw,
  MIN(stw) AS min_stw,
  MAX(stw) AS max_stw,
  STDDEV(stw) AS std_stw,
  AVG(performance_pct) AS avg_performance_pct
FROM data_full
WHERE race_id = ?
  AND quality_flags & 16 = 0  -- Exclude maneuvering
  AND tws > 3  -- Minimum wind
GROUP BY twa_bucket, tws_bucket
ORDER BY twa_bucket, tws_bucket;
```

## Implementation

### Frontend Component: PolarHeatmap.svelte

```typescript
interface PolarHeatmapProps {
  // Data
  polar: PolarData;                    // Target polar curve
  distribution: PolarDistributionBucket[];  // Actual sailing data
  
  // Display options
  colorBy: 'time' | 'performance' | 'count';
  showPolarCurve: boolean;
  showOptimalAngles: boolean;
  showCurrentPosition: boolean;
  
  // Current position (for live display)
  currentTwa?: number;
  currentTws?: number;
  currentStw?: number;
  
  // Interactivity
  onBucketClick?: (bucket: PolarDistributionBucket) => void;
  onBucketHover?: (bucket: PolarDistributionBucket | null) => void;
  
  // Filtering
  twsRange?: [number, number];  // Filter to specific TWS range
}
```

### Rendering Approach

Use **SVG** or **Canvas** for rendering:

1. **Polar grid**: Draw concentric circles for speed, radial lines for TWA
2. **Polar curve**: Plot target speeds as a smooth curve
3. **Heatmap cells**: Draw arc segments for each bucket, colored by value
4. **Current position**: Animated dot showing live position
5. **Tooltip**: Show bucket details on hover

```typescript
// Convert polar coordinates to SVG coordinates
function polarToCartesian(
  twa: number,  // degrees, 0 = upwind
  speed: number,
  centerX: number,
  centerY: number,
  scale: number
): { x: number; y: number } {
  const angleRad = (twa - 90) * Math.PI / 180;  // Rotate so 0° is up
  return {
    x: centerX + speed * scale * Math.cos(angleRad),
    y: centerY + speed * scale * Math.sin(angleRad)
  };
}

// Draw heatmap cell (arc segment)
function drawBucketCell(
  ctx: CanvasRenderingContext2D,
  bucket: PolarDistributionBucket,
  color: string,
  centerX: number,
  centerY: number,
  scale: number
) {
  const innerRadius = bucket.tws_min * scale * 0.5;  // Scale TWS to radius
  const outerRadius = bucket.tws_max * scale * 0.5;
  const startAngle = (bucket.twa_min - 90) * Math.PI / 180;
  const endAngle = (bucket.twa_max - 90) * Math.PI / 180;
  
  ctx.beginPath();
  ctx.arc(centerX, centerY, outerRadius, startAngle, endAngle);
  ctx.arc(centerX, centerY, innerRadius, endAngle, startAngle, true);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}
```

### Color Scales

```typescript
// Time-based coloring (more time = more intense)
function timeToColor(seconds: number, maxSeconds: number): string {
  const intensity = Math.min(seconds / maxSeconds, 1);
  // Blue to yellow to red gradient
  if (intensity < 0.5) {
    return `rgba(59, 130, 246, ${intensity * 2})`;  // Blue
  } else {
    return `rgba(234, 179, 8, ${(intensity - 0.5) * 2})`;  // Yellow
  }
}

// Performance-based coloring
function performanceToColor(pct: number): string {
  if (pct >= 105) return '#00ff88';      // Excellent - bright green
  if (pct >= 100) return '#88ff00';      // Good - yellow-green
  if (pct >= 95) return '#ffff00';       // OK - yellow
  if (pct >= 90) return '#ff8800';       // Below - orange
  return '#ff3333';                       // Poor - red
}
```

## API Endpoints

### Get Polar Distribution

```
GET /api/races/{raceId}/polar-distribution
Query Parameters:
  - bucket_twa: TWA bucket size in degrees (default: 5)
  - bucket_tws: TWS bucket size in knots (default: 2)
  - exclude_maneuvers: boolean (default: true)
  - min_tws: minimum TWS to include (default: 3)

Response:
{
  "race_id": "race_123",
  "total_time_seconds": 3600,
  "tws_range": [6, 18],
  "twa_range": [32, 165],
  "buckets": [
    {
      "twa_min": 40, "twa_max": 45,
      "tws_min": 10, "tws_max": 12,
      "sample_count": 234,
      "total_time_seconds": 23.4,
      "avg_stw": 6.52,
      "avg_performance_pct": 101.2,
      "target_speed": 6.44
    },
    // ... more buckets
  ]
}
```

### Get Polar Distribution Summary

```
GET /api/races/{raceId}/polar-distribution/summary

Response:
{
  "upwind": {
    "time_seconds": 1200,
    "avg_twa": 42.3,
    "optimal_twa": 40.5,
    "avg_performance_pct": 98.5,
    "twa_delta_avg": 1.8
  },
  "reaching": {
    "time_seconds": 600,
    "avg_twa": 95.2,
    "avg_performance_pct": 102.1
  },
  "downwind": {
    "time_seconds": 1800,
    "avg_twa": 142.5,
    "optimal_twa": 145.0,
    "avg_performance_pct": 96.2,
    "twa_delta_avg": -2.5
  }
}
```

## UI Integration

### Race Analysis Page

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  Race Analysis: Wednesday Night Race - Oct 15                               │
├─────────────────────────────────────┬───────────────────────────────────────┤
│                                     │                                       │
│      POLAR DISTRIBUTION             │        PERFORMANCE BY ANGLE           │
│                                     │                                       │
│           [Heatmap]                 │   120%│      ┬                        │
│                                     │       │   ┬  │  ┬                     │
│          ░░▒▓█▓▒░                   │   100%│───┼──┼──┼──────────           │
│        ░▒▓████▓▒░                   │       │   │  │  │  ┬                  │
│       ░▒████████▒░                  │    80%│   ┴  ┴  ┴  │  ┬               │
│      ░▒██████████▒░                 │       │            ┴  ┴               │
│       ░░░░░░░░░░░░                  │       └──┴──┴──┴──┴──┴──              │
│                                     │         40  60  90 120 150            │
│    Color: [Time ▼] [Perf]           │                TWA                    │
│                                     │                                       │
├─────────────────────────────────────┴───────────────────────────────────────┤
│                                                                             │
│  TWA DISTRIBUTION                              TWS DISTRIBUTION             │
│                                                                             │
│   ████                                              ████████                │
│   ████  ████                                     ████████████████           │
│   ████  ████     ████                         ████████████████████  ████    │
│  └──┴──┴──┴──┴──┴──┴──┘                      └──┴──┴──┴──┴──┴──┴──┴──┘     │
│   30  45  60  90 120 150                        4   6   8  10  12  14  16   │
│                                                                             │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  SUMMARY                                                                    │
│  ─────────────────────────────────────────────────────────────────────────  │
│  Upwind:   42.3° avg (optimal 40.5°)  │  98.5% perf  │  20 min             │
│  Reaching: 95.2° avg                  │  102.1% perf │  10 min             │
│  Downwind: 142.5° avg (optimal 145°)  │  96.2% perf  │  30 min             │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Live Dashboard Integration

During racing, show a simplified polar with current position:

```
┌─────────────────────────┐
│     POLAR POSITION      │
│                         │
│        ╱│╲              │
│       ╱ │ ╲             │
│      ╱  │  ╲            │
│     ╱   ●   ╲           │  ← Current position (pulsing)
│    ╱    │    ╲          │
│   ╱     │     ╲         │
│   ───────────────       │
│                         │
│  TWA: 42°  Target: 40°  │
│  Perf: 98%              │
└─────────────────────────┘
```

## Tactiqs-Style Enhancements

Based on Tactiqs.io visual style:

1. **Smooth gradients**: Use continuous color gradients rather than discrete buckets
2. **Clean aesthetic**: Dark background, minimal grid lines
3. **Animation**: Smooth transitions when switching views/data
4. **Interactivity**: Click on regions to see detailed stats
5. **Comparison mode**: Overlay multiple races or legs

### Visual Styling (Tactiqs-inspired)

```css
.polar-heatmap {
  background: #0d1117;
  border-radius: 12px;
}

.polar-grid-line {
  stroke: #21262d;
  stroke-width: 1;
}

.polar-curve {
  stroke: #58a6ff;
  stroke-width: 2;
  fill: none;
}

.polar-optimal-marker {
  fill: #3fb950;
}

.current-position {
  fill: #e6ff00;
  filter: drop-shadow(0 0 8px #e6ff00);
  animation: pulse 1.5s ease-in-out infinite;
}

.heatmap-cell {
  opacity: 0.8;
  transition: opacity 0.2s;
}

.heatmap-cell:hover {
  opacity: 1;
  stroke: white;
  stroke-width: 1;
}
```

## Requirements Summary

| ID | Requirement | Priority |
|----|-------------|----------|
| PV-1 | Polar heatmap showing TWA/TWS distribution | Must |
| PV-2 | Color by time spent, performance, or sample count | Must |
| PV-3 | Overlay target polar curve | Must |
| PV-4 | Show optimal VMG angles | Should |
| PV-5 | TWA histogram | Must |
| PV-6 | TWS histogram | Must |
| PV-7 | Performance vs TWA chart | Should |
| PV-8 | Current position indicator (live) | Should |
| PV-9 | Interactive hover/click for details | Should |
| PV-10 | Filter by TWS range | Could |
| PV-11 | Compare multiple races overlay | Could |
| PV-12 | Tactiqs-style smooth gradients | Should |
| PV-13 | Export distribution data | Could |
