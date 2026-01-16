"""API routes for race analysis and replay."""
from fastapi import APIRouter, HTTPException, Query
from typing import Optional, List
from ...storage.database import get_database
from ...analysis.polar_distribution import (
    calculate_polar_distribution,
    calculate_polar_distribution_summary,
    get_twa_histogram,
    get_tws_histogram
)
from ...analysis.gap_analysis import (
    calculate_gap_breakdown,
    get_track_with_performance,
    get_playback_frame,
    get_performance_timeline
)
from ...analysis.polar_enhancement import (
    analyze_polar_performance,
    get_polar_comparison_data
)

router = APIRouter()


def get_db():
    """Get database connection."""
    db = get_database()
    if not db or not db.connection:
        raise HTTPException(status_code=503, detail="Database not available")
    return db.connection


@router.get("/races/{race_id}/polar-distribution")
async def get_polar_distribution(
    race_id: str,
    bucket_twa: int = Query(default=5, ge=1, le=30),
    bucket_tws: int = Query(default=2, ge=1, le=10),
    exclude_maneuvers: bool = True,
    min_tws: float = Query(default=3.0, ge=0),
):
    """
    Get polar distribution data for a race.
    
    Returns aggregated TWA/TWS buckets showing where the boat sailed
    and performance achieved in each bucket.
    """
    try:
        db = get_db()
        result = await calculate_polar_distribution(
            db, race_id, bucket_twa, bucket_tws, exclude_maneuvers, min_tws
        )
        return result
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/races/{race_id}/polar-distribution/summary")
async def get_polar_distribution_summary_endpoint(race_id: str):
    """
    Get polar distribution summary by point of sail.
    
    Returns aggregated stats for upwind, reaching, and downwind.
    """
    try:
        db = get_db()
        result = await calculate_polar_distribution_summary(db, race_id)
        return result
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/races/{race_id}/histograms/twa")
async def get_twa_histogram_endpoint(
    race_id: str,
    bucket_size: int = Query(default=10, ge=5, le=30),
):
    """Get TWA distribution histogram."""
    try:
        db = get_db()
        result = await get_twa_histogram(db, race_id, bucket_size)
        return {"race_id": race_id, "data": result}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/races/{race_id}/histograms/tws")
async def get_tws_histogram_endpoint(
    race_id: str,
    bucket_size: int = Query(default=2, ge=1, le=5),
):
    """Get TWS distribution histogram."""
    try:
        db = get_db()
        result = await get_tws_histogram(db, race_id, bucket_size)
        return {"race_id": race_id, "data": result}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/races/{race_id}/gap-analysis")
async def get_gap_analysis(
    race_id: str,
    planned_distance: Optional[float] = None,
    planned_time: Optional[float] = None,
    expected_speed: Optional[float] = None,
):
    """
    Get gap analysis breakdown for a race.
    
    Decomposes time delta into routing, conditions, and execution factors.
    """
    try:
        db = get_db()
        result = await calculate_gap_breakdown(
            db, race_id, planned_distance, planned_time, expected_speed
        )
        return result.to_dict()
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/races/{race_id}/track")
async def get_race_track(
    race_id: str,
    simplify: bool = True,
    max_points: int = Query(default=1000, ge=100, le=10000),
):
    """
    Get race track with performance data for visualization.
    
    Returns track points with performance coloring info.
    """
    try:
        db = get_db()
        track = await get_track_with_performance(db, race_id, simplify, max_points)
        return {"race_id": race_id, "points": track, "count": len(track)}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/races/{race_id}/playback")
async def get_playback_data(
    race_id: str,
    timestamp: int = Query(..., description="Timestamp in milliseconds"),
):
    """
    Get all metrics at a specific playback timestamp.
    
    Used for race replay synchronization.
    """
    try:
        db = get_db()
        frame = await get_playback_frame(db, race_id, timestamp)
        if not frame:
            raise HTTPException(status_code=404, detail="No data at timestamp")
        return frame
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/races/{race_id}/timeline")
async def get_timeline_data(
    race_id: str,
    metric: str = Query(default="performance_pct", pattern="^(performance_pct|vmg|stw)$"),
    interval: int = Query(default=30, ge=5, le=300),
):
    """
    Get performance timeline for chart visualization.
    
    Returns sampled metric values over time.
    """
    try:
        db = get_db()
        timeline = await get_performance_timeline(db, race_id, metric, interval)
        return {"race_id": race_id, "metric": metric, "data": timeline}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/races/{race_id}/replay-range")
async def get_replay_range(race_id: str):
    """
    Get the time range available for replay.
    
    Returns start and end timestamps.
    """
    try:
        db = get_db()
        cursor = await db.execute(
            """
            SELECT 
                MIN(timestamp) AS start_time,
                MAX(timestamp) AS end_time,
                COUNT(*) AS data_points
            FROM data_full
            WHERE race_id = ?
            """,
            (race_id,)
        )
        row = await cursor.fetchone()
        
        if not row or not row[0]:
            raise HTTPException(status_code=404, detail="No data for race")
        
        return {
            "race_id": race_id,
            "start_time": row[0],
            "end_time": row[1],
            "duration_ms": row[1] - row[0],
            "data_points": row[2]
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ==================== POLAR ENHANCEMENT ====================

@router.get("/polar-enhancement")
async def get_polar_enhancement_suggestions(
    boat_id: str = "default",
    min_samples: int = Query(default=30, ge=10),
    significance_threshold: float = Query(default=3.0, ge=1.0, le=10.0),
):
    """
    Analyze recorded performance to suggest polar refinements.
    
    Returns suggestions for conditions where actual performance differs
    significantly from polar targets.
    """
    try:
        db = get_db()
        report = await analyze_polar_performance(
            db, boat_id, min_samples=min_samples,
            significance_threshold=significance_threshold
        )
        return {
            "boat_id": report.boat_id,
            "total_samples": report.total_samples,
            "conditions_analyzed": report.conditions_analyzed,
            "suggestions": report.suggestions,
            "summary": report.summary
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/polar-comparison")
async def get_polar_comparison(
    boat_id: str = "default",
    tws_values: str = "6,8,10,12,14,16,20",
):
    """
    Get actual performance vs polar comparison data for visualization.
    """
    try:
        db = get_db()
        tws_list = [float(t.strip()) for t in tws_values.split(",")]
        result = await get_polar_comparison_data(db, boat_id, tws_list)
        return result
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
