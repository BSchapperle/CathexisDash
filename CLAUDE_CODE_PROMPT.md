# Claude Code Handoff Prompt

Use this prompt to kick off development with Claude Code or Cursor.

---

## Initial Setup Prompt

```
I'm building a sailing analytics platform for tactical racing. All specifications 
are in the ./docs/ folder - please read these files first:

1. ARCHITECTURE.md - System overview (Python/FastAPI backend + React frontend)
2. IMPLEMENTATION_ROADMAP.md - Phased build plan
3. docs/requirements.md - Functional requirements
4. docs/nmea-parsing-spec.md - NMEA data handling (see "Cathexis Specific Data")
5. docs/database-schema.md - SQLite schema
6. docs/api-design.md - REST + WebSocket API

Test data is in ./test_data/:
- cathexis_nmea_sample.txt - Real NMEA recording from my boat
- cathexis.pol - Expedition polar file

Start with Phase 1: Core Data Pipeline

BACKEND (Python/FastAPI):
1. Set up project structure in ./backend/
2. Create NMEA parser using pynmea2 with calibration support
3. Create async TCP connection with reconnection logic
4. Create WebSocket endpoint for live data broadcast
5. Add file replay mode using test_data/cathexis_nmea_sample.txt
6. Basic REST endpoints: GET /api/status, GET /api/current

FRONTEND (React/TypeScript):
1. Set up Vite + React + TypeScript in ./frontend/
2. Install: @tanstack/react-query, zustand, tailwindcss, recharts
3. Create WebSocket connection hook
4. Create Zustand store for live data
5. Create basic dashboard with numeric gauges showing:
   - STW, SOG, AWA, AWS, HDG, COG, Depth

Key requirements:
- Dark theme (B&G style: near-black background, yellow-green displays)
- 10Hz data update rate
- Calculate true wind from apparent (see nmea-parsing-spec.md)
- Handle the specific NMEA sentences from Cathexis (AI talker ID)

Let's start with the backend - create the project structure and NMEA module first.
```

---

## Phase-by-Phase Prompts

### After Phase 1 is working:

```
Phase 1 is complete. Now implement Phase 2: Calculations & Polar Integration.

Read docs/calculation-engine-spec.md and docs/polar-import-spec.md.

BACKEND:
1. Add calculations module (true_wind.py, current.py, performance.py)
2. Add polar module (loader.py for .pol files, interpolation.py)
3. API: POST /api/boats/{id}/polars to upload polar
4. Include polar lookup in live data broadcast

FRONTEND:
1. Add client-side calculation engine (mirror backend calculations)
2. Add performance gauge showing polar performance %
3. Add simple polar chart showing target vs actual
4. Show TWS, TWA, TWD (calculated from apparent wind)

Use test_data/cathexis.pol for testing polar import.
```

### After Phase 2:

```
Phase 2 is complete. Now implement Phase 3: Database & Recording.

Read docs/database-schema.md.

BACKEND:
1. Set up SQLite with aiosqlite
2. Create migrations from database-schema.md
3. Add recording module - start/stop race recording
4. Batch insert data at 10Hz when recording
5. API: POST /api/races, POST /api/races/{id}/start, POST /api/races/{id}/stop

FRONTEND:
1. Add recording controls (start/stop button)
2. Add recording indicator in header
3. Add races list page
```

### After Phase 3:

```
Phase 3 is complete. Now implement Phase 4: Configurable Dashboard.

Read docs/widget-components-spec.md and docs/ui-style-guide.md.

FRONTEND (main focus):
1. Install react-grid-layout
2. Create draggable/resizable widget grid
3. Implement widget types: NumericGauge, AnalogDial, StripChart, WindRose, Compass
4. Add edit mode toggle
5. Save/load dashboard configurations
6. Add metric editor for custom calculations

Style per ui-style-guide.md (B&G/Tactiqs aesthetic).
```

### After Phase 4:

```
Phase 4 is complete. Now implement Phase 5: Windward/Leeward Tactical Display.

Read docs/windward-leeward-tactical.md.

BACKEND:
1. Add tactics calculations (laylines with current correction)
2. Add maneuver detection (tack/gybe)
3. API for mark positions

FRONTEND:
1. Create WindwardLeeward component
2. Draw boat, wind direction, laylines
3. Show lift/header indication
4. Time-to-layline display
5. Distance/bearing to mark
```

### After Phase 5:

```
Phase 5 is complete. Now implement Phase 6: Post-Race Analysis.

Read docs/race-replay-gap-analysis-spec.md and docs/polar-distribution-visualization.md.

BACKEND:
1. Add polar distribution aggregation (TWA/TWS buckets)
2. Add gap analysis calculations
3. API: GET /api/races/{id}/polar-distribution

FRONTEND:
1. Create race replay with timeline
2. Create PolarHeatmap component (Tactiqs-style, use D3)
3. Create TWA and TWS histograms
4. Create track map with performance coloring
5. Show gap analysis breakdown (routing/conditions/execution)
```

### After Phase 6:

```
Phase 6 is complete. Now implement Phase 7: Polish & Advanced Features.

1. Add qtVLM NMEA log import
2. Add GPX route import
3. Add polar enhancement (suggest refinements from data)
4. Add export options (GPX, CSV, PDF report)
5. Improve error handling and loading states
6. Add keyboard shortcuts
7. Test with real data from test_data/
8. Write tests for critical paths
```

---

## Tips for Best Results

1. **Start each session** by asking Claude to read the relevant spec docs
2. **Work incrementally** - get each phase working before moving on
3. **Test with real data** - use cathexis_nmea_sample.txt early
4. **Ask for tests** - "Add unit tests for the calculation module"
5. **Reference specific docs** - "Per api-design.md, implement the /api/races endpoint"

---

## Common Issues & Solutions

**NMEA parsing**: The Cathexis data uses AI talker ID and only has apparent wind (MWV with R reference). True wind must be calculated.

**Magnetic variation**: HDG sentences include 13.0°W variation for Long Island Sound.

**Performance calculation**: Requires polar lookup - make sure polar is loaded before calculating.

**WebSocket reconnection**: Frontend should auto-reconnect with exponential backoff.
