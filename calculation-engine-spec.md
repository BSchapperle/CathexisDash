# Frontend Calculation Engine Specification

## Overview

A first-class, extensible calculation layer in the frontend that allows:

1. **Built-in metrics** - Standard calculations (VMG, performance %, lift/header, etc.)
2. **User-defined metrics** - Custom formulas using a safe expression language
3. **Derived channels** - Compose new data streams from existing ones
4. **Real-time & historical** - Same logic works for live data and replay
5. **Reactive updates** - Metrics automatically recalculate when dependencies change

## Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         DATA LAYER                                       │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────────────────┐  │
│  │  WebSocket   │    │   REST API   │    │   Replay Engine          │  │
│  │  (Live Data) │    │ (Historical) │    │   (Time-controlled)      │  │
│  └──────┬───────┘    └──────┬───────┘    └────────────┬─────────────┘  │
│         │                   │                         │                 │
│         └───────────────────┴─────────────────────────┘                 │
│                             │                                           │
│                             ▼                                           │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │                    DATA STORE (Svelte Store)                      │  │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐               │  │
│  │  │ Raw Channels│  │   History   │  │   Config    │               │  │
│  │  │ (stw, tws..)│  │  (buffers)  │  │  (polars..) │               │  │
│  │  └─────────────┘  └─────────────┘  └─────────────┘               │  │
│  └──────────────────────────────────────────────────────────────────┘  │
│                             │                                           │
│                             ▼                                           │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │                   CALCULATION ENGINE                              │  │
│  │                                                                   │  │
│  │  ┌─────────────────────────────────────────────────────────────┐ │  │
│  │  │                  Metric Registry                             │ │  │
│  │  │  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────────────┐   │ │  │
│  │  │  │Built-in │ │ User    │ │Composite│ │ Aggregations    │   │ │  │
│  │  │  │ Metrics │ │ Defined │ │ Metrics │ │ (min/max/avg)   │   │ │  │
│  │  │  └─────────┘ └─────────┘ └─────────┘ └─────────────────┘   │ │  │
│  │  └─────────────────────────────────────────────────────────────┘ │  │
│  │                             │                                     │  │
│  │  ┌─────────────────────────────────────────────────────────────┐ │  │
│  │  │              Expression Evaluator                            │ │  │
│  │  │  • Safe sandboxed execution                                  │ │  │
│  │  │  • Access to raw channels + other metrics                    │ │  │
│  │  │  • Math functions, conditionals, aggregations                │ │  │
│  │  └─────────────────────────────────────────────────────────────┘ │  │
│  │                             │                                     │  │
│  │  ┌─────────────────────────────────────────────────────────────┐ │  │
│  │  │              Dependency Graph                                │ │  │
│  │  │  • Track which metrics depend on which channels              │ │  │
│  │  │  • Topological sort for update order                         │ │  │
│  │  │  • Reactive recalculation                                    │ │  │
│  │  └─────────────────────────────────────────────────────────────┘ │  │
│  └──────────────────────────────────────────────────────────────────┘  │
│                             │                                           │
│                             ▼                                           │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │                   DERIVED STORES (Reactive)                       │  │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────┐   │  │
│  │  │$performance │  │ $vmg        │  │ $userMetric_coastAngle  │   │  │
│  │  │$liftHeader  │  │ $targetDelta│  │ $userMetric_customVMG   │   │  │
│  │  └─────────────┘  └─────────────┘  └─────────────────────────┘   │  │
│  └──────────────────────────────────────────────────────────────────┘  │
│                             │                                           │
│                             ▼                                           │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │                        UI COMPONENTS                              │  │
│  │           (Widgets subscribe to derived stores)                   │  │
│  └──────────────────────────────────────────────────────────────────┘  │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

## Core Concepts

### 1. Channels

Channels are the raw data streams from instruments or backend:

```typescript
// Built-in channels (from NMEA/backend)
type BuiltInChannel = 
  // Position
  | 'lat' | 'lon'
  // Speed  
  | 'stw' | 'sog'
  // Course/Heading
  | 'hdg' | 'cog'
  // Wind
  | 'tws' | 'twa' | 'twd' | 'aws' | 'awa'
  // Other instruments
  | 'depth' | 'heel' | 'rudder'
  // Time
  | 'timestamp';

interface ChannelValue {
  value: number | null;
  timestamp: number;
  quality: QualityFlags;
}

interface ChannelHistory {
  values: ChannelValue[];
  maxLength: number;  // Rolling buffer size
}
```

### 2. Metrics

Metrics are calculated values derived from channels (or other metrics):

```typescript
interface MetricDefinition {
  id: string;
  name: string;
  description?: string;
  category: MetricCategory;
  
  // What this metric needs
  dependencies: string[];  // Channel or metric IDs
  
  // How to calculate it
  calculate: MetricCalculator;
  
  // Display properties
  unit: string;
  precision: number;
  displayFormat?: (value: number) => string;
  
  // For strip charts
  defaultRange?: { min: number; max: number };
  isAngular?: boolean;  // For 0-360 wrap handling
  
  // Metadata
  builtIn: boolean;
  editable: boolean;
}

type MetricCategory = 
  | 'performance'
  | 'wind'
  | 'speed'
  | 'navigation'
  | 'tactical'
  | 'custom';

// Calculator can be a function or an expression string
type MetricCalculator = 
  | MetricFunction
  | ExpressionString;

type MetricFunction = (ctx: CalculationContext) => number | null;
type ExpressionString = string;  // e.g., "(stw / target_speed) * 100"
```

### 3. Calculation Context

The context passed to metric calculations:

```typescript
interface CalculationContext {
  // Current values
  get(channel: string): number | null;
  
  // Historical values
  history(channel: string, seconds: number): number[];
  historyWithTime(channel: string, seconds: number): Array<{time: number, value: number}>;
  
  // Aggregations over history
  avg(channel: string, seconds: number): number | null;
  min(channel: string, seconds: number): number | null;
  max(channel: string, seconds: number): number | null;
  std(channel: string, seconds: number): number | null;
  
  // Smoothing
  ema(channel: string, alpha: number): number | null;
  sma(channel: string, periods: number): number | null;
  
  // Deltas
  delta(channel: string, seconds: number): number | null;  // Change over time
  rate(channel: string, seconds: number): number | null;   // Rate of change
  
  // Polar lookups
  polarTarget(tws: number, twa: number): number | null;
  polarVMG(tws: number, upwind: boolean): { twa: number; vmg: number } | null;
  
  // Angular math (handles wrap-around)
  angleDiff(a: number, b: number): number;
  normalizeAngle(a: number): number;
  
  // Conditionals
  isUpwind(): boolean;
  isManeuver(): boolean;
  tack(): 'port' | 'starboard';
  
  // Other metrics (for composition)
  metric(id: string): number | null;
  
  // Configuration
  config: BoatConfig;
}
```

## Built-in Metrics

### Performance Metrics

```typescript
const builtInMetrics: MetricDefinition[] = [
  {
    id: 'target_speed',
    name: 'Target Speed',
    category: 'performance',
    dependencies: ['tws', 'twa'],
    calculate: (ctx) => ctx.polarTarget(ctx.get('tws'), Math.abs(ctx.get('twa'))),
    unit: 'kt',
    precision: 2,
    builtIn: true,
    editable: false,
  },
  
  {
    id: 'performance_pct',
    name: 'Performance %',
    category: 'performance',
    dependencies: ['stw', 'target_speed'],
    calculate: (ctx) => {
      const stw = ctx.get('stw');
      const target = ctx.metric('target_speed');
      if (stw == null || target == null || target === 0) return null;
      return (stw / target) * 100;
    },
    unit: '%',
    precision: 1,
    defaultRange: { min: 80, max: 120 },
    builtIn: true,
    editable: false,
  },
  
  {
    id: 'vmg',
    name: 'VMG',
    category: 'performance',
    dependencies: ['stw', 'twa'],
    calculate: (ctx) => {
      const stw = ctx.get('stw');
      const twa = ctx.get('twa');
      if (stw == null || twa == null) return null;
      return stw * Math.cos(twa * Math.PI / 180);
    },
    unit: 'kt',
    precision: 2,
    builtIn: true,
    editable: false,
  },
  
  {
    id: 'target_vmg',
    name: 'Target VMG',
    category: 'performance',
    dependencies: ['tws', 'twa'],
    calculate: (ctx) => {
      const tws = ctx.get('tws');
      const twa = ctx.get('twa');
      if (tws == null || twa == null) return null;
      const upwind = Math.abs(twa) < 90;
      const optimal = ctx.polarVMG(tws, upwind);
      return optimal?.vmg ?? null;
    },
    unit: 'kt',
    precision: 2,
    builtIn: true,
    editable: false,
  },
  
  {
    id: 'vmg_pct',
    name: 'VMG %',
    category: 'performance',
    dependencies: ['vmg', 'target_vmg'],
    calculate: (ctx) => {
      const vmg = Math.abs(ctx.metric('vmg'));
      const target = Math.abs(ctx.metric('target_vmg'));
      if (vmg == null || target == null || target === 0) return null;
      return (vmg / target) * 100;
    },
    unit: '%',
    precision: 1,
    defaultRange: { min: 80, max: 120 },
    builtIn: true,
    editable: false,
  },
  
  {
    id: 'twa_delta',
    name: 'TWA Delta',
    description: 'Difference from optimal TWA (positive = too high)',
    category: 'performance',
    dependencies: ['twa', 'tws'],
    calculate: (ctx) => {
      const twa = ctx.get('twa');
      const tws = ctx.get('tws');
      if (twa == null || tws == null) return null;
      const upwind = Math.abs(twa) < 90;
      const optimal = ctx.polarVMG(tws, upwind);
      if (!optimal) return null;
      return Math.abs(twa) - optimal.twa;
    },
    unit: '°',
    precision: 1,
    defaultRange: { min: -10, max: 10 },
    builtIn: true,
    editable: false,
  },
  
  {
    id: 'lift_header',
    name: 'Lift/Header',
    description: 'Wind shift relative to smoothed average (positive = lift)',
    category: 'tactical',
    dependencies: ['twd', 'twa'],
    calculate: (ctx) => {
      const currentTwd = ctx.get('twd');
      const smoothedTwd = ctx.ema('twd', 0.05);  // ~20 second smoothing
      const twa = ctx.get('twa');
      if (currentTwd == null || smoothedTwd == null || twa == null) return null;
      
      let shift = ctx.angleDiff(currentTwd, smoothedTwd);
      
      // Interpret based on tack
      // Starboard (twa > 0): positive shift = lift
      // Port (twa < 0): positive shift = header
      if (twa < 0) shift = -shift;
      
      return shift;
    },
    unit: '°',
    precision: 1,
    defaultRange: { min: -15, max: 15 },
    builtIn: true,
    editable: false,
  },
];
```

### Current & Navigation Metrics

```typescript
const navigationMetrics: MetricDefinition[] = [
  {
    id: 'current_set',
    name: 'Current Set',
    description: 'Direction current is flowing TO',
    category: 'navigation',
    dependencies: ['sog', 'cog', 'stw', 'hdg'],
    calculate: (ctx) => {
      const sog = ctx.get('sog');
      const cog = ctx.get('cog');
      const stw = ctx.get('stw');
      const hdg = ctx.get('hdg');
      if ([sog, cog, stw, hdg].some(v => v == null)) return null;
      
      // Vector subtraction: current = SOG_vector - STW_vector
      const cogRad = cog * Math.PI / 180;
      const hdgRad = hdg * Math.PI / 180;
      
      const sogX = sog * Math.sin(cogRad);
      const sogY = sog * Math.cos(cogRad);
      const stwX = stw * Math.sin(hdgRad);
      const stwY = stw * Math.cos(hdgRad);
      
      const curX = sogX - stwX;
      const curY = sogY - stwY;
      
      return ctx.normalizeAngle(Math.atan2(curX, curY) * 180 / Math.PI);
    },
    unit: '°',
    precision: 0,
    isAngular: true,
    builtIn: true,
    editable: false,
  },
  
  {
    id: 'current_drift',
    name: 'Current Drift',
    description: 'Speed of current',
    category: 'navigation',
    dependencies: ['sog', 'cog', 'stw', 'hdg'],
    calculate: (ctx) => {
      // Same vector math as current_set
      const sog = ctx.get('sog');
      const cog = ctx.get('cog');
      const stw = ctx.get('stw');
      const hdg = ctx.get('hdg');
      if ([sog, cog, stw, hdg].some(v => v == null)) return null;
      
      const cogRad = cog * Math.PI / 180;
      const hdgRad = hdg * Math.PI / 180;
      
      const curX = sog * Math.sin(cogRad) - stw * Math.sin(hdgRad);
      const curY = sog * Math.cos(cogRad) - stw * Math.cos(hdgRad);
      
      return Math.sqrt(curX * curX + curY * curY);
    },
    unit: 'kt',
    precision: 2,
    defaultRange: { min: 0, max: 2 },
    builtIn: true,
    editable: false,
  },
  
  {
    id: 'leeway',
    name: 'Leeway',
    description: 'Estimated leeway angle',
    category: 'navigation',
    dependencies: ['hdg', 'cog', 'heel'],
    calculate: (ctx) => {
      // Simplified: COG - HDG, corrected for current if available
      // More sophisticated: use heel angle correlation
      const hdg = ctx.get('hdg');
      const cog = ctx.get('cog');
      if (hdg == null || cog == null) return null;
      
      // Raw leeway (includes current effect)
      let leeway = ctx.angleDiff(cog, hdg);
      
      // Could subtract current effect if current is known
      // For now, return raw value
      return leeway;
    },
    unit: '°',
    precision: 1,
    builtIn: true,
    editable: false,
  },
];
```

### Statistical/Smoothed Metrics

```typescript
const statisticalMetrics: MetricDefinition[] = [
  {
    id: 'twd_avg_5min',
    name: 'TWD 5min Avg',
    category: 'wind',
    dependencies: ['twd'],
    calculate: (ctx) => ctx.avg('twd', 300),
    unit: '°',
    precision: 0,
    isAngular: true,
    builtIn: true,
    editable: false,
  },
  
  {
    id: 'tws_trend',
    name: 'TWS Trend',
    description: 'Rate of TWS change (kt/min)',
    category: 'wind',
    dependencies: ['tws'],
    calculate: (ctx) => {
      const rate = ctx.rate('tws', 60);  // Change per second over last minute
      return rate != null ? rate * 60 : null;  // Convert to per minute
    },
    unit: 'kt/min',
    precision: 2,
    defaultRange: { min: -2, max: 2 },
    builtIn: true,
    editable: false,
  },
  
  {
    id: 'performance_avg_leg',
    name: 'Leg Avg Performance',
    description: 'Average performance since last mark/maneuver',
    category: 'performance',
    dependencies: ['performance_pct'],
    calculate: (ctx) => {
      // This would need leg boundary awareness
      // Simplified: 5 minute average
      return ctx.avg('performance_pct', 300);
    },
    unit: '%',
    precision: 1,
    builtIn: true,
    editable: false,
  },
];
```

## Expression Language

For user-defined metrics, we provide a safe expression language:

### Syntax

```
// Basic arithmetic
(stw / target_speed) * 100

// Built-in functions
avg(tws, 60)                    // 60-second average
ema(twd, 0.1)                   // Exponential moving average
delta(stw, 30)                  // Change over 30 seconds
rate(hdg, 10)                   // Rate of change (per second)

// Polar lookups
polar(tws, abs(twa))            // Target speed
vmg_target(tws, twa > 0)        // Target VMG (upwind if twa > 0)

// Conditionals
if(abs(twa) < 90, vmg, -vmg)    // Positive VMG upwind, negative down

// Angular math
angle_diff(twd, 270)            // Difference from 270°
normalize(hdg + 180)            // Wrap to 0-360

// Comparisons (return 1 or 0)
stw > 5                         // 1 if true
abs(twa) < 50 and tws > 10      // Compound condition

// Null handling
coalesce(stw, sog, 0)           // First non-null, or default
is_valid(tws)                   // 1 if not null

// Other metrics
$performance_pct                // Reference another metric
$lift_header * -1               // Invert another metric
```

### Available Functions

```typescript
const expressionFunctions = {
  // Math
  abs: Math.abs,
  sqrt: Math.sqrt,
  pow: Math.pow,
  sin: (deg: number) => Math.sin(deg * Math.PI / 180),
  cos: (deg: number) => Math.cos(deg * Math.PI / 180),
  tan: (deg: number) => Math.tan(deg * Math.PI / 180),
  asin: (v: number) => Math.asin(v) * 180 / Math.PI,
  acos: (v: number) => Math.acos(v) * 180 / Math.PI,
  atan2: (y: number, x: number) => Math.atan2(y, x) * 180 / Math.PI,
  min: Math.min,
  max: Math.max,
  round: Math.round,
  floor: Math.floor,
  ceil: Math.ceil,
  
  // Statistical
  avg: (channel: string, seconds: number) => /* impl */,
  min_over: (channel: string, seconds: number) => /* impl */,
  max_over: (channel: string, seconds: number) => /* impl */,
  std: (channel: string, seconds: number) => /* impl */,
  
  // Smoothing
  ema: (channel: string, alpha: number) => /* impl */,
  sma: (channel: string, periods: number) => /* impl */,
  
  // Time-based
  delta: (channel: string, seconds: number) => /* impl */,
  rate: (channel: string, seconds: number) => /* impl */,
  
  // Angular
  angle_diff: (a: number, b: number) => /* impl */,
  normalize: (angle: number) => /* impl */,
  
  // Polar
  polar: (tws: number, twa: number) => /* impl */,
  vmg_target: (tws: number, upwind: boolean) => /* impl */,
  optimal_twa: (tws: number, upwind: boolean) => /* impl */,
  
  // Conditionals
  if: (cond: number, then: number, else: number) => cond ? then : else,
  coalesce: (...values: (number | null)[]) => values.find(v => v != null) ?? null,
  is_valid: (v: number | null) => v != null ? 1 : 0,
  
  // Logical (return 1 or 0)
  and: (a: number, b: number) => (a && b) ? 1 : 0,
  or: (a: number, b: number) => (a || b) ? 1 : 0,
  not: (a: number) => a ? 0 : 1,
};
```

### Expression Parser

Use a safe expression parser (not `eval`):

```typescript
import { Parser } from 'expr-eval';  // Or similar library

class ExpressionEvaluator {
  private parser: Parser;
  
  constructor() {
    this.parser = new Parser();
    
    // Add custom functions
    for (const [name, fn] of Object.entries(expressionFunctions)) {
      this.parser.functions[name] = fn;
    }
  }
  
  compile(expression: string): CompiledExpression {
    const parsed = this.parser.parse(expression);
    
    // Extract dependencies
    const variables = parsed.variables();
    const dependencies = variables
      .filter(v => !v.startsWith('$'))
      .concat(
        variables
          .filter(v => v.startsWith('$'))
          .map(v => v.slice(1))  // Remove $ prefix for metric refs
      );
    
    return {
      expression,
      dependencies,
      evaluate: (ctx: CalculationContext) => {
        const vars: Record<string, number> = {};
        
        for (const v of variables) {
          if (v.startsWith('$')) {
            vars[v] = ctx.metric(v.slice(1)) ?? NaN;
          } else {
            vars[v] = ctx.get(v) ?? NaN;
          }
        }
        
        try {
          const result = parsed.evaluate(vars);
          return isNaN(result) ? null : result;
        } catch {
          return null;
        }
      }
    };
  }
}
```

## User Interface for Custom Metrics

### Metric Editor

```
┌────────────────────────────────────────────────────────────────────────┐
│  CREATE CUSTOM METRIC                                         [X]     │
├────────────────────────────────────────────────────────────────────────┤
│                                                                        │
│  Name:        [Coast Angle                              ]             │
│  Description: [Angle to sail to maintain VMG when pinching]           │
│  Category:    [Tactical ▼]                                            │
│                                                                        │
│  ─────────────────────────────────────────────────────────────────    │
│                                                                        │
│  FORMULA                                                               │
│  ┌────────────────────────────────────────────────────────────────┐   │
│  │ if(abs(twa) < 90,                                              │   │
│  │    optimal_twa(tws, true) + $lift_header,                      │   │
│  │    optimal_twa(tws, false) - $lift_header                      │   │
│  │ )                                                               │   │
│  └────────────────────────────────────────────────────────────────┘   │
│                                                                        │
│  AVAILABLE CHANNELS              AVAILABLE FUNCTIONS                  │
│  ┌──────────────────────┐       ┌──────────────────────────────┐     │
│  │ stw    sog    hdg    │       │ avg(ch, sec)   ema(ch, α)    │     │
│  │ tws    twa    twd    │       │ delta(ch, sec) rate(ch, sec) │     │
│  │ aws    awa    cog    │       │ polar(tws,twa) optimal_twa() │     │
│  │ heel   depth  lat    │       │ angle_diff()   normalize()   │     │
│  │ lon    ...           │       │ if()  abs()  min()  max()    │     │
│  └──────────────────────┘       └──────────────────────────────┘     │
│                                                                        │
│  DISPLAY SETTINGS                                                      │
│  Unit:      [°        ]    Precision: [1 ▼]                           │
│  Min Range: [-20      ]    Max Range: [20       ]                     │
│  □ Angular (0-360° wrap)   ☑ Show on dashboard                        │
│                                                                        │
│  ─────────────────────────────────────────────────────────────────    │
│                                                                        │
│  PREVIEW                                      Current Value: 43.2°    │
│  ┌────────────────────────────────────────────────────────────────┐   │
│  │  ╱╲    ╱╲      ╱╲                                              │   │
│  │ ╱  ╲  ╱  ╲    ╱  ╲   ╱╲                                       │   │
│  │╱    ╲╱    ╲──╱    ╲─╱  ╲──                                    │   │
│  │                                                                 │   │
│  │ -30s            -15s              0s                           │   │
│  └────────────────────────────────────────────────────────────────┘   │
│                                                                        │
│  Dependencies: tws, twa, $lift_header                                 │
│  Status: ✓ Valid expression                                           │
│                                                                        │
│  [Cancel]                              [Test]  [Save Metric]          │
│                                                                        │
└────────────────────────────────────────────────────────────────────────┘
```

### Metric Library

```
┌────────────────────────────────────────────────────────────────────────┐
│  METRIC LIBRARY                                      [+ New Metric]   │
├────────────────────────────────────────────────────────────────────────┤
│                                                                        │
│  BUILT-IN METRICS                                                      │
│  ┌────────────────────────────────────────────────────────────────┐   │
│  │ ○ Performance %      stw / polar target × 100        [View]    │   │
│  │ ○ VMG               Speed toward wind                [View]    │   │
│  │ ○ VMG %             VMG / optimal VMG × 100          [View]    │   │
│  │ ○ TWA Delta         Actual - optimal TWA             [View]    │   │
│  │ ○ Lift/Header       Wind shift from smoothed avg     [View]    │   │
│  │ ○ Current Set       Direction of current             [View]    │   │
│  │ ○ Current Drift     Speed of current                 [View]    │   │
│  │ ○ Target Speed      From polar lookup                [View]    │   │
│  └────────────────────────────────────────────────────────────────┘   │
│                                                                        │
│  CUSTOM METRICS                                                        │
│  ┌────────────────────────────────────────────────────────────────┐   │
│  │ ● Coast Angle       Tactical    [Edit] [Delete] [Enable ✓]    │   │
│  │   "Angle to sail to maintain VMG when pinching"                │   │
│  │                                                                 │   │
│  │ ● Smoothed Perf     Performance [Edit] [Delete] [Enable ✓]    │   │
│  │   "30-second smoothed performance %"                           │   │
│  │                                                                 │   │
│  │ ● Heel Target Delta Trim        [Edit] [Delete] [Enable ✓]    │   │
│  │   "Difference from target heel for current TWS"                │   │
│  └────────────────────────────────────────────────────────────────┘   │
│                                                                        │
│  [Import Metrics...]  [Export Metrics...]                             │
│                                                                        │
└────────────────────────────────────────────────────────────────────────┘
```

## Implementation

### Svelte Store Structure

```typescript
// stores/data.ts
import { writable, derived, readable } from 'svelte/store';

// Raw channel data from WebSocket
export const rawChannels = writable<Record<string, ChannelValue>>({});

// Channel history buffers
export const channelHistory = writable<Record<string, ChannelHistory>>({});

// Metric definitions (built-in + custom)
export const metricDefinitions = writable<MetricDefinition[]>([
  ...builtInMetrics,
  ...loadCustomMetrics(),
]);

// Calculation engine instance
export const calcEngine = readable(new CalculationEngine());

// Derived store for all calculated metrics
export const calculatedMetrics = derived(
  [rawChannels, channelHistory, metricDefinitions, calcEngine],
  ([$raw, $history, $definitions, $engine]) => {
    return $engine.calculateAll($raw, $history, $definitions);
  }
);

// Convenience accessors for specific metrics
export const performance = derived(calculatedMetrics, $m => $m.get('performance_pct'));
export const vmg = derived(calculatedMetrics, $m => $m.get('vmg'));
export const liftHeader = derived(calculatedMetrics, $m => $m.get('lift_header'));
// ... etc
```

### Calculation Engine

```typescript
// lib/calculation/engine.ts

export class CalculationEngine {
  private expressionEvaluator: ExpressionEvaluator;
  private dependencyGraph: Map<string, Set<string>>;
  private sortedMetrics: string[];
  
  constructor() {
    this.expressionEvaluator = new ExpressionEvaluator();
    this.dependencyGraph = new Map();
    this.sortedMetrics = [];
  }
  
  /**
   * Rebuild dependency graph when metric definitions change
   */
  updateDefinitions(definitions: MetricDefinition[]) {
    this.dependencyGraph.clear();
    
    for (const metric of definitions) {
      this.dependencyGraph.set(metric.id, new Set(metric.dependencies));
    }
    
    // Topological sort for correct calculation order
    this.sortedMetrics = this.topologicalSort(definitions);
  }
  
  /**
   * Calculate all metrics
   */
  calculateAll(
    raw: Record<string, ChannelValue>,
    history: Record<string, ChannelHistory>,
    definitions: MetricDefinition[]
  ): Map<string, number | null> {
    
    const results = new Map<string, number | null>();
    
    // Build calculation context
    const ctx = this.buildContext(raw, history, results);
    
    // Calculate in dependency order
    for (const metricId of this.sortedMetrics) {
      const definition = definitions.find(d => d.id === metricId);
      if (!definition) continue;
      
      try {
        const value = this.calculateMetric(definition, ctx);
        results.set(metricId, value);
      } catch (e) {
        console.warn(`Error calculating ${metricId}:`, e);
        results.set(metricId, null);
      }
    }
    
    return results;
  }
  
  /**
   * Calculate a single metric
   */
  private calculateMetric(
    definition: MetricDefinition,
    ctx: CalculationContext
  ): number | null {
    
    if (typeof definition.calculate === 'function') {
      // Built-in function
      return definition.calculate(ctx);
    } else {
      // Expression string
      const compiled = this.expressionEvaluator.compile(definition.calculate);
      return compiled.evaluate(ctx);
    }
  }
  
  /**
   * Build calculation context with all helper methods
   */
  private buildContext(
    raw: Record<string, ChannelValue>,
    history: Record<string, ChannelHistory>,
    results: Map<string, number | null>
  ): CalculationContext {
    
    return {
      get: (channel) => raw[channel]?.value ?? null,
      
      history: (channel, seconds) => {
        const h = history[channel];
        if (!h) return [];
        const cutoff = Date.now() - seconds * 1000;
        return h.values
          .filter(v => v.timestamp >= cutoff)
          .map(v => v.value)
          .filter((v): v is number => v != null);
      },
      
      avg: (channel, seconds) => {
        const values = this.history(channel, seconds);
        if (values.length === 0) return null;
        return values.reduce((a, b) => a + b, 0) / values.length;
      },
      
      ema: (channel, alpha) => {
        const h = history[channel];
        if (!h || h.values.length === 0) return null;
        
        let ema = h.values[0].value;
        for (let i = 1; i < h.values.length; i++) {
          const v = h.values[i].value;
          if (v != null && ema != null) {
            ema = alpha * v + (1 - alpha) * ema;
          }
        }
        return ema;
      },
      
      delta: (channel, seconds) => {
        const values = this.historyWithTime(channel, seconds);
        if (values.length < 2) return null;
        return values[values.length - 1].value - values[0].value;
      },
      
      rate: (channel, seconds) => {
        const values = this.historyWithTime(channel, seconds);
        if (values.length < 2) return null;
        const dt = (values[values.length - 1].time - values[0].time) / 1000;
        if (dt === 0) return null;
        return (values[values.length - 1].value - values[0].value) / dt;
      },
      
      polarTarget: (tws, twa) => {
        // Delegate to polar store
        return polarStore.lookup(tws, twa);
      },
      
      angleDiff: (a, b) => {
        let diff = a - b;
        while (diff > 180) diff -= 360;
        while (diff < -180) diff += 360;
        return diff;
      },
      
      normalizeAngle: (a) => {
        let result = a % 360;
        if (result < 0) result += 360;
        return result;
      },
      
      metric: (id) => results.get(id) ?? null,
      
      // ... other methods
    };
  }
  
  /**
   * Topological sort of metrics by dependency
   */
  private topologicalSort(definitions: MetricDefinition[]): string[] {
    const visited = new Set<string>();
    const result: string[] = [];
    
    const visit = (id: string) => {
      if (visited.has(id)) return;
      visited.add(id);
      
      const deps = this.dependencyGraph.get(id);
      if (deps) {
        for (const dep of deps) {
          if (definitions.some(d => d.id === dep)) {
            visit(dep);
          }
        }
      }
      
      result.push(id);
    };
    
    for (const def of definitions) {
      visit(def.id);
    }
    
    return result;
  }
}
```

### Using Metrics in Components

```svelte
<!-- components/PerformanceGauge.svelte -->
<script lang="ts">
  import { calculatedMetrics } from '$lib/stores/data';
  import { metricDefinitions } from '$lib/stores/data';
  
  export let metricId = 'performance_pct';
  
  $: metric = $metricDefinitions.find(m => m.id === metricId);
  $: value = $calculatedMetrics.get(metricId);
  $: displayValue = value != null 
    ? value.toFixed(metric?.precision ?? 1) 
    : '--';
</script>

<div class="gauge">
  <div class="value">{displayValue}</div>
  <div class="unit">{metric?.unit ?? ''}</div>
  <div class="label">{metric?.name ?? metricId}</div>
</div>
```

## Persistence

### Saving Custom Metrics

```typescript
// lib/storage/metrics.ts

const STORAGE_KEY = 'sail-analytics-custom-metrics';

export function saveCustomMetrics(metrics: MetricDefinition[]) {
  const toSave = metrics
    .filter(m => !m.builtIn)
    .map(m => ({
      id: m.id,
      name: m.name,
      description: m.description,
      category: m.category,
      calculate: m.calculate,  // Expression string only
      unit: m.unit,
      precision: m.precision,
      defaultRange: m.defaultRange,
      isAngular: m.isAngular,
    }));
  
  localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
}

export function loadCustomMetrics(): MetricDefinition[] {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (!stored) return [];
  
  try {
    const parsed = JSON.parse(stored);
    return parsed.map((m: any) => ({
      ...m,
      dependencies: extractDependencies(m.calculate),
      builtIn: false,
      editable: true,
    }));
  } catch {
    return [];
  }
}

export function exportMetrics(metrics: MetricDefinition[]): string {
  return JSON.stringify(metrics.filter(m => !m.builtIn), null, 2);
}

export function importMetrics(json: string): MetricDefinition[] {
  const parsed = JSON.parse(json);
  return parsed.map((m: any) => ({
    ...m,
    id: m.id || `custom_${Date.now()}`,
    dependencies: extractDependencies(m.calculate),
    builtIn: false,
    editable: true,
  }));
}
```

## Example Custom Metrics

### 1. Coast Angle
When you're lifted, you can sail higher than optimal TWA while maintaining VMG.

```typescript
{
  id: 'coast_angle',
  name: 'Coast Angle',
  description: 'Optimal TWA adjusted for current wind shift',
  category: 'tactical',
  calculate: `
    if(abs(twa) < 90,
      optimal_twa(tws, true) + $lift_header,
      optimal_twa(tws, false) - $lift_header
    )
  `,
  unit: '°',
  precision: 1,
}
```

### 2. Heel Target Delta
Compare actual heel to target for current conditions.

```typescript
{
  id: 'heel_delta',
  name: 'Heel Delta',
  description: 'Actual heel minus target heel',
  category: 'trim',
  calculate: `heel - polar_heel(tws, abs(twa))`,  // Would need polar heel data
  unit: '°',
  precision: 1,
}
```

### 3. VMG to Mark
VMG toward a specific bearing (mark bearing would be a config value).

```typescript
{
  id: 'vmg_to_mark',
  name: 'VMG to Mark',
  description: 'Speed made good toward the mark',
  category: 'tactical',
  calculate: `sog * cos(angle_diff(cog, $mark_bearing))`,
  unit: 'kt',
  precision: 2,
}
```

### 4. Tack Efficiency Index
Composite metric of how well you're sailing upwind.

```typescript
{
  id: 'tack_efficiency',
  name: 'Tack Efficiency',
  description: 'Composite upwind performance score',
  category: 'performance',
  calculate: `
    if(abs(twa) < 90,
      ($vmg_pct * 0.6) + 
      ((100 - abs($twa_delta) * 5) * 0.3) + 
      ((100 - abs($heel_delta) * 3) * 0.1),
      null
    )
  `,
  unit: '',
  precision: 1,
}
```

### 5. 30-Second Performance Trend
Is performance improving or declining?

```typescript
{
  id: 'perf_trend',
  name: 'Performance Trend',
  description: 'Change in performance over last 30 seconds',
  category: 'performance',
  calculate: `delta($performance_pct, 30)`,
  unit: '%',
  precision: 1,
  defaultRange: { min: -10, max: 10 },
}
```
