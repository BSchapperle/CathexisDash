# UI Style Guide

## Design Principles

Based on existing marine instrument displays (B&G, qtVLM style):

1. **Dark mode only** - Black/dark gray backgrounds for cockpit visibility
2. **High contrast** - Bright text on dark backgrounds
3. **Clean & minimal** - No unnecessary decoration
4. **Large, readable numbers** - Monospace fonts for data
5. **Color for meaning** - Green=good/starboard, Red=warning/port, Yellow=data

## Reference Layouts

### B&G Vulcan Style (Primary Dashboard)
- Near-black background
- Yellow-green numeric displays
- Pressure chart with green fill
- Compass with layline indicators

### qtVLM Style (Analysis Dashboard)
- Dark gray background (#2a2a2a)
- Yellow numeric displays in black boxes
- Strip charts with dark blue background
- Compass rose with red/green layline arcs
- Traditional analog wind dial

### Tactiqs.io Style (Polar Analysis)
Key visual elements to emulate:
- **Clean, dark aesthetic**: Near-black backgrounds (#0d1117)
- **Smooth gradient heatmaps**: Continuous color gradients, not discrete blocks
- **Subtle grid lines**: Very low contrast (#21262d)
- **Accent colors**: Bright cyan/blue for polar curves (#58a6ff)
- **Performance coloring**: Green → Yellow → Red spectrum
- **Rounded corners**: 12px border radius on panels
- **Glow effects**: Subtle drop shadows on current position
- **Smooth animations**: Transitions between states
- **Interactive hover states**: Highlight and tooltip on hover

Example Tactiqs color palette:
```css
--tactiqs-bg: #0d1117;
--tactiqs-panel: #161b22;
--tactiqs-grid: #21262d;
--tactiqs-polar-curve: #58a6ff;
--tactiqs-optimal: #3fb950;
--tactiqs-current: #e6ff00;
--tactiqs-gradient-low: rgba(59, 130, 246, 0.2);
--tactiqs-gradient-high: rgba(234, 179, 8, 0.8);
```

### Common Data Channels (from qtVLM)

**Wind Block:**
- AWA, TWA, TWD (angles)
- AWS, TWS (speeds)

**Speed/Navigation Block:**
- STW, SOG (speeds)
- COG, HDG (courses)

**Performance Block:**
- PPC (Polar Performance %)
- TSP (Target Speed)
- VMC (Velocity Made on Course)
- T_TWA (Target TWA)

**Tactical Block:**
- CS/CD (Current Set/Drift)
- DNM/DTM (Distance to Mark)
- CTW (Course to Waypoint)
- XTE (Cross Track Error)

## Target Device

**Primary**: 13" MacBook Air (2560x1664 retina)
- Effective resolution: 1440x900 at default scaling
- Design for this viewport
- Touch-friendly sizing (may use on deck with trackpad)

## Color Palette

### Backgrounds
```css
--bg-primary: #0a0a0a;     /* Main background - near black */
--bg-secondary: #141414;   /* Card/panel backgrounds */
--bg-tertiary: #1f1f1f;    /* Elevated elements */
--bg-chart: #0d1117;       /* Chart backgrounds */
```

### Text
```css
--text-primary: #e6ff00;   /* Primary data values - yellow-green (like B&G) */
--text-secondary: #ffffff; /* Labels, headers */
--text-muted: #666666;     /* Disabled, hints */
--text-dim: #444444;       /* Very subtle text */
```

### Accent Colors
```css
--accent-blue: #3b82f6;    /* Links, interactive elements */
--accent-cyan: #00d4ff;    /* Highlighted data, TWD indicator */
```

### Performance Colors
```css
--perf-excellent: #00ff88; /* >105% - bright green */
--perf-good: #88ff00;      /* 100-105% - yellow-green */
--perf-ok: #ffff00;        /* 95-100% - yellow */
--perf-below: #ff8800;     /* 90-95% - orange */
--perf-poor: #ff3333;      /* <90% - red */
```

### Status Colors
```css
--status-connected: #00ff88;
--status-warning: #ffaa00;
--status-error: #ff3333;
--status-recording: #ff3333; /* Pulsing red dot */
```

## Typography

### Font Stack
```css
/* Data displays - monospace for alignment */
--font-data: 'JetBrains Mono', 'SF Mono', 'Consolas', monospace;

/* UI elements - clean sans-serif */
--font-ui: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
```

### Font Sizes
```css
/* Large numeric gauges */
--text-gauge-xl: 3rem;     /* 48px - Primary metric (STW, TWS) */
--text-gauge-lg: 2.25rem;  /* 36px - Secondary metrics */
--text-gauge-md: 1.5rem;   /* 24px - Tertiary metrics */

/* Labels and UI */
--text-label: 0.75rem;     /* 12px - Metric labels */
--text-unit: 0.875rem;     /* 14px - Units (kt, °) */
--text-body: 1rem;         /* 16px - Body text */
```

### Font Weights
- **Data values**: 600 (semi-bold) or 700 (bold)
- **Labels**: 400 (regular)
- **Headers**: 500 (medium)

## Component Styles

### Numeric Gauge

```
┌─────────────────────┐
│                     │
│       6.52          │  ← --text-primary, --text-gauge-xl
│        kt           │  ← --text-muted, --text-unit
│                     │
│        STW          │  ← --text-secondary, --text-label, uppercase
└─────────────────────┘
```

```css
.gauge {
  background: var(--bg-secondary);
  border-radius: 8px;
  padding: 16px;
  text-align: center;
}

.gauge-value {
  font-family: var(--font-data);
  font-size: var(--text-gauge-xl);
  font-weight: 600;
  color: var(--text-primary);
  line-height: 1;
}

.gauge-unit {
  font-family: var(--font-data);
  font-size: var(--text-unit);
  color: var(--text-muted);
}

.gauge-label {
  font-family: var(--font-ui);
  font-size: var(--text-label);
  color: var(--text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.1em;
  margin-top: 8px;
}
```

### Delta Gauge (with comparison)

```
┌─────────────────────┐
│                     │
│       102.3         │  ← Performance value
│         %           │
│      [+2.3]         │  ← Delta badge (green bg if positive)
│     PERF vs TGT     │
└─────────────────────┘
```

### Strip Chart

```
┌─────────────────────────────────────────────────────────────┐
│  TWD                                    ↓268  μ270  ↑273   │  ← Header with stats
├─────────────────────────────────────────────────────────────┤
│ 275│                                                        │
│    │     ╱╲    ╱╲╱╲                                        │
│ 270│────╱──╲──╱────╲───────────────────────────────────────│  ← Reference line
│    │   ╱    ╲╱      ╲    ╱╲                                │
│ 265│──╱────────────────╲╱──╲───────────────────────────────│
│    │                                                        │
│    └────────────────────────────────────────────────────────│
│      -5m            -2.5m              0                    │  ← Time axis
└─────────────────────────────────────────────────────────────┘
```

Chart styling:
- Background: `--bg-chart`
- Grid lines: `#222222` (very subtle)
- Data line: `#3b82f6` (accent blue), 2px stroke
- Reference/average line: `#444444`, dashed
- Y-axis labels: `--text-muted`
- Current value highlight: `--accent-cyan`

### Wind Rose / Compass

Based on your qtVLM compass with layline arcs:

```
            000
             │
     330 ────┼──── 030
            /│\
    ══════/══│══\══════  ← Red arc (port layline)
   ══════/═══│═══\══════
    300 ─/───┼───\─ 060
        │    │    │
   270 ─┼────●────┼─ 090   ← Boat icon in center, heading indicator
        │    │    │
    240 ─\───┼───/─ 120
   ══════\═══│═══/══════
    ══════\══│══/══════  ← Green arc (starboard layline)
     210 ────┼──── 150
             │
            180
```

**Elements:**
- Dark background with subtle tick marks at 10° intervals
- Cardinal directions labeled (N/E/S/W or 000/090/180/270)
- Boat icon in center showing current heading
- TWD indicator (red arrow or triangle at wind direction)
- **Port layline arc** - Red, showing the course to lay the mark on port tack
- **Starboard layline arc** - Green, showing the course to lay the mark on starboard tack
- Optional: COG vector, current vector

**Implementation:**
```css
.compass {
  position: relative;
  width: 200px;
  height: 200px;
  border-radius: 50%;
  background: radial-gradient(circle, #1a1a1a 0%, #0a0a0a 100%);
  border: 2px solid #333;
}

.layline-arc {
  position: absolute;
  /* SVG arc positioned based on calculated angles */
}

.layline-port { stroke: #ff4444; stroke-width: 8; opacity: 0.7; }
.layline-starboard { stroke: #44ff44; stroke-width: 8; opacity: 0.7; }

.twd-indicator {
  fill: #ff6666;
  /* Rotated to TWD position */
}
```

### Wind Dial (Analog Style)

Traditional analog gauge for AWA/TWA (like qtVLM T_AWA dial):

```
        ┌─────────────────┐
        │    ╱   0   ╲    │
        │  ╱    │     ╲   │
        │╱──────┼──────╲  │
        │ -90   │   +90   │
        │╲──────┼──────╱  │
        │  ╲    │     ╱   │
        │    ╲  │  ╱      │
        │      ─┴─        │  ← Needle shows current AWA
        │    ±180         │
        └─────────────────┘
```

- Semi-circular or full circular dial
- Tick marks every 10°
- Major labels at 0°, ±45°, ±90°, ±135°, ±180°
- Needle colored by lift/header status
- Optional: target TWA indicator (small mark)

### Polar Diagram

```
                    0° (TWD)
                      │
                     /│\
                    / │ \
                   /  │  \
                  /   │   \
                 /    │    \
         ──────●──────┼──────●──────  90°
                 \    │    /
                  \   │   /
                   \  │  /
                    \ │ /
                     \│/
                      │
                    180°
```

- Polar curve: `--accent-cyan`, 2px
- Current position: Bright dot with pulsing effect
- Target position: Dimmer reference dot
- Trail: Last 30 seconds of positions, fading opacity
- Layline angles: Dashed lines

### Button Styles

```css
/* Primary action (Start Recording, Take Snapshot) */
.btn-primary {
  background: var(--accent-blue);
  color: white;
  padding: 12px 24px;
  border-radius: 6px;
  font-weight: 500;
}

/* Secondary action */
.btn-secondary {
  background: var(--bg-tertiary);
  color: var(--text-secondary);
  border: 1px solid #333;
}

/* Danger action (Stop Recording) */
.btn-danger {
  background: #ff3333;
  color: white;
}

/* Icon button */
.btn-icon {
  width: 44px;
  height: 44px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
}
```

## Layout

### Dashboard Grid

Using CSS Grid for flexible widget layout:

```css
.dashboard {
  display: grid;
  grid-template-columns: repeat(12, 1fr);
  grid-auto-rows: minmax(100px, auto);
  gap: 12px;
  padding: 12px;
  background: var(--bg-primary);
  height: 100vh;
}

/* Widget sizes */
.widget-1x1 { grid-column: span 2; grid-row: span 1; }
.widget-2x1 { grid-column: span 4; grid-row: span 1; }
.widget-3x1 { grid-column: span 6; grid-row: span 1; }
.widget-2x2 { grid-column: span 4; grid-row: span 2; }
.widget-full { grid-column: span 12; }
```

### Suggested Racing Dashboard Layout (13" screen)

```
┌────────────────────────────────────────────────────────────────────────────┐
│ [Status] NMEA: ● Connected    Recording: ● 00:12:34    [Snapshot] [⚙]     │
├───────────┬───────────┬───────────┬───────────┬───────────┬───────────────┤
│           │           │           │           │           │               │
│   STW     │   SOG     │   TWS     │   TWA     │   PERF    │    Polar      │
│   6.52    │   6.71    │   11.1    │   -42°    │  102.3%   │   Diagram     │
│    kt     │    kt     │    kt     │           │           │               │
├───────────┴───────────┴───────────┴───────────┴───────────┤               │
│                                                           │               │
│  TWD Strip Chart                              [5m window] │               │
│  ────────────────────────────────────────────────────────│               │
│                                                           ├───────────────┤
│                                                           │               │
├───────────────────────────────────────────────────────────│    Wind       │
│                                                           │    Rose       │
│  Performance Strip Chart                                  │               │
│  ────────────────────────────────────────────────────────│               │
│                                                           │               │
├───────────────────────────────────────────────────────────┴───────────────┤
│                                                                           │
│  Lift/Header: +3.2°  │  VMG: 4.52kt (98%)  │  Target: 6.38kt  │  COG: 315°│
│                                                                           │
└───────────────────────────────────────────────────────────────────────────┘
```

## Animations

Keep animations subtle and purposeful:

```css
/* Smooth value changes */
.gauge-value {
  transition: color 0.3s ease;
}

/* Recording indicator pulse */
@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}

.recording-indicator {
  animation: pulse 1s ease-in-out infinite;
}

/* Chart updates - no animation (too expensive at 10Hz) */
```

## Responsive Behavior

For 13" MacBook Air, we have good space. But support smaller windows:

```css
/* Compact mode for <1200px width */
@media (max-width: 1200px) {
  .gauge-value { font-size: var(--text-gauge-lg); }
  .widget-2x1 { grid-column: span 6; }
}

/* Very compact for <900px */
@media (max-width: 900px) {
  .gauge-value { font-size: var(--text-gauge-md); }
  .dashboard { grid-template-columns: repeat(6, 1fr); }
}
```

## Accessibility

- All text meets WCAG AA contrast requirements (checked against dark backgrounds)
- Focus states visible for keyboard navigation
- No reliance on color alone (shapes/icons supplement color coding)

## Iconography

Use Lucide icons (MIT licensed, consistent style):

```typescript
import { 
  Play, Pause, Square,  // Playback controls
  Camera,               // Snapshot
  Settings,             // Configuration
  Wifi, WifiOff,        // Connection status
  CircleDot,            // Recording
  Navigation,           // Heading/bearing
  Wind,                 // Wind data
  Gauge,                // Speed
  Target,               // Marks
} from 'lucide-svelte';
```

## Implementation Notes

### Tailwind Configuration

```javascript
// tailwind.config.js
module.exports = {
  darkMode: 'class', // Always dark
  theme: {
    extend: {
      colors: {
        'sail-bg': {
          primary: '#0a0a0a',
          secondary: '#141414',
          tertiary: '#1f1f1f',
        },
        'sail-text': {
          primary: '#e6ff00',
          secondary: '#ffffff',
          muted: '#666666',
        },
        'sail-perf': {
          excellent: '#00ff88',
          good: '#88ff00',
          ok: '#ffff00',
          below: '#ff8800',
          poor: '#ff3333',
        },
      },
      fontFamily: {
        data: ['JetBrains Mono', 'monospace'],
        ui: ['Inter', 'sans-serif'],
      },
    },
  },
};
```

### CSS Custom Properties

```css
/* app.css */
:root {
  color-scheme: dark;
  
  --bg-primary: #0a0a0a;
  --bg-secondary: #141414;
  --bg-tertiary: #1f1f1f;
  --bg-chart: #0d1117;
  
  --text-primary: #e6ff00;
  --text-secondary: #ffffff;
  --text-muted: #666666;
  
  --accent-blue: #3b82f6;
  --accent-cyan: #00d4ff;
}

body {
  background: var(--bg-primary);
  color: var(--text-secondary);
  font-family: var(--font-ui);
}
```
