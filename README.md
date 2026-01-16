# Sail Performance Analytics Platform

## Project Overview

A comprehensive sailing analytics platform designed for competitive sailors who want to understand and improve their performance. The system provides real-time performance monitoring during racing and deep post-race analysis to identify where time was gained or lost - and more importantly, *why*.

### Key Capabilities

1. **Real-Time Performance Dashboard**
   - Live instrument data via NMEA connection (Vesper XB8000)
   - Performance against polar targets
   - Lift/header detection
   - Current set and drift calculation
   - Customizable widget-based dashboard

2. **Trim Testing & Snapshot System**
   - One-button capture of current state
   - Before/after performance comparison
   - Configuration tracking (sail selection, trim settings)
   - Annotate with qualitative observations

3. **Post-Race Analysis**
   - Gap analysis: routing vs conditions vs execution
   - Track replay with performance overlay
   - Compare actual vs planned route
   - Forecast accuracy assessment
   - Structured debrief notes

4. **Boat Learning System**
   - Build empirical polar corrections over time
   - Condition-based configuration profiles
   - "What worked last time in these conditions"
   - Multi-year knowledge accumulation

5. **Multi-Boat Support**
   - Portable between boats (tactician use case)
   - Per-boat calibration and polars
   - Separate data storage per boat

### Design Philosophy

- **Signal over noise**: Help sailors identify what actually matters in the data
- **Actionable insights**: Not just "what happened" but "what should we do differently"
- **Clean, readable UI**: Large numbers, high contrast, works on deck
- **Portable & self-contained**: Single application, SQLite database, runs anywhere
- **Respect existing tools**: Integrate with QTVLM, not replace it

---

## Technical Architecture

### Stack

**Backend:**
- Language: Rust
- Async runtime: Tokio
- Web framework: Axum
- Database: SQLite with sqlx

**Frontend:**
- Framework: SvelteKit + TypeScript
- Charts: uPlot (time series), D3 (polar diagrams)
- Maps: Leaflet or MapLibre GL
- Styling: Tailwind CSS

**Communication:**
- Real-time: WebSocket
- Historical/config: REST API

### Data Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                      NMEA Network                                │
│   ┌──────────┐    ┌──────────┐    ┌──────────┐                 │
│   │ Wind     │    │ Speed    │    │ GPS      │                 │
│   │ Sensor   │    │ Sensor   │    │          │                 │
│   └────┬─────┘    └────┬─────┘    └────┬─────┘                 │
│        │               │               │                        │
│        └───────────────┼───────────────┘                        │
│                        ▼                                        │
│               ┌────────────────┐                                │
│               │ Vesper XB8000  │                                │
│               │  (Gateway)     │                                │
│               └───────┬────────┘                                │
│                       │ TCP :39150                              │
└───────────────────────┼─────────────────────────────────────────┘
                        │
                        ▼
┌───────────────────────────────────────────────────────────────────┐
│                   Sail Analytics Platform                          │
│                                                                    │
│  ┌──────────────┐   ┌──────────────┐   ┌──────────────┐          │
│  │ NMEA Parser  │──▶│ Calculation  │──▶│ Data Store   │          │
│  │              │   │ Engine       │   │ (SQLite)     │          │
│  └──────────────┘   └──────┬───────┘   └──────────────┘          │
│                            │                    ▲                  │
│                            ▼                    │                  │
│                   ┌──────────────┐              │                  │
│                   │ WebSocket    │──────────────┤                  │
│                   │ Server       │              │                  │
│                   └──────┬───────┘              │                  │
│                          │                      │                  │
│                   ┌──────────────┐      ┌──────────────┐          │
│                   │ REST API     │──────│ Analysis     │          │
│                   │ Server       │      │ Engine       │          │
│                   └──────────────┘      └──────────────┘          │
│                          │                                        │
└──────────────────────────┼────────────────────────────────────────┘
                           │
                           ▼
┌───────────────────────────────────────────────────────────────────┐
│                      Browser Dashboard                             │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐    │
│  │ Gauges  │ │ Charts  │ │ Polar   │ │ Map     │ │ Tables  │    │
│  └─────────┘ └─────────┘ └─────────┘ └─────────┘ └─────────┘    │
└───────────────────────────────────────────────────────────────────┘
```

### Deployment Options

1. **Local (Primary)**
   - Single binary runs on ARM Mac
   - Browser connects to localhost
   - SQLite file stored locally
   - Fully offline capable

2. **Cloud (Optional)**
   - Deploy to Google Cloud Run or similar
   - Sync race data for backup
   - Enable cross-device access
   - Share data between crew members

---

## Documentation Index

### Specification Documents

| Document | Description |
|----------|-------------|
| [Master Requirements](docs/requirements.md) | Complete system requirements and overview |
| [Database Schema](docs/database-schema.md) | Complete data model including boats, races, snapshots, polars, and condition profiles |
| [NMEA Parsing Spec](docs/nmea-parsing-spec.md) | Vesper XB8000 connection details and NMEA sentence parsing requirements |
| [Widget Components](docs/widget-components-spec.md) | Detailed specs for all dashboard widgets including gauges, strip charts, polar displays |
| [Race Replay & Gap Analysis](docs/race-replay-gap-analysis.md) | Post-race analysis module including track visualization and time attribution |
| [API Design](docs/api-design.md) | REST and WebSocket API documentation |

### Key Features Detail

#### Strip Charts

Configurable time-series visualizations for:
- TWD (True Wind Direction)
- TWS (True Wind Speed)
- HDG (Heading)
- COG (Course Over Ground)
- STW (Speed Through Water)
- SOG (Speed Over Ground)
- Current Set/Drift
- Performance %

All strip charts include: smoothed trend overlay, min/mean/max statistics, snapshot markers, and configurable time windows.

#### Gap Analysis

Decomposes time delta into three components:

1. **Routing Delta** - Extra distance sailed
2. **Conditions Delta** - Wind different from forecast  
3. **Execution Delta** - Below polar performance

Enables focused debrief: "We lost 16 minutes on that leg - 7 was extra distance (our choice), 5 was lighter wind (not our fault), 4 was sailing slow (what can we improve)."

#### Condition Profiles

Learn over time what configurations work in specific conditions:

```
Conditions:         Configuration:
- TWS 8-12kt        - #2 Genoa
- Building wind     - Leads at hole 4
- Choppy sea state  - Halyard at mark 3
- Sheered wind      - Backstay 18 turns

Performance: 103% upwind
Notes: "Wind sheered from shore, keep twist in main"
```

System suggests matching profiles when similar conditions are detected.

---

## Development Roadmap

### Phase 1: Core Platform (MVP)

- [ ] NMEA TCP connection and parsing
- [ ] Real-time data calculation engine
- [ ] Basic dashboard with key widgets
- [ ] SQLite data storage
- [ ] Race recording start/stop

### Phase 2: Analysis Features

- [ ] Snapshot system with annotations
- [ ] Strip charts for all metrics
- [ ] Polar display with live position
- [ ] Tack/gybe detection and logging
- [ ] Basic post-race track replay

### Phase 3: Intelligence Layer

- [ ] Polar enhancement suggestions
- [ ] Gap analysis (routing/conditions/execution)
- [ ] Condition profile matching
- [ ] Debrief notes system
- [ ] PDF report export

### Phase 4: Polish & Extend

- [ ] Dashboard customization (drag-drop layout)
- [ ] Multi-boat support
- [ ] Cloud sync option
- [ ] QTVLM integration refinement
- [ ] Mobile-optimized views

---

## Getting Started

### Prerequisites

- Rust 1.70+ (for backend development)
- Node.js 18+ (for frontend development)
- SQLite 3.35+ (usually pre-installed on macOS)

### Development Setup

```bash
# Clone repository
git clone <repository-url>
cd sail-analytics

# Backend
cd backend
cargo build
cargo run

# Frontend (separate terminal)
cd frontend
npm install
npm run dev
```

### Configuration

Create `config.toml` in the project root:

```toml
[nmea]
host = "192.168.1.1"  # Vesper XB8000 IP
port = 39150

[server]
host = "127.0.0.1"
port = 8080

[database]
path = "./data/sailing.db"

[recording]
full_resolution_days = 30  # Keep full-res data for 30 days
```

### Connecting to Vesper XB8000

1. Connect your Mac to the same WiFi network as the Vesper
2. Find the Vesper's IP address (check router or use Vesper app)
3. Update `config.toml` with the IP
4. Launch the application
5. Dashboard should show "NMEA Connected" status

---

## Reference Dashboards

The UI design is inspired by professional sailing analytics tools:

- **TactIQ** - Polar heat maps, race replay, tack analysis
- **Expedition** - Strip chart layouts, performance gauges
- **B&G Zeus** - Clean instrument displays, dark theme

The goal is to match the analytical depth of these tools while providing a more accessible, portable solution.

---

## Contributing

This is currently a personal project. If you're interested in contributing or have feature suggestions, please open an issue.

## License

TBD

---

## Acknowledgments

- Reference dashboards from TactIQ (tactiqs.io)
- Sailing performance concepts from standard racing practice
- NMEA protocol documentation from NMEA.org
