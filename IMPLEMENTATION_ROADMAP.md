# Implementation Roadmap

## Technology Stack

- **Backend**: Python 3.11+ / FastAPI
- **Frontend**: React 18 + TypeScript + Vite
- **Database**: SQLite (aiosqlite)
- **Styling**: Tailwind CSS

## Phase 1: Core Data Pipeline (Foundation)

**Goal**: NMEA connection → Backend → WebSocket → React showing live data

### Backend Tasks

1. **Project Setup**
   ```bash
   mkdir backend && cd backend
   python -m venv venv
   pip install fastapi uvicorn pynmea2 aiosqlite pandas numpy pydantic python-dotenv
   ```

2. **Core Files**
   - `app/main.py` - FastAPI app with lifespan events
   - `app/config.py` - Pydantic settings
   - `app/models.py` - Data models (DataPoint, Boat, etc.)

3. **NMEA Module** (`app/nmea/`)
   - `connection.py` - Async TCP client with reconnection
   - `parser.py` - pynmea2 wrapper with calibration
   - `stream.py` - Data pipeline coordinator

4. **WebSocket** (`app/api/`)
   - `websocket.py` - Broadcast to connected clients
   - Basic REST endpoint: `GET /api/status`

5. **State Manager** (`app/services/`)
   - `state.py` - Current data, history buffer
   - `broadcast.py` - Pub/sub for WebSocket

### Frontend Tasks

1. **Project Setup**
   ```bash
   npm create vite@latest frontend -- --template react-ts
   cd frontend
   npm install @tanstack/react-query zustand tailwindcss recharts lucide-react
   ```

2. **Core Infrastructure**
   - `src/api/websocket.ts` - WebSocket connection hook
   - `src/stores/dataStore.ts` - Zustand store for live data
   - `src/types/nmea.ts` - TypeScript interfaces

3. **Basic Dashboard**
   - `src/components/widgets/NumericGauge.tsx` - Simple number display
   - `src/pages/DashboardPage.tsx` - Grid of gauges
   - `src/components/common/ConnectionStatus.tsx`

### Test Data
- Use `test_data/cathexis_nmea_sample.txt` for file replay
- Add mock NMEA server mode for development

### Deliverable
- Backend running on `localhost:8000`
- Frontend on `localhost:5173`
- Live gauges showing: STW, SOG, AWA, AWS, HDG, COG, Depth

---

## Phase 2: Calculations & Polar Integration

**Goal**: True wind calculation, polar lookup, performance metrics

### Backend Tasks

1. **Calculations Module** (`app/calculations/`)
   - `true_wind.py` - AWA/AWS/STW → TWA/TWS/TWD
   - `current.py` - SOG/COG vs STW/HDG → Set/Drift
   - `performance.py` - Polar lookup, target speed, performance %
   - `vmg.py` - VMG to wind, VMG to waypoint

2. **Polar Module** (`app/polar/`)
   - `loader.py` - Import Expedition .pol, CSV, JSON formats
   - `interpolation.py` - Bilinear interpolation
   - `optimizer.py` - Calculate optimal VMG angles

3. **API Endpoints**
   - `POST /api/boats` - Create boat
   - `POST /api/boats/{id}/polars` - Upload polar file
   - `GET /api/boats/{id}/polars` - Get active polar

### Frontend Tasks

1. **Calculation Engine** (`src/calculations/`)
   - `trueWind.ts` - Client-side true wind (matches backend)
   - `performance.ts` - Polar interpolation in browser
   - `smoothing.ts` - Configurable data smoothing

2. **Enhanced Widgets**
   - `src/components/widgets/PerformanceArc.tsx` - Polar performance gauge
   - `src/components/widgets/WindRose.tsx` - Wind direction display
   - Update gauges to show: TWS, TWA, TWD, VMG, Perf%

3. **Polar Display**
   - `src/components/polar/PolarChart.tsx` - Basic polar curve display
   - Show current position on polar

### Test Data
- Use `test_data/cathexis.pol` for polar import testing
- Verify calculations against known good values

### Deliverable
- Performance metrics calculated and displayed
- Polar file import working
- Target speed and performance % showing live

---

## Phase 3: Database & Recording

**Goal**: Record races, persist boat/polar config

### Backend Tasks

1. **Database Setup** (`app/storage/`)
   - `database.py` - SQLite connection, migration runner
   - `migrations/001_initial.sql` - Schema from database-schema.md
   - `queries.py` - Common query functions

2. **Recording System**
   - `recording.py` - Start/stop race recording
   - Batch insert for 10Hz data
   - Auto-downsample after configurable period

3. **API Endpoints**
   - `POST /api/races` - Create race
   - `POST /api/races/{id}/start` - Start recording
   - `POST /api/races/{id}/stop` - Stop recording
   - `GET /api/races` - List races
   - `GET /api/races/{id}` - Race details

### Frontend Tasks

1. **Race Management**
   - `src/pages/RacesPage.tsx` - List of recorded races
   - `src/components/common/RecordingControls.tsx` - Start/stop UI
   - Recording indicator in header

2. **Boat Setup**
   - `src/pages/BoatSetupPage.tsx` - Boat config, calibration
   - Polar file upload UI

### Deliverable
- Race recording working end-to-end
- Data persisted to SQLite
- Can view list of recorded races

---

## Phase 4: Configurable Dashboard

**Goal**: Drag-and-drop dashboard, custom metrics, snapshots

### Backend Tasks

1. **Dashboard Config API**
   - `GET/POST /api/dashboard-configs`
   - Store layout in database

2. **Snapshot API**
   - `POST /api/snapshots` - Save dashboard state
   - `GET /api/snapshots` - List snapshots
   - Store as JSON + optional PNG

### Frontend Tasks

1. **Dashboard System**
   - `src/components/dashboard/DashboardGrid.tsx` - react-grid-layout
   - `src/components/dashboard/WidgetContainer.tsx` - Wrapper with edit mode
   - `src/components/dashboard/MetricEditor.tsx` - Configure widget metrics

2. **Widget Library**
   - `NumericGauge` - Large number display
   - `AnalogDial` - Traditional gauge
   - `StripChart` - Time series
   - `WindRose` - Wind direction
   - `Compass` - Heading with laylines
   - `PerformanceArc` - Semi-circular performance

3. **Custom Metrics**
   - `src/calculations/expressions.ts` - Parse custom formulas
   - Allow user-defined calculations

4. **Snapshots**
   - Keyboard shortcut (Ctrl+S)
   - Quick notes overlay

### Deliverable
- Fully configurable dashboard
- Save/load layouts
- Custom calculated metrics
- Snapshot functionality

---

## Phase 5: Windward/Leeward Tactical Display

**Goal**: Racing-specific tactical display with laylines

### Backend Tasks

1. **Tactical Calculations** (`app/calculations/`)
   - `tactics.py` - Layline calculations with current
   - `maneuvers.py` - Tack/gybe detection

2. **Mark/Course API**
   - `POST /api/races/{id}/marks` - Set mark positions
   - Calculate bearing/distance to marks

### Frontend Tasks

1. **W/L Display** (`src/components/tactical/`)
   - `WindwardLeeward.tsx` - Main tactical view
   - `LaylineDisplay.tsx` - Layline visualization
   - `MarkInfo.tsx` - Distance/bearing to marks

2. **Features**
   - Boat-up or north-up orientation
   - Dynamic laylines updating with wind shifts
   - Time-to-layline calculation
   - Lift/header indication

### Deliverable
- Full windward/leeward tactical display
- Laylines with current correction
- Mark rounding guidance

---

## Phase 6: Post-Race Analysis

**Goal**: Replay races, polar distribution, gap analysis

### Backend Tasks

1. **Analysis Module** (`app/analysis/`)
   - `polar_distribution.py` - Aggregate into TWA/TWS buckets
   - `gap_analysis.py` - Compare actual vs optimal
   - `replay.py` - Serve data for playback

2. **API Endpoints**
   - `GET /api/races/{id}/data` - Time-range queries
   - `GET /api/races/{id}/polar-distribution` - Heatmap data
   - `GET /api/races/{id}/analysis` - Gap breakdown

### Frontend Tasks

1. **Analysis Components** (`src/components/analysis/`)
   - `RaceReplay.tsx` - Timeline with playback controls
   - `TrackMap.tsx` - GPS track with performance coloring
   - `GapAnalysis.tsx` - Routing/conditions/execution breakdown
   - `LegSummary.tsx` - Per-leg statistics

2. **Polar Distribution** (`src/components/polar/`)
   - `PolarHeatmap.tsx` - Tactiqs-style heatmap (D3.js)
   - `TWAHistogram.tsx` - Time at each angle
   - `TWSHistogram.tsx` - Time at each wind speed
   - `PerformanceByAngle.tsx` - Box plots

3. **Analysis Page**
   - `src/pages/AnalysisPage.tsx` - Integrated analysis view
   - Synchronized displays during playback

### Deliverable
- Full race replay with timeline
- Tactiqs-style polar distribution heatmaps
- Gap analysis breakdown
- Track visualization

---

## Phase 7: Polish & Advanced Features

**Goal**: Production-ready application

### Tasks

1. **UI Polish**
   - Responsive design (tablet/desktop)
   - Dark theme refinement (B&G/Tactiqs style)
   - Loading states, error handling
   - Keyboard shortcuts

2. **Performance**
   - WebSocket reconnection handling
   - Data compression for large races
   - Efficient rendering (virtualization if needed)

3. **Import/Export**
   - Import qtVLM NMEA logs
   - Import GPX routes
   - Export race data (GPX, CSV)
   - Export analysis reports (PDF)

4. **Polar Enhancement**
   - Collect performance samples
   - Suggest polar refinements
   - Export modified polar files

5. **Testing**
   - Backend unit tests
   - Frontend component tests
   - Integration tests with test data

6. **Documentation**
   - User guide
   - API documentation
   - Deployment guide

### Deliverable
- Production-ready application
- Comprehensive documentation
- Full test coverage

---

## File Structure Summary

```
sailing-analytics/
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── models.py
│   │   ├── nmea/
│   │   ├── calculations/
│   │   ├── polar/
│   │   ├── storage/
│   │   ├── analysis/
│   │   ├── api/
│   │   └── services/
│   ├── migrations/
│   ├── tests/
│   └── requirements.txt
│
├── frontend/
│   ├── src/
│   │   ├── api/
│   │   ├── stores/
│   │   ├── calculations/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── hooks/
│   │   ├── styles/
│   │   └── types/
│   ├── package.json
│   └── vite.config.ts
│
├── docs/                    # Specification documents
├── test_data/              # NMEA samples, polar files
├── ARCHITECTURE.md
├── IMPLEMENTATION_ROADMAP.md
└── README.md
```

---

## Estimated Effort

| Phase | Description | Est. Claude Code Cost |
|-------|-------------|----------------------|
| 1 | Core Data Pipeline | $15-25 |
| 2 | Calculations & Polars | $15-25 |
| 3 | Database & Recording | $10-15 |
| 4 | Configurable Dashboard | $15-25 |
| 5 | W/L Tactical Display | $15-25 |
| 6 | Post-Race Analysis | $20-30 |
| 7 | Polish & Advanced | $15-25 |
| **Total** | | **$105-170** |

---

## Quick Start Commands

```bash
# Clone/setup project
cd sailing-analytics

# Start backend
cd backend
python -m venv venv
source venv/bin/activate  # or `venv\Scripts\activate` on Windows
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# Start frontend (new terminal)
cd frontend
npm install
npm run dev
```

## Claude Code Initial Prompt

Use this to kick off development:

```
Read all markdown files in ./docs/ and the ARCHITECTURE.md file to understand 
this sailing analytics project.

Then implement Phase 1 from IMPLEMENTATION_ROADMAP.md: Core Data Pipeline.

Start with the Python/FastAPI backend:
1. Set up project structure
2. Create NMEA connection module using pynmea2
3. Create WebSocket broadcast for live data
4. Add basic REST endpoint for status

Use the test data in test_data/cathexis_nmea_sample.txt for testing - 
create a file replay mode for development without live NMEA source.

After backend is working, create the React frontend with basic gauges 
showing live data over WebSocket.
```
