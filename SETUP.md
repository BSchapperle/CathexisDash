# CathexisDash - Setup Guide

## Phase 1: Core Data Pipeline

This guide will help you set up and run the sailing analytics platform.

## Prerequisites

- Python 3.11+
- Node.js 18+
- npm or yarn

## Backend Setup

1. **Navigate to backend directory:**
   ```bash
   cd backend
   ```

2. **Create virtual environment:**
   ```bash
   python -m venv venv
   source venv/bin/activate  # On Windows: venv\Scripts\activate
   ```

3. **Install dependencies:**
   ```bash
   pip install -r requirements.txt
   ```

4. **Configure environment:**
   
   For file replay mode (development):
   ```bash
   export NMEA_REPLAY_FILE=../test_data/cathexis_nmea_short.txt
   ```
   
   Or create a `.env` file in the `backend/` directory:
   ```
   NMEA_REPLAY_FILE=../test_data/cathexis_nmea_short.txt
   SERVER_HOST=0.0.0.0
   SERVER_PORT=8000
   ```

5. **Run the backend:**
   ```bash
   uvicorn app.main:app --reload --port 8000
   ```

   The API will be available at `http://localhost:8000`
   - API docs: `http://localhost:8000/docs`
   - WebSocket: `ws://localhost:8000/api/ws/live`

## Frontend Setup

1. **Navigate to frontend directory:**
   ```bash
   cd frontend
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Run the development server:**
   ```bash
   npm run dev
   ```

   The frontend will be available at `http://localhost:5173`

## Testing

1. Start the backend first (with file replay mode enabled)
2. Start the frontend
3. Open `http://localhost:5173` in your browser
4. You should see the dashboard with live data from the NMEA file replay

## File Replay Mode

The backend supports file replay mode for development. Set the `NMEA_REPLAY_FILE` environment variable to point to an NMEA file:

```bash
export NMEA_REPLAY_FILE=../test_data/cathexis_nmea_short.txt
```

The file will be replayed at approximately 10Hz (0.1s per line).

## Live NMEA Connection

To connect to a live NMEA source (e.g., Vesper XB8000):

1. Set the NMEA host and port:
   ```bash
   export NMEA_HOST=192.168.1.1
   export NMEA_PORT=39150
   ```

2. Make sure `NMEA_REPLAY_FILE` is not set

3. The backend will automatically connect and attempt reconnection if the connection is lost.

## Project Structure

```
CathexisDash/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI application
│   │   ├── config.py            # Configuration
│   │   ├── models.py            # Pydantic models
│   │   ├── nmea/                # NMEA parsing
│   │   ├── api/                 # API routes
│   │   └── services/            # State & broadcast
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── pages/               # Page components
│   │   ├── components/          # React components
│   │   ├── hooks/               # Custom hooks
│   │   ├── stores/              # Zustand stores
│   │   └── types/               # TypeScript types
│   └── package.json
└── test_data/                   # NMEA sample files
```

## Next Steps

Once Phase 1 is working, proceed to Phase 2: Calculations & Polar Integration.

See `IMPLEMENTATION_ROADMAP.md` for the full development plan.
