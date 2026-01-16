"""Gap analysis calculations for race performance breakdown."""
import math
from typing import List, Dict, Optional
from dataclasses import dataclass, asdict
import logging

logger = logging.getLogger(__name__)


@dataclass
class GapBreakdown:
    """Breakdown of time lost/gained in a race or leg."""
    total_delta_seconds: float  # Positive = behind, negative = ahead
    routing_delta_seconds: float  # Extra distance sailed
    conditions_delta_seconds: float  # Wind different than expected
    execution_delta_seconds: float  # Below/above polar
    residual_seconds: float  # Unattributed
    
    routing_pct: float
    conditions_pct: float
    execution_pct: float
    
    # Context
    actual_distance_nm: float
    planned_distance_nm: float
    actual_time_seconds: float
    planned_time_seconds: Optional[float]
    
    avg_actual_speed: float
    avg_target_speed: float
    avg_performance_pct: float
    
    def to_dict(self):
        return asdict(self)


@dataclass
class LegSummary:
    """Summary statistics for a race leg."""
    leg_number: int
    leg_type: str  # 'upwind', 'downwind', 'reaching'
    start_time: int
    end_time: int
    duration_seconds: float
    distance_nm: float
    
    avg_stw: float
    avg_sog: float
    avg_tws: float
    avg_twa: float
    avg_performance_pct: float
    
    tack_count: int
    gybe_count: int
    
    gap_breakdown: Optional[GapBreakdown] = None


async def calculate_gap_breakdown(
    db,
    race_id: str,
    planned_distance_nm: Optional[float] = None,
    planned_time_seconds: Optional[float] = None,
    expected_target_speed: Optional[float] = None
) -> GapBreakdown:
    """
    Calculate gap breakdown for a race.
    
    Decomposes time delta into:
    - Routing: Extra distance sailed
    - Conditions: Wind different than forecast
    - Execution: Below/above polar performance
    
    Args:
        db: Database connection
        race_id: Race to analyze
        planned_distance_nm: Expected distance (rhumb line or from route plan)
        planned_time_seconds: Expected time from routing
        expected_target_speed: Expected polar target (from forecast conditions)
    """
    # Get race actual data
    query = """
        SELECT 
            MIN(timestamp) AS start_time,
            MAX(timestamp) AS end_time,
            COUNT(*) AS sample_count,
            AVG(stw) AS avg_stw,
            AVG(sog) AS avg_sog,
            AVG(target_speed) AS avg_target_speed,
            AVG(performance_pct) AS avg_performance_pct,
            SUM(sog) / 36000.0 AS approx_distance_nm
        FROM data_full
        WHERE race_id = ?
    """
    cursor = await db.execute(query, (race_id,))
    stats = await cursor.fetchone()
    
    if not stats or not stats['sample_count']:
        return GapBreakdown(
            total_delta_seconds=0, routing_delta_seconds=0,
            conditions_delta_seconds=0, execution_delta_seconds=0,
            residual_seconds=0, routing_pct=0, conditions_pct=0, execution_pct=0,
            actual_distance_nm=0, planned_distance_nm=planned_distance_nm or 0,
            actual_time_seconds=0, planned_time_seconds=planned_time_seconds,
            avg_actual_speed=0, avg_target_speed=0, avg_performance_pct=0
        )
    
    # Calculate actual values
    actual_time_seconds = (stats['end_time'] - stats['start_time']) / 1000.0  # ms to s
    actual_distance_nm = stats['approx_distance_nm'] or 0
    avg_actual_speed = stats['avg_stw'] or 0
    avg_target_speed = stats['avg_target_speed'] or avg_actual_speed
    avg_performance_pct = stats['avg_performance_pct'] or 100
    
    # Use provided planned values or defaults
    if planned_distance_nm is None:
        planned_distance_nm = actual_distance_nm * 0.95  # Assume 5% extra typical
    
    if expected_target_speed is None:
        expected_target_speed = avg_target_speed
    
    if planned_time_seconds is None and expected_target_speed > 0:
        planned_time_seconds = (planned_distance_nm / expected_target_speed) * 3600
    
    planned_time_seconds = planned_time_seconds or actual_time_seconds
    
    # Calculate deltas
    total_delta = actual_time_seconds - planned_time_seconds
    
    # 1. Routing delta: Extra distance sailed
    extra_distance = actual_distance_nm - planned_distance_nm
    if avg_target_speed > 0:
        routing_delta = (extra_distance / avg_target_speed) * 3600
    else:
        routing_delta = 0
    
    # 2. Conditions delta: Target speed different than expected
    if expected_target_speed > 0 and avg_target_speed > 0:
        speed_diff = avg_target_speed - expected_target_speed
        conditions_delta = -1 * (speed_diff / avg_target_speed) * actual_time_seconds
    else:
        conditions_delta = 0
    
    # 3. Execution delta: Below/above polar performance
    if avg_performance_pct and avg_target_speed > 0:
        performance_ratio = avg_performance_pct / 100.0
        if performance_ratio < 1.0:
            execution_delta = actual_time_seconds * (1 - performance_ratio)
        else:
            execution_delta = -1 * actual_time_seconds * (performance_ratio - 1)
    else:
        execution_delta = 0
    
    # Residual (unattributed)
    residual = total_delta - (routing_delta + conditions_delta + execution_delta)
    
    # Calculate percentages
    abs_total = abs(total_delta) if abs(total_delta) > 0 else 1
    routing_pct = (abs(routing_delta) / abs_total) * 100 if total_delta != 0 else 0
    conditions_pct = (abs(conditions_delta) / abs_total) * 100 if total_delta != 0 else 0
    execution_pct = (abs(execution_delta) / abs_total) * 100 if total_delta != 0 else 0
    
    return GapBreakdown(
        total_delta_seconds=total_delta,
        routing_delta_seconds=routing_delta,
        conditions_delta_seconds=conditions_delta,
        execution_delta_seconds=execution_delta,
        residual_seconds=residual,
        routing_pct=routing_pct,
        conditions_pct=conditions_pct,
        execution_pct=execution_pct,
        actual_distance_nm=actual_distance_nm,
        planned_distance_nm=planned_distance_nm,
        actual_time_seconds=actual_time_seconds,
        planned_time_seconds=planned_time_seconds,
        avg_actual_speed=avg_actual_speed,
        avg_target_speed=avg_target_speed,
        avg_performance_pct=avg_performance_pct
    )


async def get_track_with_performance(
    db,
    race_id: str,
    simplify: bool = True,
    max_points: int = 1000
) -> List[Dict]:
    """
    Get track data with performance metrics for visualization.
    
    Returns GeoJSON-compatible track with performance coloring.
    """
    # Get total count for sampling
    count_cursor = await db.execute(
        "SELECT COUNT(*) as cnt FROM data_full WHERE race_id = ?", (race_id,)
    )
    count_row = await count_cursor.fetchone()
    total_count = count_row['cnt'] if count_row else 0
    
    # Calculate sampling interval
    sample_interval = max(1, total_count // max_points) if simplify and total_count > max_points else 1
    
    query = f"""
        SELECT 
            timestamp,
            lat,
            lon,
            stw,
            sog,
            hdg,
            cog,
            tws,
            twa,
            twd,
            performance_pct,
            target_speed,
            vmg
        FROM data_full
        WHERE race_id = ?
            AND lat IS NOT NULL
            AND lon IS NOT NULL
        ORDER BY timestamp
    """
    
    cursor = await db.execute(query, (race_id,))
    rows = await cursor.fetchall()
    
    track = []
    for i, row in enumerate(rows):
        if i % sample_interval != 0:
            continue
            
        # Determine performance color
        perf = row['performance_pct']
        if perf is not None:
            if perf >= 105:
                color = '#00ff88'  # Excellent
            elif perf >= 100:
                color = '#88ff00'  # Good
            elif perf >= 95:
                color = '#ffff00'  # OK
            elif perf >= 90:
                color = '#ff8800'  # Below
            elif perf >= 85:
                color = '#ff4400'  # Poor
            else:
                color = '#ff0000'  # Very poor
        else:
            color = '#666666'  # Unknown
        
        # Determine point of sail
        twa = row['twa']
        if twa is not None:
            abs_twa = abs(twa)
            if abs_twa < 60:
                point_of_sail = 'upwind'
            elif abs_twa > 120:
                point_of_sail = 'downwind'
            else:
                point_of_sail = 'reaching'
        else:
            point_of_sail = 'unknown'
        
        track.append({
            "timestamp": row['timestamp'],
            "lat": row['lat'],
            "lon": row['lon'],
            "stw": row['stw'],
            "sog": row['sog'],
            "hdg": row['hdg'],
            "cog": row['cog'],
            "tws": row['tws'],
            "twa": row['twa'],
            "twd": row['twd'],
            "performance_pct": perf,
            "target_speed": row['target_speed'],
            "vmg": row['vmg'],
            "color": color,
            "point_of_sail": point_of_sail
        })
    
    return track


async def get_playback_frame(db, race_id: str, timestamp: int) -> Optional[Dict]:
    """
    Get all metrics at a specific playback timestamp.
    
    Args:
        db: Database connection
        race_id: Race ID
        timestamp: Unix timestamp in milliseconds
    """
    # Find closest data point
    query = """
        SELECT *
        FROM data_full
        WHERE race_id = ?
        ORDER BY ABS(timestamp - ?)
        LIMIT 1
    """
    cursor = await db.execute(query, (race_id, timestamp))
    row = await cursor.fetchone()
    
    if not row:
        return None
    
    return dict(row)


async def get_performance_timeline(
    db,
    race_id: str,
    metric: str = 'performance_pct',
    sample_interval_seconds: int = 30
) -> List[Dict]:
    """
    Get performance over time for timeline visualization.
    
    Args:
        db: Database connection
        race_id: Race ID
        metric: Which metric to return ('performance_pct', 'vmg', 'stw')
        sample_interval_seconds: Sampling interval
    """
    sample_interval_ms = sample_interval_seconds * 1000
    
    query = f"""
        SELECT 
            (timestamp / {sample_interval_ms}) * {sample_interval_ms} AS time_bucket,
            AVG({metric}) AS value,
            AVG(stw) AS avg_stw,
            AVG(tws) AS avg_tws,
            MIN({metric}) AS min_value,
            MAX({metric}) AS max_value
        FROM data_full
        WHERE race_id = ?
        GROUP BY time_bucket
        ORDER BY time_bucket
    """
    
    cursor = await db.execute(query, (race_id,))
    rows = await cursor.fetchall()
    
    return [
        {
            "timestamp": row['time_bucket'],
            "value": row['value'],
            "avg_stw": row['avg_stw'],
            "avg_tws": row['avg_tws'],
            "min_value": row['min_value'],
            "max_value": row['max_value']
        }
        for row in rows
    ]
