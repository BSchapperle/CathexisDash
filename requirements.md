# Sail Performance Analytics Platform
## Master Requirements Document

**Version:** 1.0  
**Last Updated:** January 2025

---

## Table of Contents

1. [Executive Summary](#executive-summary)
2. [System Overview](#system-overview)
3. [Functional Requirements](#functional-requirements)
4. [Non-Functional Requirements](#non-functional-requirements)
5. [Technical Architecture](#technical-architecture)
6. [Data Model](#data-model)
7. [User Interface](#user-interface)
8. [Integration Points](#integration-points)
9. [Deployment](#deployment)
10. [Related Documents](#related-documents)

---

## Executive Summary

### Purpose

Build a comprehensive sailing analytics platform that provides:
- **Real-time performance monitoring** during racing
- **Post-race analysis** with gap attribution
- **Long-term learning** through condition-based boat profiles
- **Trim optimization** through snapshot/annotation system

### Key Differentiators

Unlike existing solutions (TactIQ, Expedition, etc.), this platform focuses on:
1. **Attribution analysis** - Decomposing time gained/lost into routing, conditions, and execution
2. **Condition profiling** - Building a searchable database of "what worked when"
3. **Portability** - Single-file database, runs on any boat
4. **Clean UX** - Modern, widget-based dashboard without legacy interface constraints

### Target Users

- Racing sailors seeking performance optimization
- Tacticians working across multiple boats
- Sailing teams wanting structured debrief processes

---

## System Overview

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                         USER INTERFACE                              │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐                 │
│  │   Racing    │  │  Analysis   │  │   Profile   │                 │
│  │  Dashboard  │  │   Tools     │  │  Manager    │                 │
│  └─────────────┘  └─────────────┘  └─────────────┘                 │
│           │              │              │                           │
│           └──────────────┴──────────────┘                          │
│                          │                                          │
│                    WebSocket + REST API                            │
│                          │                                          │
├─────────────────────────────────────────────────────────────────────┤
│                        APPLICATION SERVER                           │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────────┐ │
│  │    NMEA     │  │ Calculation │  │     Analysis Engine         │ │
│  │   Parser    │  │   Engine    │  │  - Gap Attribution          │ │
│  │             │  │  - Targets  │  │  - Polar Enhancement        │ │
│  │             │  │  - VMG      │  │  - Condition Correlation    │ │
│  │             │  │  - Current  │  │                             │ │
│  └─────────────┘  └─────────────┘  └─────────────────────────────┘ │
│           │              │                      │                   │
│           └──────────────┴──────────────────────┘                  │
│                          │                                          │
│                     SQLite Database                                │
│                          │                                          │
├─────────────────────────────────────────────────────────────────────┤
│                      DATA SOURCES                                   │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐                 │
│  │   Vesper    │  │   QTVLM     │  │   Manual    │                 │
│  │   XB8000    │  │   Export    │  │   Import    │                 │
│  │  (TCP/NMEA) │  │   (GPX)     │  │  (CSV/POL)  │                 │
│  └─────────────┘  └─────────────┘  └─────────────┘                 │
└─────────────────────────────────────────────────────────────────────┘
```

### Core Workflows

1. **Racing Mode**: Connect to instruments → Real-time display → Capture snapshots → End race
2. **Analysis Mode**: Load race → Review track → Analyze gaps → Document learnings
3. **Profile Mode**: Browse conditions → Find similar situations → Apply configurations

---

## Functional Requirements

### FR-1: Data Acquisition

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-1.1 | Connect to Vesper XB8000 via TCP (port 39150) | Must |
| FR-1.2 | Parse NMEA 0183 sentences (RMC, MWV, VHW, HDT, HDG, DPT, ROT) | Must |
| FR-1.3 | Support configurable NMEA source (host/port) | Must |
| FR-1.4 | Auto-reconnect on connection loss | Must |
| FR-1.5 | Display connection status and diagnostics | Must |
| FR-1.6 | Support data rates up to 10Hz | Should |
| FR-1.7 | Apply instrument calibration corrections | Should |

### FR-2: Real-Time Calculations

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-2.1 | Calculate true wind (TWS, TWA, TWD) from apparent if needed | Must |
| FR-2.2 | Look up polar target speed for current TWS/TWA | Must |
| FR-2.3 | Calculate performance percentage (STW/Target) | Must |
| FR-2.4 | Calculate VMG (upwind/downwind) | Must |
| FR-2.5 | Calculate VMG performance percentage | Must |
| FR-2.6 | Detect lift/header from TWD smoothed trend | Must |
| FR-2.7 | Calculate current set/drift from SOG/COG vs STW/HDG | Should |
| FR-2.8 | Calculate optimal TWA for max VMG | Should |
| FR-2.9 | Calculate time to layline (requires mark bearing input) | Could |

### FR-3: Dashboard Display

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-3.1 | Display numeric gauges for speed, performance, wind | Must |
| FR-3.2 | Display strip charts for TWD, TWS, HDG, COG, STW, SOG | Must |
| FR-3.3 | Display polar position diagram | Must |
| FR-3.4 | Display lift/header indicator | Must |
| FR-3.5 | Support configurable dashboard layouts | Must |
| FR-3.6 | Add/remove/resize widgets via drag-and-drop | Should |
| FR-3.7 | Display current set/drift strip chart | Should |
| FR-3.8 | Save and load custom dashboard layouts | Should |
| FR-3.9 | Display mini position map | Could |

### FR-4: Recording & Storage

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-4.1 | Record all instrument data during racing | Must |
| FR-4.2 | Store data in portable SQLite database | Must |
| FR-4.3 | Support multiple races per session | Must |
| FR-4.4 | Automatic downsampling of old data | Must |
| FR-4.5 | Define race legs (manual or auto from marks) | Should |
| FR-4.6 | Export race data (GPX, CSV) | Should |
| FR-4.7 | Import historical data | Could |
| FR-4.8 | Import qtVLM NMEA recordings for post-race analysis | Should |

### FR-4a: qtVLM Import

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-4a.1 | Import NMEA log files recorded by qtVLM | Should |
| FR-4a.2 | Parse all supported sentence types from log | Should |
| FR-4a.3 | Reconstruct timeline from GPS timestamps | Should |
| FR-4a.4 | Calculate derived values (true wind, current, performance) | Should |
| FR-4a.5 | Support sentences not available over live NMEA (XTE, RMB, WPL) | Should |

### FR-5: Snapshot System

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-5.1 | Create snapshot via button press | Must |
| FR-5.2 | Capture all current metrics at snapshot time | Must |
| FR-5.3 | Add text annotation to snapshot | Must |
| FR-5.4 | Tag snapshots with categories (trim, sail, tactical) | Should |
| FR-5.5 | Add configuration details (sail, lead position, tensions) | Should |
| FR-5.6 | Auto-capture snapshots on tack/gybe | Should |
| FR-5.7 | Display snapshot markers on strip charts | Must |
| FR-5.8 | Show pre/post performance comparison for snapshots | Should |
| FR-5.9 | Keyboard shortcut for snapshot | Should |

### FR-6: Post-Race Analysis

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-6.1 | Display sailed track on map | Must |
| FR-6.2 | Color track by performance metric | Must |
| FR-6.3 | Import planned route from QTVLM/GPX | Must |
| FR-6.4 | Overlay planned route on track | Must |
| FR-6.5 | Calculate gap analysis (routing/conditions/execution) | Must |
| FR-6.6 | Display leg-by-leg summary with gap breakdown | Must |
| FR-6.7 | Display tack/gybe log with time loss | Should |
| FR-6.8 | Playback race with synchronized displays | Should |
| FR-6.9 | Display wind barbs along track | Should |
| FR-6.10 | Click on track to see point-in-time details | Should |
| FR-6.11 | Generate analysis report (PDF/HTML) | Could |
| FR-6.12 | Polar distribution heatmap (Tactiqs-style) | Must |
| FR-6.13 | TWA/TWS histograms showing time distribution | Must |
| FR-6.14 | Performance by angle analysis | Should |

### FR-6a: Polar Distribution Visualization

Critical feature for understanding where you actually sailed vs polar targets.

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-6a.1 | Polar heatmap showing TWA/TWS distribution | Must |
| FR-6a.2 | Overlay target polar curve on distribution | Must |
| FR-6a.3 | Color by time spent, performance %, or count | Must |
| FR-6a.4 | Show optimal VMG angles on polar | Should |
| FR-6a.5 | TWA distribution histogram | Must |
| FR-6a.6 | TWS distribution histogram | Must |
| FR-6a.7 | Performance vs TWA chart (box plots) | Should |
| FR-6a.8 | Interactive tooltips on bucket hover | Should |
| FR-6a.9 | Live current position indicator | Should |
| FR-6a.10 | Filter by TWS range | Could |
| FR-6a.11 | Compare multiple races overlay | Could |

### FR-10: Live Tactical Display

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-10.1 | Display live plan vs actual track during race | Must |
| FR-10.2 | Show real-time ETA to next mark vs planned | Must |
| FR-10.3 | Calculate and display dynamic laylines | Must |
| FR-10.4 | Update laylines as wind shifts | Must |
| FR-10.5 | Show distance/bearing to next mark | Must |
| FR-10.6 | Display VMG to mark | Must |
| FR-10.7 | Show time to layline for each tack | Should |
| FR-10.8 | Display "ghost boat" sailing optimal track | Should |
| FR-10.9 | Account for current in layline calculation | Should |

### FR-11: Windward-Leeward Course Setup

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-11.1 | Define start line (pin + RC positions) | Must |
| FR-11.2 | Define windward mark (bearing/distance or position) | Must |
| FR-11.3 | Define leeward mark (or use pin as gate) | Must |
| FR-11.4 | Save and recall course definitions | Should |
| FR-11.5 | Visual course preview before start | Should |
| FR-11.6 | Support multi-lap course sequences | Should |

### FR-12: Current Tracking

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-12.1 | Enter pre-race current estimate (set/drift) | Must |
| FR-12.2 | Continuously measure actual current from instruments | Must |
| FR-12.3 | Display current vectors on course visualization | Should |
| FR-12.4 | Log current measurements by position | Should |
| FR-12.5 | Define current zones with different estimates | Could |
| FR-12.6 | Use lap 1 current data to update lap 2 predictions | Could |
| FR-12.7 | Export current observations for future reference | Could |

### FR-7: Polar Management

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-7.1 | Import polar file (CSV, Expedition .pol) | Must |
| FR-7.2 | Display polar diagram | Must |
| FR-7.3 | Support multiple polars per boat | Should |
| FR-7.4 | Collect empirical performance data by TWS/TWA bucket | Must |
| FR-7.5 | Generate polar enhancement suggestions | Must |
| FR-7.6 | Show confidence level for suggestions | Should |
| FR-7.7 | Export suggested polar as new file | Should |
| FR-7.8 | Visual diff between current and suggested polar | Could |

### FR-8: Condition Profiles

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-8.1 | Create condition profile from snapshot(s) | Must |
| FR-8.2 | Define condition fingerprint (TWS range, sea state, wind quality) | Must |
| FR-8.3 | Store configuration details with profile | Must |
| FR-8.4 | Search profiles by similar conditions | Must |
| FR-8.5 | Display matching profiles with relevance score | Should |
| FR-8.6 | Track which profiles have been used/referenced | Could |
| FR-8.7 | Auto-suggest profile when conditions match | Could |

### FR-9: Multi-Boat Support

| ID | Requirement | Priority |
|----|-------------|----------|
| FR-9.1 | Support multiple boat profiles | Must |
| FR-9.2 | Each boat has own polars, calibrations, races | Must |
| FR-9.3 | Quick switch between boats | Must |
| FR-9.4 | Export/import boat profile | Should |

---

## Non-Functional Requirements

### NFR-1: Performance

| ID | Requirement | Target |
|----|-------------|--------|
| NFR-1.1 | Dashboard update latency | < 100ms from data receipt |
| NFR-1.2 | Strip chart rendering | 60fps during updates |
| NFR-1.3 | Race track load time (10k points) | < 2 seconds |
| NFR-1.4 | Playback scrubbing response | < 200ms |
| NFR-1.5 | Database query time (typical) | < 500ms |

### NFR-2: Reliability

| ID | Requirement | Target |
|----|-------------|--------|
| NFR-2.1 | Data loss on crash | < 10 seconds of data |
| NFR-2.2 | Connection recovery time | < 5 seconds |
| NFR-2.3 | Uptime during racing | 99.9% (one 3-hour race) |

### NFR-3: Usability

| ID | Requirement | Target |
|----|-------------|--------|
| NFR-3.1 | Touch target size | Minimum 44x44 pixels |
| NFR-3.2 | Readability in sunlight | High contrast dark theme |
| NFR-3.3 | Time to create snapshot | < 2 seconds (one tap) |
| NFR-3.4 | Time to find condition profile | < 30 seconds |

### NFR-4: Portability

| ID | Requirement | Target |
|----|-------------|--------|
| NFR-4.1 | Database format | Single SQLite file |
| NFR-4.2 | Platform | macOS ARM (M-series) |
| NFR-4.3 | External dependencies | None required at runtime |
| NFR-4.4 | Database size per race-hour | < 100MB full-res, < 10MB archived |

### NFR-5: Security

| ID | Requirement | Target |
|----|-------------|--------|
| NFR-5.1 | Network exposure | localhost only by default |
| NFR-5.2 | Data encryption | None required (local storage) |

---

## Technical Architecture

### Technology Stack

| Component | Technology | Rationale |
|-----------|------------|-----------|
| Backend | Rust | Performance, safety, single binary |
| Async Runtime | Tokio | Industry standard for Rust async |
| Web Framework | Axum | Modern, performant, good ergonomics |
| Database | SQLite (via sqlx) | Portable, no server needed |
| Frontend | SvelteKit | Lightweight, reactive, fast |
| Charts | uPlot | Highest performance for time series |
| Maps | Mapbox GL or Leaflet | Vector rendering, offline capable |
| Styling | Tailwind CSS | Utility-first, consistent |

### Project Structure

```
sail-analytics/
├── backend/
│   ├── src/
│   │   ├── main.rs
│   │   ├── nmea/           # NMEA parsing
│   │   ├── calculation/    # Performance calculations
│   │   ├── storage/        # Database operations
│   │   ├── analysis/       # Gap analysis, polar suggestions
│   │   ├── api/            # REST endpoints
│   │   └── ws/             # WebSocket handling
│   ├── Cargo.toml
│   └── migrations/         # SQL migrations
│
├── frontend/
│   ├── src/
│   │   ├── routes/         # SvelteKit pages
│   │   ├── lib/
│   │   │   ├── components/ # Widget components
│   │   │   ├── stores/     # Svelte stores
│   │   │   └── utils/      # Helpers
│   │   └── app.html
│   ├── package.json
│   └── svelte.config.js
│
├── docs/                   # This documentation
│
└── README.md
```

---

## Data Model

See [Database Schema Design](./database-schema.md) for complete specification.

### Key Entities

- **Boats**: Vessel profiles with settings and sail inventory
- **Polars**: Target speed data by TWS/TWA
- **Races**: Recording sessions with legs and metadata
- **Data (Full/Sampled)**: Time-series instrument data
- **Snapshots**: User-annotated points with configuration
- **Condition Profiles**: Learned configurations for specific conditions
- **Polar Samples**: Aggregated data for polar enhancement

### Data Lifecycle

1. **Recording**: Full resolution (10Hz) → data_full table
2. **After 30 days**: Downsample to 1-second → data_sampled table
3. **Statistical**: Aggregate into polar_samples, leg_summaries
4. **Wisdom**: Extract into condition_profiles

---

## User Interface

See [Widget Component Specifications](./widget-components-spec.md) for complete specification.

### Dashboard Layouts

1. **Racing Dashboard**: Real-time gauges, strip charts, polar position
2. **Trim Testing**: Performance focus with snapshot comparison
3. **Post-Race Analysis**: Track map, gap breakdown, playback
4. **Profile Browser**: Condition search and configuration library

### Design Principles

- **Clarity**: Large, readable numbers for on-water use
- **Information Density**: Show relevant data without clutter
- **Progressive Disclosure**: Overview first, detail on demand
- **Dark Theme Default**: Better visibility in bright conditions

---

## Integration Points

### NMEA Data Source

See [NMEA Parsing Specification](./nmea-parsing-spec.md) for complete specification.

- **Primary**: Vesper XB8000 (TCP port 39150)
- **Sentences**: RMC, MWV, VHW, HDT, HDG, DPT, ROT, VPW
- **Fallback calculations**: True wind from apparent, current from vectors

### QTVLM Integration

- **Route import**: GPX waypoints with expected conditions
- **Data push**: Optional NMEA output from QTVLM for mark bearings

### Polar File Formats

- **Import**: CSV (TWA rows, TWS columns), Expedition .pol
- **Export**: Same formats for edited polars

---

## Deployment

### Local Deployment (Primary)

```bash
# Build release binary
cargo build --release

# Run (frontend embedded in binary)
./sail-analytics --port 8080

# Opens browser to http://localhost:8080
```

### Cloud Deployment (Optional)

For cloud sync and multi-device access:

- **Platform**: Google Cloud Run or similar
- **Database**: Cloud SQL (PostgreSQL) or keep SQLite on Cloud Storage
- **Authentication**: OAuth2 for user accounts
- **Sync**: Race data upload, profile sharing

---

## Related Documents

| Document | Description |
|----------|-------------|
| [Database Schema](./database-schema.md) | Complete SQL schema with indexes |
| [NMEA Parsing Spec](./nmea-parsing-spec.md) | Sentence formats and parsing rules |
| [Widget Components](./widget-components-spec.md) | UI component specifications |
| [Race Replay & Gap Analysis](./race-replay-gap-analysis.md) | Analysis module design |
| [API Design](./api-design.md) | REST and WebSocket API specification |
| [Polar Enhancement Algorithm](./polar-enhancement-algorithm.md) | Statistical polar refinement |
| [W/L Tactical Display](./windward-leeward-tactical.md) | Windward/Leeward racing tactical view |

---

## Appendix A: Glossary

| Term | Definition |
|------|------------|
| AWA | Apparent Wind Angle - wind angle relative to bow as measured |
| AWS | Apparent Wind Speed - wind speed as measured |
| BSP | Boat Speed - same as STW |
| COG | Course Over Ground - direction of travel relative to earth |
| HDG | Heading - direction boat is pointing |
| SOG | Speed Over Ground - speed relative to earth |
| STW | Speed Through Water - speed relative to water |
| TWA | True Wind Angle - wind angle corrected for boat motion |
| TWD | True Wind Direction - direction wind is coming FROM |
| TWS | True Wind Speed - wind speed corrected for boat motion |
| VMG | Velocity Made Good - component of speed toward wind/mark |
| Polar | Graph/table of target boat speeds at various TWS/TWA |
| Layline | Course on which you can fetch the mark |

---

## Appendix B: Open Questions

1. **Heel correction for wind**: Should we apply masthead movement correction when calculating true wind? Requires heel sensor data.

2. **QTVLM data protocol**: Need to confirm exact format of QTVLM's NMEA output for mark bearings and layline data.

3. **Offline map tiles**: Should we bundle nautical chart tiles for offline use, or rely on cellular/wifi?

4. **Voice annotation**: Is voice-to-text for snapshot notes a priority for on-water use?

5. **Fleet comparison**: Future feature to compare against other boats' tracks (requires data sharing mechanism).

---

## Revision History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | Jan 2025 | Initial | Complete requirements specification |
