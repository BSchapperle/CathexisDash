"""Polar distribution aggregation for race analysis."""
import math
from typing import List, Dict, Optional
from dataclasses import dataclass, asdict
import logging

logger = logging.getLogger(__name__)


@dataclass
class PolarDistributionBucket:
    """A bucket for aggregated polar data."""
    twa_min: float
    twa_max: float
    tws_min: float
    tws_max: float
    sample_count: int
    total_time_seconds: float
    avg_stw: float
    min_stw: float
    max_stw: float
    std_stw: float
    avg_performance_pct: Optional[float]
    min_performance_pct: Optional[float]
    max_performance_pct: Optional[float]
    target_speed: Optional[float]

    def to_dict(self):
        return asdict(self)


@dataclass
class PolarDistributionSummary:
    """Summary of polar distribution by point of sail."""
    time_seconds: float
    avg_twa: float
    optimal_twa: Optional[float]
    avg_performance_pct: Optional[float]
    twa_delta_avg: Optional[float] = None


async def calculate_polar_distribution(
    db,
    race_id: str,
    bucket_twa: int = 5,
    bucket_tws: int = 2,
    exclude_maneuvers: bool = True,
    min_tws: float = 3.0,
    data_rate_hz: float = 10.0
) -> Dict:
    """
    Calculate polar distribution from race data.
    
    Args:
        db: Database connection
        race_id: Race ID to analyze
        bucket_twa: TWA bucket size in degrees
        bucket_tws: TWS bucket size in knots
        exclude_maneuvers: Whether to exclude maneuver periods
        min_tws: Minimum TWS to include
        data_rate_hz: Data recording rate (for time calculation)
    
    Returns:
        Dictionary with distribution data
    """
    # Build query
    quality_filter = "AND (quality_flags & 16) = 0" if exclude_maneuvers else ""
    
    query = f"""
        SELECT 
            CAST(FLOOR(ABS(twa) / {bucket_twa}) * {bucket_twa} AS INTEGER) AS twa_bucket,
            CAST(FLOOR(tws / {bucket_tws}) * {bucket_tws} AS INTEGER) AS tws_bucket,
            COUNT(*) AS sample_count,
            AVG(stw) AS avg_stw,
            MIN(stw) AS min_stw,
            MAX(stw) AS max_stw,
            AVG(performance_pct) AS avg_performance_pct,
            MIN(performance_pct) AS min_performance_pct,
            MAX(performance_pct) AS max_performance_pct,
            AVG(target_speed) AS target_speed
        FROM data_full
        WHERE race_id = ?
            AND tws > ?
            AND twa IS NOT NULL
            AND stw IS NOT NULL
            {quality_filter}
        GROUP BY twa_bucket, tws_bucket
        ORDER BY twa_bucket, tws_bucket
    """
    
    cursor = await db.execute(query, (race_id, min_tws))
    rows = await cursor.fetchall()
    
    buckets = []
    total_samples = 0
    tws_values = []
    twa_values = []
    
    for row in rows:
        twa_bucket = row['twa_bucket']
        tws_bucket = row['tws_bucket']
        sample_count = row['sample_count']
        
        # Calculate standard deviation (need separate query or approximate)
        std_stw = 0.0  # Simplified - would need more complex query
        
        bucket = PolarDistributionBucket(
            twa_min=twa_bucket,
            twa_max=twa_bucket + bucket_twa,
            tws_min=tws_bucket,
            tws_max=tws_bucket + bucket_tws,
            sample_count=sample_count,
            total_time_seconds=sample_count / data_rate_hz,
            avg_stw=row['avg_stw'] or 0,
            min_stw=row['min_stw'] or 0,
            max_stw=row['max_stw'] or 0,
            std_stw=std_stw,
            avg_performance_pct=row['avg_performance_pct'],
            min_performance_pct=row['min_performance_pct'],
            max_performance_pct=row['max_performance_pct'],
            target_speed=row['target_speed']
        )
        buckets.append(bucket)
        total_samples += sample_count
        
        if tws_bucket > 0:
            tws_values.extend([tws_bucket] * sample_count)
        if twa_bucket > 0:
            twa_values.extend([twa_bucket] * sample_count)
    
    # Calculate ranges
    tws_range = [min(tws_values) if tws_values else 0, 
                 max(tws_values) if tws_values else 0]
    twa_range = [min(twa_values) if twa_values else 0,
                 max(twa_values) if twa_values else 0]
    
    return {
        "race_id": race_id,
        "total_time_seconds": total_samples / data_rate_hz,
        "total_samples": total_samples,
        "tws_range": tws_range,
        "twa_range": twa_range,
        "bucket_twa": bucket_twa,
        "bucket_tws": bucket_tws,
        "buckets": [b.to_dict() for b in buckets]
    }


async def calculate_polar_distribution_summary(
    db,
    race_id: str,
    upwind_threshold: float = 60,
    downwind_threshold: float = 120
) -> Dict:
    """
    Calculate summary statistics by point of sail.
    
    Args:
        db: Database connection
        race_id: Race ID
        upwind_threshold: TWA below this is upwind
        downwind_threshold: TWA above this is downwind
    """
    # Upwind stats
    upwind_query = """
        SELECT 
            COUNT(*) AS sample_count,
            AVG(ABS(twa)) AS avg_twa,
            AVG(performance_pct) AS avg_performance_pct,
            AVG(optimal_twa) AS optimal_twa
        FROM data_full
        WHERE race_id = ? AND ABS(twa) < ? AND tws > 3
    """
    cursor = await db.execute(upwind_query, (race_id, upwind_threshold))
    upwind = await cursor.fetchone()
    
    # Reaching stats
    reaching_query = """
        SELECT 
            COUNT(*) AS sample_count,
            AVG(ABS(twa)) AS avg_twa,
            AVG(performance_pct) AS avg_performance_pct
        FROM data_full
        WHERE race_id = ? AND ABS(twa) >= ? AND ABS(twa) <= ? AND tws > 3
    """
    cursor = await db.execute(reaching_query, (race_id, upwind_threshold, downwind_threshold))
    reaching = await cursor.fetchone()
    
    # Downwind stats
    downwind_query = """
        SELECT 
            COUNT(*) AS sample_count,
            AVG(ABS(twa)) AS avg_twa,
            AVG(performance_pct) AS avg_performance_pct,
            AVG(optimal_twa) AS optimal_twa
        FROM data_full
        WHERE race_id = ? AND ABS(twa) > ? AND tws > 3
    """
    cursor = await db.execute(downwind_query, (race_id, downwind_threshold))
    downwind = await cursor.fetchone()
    
    data_rate = 10.0  # Hz
    
    result = {
        "upwind": {
            "time_seconds": (upwind['sample_count'] or 0) / data_rate,
            "avg_twa": upwind['avg_twa'],
            "optimal_twa": upwind['optimal_twa'],
            "avg_performance_pct": upwind['avg_performance_pct'],
            "twa_delta_avg": (upwind['avg_twa'] - upwind['optimal_twa']) if upwind['avg_twa'] and upwind['optimal_twa'] else None
        } if upwind['sample_count'] else None,
        "reaching": {
            "time_seconds": (reaching['sample_count'] or 0) / data_rate,
            "avg_twa": reaching['avg_twa'],
            "avg_performance_pct": reaching['avg_performance_pct']
        } if reaching['sample_count'] else None,
        "downwind": {
            "time_seconds": (downwind['sample_count'] or 0) / data_rate,
            "avg_twa": downwind['avg_twa'],
            "optimal_twa": downwind['optimal_twa'],
            "avg_performance_pct": downwind['avg_performance_pct'],
            "twa_delta_avg": (downwind['avg_twa'] - downwind['optimal_twa']) if downwind['avg_twa'] and downwind['optimal_twa'] else None
        } if downwind['sample_count'] else None
    }
    
    return result


async def get_twa_histogram(db, race_id: str, bucket_size: int = 10) -> List[Dict]:
    """Get TWA distribution histogram."""
    query = f"""
        SELECT 
            CAST(FLOOR(ABS(twa) / {bucket_size}) * {bucket_size} AS INTEGER) AS twa_bucket,
            COUNT(*) AS sample_count
        FROM data_full
        WHERE race_id = ? AND twa IS NOT NULL AND tws > 3
        GROUP BY twa_bucket
        ORDER BY twa_bucket
    """
    cursor = await db.execute(query, (race_id,))
    rows = await cursor.fetchall()
    
    return [
        {
            "twa_min": row['twa_bucket'],
            "twa_max": row['twa_bucket'] + bucket_size,
            "count": row['sample_count'],
            "time_seconds": row['sample_count'] / 10.0
        }
        for row in rows
    ]


async def get_tws_histogram(db, race_id: str, bucket_size: int = 2) -> List[Dict]:
    """Get TWS distribution histogram."""
    query = f"""
        SELECT 
            CAST(FLOOR(tws / {bucket_size}) * {bucket_size} AS INTEGER) AS tws_bucket,
            COUNT(*) AS sample_count
        FROM data_full
        WHERE race_id = ? AND tws IS NOT NULL AND tws > 0
        GROUP BY tws_bucket
        ORDER BY tws_bucket
    """
    cursor = await db.execute(query, (race_id,))
    rows = await cursor.fetchall()
    
    return [
        {
            "tws_min": row['tws_bucket'],
            "tws_max": row['tws_bucket'] + bucket_size,
            "count": row['sample_count'],
            "time_seconds": row['sample_count'] / 10.0
        }
        for row in rows
    ]
