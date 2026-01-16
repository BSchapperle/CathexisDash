/** Widget type definitions for the configurable dashboard. */

export type MetricType =
  | 'stw' | 'sog' | 'vmg' | 'vmg_pct'
  | 'tws' | 'twa' | 'twd' | 'aws' | 'awa'
  | 'hdg' | 'cog'
  | 'depth'
  | 'target_speed' | 'optimal_twa'
  | 'performance_pct'
  | 'current_drift' | 'current_set'
  | 'twa_delta'
  | 'latitude' | 'longitude';

export type WidgetType =
  | 'numeric-gauge'
  | 'performance-gauge'
  | 'analog-dial'
  | 'strip-chart'
  | 'compass'
  | 'wind-rose'
  | 'polar-position'
  | 'live-polar';

export type WidgetTheme = 'default' | 'nighthawk';

export interface WidgetConfig {
  id: string;
  type: WidgetType;
  title: string;
  metric: MetricType;
  // Type-specific config
  config?: {
    // Per-widget theme
    theme?: WidgetTheme;
    // Smoothing: number of samples for moving average (0 = disabled)
    smoothingSamples?: number;
    // Strip chart specific
    timeWindow?: number;
    smoothingWindow?: number; // Moving average window for chart line
    // Compass specific
    showCog?: boolean;
    showTwd?: boolean;
    // Analog dial specific
    showTarget?: boolean;
    // Live polar specific
    colorBy?: 'time' | 'performance' | 'count';
    // Generic config
    [key: string]: unknown;
  };
}

export interface WidgetLayout {
  i: string;  // Widget ID
  x: number;
  y: number;
  w: number;
  h: number;
  minW?: number;
  minH?: number;
  maxW?: number;
  maxH?: number;
}

export interface DashboardConfig {
  id: string;
  name: string;
  widgets: WidgetConfig[];
  layouts: WidgetLayout[];
  cols: number;
  rowHeight: number;
}

// Metric metadata for display
export interface MetricMeta {
  label: string;
  unit: string;
  precision: number;
  min?: number;
  max?: number;
}

export const METRIC_METADATA: Record<MetricType, MetricMeta> = {
  stw: { label: 'Speed Through Water', unit: 'kt', precision: 1, min: 0, max: 15 },
  sog: { label: 'Speed Over Ground', unit: 'kt', precision: 1, min: 0, max: 15 },
  vmg: { label: 'VMG', unit: 'kt', precision: 1, min: -10, max: 10 },
  vmg_pct: { label: 'VMG %', unit: '%', precision: 0, min: 0, max: 150 },
  tws: { label: 'True Wind Speed', unit: 'kt', precision: 1, min: 0, max: 40 },
  twa: { label: 'True Wind Angle', unit: '°', precision: 0, min: -180, max: 180 },
  twd: { label: 'True Wind Direction', unit: '°', precision: 0, min: 0, max: 360 },
  aws: { label: 'Apparent Wind Speed', unit: 'kt', precision: 1, min: 0, max: 50 },
  awa: { label: 'Apparent Wind Angle', unit: '°', precision: 0, min: -180, max: 180 },
  hdg: { label: 'Heading', unit: '°', precision: 0, min: 0, max: 360 },
  cog: { label: 'Course Over Ground', unit: '°', precision: 0, min: 0, max: 360 },
  depth: { label: 'Depth', unit: 'm', precision: 1, min: 0, max: 100 },
  target_speed: { label: 'Target Speed', unit: 'kt', precision: 1, min: 0, max: 15 },
  optimal_twa: { label: 'Optimal TWA', unit: '°', precision: 0, min: 0, max: 180 },
  performance_pct: { label: 'Performance', unit: '%', precision: 0, min: 0, max: 150 },
  current_drift: { label: 'Current Drift', unit: 'kt', precision: 1, min: 0, max: 5 },
  current_set: { label: 'Current Set', unit: '°', precision: 0, min: 0, max: 360 },
  twa_delta: { label: 'TWA Delta', unit: '°', precision: 1, min: -45, max: 45 },
  latitude: { label: 'Latitude', unit: '°', precision: 5, min: -90, max: 90 },
  longitude: { label: 'Longitude', unit: '°', precision: 5, min: -180, max: 180 },
};

// Default dashboard configuration
export const DEFAULT_DASHBOARD: DashboardConfig = {
  id: 'default',
  name: 'Racing Dashboard',
  cols: 12,
  rowHeight: 80,
  widgets: [
    { id: 'w1', type: 'performance-gauge', title: 'Boat Speed %', metric: 'performance_pct' },
    { id: 'w2', type: 'performance-gauge', title: 'VMG %', metric: 'vmg_pct' },
    { id: 'w3', type: 'numeric-gauge', title: 'Target Speed', metric: 'target_speed' },
    { id: 'w4', type: 'numeric-gauge', title: 'VMG', metric: 'vmg' },
    { id: 'w5', type: 'numeric-gauge', title: 'STW', metric: 'stw' },
    { id: 'w6', type: 'numeric-gauge', title: 'SOG', metric: 'sog' },
    { id: 'w7', type: 'numeric-gauge', title: 'Heading', metric: 'hdg' },
    { id: 'w8', type: 'numeric-gauge', title: 'COG', metric: 'cog' },
    { id: 'w9', type: 'numeric-gauge', title: 'TWS', metric: 'tws' },
    { id: 'w10', type: 'numeric-gauge', title: 'TWA', metric: 'twa' },
    { id: 'w11', type: 'numeric-gauge', title: 'TWD', metric: 'twd' },
    { id: 'w12', type: 'numeric-gauge', title: 'TWA Delta', metric: 'twa_delta' },
    { id: 'w13', type: 'compass', title: 'Compass', metric: 'hdg', config: { showTwd: true, showCog: true } },
    { id: 'w14', type: 'strip-chart', title: 'TWD Trend', metric: 'twd', config: { timeWindow: 300, smoothingWindow: 10 } },
    { id: 'w15', type: 'numeric-gauge', title: 'AWA', metric: 'awa' },
    { id: 'w16', type: 'numeric-gauge', title: 'Depth', metric: 'depth' },
    { id: 'w17', type: 'live-polar', title: 'Live Polar', metric: 'performance_pct', config: { colorBy: 'performance' } },
  ],
  layouts: [
    // Row 1: Performance
    { i: 'w1', x: 0, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'w2', x: 3, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'w3', x: 6, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'w4', x: 9, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
    // Row 2: Speed
    { i: 'w5', x: 0, y: 2, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'w6', x: 3, y: 2, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'w7', x: 6, y: 2, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'w8', x: 9, y: 2, w: 3, h: 2, minW: 2, minH: 2 },
    // Row 3: Wind + Compass + Live Polar
    { i: 'w9', x: 0, y: 4, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'w10', x: 3, y: 4, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'w11', x: 6, y: 4, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'w13', x: 9, y: 4, w: 3, h: 3, minW: 3, minH: 3 },
    // Row 4: More data + Chart + Live Polar
    { i: 'w12', x: 0, y: 6, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'w14', x: 3, y: 6, w: 6, h: 2, minW: 4, minH: 2 },
    { i: 'w15', x: 0, y: 8, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'w16', x: 3, y: 8, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'w17', x: 6, y: 8, w: 6, h: 4, minW: 4, minH: 3 },
  ],
};
