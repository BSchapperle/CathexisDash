# Sailing Analytics Platform - Architecture

## Overview

A real-time sailing performance analytics platform for tactical racing. Connects to NMEA 0183 instruments, calculates performance metrics, and provides live dashboards plus post-race analysis.

## Technology Stack

```
┌─────────────────────────────────────────────────────────────────┐
│                        FRONTEND                                  │
│                                                                  │
│   React 18 + TypeScript + Vite                                  │
│   ├── Recharts / D3.js (polar heatmaps, charts)                │
│   ├── React Query (data fetching/caching)                       │
│   ├── Zustand (state management)                                │
│   ├── Tailwind CSS (styling)                                    │
│   └── WebSocket client (real-time updates)                      │
│                                                                  │
├─────────────────────────────────────────────────────────────────┤
│                     REST API + WebSocket                         │
├─────────────────────────────────────────────────────────────────┤
│                        BACKEND                                   │
│                                                                  │
│   Python 3.11+ / FastAPI                                        │
│   ├── pynmea2 (NMEA parsing)                                    │
│   ├── asyncio + websockets (real-time streaming)                │
│   ├── SQLite + aiosqlite (async database)                       │
│   ├── Pandas / NumPy (calculations, analysis)                   │
│   └── Pydantic (data validation)                                │
│                                                                  │
├─────────────────────────────────────────────────────────────────┤
│                     DATA SOURCES                                 │
│                                                                  │
│   NMEA 0183 TCP/IP ◄──── B&G / Vesper / Signal K               │
│   File Import ◄───────── qtVLM logs, GPX, Expedition .pol      │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

## System Components

### Backend (Python/FastAPI)

```
backend/
├── app/
│   ├── main.py              # FastAPI app, startup/shutdown
│   ├── config.py            # Settings management
│   ├── models.py            # Pydantic models
│   │
│   ├── nmea/
│   │   ├── connection.py    # TCP client, reconnection logic
│   │   ├── parser.py        # pynmea2 wrapper + calibration
│   │   └── stream.py        # Async data pipeline
│   │
│   ├── calculations/
│   │   ├── true_wind.py     # AWA/AWS → TWA/TWS
│   │   ├── current.py       # SOG/COG vs STW/HDG
│   │   ├── performance.py   # Polar lookup, VMG, targets
│   │   ├── tactics.py       # Laylines, lift/header
│   │   └── maneuvers.py     # Tack/gybe detection
│   │
│   ├── polar/
│   │   ├── loader.py        # Import .pol, .csv, JSON
│   │   ├── interpolation.py # Bilinear interpolation
│   │   └── optimizer.py     # Optimal VMG angles
│   │
│   ├── storage/
│   │   ├── database.py      # SQLite connection, migrations
│   │   ├── recording.py     # Race data capture
│   │   └── queries.py       # Common queries
│   │
│   ├── analysis/
│   │   ├── polar_distribution.py  # Tactiqs-style heatmaps
│   │   ├── gap_analysis.py        # Route vs actual
│   │   └── replay.py              # Race playback
│   │
│   ├── api/
│   │   ├── routes/
│   │   │   ├── boats.py
│   │   │   ├── polars.py
│   │   │   ├── races.py
│   │   │   ├── snapshots.py
│   │   │   └── data.py
│   │   └── websocket.py     # Real-time data broadcast
│   │
│   └── services/
│       ├── state.py         # Application state manager
│       └── broadcast.py     # WebSocket pub/sub
│
├── migrations/              # SQL migration files
├── tests/
├── requirements.txt
└── pyproject.toml
```

### Frontend (React/TypeScript)

```
frontend/
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   │
│   ├── api/
│   │   ├── client.ts        # Axios/fetch wrapper
│   │   ├── websocket.ts     # WebSocket connection
│   │   └── queries.ts       # React Query hooks
│   │
│   ├── stores/
│   │   ├── dataStore.ts     # Real-time instrument data
│   │   ├── configStore.ts   # Dashboard configuration
│   │   └── raceStore.ts     # Recording state
│   │
│   ├── calculations/
│   │   ├── trueWind.ts      # Client-side true wind
│   │   ├── performance.ts   # Polar interpolation
│   │   ├── tactics.ts       # Laylines, VMG
│   │   └── expressions.ts   # Custom metric parser
│   │
│   ├── components/
│   │   ├── widgets/
│   │   │   ├── NumericGauge.tsx
│   │   │   ├── AnalogDial.tsx
│   │   │   ├── StripChart.tsx
│   │   │   ├── WindRose.tsx
│   │   │   ├── Compass.tsx
│   │   │   └── PerformanceArc.tsx
│   │   │
│   │   ├── dashboard/
│   │   │   ├── Dashboard.tsx
│   │   │   ├── DashboardGrid.tsx
│   │   │   ├── WidgetContainer.tsx
│   │   │   └── MetricEditor.tsx
│   │   │
│   │   ├── polar/
│   │   │   ├── PolarChart.tsx
│   │   │   ├── PolarHeatmap.tsx      # Tactiqs-style
│   │   │   ├── TWAHistogram.tsx
│   │   │   └── TWSHistogram.tsx
│   │   │
│   │   ├── tactical/
│   │   │   ├── WindwardLeeward.tsx
│   │   │   ├── LaylineDisplay.tsx
│   │   │   └── StartSequence.tsx
│   │   │
│   │   ├── analysis/
│   │   │   ├── RaceReplay.tsx
│   │   │   ├── TrackMap.tsx
│   │   │   ├── GapAnalysis.tsx
│   │   │   └── LegSummary.tsx
│   │   │
│   │   └── common/
│   │       ├── Header.tsx
│   │       ├── Sidebar.tsx
│   │       └── ConnectionStatus.tsx
│   │
│   ├── pages/
│   │   ├── DashboardPage.tsx
│   │   ├── AnalysisPage.tsx
│   │   ├── RacesPage.tsx
│   │   ├── SettingsPage.tsx
│   │   └── BoatSetupPage.tsx
│   │
│   ├── hooks/
│   │   ├── useWebSocket.ts
│   │   ├── useCalculations.ts
│   │   └── usePolar.ts
│   │
│   ├── styles/
│   │   ├── globals.css
│   │   └── marine-theme.css  # B&G/Tactiqs styling
│   │
│   └── types/
│       ├── nmea.ts
│       ├── polar.ts
│       └── dashboard.ts
│
├── public/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── tailwind.config.js
```

## Data Flow

### Real-Time Pipeline

```
NMEA Source (TCP:39150)
        │
        ▼
┌───────────────────┐
│  NMEA Connection  │ ◄── Reconnection logic, buffering
│  (asyncio TCP)    │
└───────────────────┘
        │
        ▼ Raw sentences
┌───────────────────┐
│   NMEA Parser     │ ◄── pynmea2 + calibration offsets
│   (pynmea2)       │
└───────────────────┘
        │
        ▼ Parsed values (AWA, AWS, STW, HDG, SOG, COG, etc.)
┌───────────────────┐
│   Calculations    │ ◄── True wind, current, performance
│   (NumPy)         │
└───────────────────┘
        │
        ▼ Complete data point
┌───────────────────┐
│   State Manager   │ ◄── Holds current + recent history
│                   │
└───────────────────┘
        │
        ├──────────────────┐
        ▼                  ▼
┌───────────────┐  ┌───────────────┐
│  WebSocket    │  │   Database    │ ◄── If recording
│  Broadcast    │  │   (SQLite)    │
└───────────────┘  └───────────────┘
        │
        ▼
┌───────────────────┐
│  React Frontend   │ ◄── Updates at 10Hz
│  (WebSocket)      │
└───────────────────┘
        │
        ▼
┌───────────────────┐
│  Client-side      │ ◄── Smoothing, derived metrics
│  Calculations     │
└───────────────────┘
        │
        ▼
┌───────────────────┐
│  Dashboard        │ ◄── Gauges, charts, tactical displays
│  Widgets          │
└───────────────────┘
```

### Post-Race Analysis Pipeline

```
Recorded Race (SQLite)
        │
        ▼
┌───────────────────┐
│  Data Query       │ ◄── Time range, downsampling
└───────────────────┘
        │
        ▼
┌───────────────────┐
│  Analysis         │
│  ├── Polar distribution (heatmaps)
│  ├── Gap analysis (route vs actual)
│  ├── Maneuver detection
│  └── Wind shift analysis
└───────────────────┘
        │
        ▼
┌───────────────────┐
│  React Frontend   │
│  ├── Track map with performance coloring
│  ├── Polar heatmap (Tactiqs-style)
│  ├── Timeline with playback
│  └── Statistics and summaries
└───────────────────┘
```

## Key Libraries

### Backend (Python)

| Library | Purpose | Version |
|---------|---------|---------|
| fastapi | Web framework, WebSocket | ^0.109 |
| uvicorn | ASGI server | ^0.27 |
| pynmea2 | NMEA 0183 parsing | ^1.19 |
| aiosqlite | Async SQLite | ^0.19 |
| pandas | Data analysis | ^2.1 |
| numpy | Numerical calculations | ^1.26 |
| pydantic | Data validation | ^2.5 |
| python-dotenv | Configuration | ^1.0 |

### Frontend (React)

| Library | Purpose | Version |
|---------|---------|---------|
| react | UI framework | ^18.2 |
| typescript | Type safety | ^5.3 |
| vite | Build tool | ^5.0 |
| @tanstack/react-query | Data fetching | ^5.17 |
| zustand | State management | ^4.4 |
| recharts | Charts | ^2.10 |
| d3 | Polar heatmaps | ^7.8 |
| tailwindcss | Styling | ^3.4 |
| react-grid-layout | Dashboard layout | ^1.4 |
| lucide-react | Icons | ^0.303 |

## Database Schema (SQLite)

See `docs/database-schema.md` for full schema. Key tables:

- `boats` - Boat configuration
- `polars` - Polar file data
- `races` - Race metadata
- `data_full` - High-resolution race data (10Hz)
- `data_sampled` - Downsampled historical data
- `snapshots` - Dashboard screenshots
- `dashboard_configs` - Saved layouts

## API Endpoints

See `docs/api-design.md` for full specification.

### REST Endpoints

```
GET/POST   /api/boats
GET/POST   /api/boats/{id}/polars
GET/POST   /api/races
GET        /api/races/{id}/data
GET        /api/races/{id}/polar-distribution
POST       /api/races/{id}/start
POST       /api/races/{id}/stop
GET/POST   /api/snapshots
GET        /api/status
```

### WebSocket

```
WS /api/ws/live

Messages:
  → { "type": "subscribe", "channels": ["instruments", "performance"] }
  ← { "type": "data", "timestamp": 1234567890, "stw": 6.5, "twa": 42, ... }
  ← { "type": "status", "nmea": "connected", "recording": true }
```

## Configuration

### Backend (config.yaml or .env)

```yaml
server:
  host: "0.0.0.0"
  port: 8000

nmea:
  host: "192.168.1.1"
  port: 39150
  auto_connect: true
  reconnect_interval: 5

database:
  path: "./data/sailing.db"

calibration:
  stw_multiplier: 1.0
  stw_offset: 0.0
  awa_offset: 0.0
  hdg_offset: 0.0
```

### Frontend (.env)

```
VITE_API_URL=http://localhost:8000
VITE_WS_URL=ws://localhost:8000/api/ws/live
```

## Deployment

### Development

```bash
# Backend
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload

# Frontend
cd frontend
npm install
npm run dev
```

### Production (Raspberry Pi / Local Server)

```bash
# Backend with gunicorn
gunicorn app.main:app -w 2 -k uvicorn.workers.UvicornWorker

# Frontend - build and serve
npm run build
# Serve dist/ via nginx or backend static files
```

## Documentation

| Document | Description |
|----------|-------------|
| `docs/requirements.md` | Functional requirements |
| `docs/database-schema.md` | SQLite schema |
| `docs/api-design.md` | REST + WebSocket API |
| `docs/nmea-parsing-spec.md` | NMEA sentence handling |
| `docs/polar-import-spec.md` | Polar file formats |
| `docs/calculation-engine-spec.md` | Performance calculations |
| `docs/frontend-architecture.md` | React component structure |
| `docs/ui-style-guide.md` | B&G/Tactiqs visual styling |
| `docs/widget-components-spec.md` | Dashboard widgets |
| `docs/polar-distribution-visualization.md` | Tactiqs-style heatmaps |
| `docs/windward-leeward-tactical.md` | W/L racing display |
| `docs/race-replay-gap-analysis-spec.md` | Post-race analysis |
| `docs/polar-enhancement-algorithm.md` | Polar refinement |
