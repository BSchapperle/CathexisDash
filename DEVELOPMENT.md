# Development Guide

## Prerequisites

### Required Software

| Software | Version | Purpose |
|----------|---------|---------|
| Rust | 1.74+ | Backend development |
| Node.js | 20+ | Frontend development |
| SQLite | 3.40+ | Database (usually bundled) |

### Installation

**macOS (Homebrew):**
```bash
brew install rust node sqlite
```

**Linux (Ubuntu/Debian):**
```bash
# Rust
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh

# Node.js (via nvm recommended)
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.0/install.sh | bash
nvm install 20

# SQLite
sudo apt install sqlite3 libsqlite3-dev
```

## Project Setup

### Clone and Initialize

```bash
# Clone repository
git clone https://github.com/your-org/sail-analytics.git
cd sail-analytics

# Backend setup
cd backend
cargo build
cargo test

# Frontend setup
cd ../frontend
npm install
```

### Directory Structure

```
sail-analytics/
├── backend/
│   ├── Cargo.toml
│   ├── src/
│   │   ├── main.rs
│   │   ├── config.rs
│   │   ├── error.rs
│   │   ├── state.rs
│   │   ├── nmea/
│   │   ├── calculation/
│   │   ├── storage/
│   │   ├── api/
│   │   ├── ws/
│   │   └── analysis/
│   └── migrations/
│       └── 001_initial.sql
├── frontend/
│   ├── package.json
│   ├── svelte.config.js
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   └── src/
│       ├── routes/
│       ├── lib/
│       │   ├── stores/
│       │   ├── calculation/
│       │   ├── components/
│       │   ├── services/
│       │   └── utils/
│       └── app.html
├── docs/
│   └── *.md
├── data/               # Created at runtime
│   └── sailing.db
├── ARCHITECTURE.md
├── IMPLEMENTATION_ROADMAP.md
└── README.md
```

## Running Locally

### Start Backend

```bash
cd backend

# Development (with auto-reload)
cargo watch -x run

# Or standard run
cargo run

# With debug logging
RUST_LOG=sail_analytics=debug cargo run
```

Backend starts on `http://localhost:8080`

### Start Frontend

```bash
cd frontend

# Development server
npm run dev

# Or with host binding (for tablet access)
npm run dev -- --host
```

Frontend starts on `http://localhost:5173`

### Configuration

Create `backend/config.toml`:

```toml
[server]
host = "127.0.0.1"
port = 8080

[database]
path = "./data/sailing.db"

[nmea]
host = "192.168.1.1"  # Your Vesper IP
port = 39150
auto_connect = false
reconnect_interval_secs = 5

[recording]
full_resolution_days = 30
auto_downsample = true
```

## Testing

### Backend Tests

```bash
cd backend

# Run all tests
cargo test

# Run with output
cargo test -- --nocapture

# Run specific test
cargo test test_nmea_parser

# Run with coverage (requires cargo-tarpaulin)
cargo tarpaulin --out Html
```

### Frontend Tests

```bash
cd frontend

# Run unit tests
npm test

# Run with watch
npm test -- --watch

# Run E2E tests
npm run test:e2e
```

### Test Data

**NMEA Simulator:**

For testing without a real boat, use an NMEA simulator:

```bash
# Simple TCP server that sends sample NMEA
cd tools
python nmea_simulator.py --port 39150
```

Or use sample data files:

```bash
# Replay recorded NMEA file
cat test_data/sample_race.nmea | nc localhost 39150
```

**Sample Polar:**

Test polar file at `test_data/sample_polar.pol`:

```
twa/tws	6	8	10	12	16	20
40	4.2	5.1	5.8	6.2	6.8	7.0
45	4.5	5.4	6.1	6.5	7.2	7.4
60	5.0	5.9	6.5	6.9	7.5	7.8
90	5.5	6.4	7.0	7.4	8.0	8.4
120	5.2	6.2	6.9	7.4	8.2	8.7
150	4.5	5.5	6.3	7.0	8.0	8.8
```

## Code Style

### Rust

Follow standard Rust conventions:

```bash
# Format code
cargo fmt

# Lint
cargo clippy

# Check before commit
cargo fmt --check && cargo clippy -- -D warnings
```

Key conventions:
- Use `Result<T, AppError>` for fallible operations
- Prefer `?` over explicit error handling
- Document public APIs with `///` comments
- Keep functions small and focused

### TypeScript/Svelte

```bash
# Format
npm run format

# Lint
npm run lint

# Type check
npm run check
```

Key conventions:
- Use TypeScript strict mode
- Prefer `const` over `let`
- Use Svelte stores for shared state
- Keep components focused (< 200 lines)

## Development Workflow

### Feature Development

1. **Understand the spec**: Read relevant docs in `docs/`
2. **Create branch**: `git checkout -b feature/my-feature`
3. **Implement backend first**: If feature needs API changes
4. **Implement frontend**: Wire up to backend
5. **Write tests**: Unit tests for logic
6. **Manual test**: With simulator or real boat
7. **Create PR**: With description of changes

### Commit Messages

Follow conventional commits:

```
feat: add polar import from ORC certificates
fix: correct TWA calculation for apparent wind
docs: update API documentation for races endpoint
test: add NMEA parser edge case tests
refactor: extract polar interpolation to separate module
```

### Pull Requests

PR description should include:
- What changed
- Why it changed
- How to test
- Screenshots (for UI changes)

## Debugging

### Backend Debugging

```bash
# Verbose logging
RUST_LOG=sail_analytics=trace cargo run

# Debug specific module
RUST_LOG=sail_analytics::nmea=debug cargo run
```

VS Code launch config (`.vscode/launch.json`):
```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "type": "lldb",
      "request": "launch",
      "name": "Debug Backend",
      "cargo": {
        "args": ["build", "--bin=sail-analytics", "--package=sail-analytics"]
      },
      "args": [],
      "cwd": "${workspaceFolder}/backend"
    }
  ]
}
```

### Frontend Debugging

- Use browser DevTools
- Svelte DevTools extension
- Console logging in stores

```typescript
// Debug store values
$: console.log('channels:', $rawChannels);
```

### Database Inspection

```bash
# Open database
sqlite3 data/sailing.db

# Common queries
.tables
.schema races
SELECT * FROM races ORDER BY created_at DESC LIMIT 5;
SELECT COUNT(*) FROM data_full WHERE race_id = 'xxx';
```

## Common Issues

### NMEA Connection Fails

1. Check Vesper is powered on
2. Verify you're on boat WiFi
3. Check IP address in config
4. Try `nc 192.168.1.1 39150` to test raw connection

### Database Locked

SQLite is single-writer. If you see "database locked":
1. Stop any other processes accessing the DB
2. Check for zombie backend processes
3. Delete `sailing.db-wal` and `sailing.db-shm` if corrupt

### Frontend Build Errors

```bash
# Clear caches
rm -rf node_modules .svelte-kit
npm install
```

### Rust Compilation Slow

```bash
# Use mold linker (Linux)
sudo apt install mold
RUSTFLAGS="-C link-arg=-fuse-ld=mold" cargo build

# Or use cranelift backend for dev
cargo +nightly build -Zcodegen-backend=cranelift
```

## Resources

- [Rust Book](https://doc.rust-lang.org/book/)
- [Axum Documentation](https://docs.rs/axum/latest/axum/)
- [SvelteKit Documentation](https://kit.svelte.dev/docs)
- [Tailwind CSS](https://tailwindcss.com/docs)
- [uPlot](https://github.com/leeoniya/uPlot)
- [NMEA 0183 Reference](https://gpsd.gitlab.io/gpsd/NMEA.html)
