# Frontend Architecture (React + TypeScript)

## Technology Stack

| Technology | Purpose |
|------------|---------|
| React 18 | UI framework |
| TypeScript | Type safety |
| Vite | Build tool, dev server |
| React Query | Server state, caching |
| Zustand | Client state management |
| Recharts | Charts and graphs |
| D3.js | Polar heatmaps, custom viz |
| Tailwind CSS | Styling |
| react-grid-layout | Dashboard layout |
| Lucide React | Icons |

## Project Structure

```
frontend/
├── src/
│   ├── main.tsx                 # App entry point
│   ├── App.tsx                  # Root component, routing
│   │
│   ├── api/
│   │   ├── client.ts            # Fetch wrapper, base URL
│   │   ├── websocket.ts         # WebSocket connection manager
│   │   └── queries.ts           # React Query hooks
│   │
│   ├── stores/
│   │   ├── dataStore.ts         # Real-time instrument data
│   │   ├── configStore.ts       # Dashboard configuration
│   │   ├── raceStore.ts         # Recording state
│   │   └── polarStore.ts        # Active polar data
│   │
│   ├── calculations/
│   │   ├── trueWind.ts          # AWA/AWS → TWA/TWS
│   │   ├── current.ts           # Set/drift calculation
│   │   ├── performance.ts       # Polar interpolation
│   │   ├── tactics.ts           # Laylines, VMG
│   │   ├── smoothing.ts         # Data smoothing filters
│   │   └── expressions.ts       # Custom metric parser
│   │
│   ├── components/
│   │   ├── widgets/             # Dashboard widgets
│   │   ├── dashboard/           # Dashboard system
│   │   ├── polar/               # Polar visualizations
│   │   ├── tactical/            # Racing displays
│   │   ├── analysis/            # Post-race analysis
│   │   └── common/              # Shared components
│   │
│   ├── pages/
│   │   ├── DashboardPage.tsx
│   │   ├── AnalysisPage.tsx
│   │   ├── RacesPage.tsx
│   │   ├── SettingsPage.tsx
│   │   └── BoatSetupPage.tsx
│   │
│   ├── hooks/
│   │   ├── useWebSocket.ts      # WebSocket connection
│   │   ├── useDataStream.ts     # Live data subscription
│   │   ├── useCalculations.ts   # Derived values
│   │   └── usePolar.ts          # Polar interpolation
│   │
│   ├── styles/
│   │   ├── globals.css          # Global styles
│   │   └── marine-theme.css     # B&G/Tactiqs colors
│   │
│   ├── types/
│   │   ├── nmea.ts              # Data point types
│   │   ├── polar.ts             # Polar data types
│   │   ├── dashboard.ts         # Widget/layout types
│   │   └── api.ts               # API response types
│   │
│   └── utils/
│       ├── format.ts            # Number formatting
│       ├── angles.ts            # Angle normalization
│       └── colors.ts            # Performance colors
│
├── public/
│   └── favicon.svg
│
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── tailwind.config.js
└── postcss.config.js
```

## State Management

### Zustand Stores

#### Data Store (Real-time)

```typescript
// src/stores/dataStore.ts
import { create } from 'zustand';

interface DataPoint {
  timestamp: number;
  
  // Position
  lat?: number;
  lon?: number;
  
  // Speed
  sog?: number;
  stw?: number;
  
  // Course/Heading
  cog?: number;
  hdg?: number;
  
  // Wind (apparent)
  awa?: number;
  aws?: number;
  
  // Wind (true - calculated)
  twa?: number;
  tws?: number;
  twd?: number;
  
  // Performance
  vmg?: number;
  targetSpeed?: number;
  performancePct?: number;
  
  // Derived
  currentSet?: number;
  currentDrift?: number;
  
  // Other
  depth?: number;
  heel?: number;
}

interface DataStore {
  // Current values
  current: DataPoint;
  
  // Recent history (for smoothing, charts)
  history: DataPoint[];
  historyMaxSize: number;
  
  // Connection status
  connected: boolean;
  lastUpdate: number;
  
  // Actions
  updateData: (data: Partial<DataPoint>) => void;
  setConnected: (connected: boolean) => void;
  clearHistory: () => void;
}

export const useDataStore = create<DataStore>((set, get) => ({
  current: { timestamp: Date.now() },
  history: [],
  historyMaxSize: 300, // 30 seconds at 10Hz
  connected: false,
  lastUpdate: 0,
  
  updateData: (data) => {
    const newPoint = { ...get().current, ...data, timestamp: Date.now() };
    const history = [...get().history, newPoint];
    if (history.length > get().historyMaxSize) {
      history.shift();
    }
    set({ current: newPoint, history, lastUpdate: Date.now() });
  },
  
  setConnected: (connected) => set({ connected }),
  clearHistory: () => set({ history: [] }),
}));
```

#### Config Store (Dashboard)

```typescript
// src/stores/configStore.ts
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface WidgetConfig {
  id: string;
  type: 'numeric' | 'dial' | 'chart' | 'compass' | 'windrose' | 'performance';
  metric: string;
  label?: string;
  unit?: string;
  decimals?: number;
  min?: number;
  max?: number;
  smoothing?: number;
  // Layout position (react-grid-layout)
  x: number;
  y: number;
  w: number;
  h: number;
}

interface DashboardConfig {
  id: string;
  name: string;
  widgets: WidgetConfig[];
}

interface ConfigStore {
  dashboards: DashboardConfig[];
  activeDashboardId: string;
  editMode: boolean;
  
  // Actions
  setActiveDashboard: (id: string) => void;
  updateWidget: (dashboardId: string, widget: WidgetConfig) => void;
  addWidget: (dashboardId: string, widget: WidgetConfig) => void;
  removeWidget: (dashboardId: string, widgetId: string) => void;
  setEditMode: (edit: boolean) => void;
  saveDashboard: (dashboard: DashboardConfig) => void;
}

export const useConfigStore = create<ConfigStore>()(
  persist(
    (set, get) => ({
      dashboards: [defaultDashboard],
      activeDashboardId: 'default',
      editMode: false,
      
      setActiveDashboard: (id) => set({ activeDashboardId: id }),
      
      updateWidget: (dashboardId, widget) => {
        const dashboards = get().dashboards.map(d => {
          if (d.id !== dashboardId) return d;
          return {
            ...d,
            widgets: d.widgets.map(w => w.id === widget.id ? widget : w)
          };
        });
        set({ dashboards });
      },
      
      // ... other actions
    }),
    { name: 'sailing-dashboard-config' }
  )
);
```

## WebSocket Connection

```typescript
// src/api/websocket.ts
type MessageHandler = (data: any) => void;

class WebSocketManager {
  private ws: WebSocket | null = null;
  private url: string;
  private handlers: Set<MessageHandler> = new Set();
  private reconnectTimer: number | null = null;
  private reconnectDelay = 1000;
  
  constructor(url: string) {
    this.url = url;
  }
  
  connect() {
    if (this.ws?.readyState === WebSocket.OPEN) return;
    
    this.ws = new WebSocket(this.url);
    
    this.ws.onopen = () => {
      console.log('WebSocket connected');
      this.reconnectDelay = 1000; // Reset delay on success
      this.subscribe(['instruments', 'performance']);
    };
    
    this.ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      this.handlers.forEach(handler => handler(data));
    };
    
    this.ws.onclose = () => {
      console.log('WebSocket disconnected, reconnecting...');
      this.scheduleReconnect();
    };
    
    this.ws.onerror = (error) => {
      console.error('WebSocket error:', error);
    };
  }
  
  private scheduleReconnect() {
    if (this.reconnectTimer) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
      this.reconnectDelay = Math.min(this.reconnectDelay * 2, 30000);
    }, this.reconnectDelay);
  }
  
  subscribe(channels: string[]) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'subscribe', channels }));
    }
  }
  
  addHandler(handler: MessageHandler) {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }
  
  disconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
  }
}

export const wsManager = new WebSocketManager(
  import.meta.env.VITE_WS_URL || 'ws://localhost:8000/api/ws/live'
);
```

## Custom Hooks

### useWebSocket

```typescript
// src/hooks/useWebSocket.ts
import { useEffect } from 'react';
import { wsManager } from '../api/websocket';
import { useDataStore } from '../stores/dataStore';

export function useWebSocket() {
  const updateData = useDataStore(state => state.updateData);
  const setConnected = useDataStore(state => state.setConnected);
  
  useEffect(() => {
    const removeHandler = wsManager.addHandler((message) => {
      if (message.type === 'data') {
        updateData(message);
      } else if (message.type === 'status') {
        setConnected(message.nmea === 'connected');
      }
    });
    
    wsManager.connect();
    
    return () => {
      removeHandler();
    };
  }, [updateData, setConnected]);
}
```

### useCalculations

```typescript
// src/hooks/useCalculations.ts
import { useMemo } from 'react';
import { useDataStore } from '../stores/dataStore';
import { usePolarStore } from '../stores/polarStore';
import { calculateTrueWind } from '../calculations/trueWind';
import { interpolatePolar } from '../calculations/performance';

export function useCalculations() {
  const current = useDataStore(state => state.current);
  const polar = usePolarStore(state => state.activePolar);
  
  return useMemo(() => {
    const result = { ...current };
    
    // Calculate true wind if not provided
    if (result.tws === undefined && result.aws && result.awa && result.stw) {
      const tw = calculateTrueWind(result.aws, result.awa, result.stw);
      result.tws = tw.tws;
      result.twa = tw.twa;
    }
    
    // Calculate performance if polar available
    if (polar && result.tws && result.twa) {
      const target = interpolatePolar(polar, result.tws, Math.abs(result.twa));
      result.targetSpeed = target;
      if (target > 0 && result.stw) {
        result.performancePct = (result.stw / target) * 100;
      }
    }
    
    return result;
  }, [current, polar]);
}
```

## Component Examples

### NumericGauge

```tsx
// src/components/widgets/NumericGauge.tsx
import { useDataStore } from '../../stores/dataStore';
import { formatValue } from '../../utils/format';

interface NumericGaugeProps {
  metric: string;
  label: string;
  unit?: string;
  decimals?: number;
  colorScale?: 'performance' | 'wind' | 'none';
}

export function NumericGauge({ 
  metric, 
  label, 
  unit = '', 
  decimals = 1,
  colorScale = 'none'
}: NumericGaugeProps) {
  const value = useDataStore(state => state.current[metric as keyof typeof state.current]);
  
  const formattedValue = value !== undefined 
    ? formatValue(value as number, decimals)
    : '---';
  
  const colorClass = getColorClass(value as number, colorScale);
  
  return (
    <div className="bg-gray-900 rounded-lg p-4 flex flex-col items-center justify-center h-full">
      <span className="text-gray-400 text-sm uppercase tracking-wider">
        {label}
      </span>
      <span className={`text-4xl font-mono font-bold ${colorClass}`}>
        {formattedValue}
      </span>
      {unit && (
        <span className="text-gray-500 text-sm">{unit}</span>
      )}
    </div>
  );
}

function getColorClass(value: number | undefined, scale: string): string {
  if (value === undefined || scale === 'none') return 'text-yellow-400';
  
  if (scale === 'performance') {
    if (value >= 100) return 'text-green-400';
    if (value >= 95) return 'text-yellow-400';
    if (value >= 90) return 'text-orange-400';
    return 'text-red-400';
  }
  
  return 'text-yellow-400';
}
```

### PolarHeatmap (Tactiqs-style)

```tsx
// src/components/polar/PolarHeatmap.tsx
import { useRef, useEffect } from 'react';
import * as d3 from 'd3';

interface HeatmapBucket {
  twaMin: number;
  twaMax: number;
  twsMin: number;
  twsMax: number;
  value: number; // time or performance
}

interface PolarHeatmapProps {
  buckets: HeatmapBucket[];
  polarCurve?: { twa: number; speed: number }[];
  colorBy: 'time' | 'performance';
  currentPosition?: { twa: number; tws: number };
  width?: number;
  height?: number;
}

export function PolarHeatmap({
  buckets,
  polarCurve,
  colorBy,
  currentPosition,
  width = 400,
  height = 400,
}: PolarHeatmapProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  
  useEffect(() => {
    if (!svgRef.current) return;
    
    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();
    
    const centerX = width / 2;
    const centerY = height / 2;
    const maxRadius = Math.min(width, height) / 2 - 20;
    
    // Color scale
    const maxValue = d3.max(buckets, d => d.value) || 1;
    const colorScale = colorBy === 'time'
      ? d3.scaleSequential(d3.interpolateYlOrRd).domain([0, maxValue])
      : d3.scaleSequential(d3.interpolateRdYlGn).domain([80, 110]);
    
    // Draw grid
    const gridGroup = svg.append('g').attr('class', 'grid');
    
    // Concentric circles for speed
    [2, 4, 6, 8].forEach(speed => {
      gridGroup.append('circle')
        .attr('cx', centerX)
        .attr('cy', centerY)
        .attr('r', (speed / 8) * maxRadius)
        .attr('fill', 'none')
        .attr('stroke', '#21262d')
        .attr('stroke-width', 1);
    });
    
    // Radial lines for TWA
    [0, 30, 60, 90, 120, 150, 180].forEach(angle => {
      const rad = (angle - 90) * Math.PI / 180;
      gridGroup.append('line')
        .attr('x1', centerX)
        .attr('y1', centerY)
        .attr('x2', centerX + maxRadius * Math.cos(rad))
        .attr('y2', centerY + maxRadius * Math.sin(rad))
        .attr('stroke', '#21262d')
        .attr('stroke-width', 1);
    });
    
    // Draw heatmap cells
    const arc = d3.arc();
    
    buckets.forEach(bucket => {
      const innerRadius = (bucket.twsMin / 20) * maxRadius;
      const outerRadius = (bucket.twsMax / 20) * maxRadius;
      const startAngle = (bucket.twaMin - 90) * Math.PI / 180;
      const endAngle = (bucket.twaMax - 90) * Math.PI / 180;
      
      svg.append('path')
        .attr('d', arc({
          innerRadius,
          outerRadius,
          startAngle,
          endAngle,
        }))
        .attr('transform', `translate(${centerX}, ${centerY})`)
        .attr('fill', colorScale(bucket.value))
        .attr('opacity', 0.8)
        .attr('stroke', 'none');
    });
    
    // Draw polar curve
    if (polarCurve) {
      const line = d3.lineRadial<{ twa: number; speed: number }>()
        .angle(d => (d.twa - 90) * Math.PI / 180)
        .radius(d => (d.speed / 8) * maxRadius)
        .curve(d3.curveCardinal);
      
      svg.append('path')
        .datum(polarCurve)
        .attr('d', line)
        .attr('transform', `translate(${centerX}, ${centerY})`)
        .attr('fill', 'none')
        .attr('stroke', '#58a6ff')
        .attr('stroke-width', 2);
    }
    
    // Draw current position
    if (currentPosition) {
      const rad = (currentPosition.twa - 90) * Math.PI / 180;
      const r = (currentPosition.tws / 20) * maxRadius;
      
      svg.append('circle')
        .attr('cx', centerX + r * Math.cos(rad))
        .attr('cy', centerY + r * Math.sin(rad))
        .attr('r', 6)
        .attr('fill', '#e6ff00')
        .attr('filter', 'drop-shadow(0 0 4px #e6ff00)');
    }
    
  }, [buckets, polarCurve, colorBy, currentPosition, width, height]);
  
  return (
    <svg 
      ref={svgRef} 
      width={width} 
      height={height}
      className="bg-[#0d1117] rounded-lg"
    />
  );
}
```

### Dashboard Grid

```tsx
// src/components/dashboard/DashboardGrid.tsx
import GridLayout from 'react-grid-layout';
import { useConfigStore } from '../../stores/configStore';
import { WidgetContainer } from './WidgetContainer';
import 'react-grid-layout/css/styles.css';

export function DashboardGrid() {
  const { dashboards, activeDashboardId, editMode, updateWidget } = useConfigStore();
  
  const dashboard = dashboards.find(d => d.id === activeDashboardId);
  if (!dashboard) return null;
  
  const layout = dashboard.widgets.map(w => ({
    i: w.id,
    x: w.x,
    y: w.y,
    w: w.w,
    h: w.h,
  }));
  
  const handleLayoutChange = (newLayout: GridLayout.Layout[]) => {
    newLayout.forEach(item => {
      const widget = dashboard.widgets.find(w => w.id === item.i);
      if (widget && (widget.x !== item.x || widget.y !== item.y || 
          widget.w !== item.w || widget.h !== item.h)) {
        updateWidget(dashboard.id, {
          ...widget,
          x: item.x,
          y: item.y,
          w: item.w,
          h: item.h,
        });
      }
    });
  };
  
  return (
    <GridLayout
      className="layout"
      layout={layout}
      cols={12}
      rowHeight={80}
      width={1200}
      isDraggable={editMode}
      isResizable={editMode}
      onLayoutChange={handleLayoutChange}
    >
      {dashboard.widgets.map(widget => (
        <div key={widget.id}>
          <WidgetContainer config={widget} />
        </div>
      ))}
    </GridLayout>
  );
}
```

## Styling (Tailwind + Custom Theme)

```css
/* src/styles/marine-theme.css */

:root {
  /* B&G style colors */
  --bg-primary: #0a0a0a;
  --bg-secondary: #1a1a1a;
  --bg-widget: #0d0d0d;
  
  /* Display colors */
  --display-yellow: #e6ff00;
  --display-green: #00ff88;
  --display-red: #ff3333;
  --display-cyan: #00ffff;
  
  /* Tactiqs style */
  --tactiqs-bg: #0d1117;
  --tactiqs-panel: #161b22;
  --tactiqs-grid: #21262d;
  --tactiqs-accent: #58a6ff;
}

/* Number display - B&G style */
.gauge-value {
  font-family: 'JetBrains Mono', 'Consolas', monospace;
  font-weight: 700;
  color: var(--display-yellow);
  text-shadow: 0 0 10px rgba(230, 255, 0, 0.5);
}

/* Widget container */
.widget {
  background: var(--bg-widget);
  border: 1px solid #333;
  border-radius: 8px;
}

/* Glow effect for current position */
.current-position {
  filter: drop-shadow(0 0 8px var(--display-yellow));
  animation: pulse 1.5s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.7; }
}
```

## React Query Setup

```typescript
// src/api/queries.ts
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from './client';

// Boats
export function useBoats() {
  return useQuery({
    queryKey: ['boats'],
    queryFn: () => apiClient.get('/api/boats'),
  });
}

// Races
export function useRaces() {
  return useQuery({
    queryKey: ['races'],
    queryFn: () => apiClient.get('/api/races'),
  });
}

export function useRace(raceId: string) {
  return useQuery({
    queryKey: ['races', raceId],
    queryFn: () => apiClient.get(`/api/races/${raceId}`),
    enabled: !!raceId,
  });
}

export function useRaceData(raceId: string, options?: { start?: number; end?: number }) {
  return useQuery({
    queryKey: ['races', raceId, 'data', options],
    queryFn: () => apiClient.get(`/api/races/${raceId}/data`, { params: options }),
    enabled: !!raceId,
  });
}

export function usePolarDistribution(raceId: string) {
  return useQuery({
    queryKey: ['races', raceId, 'polar-distribution'],
    queryFn: () => apiClient.get(`/api/races/${raceId}/polar-distribution`),
    enabled: !!raceId,
  });
}

// Mutations
export function useStartRecording() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (raceId: string) => apiClient.post(`/api/races/${raceId}/start`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['races'] });
    },
  });
}

export function useStopRecording() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (raceId: string) => apiClient.post(`/api/races/${raceId}/stop`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['races'] });
    },
  });
}
```

## Page Structure

```tsx
// src/App.tsx
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DashboardPage } from './pages/DashboardPage';
import { AnalysisPage } from './pages/AnalysisPage';
import { RacesPage } from './pages/RacesPage';
import { SettingsPage } from './pages/SettingsPage';
import { Layout } from './components/common/Layout';

const queryClient = new QueryClient();

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/analysis/:raceId?" element={<AnalysisPage />} />
            <Route path="/races" element={<RacesPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
```
