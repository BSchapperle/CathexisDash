"""API routes for importing and exporting data."""
import io
import csv
import json
import time
import uuid
import logging
from datetime import datetime
from typing import Optional, List
from fastapi import APIRouter, HTTPException, UploadFile, File, Query
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from ...storage.database import get_database
from ...nmea.parser import NmeaParser
from ...calculations import calculate_true_wind, calculate_current
from ...calculations.performance import calculate_vmg, calculate_performance, is_upwind
from ...polar.interpolation import PolarInterpolator

logger = logging.getLogger(__name__)
router = APIRouter()


class ImportResult(BaseModel):
    """Result of an import operation."""
    success: bool
    race_id: Optional[str] = None
    race_name: Optional[str] = None
    data_points: int = 0
    duration_seconds: float = 0
    message: str = ""
    errors: List[str] = []


class GPXWaypoint(BaseModel):
    """GPX waypoint."""
    name: str
    lat: float
    lon: float
    time: Optional[str] = None


class GPXRoute(BaseModel):
    """GPX route."""
    name: str
    waypoints: List[GPXWaypoint]


# ==================== NMEA LOG IMPORT ====================

@router.post("/import/nmea-log", response_model=ImportResult)
async def import_nmea_log(
    file: UploadFile = File(...),
    race_name: Optional[str] = None,
    boat_id: str = "default"
):
    """
    Import an NMEA log file (e.g., from qtVLM or other navigation software).
    
    Creates a new race and imports all data points from the file.
    """
    db = get_database()
    if not db or not db.connection:
        raise HTTPException(status_code=503, detail="Database not available")
    
    if not file.filename:
        raise HTTPException(status_code=400, detail="No file provided")
    
    # Read file content
    try:
        content = await file.read()
        lines = content.decode('utf-8', errors='ignore').splitlines()
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to read file: {e}")
    
    if not lines:
        return ImportResult(success=False, message="File is empty", errors=["No data in file"])
    
    # Create race
    race_id = str(uuid.uuid4())
    race_name = race_name or file.filename.replace('.txt', '').replace('.nmea', '').replace('.log', '')
    created_at = int(time.time())
    
    try:
        await db.connection.execute(
            """
            INSERT INTO races (id, boat_id, name, data_status, created_at, updated_at)
            VALUES (?, ?, ?, 'importing', ?, ?)
            """,
            (race_id, boat_id, race_name, created_at, created_at)
        )
        await db.connection.commit()
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to create race: {e}")
    
    # Parse NMEA data
    parser = NmeaParser()
    data_points = []
    errors = []
    
    # Try to load polar for performance calculations
    interpolator = None
    try:
        from ...api.routes.boats import get_active_interpolator
        interpolator = get_active_interpolator()
    except:
        pass
    
    base_timestamp = None
    line_count = 0
    
    for line_num, line in enumerate(lines, 1):
        line = line.strip()
        if not line or not line.startswith('$'):
            continue
        
        try:
            parser.parse_sentence(line)
            line_count += 1
            
            # Extract data point when we have enough info
            current = parser.current_data
            
            # Get timestamp from NMEA or generate one
            if current.get('timestamp'):
                ts = current['timestamp']
                if base_timestamp is None:
                    base_timestamp = ts
            else:
                # Generate timestamp based on line number (assume ~10Hz)
                ts = time.time() + (line_count * 0.1)
                if base_timestamp is None:
                    base_timestamp = ts
            
            # Only save when we have position data
            if current.get('latitude') and current.get('longitude'):
                # Calculate true wind if we have apparent wind
                tws, twa, twd = None, None, None
                if current.get('aws') and current.get('awa') and current.get('stw') and current.get('hdg'):
                    result = calculate_true_wind(
                        current['aws'], current['awa'],
                        current['stw'], current['hdg']
                    )
                    if result:
                        tws, twa, twd = result
                
                # Calculate performance if we have polar
                target_speed, performance_pct = None, None
                vmg = None
                if tws and twa and current.get('stw'):
                    vmg = calculate_vmg(current['stw'], twa)
                    if interpolator:
                        target_speed = interpolator.get_target_speed(tws, abs(twa))
                        if target_speed:
                            performance_pct = (current['stw'] / target_speed) * 100
                
                # Calculate current if we have SOG/COG
                current_set, current_drift = None, None
                if (current.get('sog') and current.get('cog') and 
                    current.get('stw') and current.get('hdg')):
                    result = calculate_current(
                        current['sog'], current['cog'],
                        current['stw'], current['hdg']
                    )
                    if result:
                        current_set, current_drift = result
                
                data_point = (
                    race_id,
                    int(ts * 1000),  # ms
                    current.get('latitude'),
                    current.get('longitude'),
                    current.get('sog'),
                    current.get('stw'),
                    current.get('cog'),
                    current.get('hdg'),
                    tws,
                    twa,
                    twd,
                    current.get('aws'),
                    current.get('awa'),
                    vmg,
                    target_speed,
                    performance_pct,
                    current_set,
                    current_drift,
                    None,  # heel
                    current.get('depth'),
                    None,  # twa_delta
                    0  # quality_flags
                )
                data_points.append(data_point)
                
        except Exception as e:
            errors.append(f"Line {line_num}: {str(e)}")
            if len(errors) > 100:
                errors.append("... (truncated)")
                break
    
    # Batch insert data points
    if data_points:
        try:
            await db.connection.executemany(
                """
                INSERT INTO data_full (
                    race_id, timestamp, lat, lon, sog, stw, cog, hdg,
                    tws, twa, twd, aws, awa, vmg, target_speed, performance_pct,
                    current_set, current_drift, heel, depth, twa_delta, quality_flags
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                data_points
            )
            await db.connection.commit()
        except Exception as e:
            logger.error(f"Failed to insert data points: {e}")
            errors.append(f"Database insert error: {e}")
    
    # Update race status
    duration = (data_points[-1][1] - data_points[0][1]) / 1000 if len(data_points) > 1 else 0
    try:
        await db.connection.execute(
            """
            UPDATE races SET 
                data_status = 'complete',
                data_points = ?,
                start_time = ?,
                end_time = ?,
                updated_at = ?
            WHERE id = ?
            """,
            (len(data_points), int(base_timestamp) if base_timestamp else created_at,
             int(base_timestamp + duration) if base_timestamp else created_at,
             int(time.time()), race_id)
        )
        await db.connection.commit()
    except Exception as e:
        logger.error(f"Failed to update race: {e}")
    
    return ImportResult(
        success=len(data_points) > 0,
        race_id=race_id,
        race_name=race_name,
        data_points=len(data_points),
        duration_seconds=duration,
        message=f"Imported {len(data_points)} data points from {line_count} NMEA sentences",
        errors=errors[:10]  # Limit errors returned
    )


# ==================== GPX IMPORT ====================

@router.post("/import/gpx-route", response_model=GPXRoute)
async def import_gpx_route(
    file: UploadFile = File(...),
    race_id: Optional[str] = None
):
    """
    Import a GPX route file.
    
    Extracts waypoints from the GPX file.
    """
    if not file.filename:
        raise HTTPException(status_code=400, detail="No file provided")
    
    try:
        content = await file.read()
        content_str = content.decode('utf-8', errors='ignore')
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to read file: {e}")
    
    # Parse GPX (simplified - would use a proper XML parser in production)
    import re
    
    waypoints = []
    
    # Extract route name
    name_match = re.search(r'<name>([^<]+)</name>', content_str)
    route_name = name_match.group(1) if name_match else file.filename.replace('.gpx', '')
    
    # Extract waypoints from <rtept> or <wpt> tags
    wpt_pattern = r'<(?:rtept|wpt)\s+lat="([^"]+)"\s+lon="([^"]+)"[^>]*>.*?(?:<name>([^<]*)</name>)?.*?</(?:rtept|wpt)>'
    matches = re.findall(wpt_pattern, content_str, re.DOTALL)
    
    for i, match in enumerate(matches):
        lat, lon, name = match
        waypoints.append(GPXWaypoint(
            name=name or f"WPT{i+1}",
            lat=float(lat),
            lon=float(lon)
        ))
    
    # Also try track points if no route points found
    if not waypoints:
        trkpt_pattern = r'<trkpt\s+lat="([^"]+)"\s+lon="([^"]+)"'
        matches = re.findall(trkpt_pattern, content_str)
        
        # Sample track points (every 100th point for a route)
        for i, match in enumerate(matches[::100]):
            lat, lon = match
            waypoints.append(GPXWaypoint(
                name=f"TRK{i+1}",
                lat=float(lat),
                lon=float(lon)
            ))
    
    if not waypoints:
        raise HTTPException(status_code=400, detail="No waypoints found in GPX file")
    
    # Store in database if race_id provided
    if race_id:
        db = get_database()
        if db and db.connection:
            try:
                route_id = str(uuid.uuid4())
                await db.connection.execute(
                    """
                    INSERT INTO planned_routes (id, race_id, name, source, imported_at, waypoints_json)
                    VALUES (?, ?, ?, 'gpx', ?, ?)
                    """,
                    (route_id, race_id, route_name, int(time.time()),
                     json.dumps([w.dict() for w in waypoints]))
                )
                await db.connection.commit()
            except Exception as e:
                logger.error(f"Failed to save route: {e}")
    
    return GPXRoute(name=route_name, waypoints=waypoints)


# ==================== EXPORT ====================

@router.get("/export/races/{race_id}/csv")
async def export_race_csv(
    race_id: str,
    include_all_fields: bool = False
):
    """
    Export race data as CSV.
    """
    db = get_database()
    if not db or not db.connection:
        raise HTTPException(status_code=503, detail="Database not available")
    
    # Get race info
    cursor = await db.connection.execute(
        "SELECT name FROM races WHERE id = ?", (race_id,)
    )
    race = await cursor.fetchone()
    if not race:
        raise HTTPException(status_code=404, detail="Race not found")
    
    # Get data
    if include_all_fields:
        cursor = await db.connection.execute(
            "SELECT * FROM data_full WHERE race_id = ? ORDER BY timestamp",
            (race_id,)
        )
    else:
        cursor = await db.connection.execute(
            """
            SELECT timestamp, lat, lon, sog, cog, stw, hdg, tws, twa, twd, 
                   aws, awa, vmg, target_speed, performance_pct
            FROM data_full WHERE race_id = ? ORDER BY timestamp
            """,
            (race_id,)
        )
    
    rows = await cursor.fetchall()
    
    if not rows:
        raise HTTPException(status_code=404, detail="No data for race")
    
    # Generate CSV
    output = io.StringIO()
    writer = csv.writer(output)
    
    # Header
    if include_all_fields:
        columns = ['timestamp', 'lat', 'lon', 'sog', 'stw', 'cog', 'hdg', 
                   'tws', 'twa', 'twd', 'aws', 'awa', 'vmg', 'target_speed',
                   'performance_pct', 'current_set', 'current_drift', 'heel', 'depth']
    else:
        columns = ['timestamp', 'lat', 'lon', 'sog', 'cog', 'stw', 'hdg',
                   'tws', 'twa', 'twd', 'aws', 'awa', 'vmg', 'target_speed', 'performance_pct']
    
    writer.writerow(columns)
    
    # Data rows
    for row in rows:
        writer.writerow(row[1:len(columns)+1] if include_all_fields else row)
    
    output.seek(0)
    
    filename = f"{race[0].replace(' ', '_')}_data.csv"
    return StreamingResponse(
        io.BytesIO(output.getvalue().encode()),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


@router.get("/export/races/{race_id}/gpx")
async def export_race_gpx(race_id: str):
    """
    Export race track as GPX.
    """
    db = get_database()
    if not db or not db.connection:
        raise HTTPException(status_code=503, detail="Database not available")
    
    # Get race info
    cursor = await db.connection.execute(
        "SELECT name, start_time FROM races WHERE id = ?", (race_id,)
    )
    race = await cursor.fetchone()
    if not race:
        raise HTTPException(status_code=404, detail="Race not found")
    
    # Get track data (sampled for reasonable file size)
    cursor = await db.connection.execute(
        """
        SELECT timestamp, lat, lon, stw, tws, twa, performance_pct
        FROM data_full 
        WHERE race_id = ? AND lat IS NOT NULL AND lon IS NOT NULL
        ORDER BY timestamp
        """,
        (race_id,)
    )
    rows = await cursor.fetchall()
    
    if not rows:
        raise HTTPException(status_code=404, detail="No track data for race")
    
    # Sample to max 5000 points
    sample_rate = max(1, len(rows) // 5000)
    sampled = rows[::sample_rate]
    
    # Generate GPX
    gpx = f'''<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="CathexisDash"
     xmlns="http://www.topografix.com/GPX/1/1"
     xmlns:sail="http://cathexisdash.com/gpx/sail/1">
  <metadata>
    <name>{race[0]}</name>
    <time>{datetime.fromtimestamp(race[1] or time.time()).isoformat()}Z</time>
  </metadata>
  <trk>
    <name>{race[0]}</name>
    <trkseg>
'''
    
    for row in sampled:
        ts, lat, lon, stw, tws, twa, perf = row
        dt = datetime.fromtimestamp(ts / 1000)
        gpx += f'''      <trkpt lat="{lat}" lon="{lon}">
        <time>{dt.isoformat()}Z</time>
        <extensions>
          <sail:stw>{stw or 0:.1f}</sail:stw>
          <sail:tws>{tws or 0:.1f}</sail:tws>
          <sail:twa>{twa or 0:.0f}</sail:twa>
          <sail:performance>{perf or 0:.0f}</sail:performance>
        </extensions>
      </trkpt>
'''
    
    gpx += '''    </trkseg>
  </trk>
</gpx>'''
    
    filename = f"{race[0].replace(' ', '_')}_track.gpx"
    return StreamingResponse(
        io.BytesIO(gpx.encode()),
        media_type="application/gpx+xml",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


@router.get("/export/races/{race_id}/json")
async def export_race_json(race_id: str):
    """
    Export full race data as JSON.
    """
    db = get_database()
    if not db or not db.connection:
        raise HTTPException(status_code=503, detail="Database not available")
    
    # Get race info
    cursor = await db.connection.execute(
        "SELECT * FROM races WHERE id = ?", (race_id,)
    )
    race = await cursor.fetchone()
    if not race:
        raise HTTPException(status_code=404, detail="Race not found")
    
    # Get all data
    cursor = await db.connection.execute(
        """
        SELECT timestamp, lat, lon, sog, stw, cog, hdg, tws, twa, twd,
               aws, awa, vmg, target_speed, performance_pct, current_set, current_drift
        FROM data_full WHERE race_id = ? ORDER BY timestamp
        """,
        (race_id,)
    )
    rows = await cursor.fetchall()
    
    # Build JSON
    data = {
        "race": {
            "id": race[0],
            "name": race[2],
            "start_time": race[5],
            "end_time": race[6],
            "data_points": race[13] if len(race) > 13 else len(rows),
        },
        "track": [
            {
                "timestamp": row[0],
                "lat": row[1],
                "lon": row[2],
                "sog": row[3],
                "stw": row[4],
                "cog": row[5],
                "hdg": row[6],
                "tws": row[7],
                "twa": row[8],
                "twd": row[9],
                "aws": row[10],
                "awa": row[11],
                "vmg": row[12],
                "target_speed": row[13],
                "performance_pct": row[14],
                "current_set": row[15],
                "current_drift": row[16],
            }
            for row in rows
        ]
    }
    
    filename = f"{race[2].replace(' ', '_')}_full.json"
    return StreamingResponse(
        io.BytesIO(json.dumps(data, indent=2).encode()),
        media_type="application/json",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )
