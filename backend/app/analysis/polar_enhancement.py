"""Polar enhancement - suggest refinements based on recorded data."""
import math
from typing import List, Dict, Optional, Tuple
from dataclasses import dataclass, asdict
import logging

logger = logging.getLogger(__name__)


@dataclass
class PolarSuggestion:
    """A suggested polar refinement."""
    tws: float
    twa: float
    current_target: float
    suggested_target: float
    delta: float  # positive = faster than polar
    delta_pct: float
    confidence: float  # 0-1 based on sample count
    sample_count: int
    avg_actual_speed: float
    std_dev: float
    reasoning: str


@dataclass
class PolarEnhancementReport:
    """Report of polar enhancement suggestions."""
    boat_id: str
    total_samples: int
    conditions_analyzed: int
    suggestions: List[PolarSuggestion]
    summary: Dict


async def analyze_polar_performance(
    db,
    boat_id: str = "default",
    min_samples: int = 30,
    min_tws: float = 4.0,
    max_tws: float = 25.0,
    tws_bucket_size: float = 2.0,
    twa_bucket_size: float = 5.0,
    significance_threshold: float = 3.0  # % difference to suggest
) -> PolarEnhancementReport:
    """
    Analyze recorded performance data to suggest polar refinements.
    
    Args:
        db: Database connection
        boat_id: Boat ID to analyze
        min_samples: Minimum samples required for a suggestion
        min_tws: Minimum TWS to consider
        max_tws: Maximum TWS to consider
        tws_bucket_size: TWS bucket size in knots
        twa_bucket_size: TWA bucket size in degrees
        significance_threshold: Minimum % difference to suggest change
    
    Returns:
        PolarEnhancementReport with suggestions
    """
    # Query aggregated performance data
    query = """
        SELECT 
            FLOOR(tws / ?) * ? AS tws_bucket,
            FLOOR(ABS(twa) / ?) * ? AS twa_bucket,
            COUNT(*) AS sample_count,
            AVG(stw) AS avg_stw,
            AVG(target_speed) AS avg_target,
            AVG(performance_pct) AS avg_perf,
            MIN(stw) AS min_stw,
            MAX(stw) AS max_stw
        FROM data_full
        WHERE 
            tws >= ? AND tws <= ?
            AND ABS(twa) >= 25 AND ABS(twa) <= 180
            AND stw > 1
            AND target_speed IS NOT NULL
            AND performance_pct IS NOT NULL
            AND (quality_flags & 16) = 0
        GROUP BY tws_bucket, twa_bucket
        HAVING COUNT(*) >= ?
        ORDER BY tws_bucket, twa_bucket
    """
    
    cursor = await db.execute(
        query,
        (tws_bucket_size, tws_bucket_size, twa_bucket_size, twa_bucket_size,
         min_tws, max_tws, min_samples)
    )
    rows = await cursor.fetchall()
    
    suggestions = []
    total_samples = 0
    faster_count = 0
    slower_count = 0
    
    for row in rows:
        tws_bucket = row[0]
        twa_bucket = row[1]
        sample_count = row[2]
        avg_stw = row[3]
        avg_target = row[4]
        avg_perf = row[5]
        min_stw = row[6]
        max_stw = row[7]
        
        total_samples += sample_count
        
        if avg_target is None or avg_target <= 0:
            continue
        
        # Calculate delta
        delta = avg_stw - avg_target
        delta_pct = (delta / avg_target) * 100
        
        # Calculate standard deviation estimate from min/max
        std_dev = (max_stw - min_stw) / 4.0  # Rough estimate
        
        # Confidence based on sample count (higher samples = more confidence)
        confidence = min(1.0, sample_count / 200)
        
        # Only suggest if significant and consistent
        if abs(delta_pct) >= significance_threshold and confidence >= 0.3:
            if delta_pct > 0:
                faster_count += 1
                reasoning = f"Consistently faster ({delta_pct:.1f}%) than target in {sample_count} samples"
            else:
                slower_count += 1
                reasoning = f"Consistently slower ({delta_pct:.1f}%) than target - may indicate optimistic polar"
            
            suggestion = PolarSuggestion(
                tws=tws_bucket + tws_bucket_size / 2,
                twa=twa_bucket + twa_bucket_size / 2,
                current_target=avg_target,
                suggested_target=avg_stw,
                delta=delta,
                delta_pct=delta_pct,
                confidence=confidence,
                sample_count=sample_count,
                avg_actual_speed=avg_stw,
                std_dev=std_dev,
                reasoning=reasoning
            )
            suggestions.append(suggestion)
    
    # Sort by confidence and delta magnitude
    suggestions.sort(key=lambda s: s.confidence * abs(s.delta_pct), reverse=True)
    
    # Generate summary
    summary = {
        "total_conditions_analyzed": len(rows),
        "suggestions_count": len(suggestions),
        "faster_than_polar": faster_count,
        "slower_than_polar": slower_count,
        "avg_delta_pct": sum(s.delta_pct for s in suggestions) / len(suggestions) if suggestions else 0,
        "most_significant": {
            "tws": suggestions[0].tws if suggestions else None,
            "twa": suggestions[0].twa if suggestions else None,
            "delta_pct": suggestions[0].delta_pct if suggestions else None,
        } if suggestions else None
    }
    
    return PolarEnhancementReport(
        boat_id=boat_id,
        total_samples=total_samples,
        conditions_analyzed=len(rows),
        suggestions=[asdict(s) for s in suggestions],
        summary=summary
    )


async def get_polar_comparison_data(
    db,
    boat_id: str = "default",
    tws_values: List[float] = [6, 8, 10, 12, 14, 16, 20],
    twa_step: int = 5
) -> Dict:
    """
    Get data for comparing actual performance vs polar targets.
    
    Returns data suitable for overlay visualization.
    """
    result = {
        "tws_values": tws_values,
        "polar_targets": {},
        "actual_performance": {}
    }
    
    for tws in tws_values:
        tws_low = tws - 1
        tws_high = tws + 1
        
        # Query actual performance at this TWS
        query = """
            SELECT 
                FLOOR(ABS(twa) / ?) * ? AS twa_bucket,
                AVG(stw) AS avg_stw,
                AVG(target_speed) AS avg_target,
                COUNT(*) AS samples
            FROM data_full
            WHERE 
                tws >= ? AND tws < ?
                AND ABS(twa) >= 25 AND ABS(twa) <= 180
                AND stw > 1
                AND (quality_flags & 16) = 0
            GROUP BY twa_bucket
            ORDER BY twa_bucket
        """
        
        cursor = await db.execute(query, (twa_step, twa_step, tws_low, tws_high))
        rows = await cursor.fetchall()
        
        targets = {}
        actuals = {}
        
        for row in rows:
            twa = row[0] + twa_step / 2
            if row[3] >= 5:  # Minimum 5 samples
                if row[2]:
                    targets[twa] = row[2]
                actuals[twa] = row[1]
        
        result["polar_targets"][tws] = targets
        result["actual_performance"][tws] = actuals
    
    return result


def generate_polar_file_with_suggestions(
    original_polar: Dict[float, Dict[float, float]],
    suggestions: List[PolarSuggestion],
    min_confidence: float = 0.5
) -> str:
    """
    Generate a new polar file (.pol format) incorporating suggestions.
    
    Args:
        original_polar: Original polar data {tws: {twa: speed}}
        suggestions: List of suggestions from analyze_polar_performance
        min_confidence: Minimum confidence to apply suggestion
    
    Returns:
        String content for .pol file
    """
    # Create a copy of original polar
    enhanced = {}
    for tws, twa_dict in original_polar.items():
        enhanced[tws] = dict(twa_dict)
    
    # Apply suggestions
    applied = 0
    for suggestion in suggestions:
        if suggestion.confidence >= min_confidence:
            tws = suggestion.tws
            twa = suggestion.twa
            
            # Find closest TWS in polar
            closest_tws = min(enhanced.keys(), key=lambda t: abs(t - tws))
            
            # Apply weighted adjustment (blend original with suggestion)
            if closest_tws in enhanced:
                for existing_twa in enhanced[closest_tws]:
                    if abs(existing_twa - twa) < 5:
                        original = enhanced[closest_tws][existing_twa]
                        # Weighted blend based on confidence
                        blend_weight = suggestion.confidence * 0.5
                        enhanced[closest_tws][existing_twa] = (
                            original * (1 - blend_weight) +
                            suggestion.suggested_target * blend_weight
                        )
                        applied += 1
    
    # Generate .pol format output
    lines = ["! Polar file enhanced by CathexisDash"]
    lines.append(f"! {applied} adjustments applied based on recorded performance")
    lines.append("")
    
    # Get all TWS values sorted
    tws_values = sorted(enhanced.keys())
    
    # Header line with TWS values
    lines.append("twa/tws\t" + "\t".join(f"{t:.0f}" for t in tws_values))
    
    # Get all TWA values
    all_twas = set()
    for twa_dict in enhanced.values():
        all_twas.update(twa_dict.keys())
    
    # Data lines
    for twa in sorted(all_twas):
        values = []
        for tws in tws_values:
            speed = enhanced.get(tws, {}).get(twa, 0)
            values.append(f"{speed:.2f}" if speed else "0")
        lines.append(f"{twa:.0f}\t" + "\t".join(values))
    
    return "\n".join(lines)
