# Polar Enhancement Algorithm Specification

## Overview

The polar enhancement system collects empirical performance data during normal sailing and uses statistical analysis to suggest improvements to the boat's polar file. This is not a replacement for a proper VPP - it's a refinement tool that adapts theoretical polars to your actual boat, crew, and conditions.

## Philosophy

### What This System Does

1. Collects valid performance samples during racing/sailing
2. Filters out invalid data (maneuvers, unstable conditions)
3. Aggregates data into TWS/TWA buckets
4. Identifies systematic over/under performance vs current polar
5. Suggests adjustments with confidence levels
6. Exports suggestions for manual review and polar update

### What This System Does NOT Do

1. Automatically modify polar files
2. Replace professional VPP analysis
3. Account for sail inventory differences (user must filter/annotate)
4. Predict performance in untested conditions

## Data Collection

### Valid Sample Criteria

A data point qualifies as a valid polar sample when ALL of the following are true:

```python
def is_valid_polar_sample(point, history_30s):
    """Determine if a data point should contribute to polar statistics."""
    
    # 1. Basic data quality
    if point.quality_flags & (GPS_INVALID | WIND_INVALID | SPEED_INVALID):
        return False
    
    # 2. Not maneuvering (stable TWA)
    twa_std_dev = std_dev([p.twa for p in history_30s])
    if twa_std_dev > 5.0:  # More than 5° variation
        return False
    
    # 3. Not maneuvering (low rate of turn)
    if abs(point.rate_of_turn) > 5.0:  # More than 5°/min
        return False
    
    # 4. Stable wind speed
    tws_std_dev = std_dev([p.tws for p in history_30s])
    if tws_std_dev > 1.5:  # More than 1.5kt variation
        return False
    
    # 5. Minimum boat speed (not parked)
    if point.stw < 1.0:
        return False
    
    # 6. Reasonable TWA range (not head to wind or DDW)
    if abs(point.twa) < 30 or abs(point.twa) > 175:
        return False
    
    # 7. Reasonable TWS range
    if point.tws < 4.0 or point.tws > 30.0:
        return False
    
    return True
```

### Sample Recording

For each valid sample, record:

```rust
struct PolarSampleRecord {
    timestamp: i64,
    race_id: String,
    
    // Conditions
    tws: f64,
    twa: f64,  // Absolute value (0-180)
    twd: f64,
    
    // Performance
    stw: f64,
    target_speed: f64,  // From current polar
    performance_pct: f64,
    
    // Context (for filtering/analysis)
    heel: Option<f64>,
    sail_config: Option<String>,  // From active sail selection
    
    // Tack (for separating port/starboard if needed)
    tack: Tack,  // Port or Starboard
}
```

### Bucket Aggregation

Samples are aggregated into buckets defined by TWS and TWA ranges:

**TWS Buckets:**
- 4-6 knots
- 6-8 knots
- 8-10 knots
- 10-12 knots
- 12-14 knots
- 14-16 knots
- 16-20 knots
- 20-25 knots
- 25+ knots

**TWA Buckets:**
- 5° increments from 30° to 175°
- Results in 29 TWA buckets per TWS band

**Total:** ~260 buckets (9 TWS × 29 TWA)

### Aggregation Statistics

For each bucket, maintain:

```sql
CREATE TABLE polar_samples (
    boat_id TEXT NOT NULL,
    
    -- Bucket definition
    tws_bucket_low REAL NOT NULL,   -- e.g., 8.0
    tws_bucket_high REAL NOT NULL,  -- e.g., 10.0
    twa_bucket_low REAL NOT NULL,   -- e.g., 40.0
    twa_bucket_high REAL NOT NULL,  -- e.g., 45.0
    
    -- Aggregated statistics
    sample_count INTEGER NOT NULL,
    
    -- Speed statistics
    speed_sum REAL NOT NULL,        -- For calculating mean
    speed_sum_sq REAL NOT NULL,     -- For calculating std dev
    speed_min REAL NOT NULL,
    speed_max REAL NOT NULL,
    
    -- Derived (can be computed from above)
    avg_speed REAL,                 -- speed_sum / sample_count
    std_dev REAL,                   -- sqrt(speed_sum_sq/n - mean²)
    
    -- Performance vs current polar
    avg_performance_pct REAL,
    
    -- Temporal tracking
    first_sample_time INTEGER,
    last_sample_time INTEGER,
    
    -- Optional: separate by sail config
    sail_config TEXT,  -- NULL for "all sails combined"
    
    UNIQUE(boat_id, tws_bucket_low, tws_bucket_high, 
           twa_bucket_low, twa_bucket_high, sail_config)
);
```

### Incremental Update Algorithm

When a new valid sample arrives:

```python
def update_bucket(bucket, new_speed, new_performance_pct, timestamp):
    """Update bucket statistics with a new sample."""
    
    # Update counts
    bucket.sample_count += 1
    
    # Update running sums (for mean and std dev)
    bucket.speed_sum += new_speed
    bucket.speed_sum_sq += new_speed * new_speed
    
    # Update min/max
    bucket.speed_min = min(bucket.speed_min, new_speed)
    bucket.speed_max = max(bucket.speed_max, new_speed)
    
    # Recalculate derived statistics
    n = bucket.sample_count
    bucket.avg_speed = bucket.speed_sum / n
    variance = (bucket.speed_sum_sq / n) - (bucket.avg_speed ** 2)
    bucket.std_dev = sqrt(max(0, variance))  # Protect against floating point errors
    
    # Update performance tracking
    # (simplified - could use running average)
    bucket.avg_performance_pct = (
        (bucket.avg_performance_pct * (n - 1) + new_performance_pct) / n
    )
    
    # Update timestamps
    if bucket.first_sample_time is None:
        bucket.first_sample_time = timestamp
    bucket.last_sample_time = timestamp
```

## Analysis & Suggestions

### Suggestion Generation

Run periodically (e.g., after each race, or on demand):

```python
def generate_polar_suggestions(boat_id, current_polar, min_samples=10):
    """Generate suggestions for polar improvements."""
    
    suggestions = []
    
    for bucket in get_all_buckets(boat_id):
        # Skip buckets with insufficient data
        if bucket.sample_count < min_samples:
            continue
        
        # Get current polar target for this bucket's center
        tws_center = (bucket.tws_bucket_low + bucket.tws_bucket_high) / 2
        twa_center = (bucket.twa_bucket_low + bucket.twa_bucket_high) / 2
        current_target = current_polar.lookup(tws_center, twa_center)
        
        # Calculate the delta
        delta = bucket.avg_speed - current_target
        delta_pct = (delta / current_target) * 100
        
        # Only suggest if difference is significant
        if abs(delta_pct) < 2.0:  # Less than 2% difference - not significant
            continue
        
        # Calculate confidence based on sample size and consistency
        confidence = calculate_confidence(bucket)
        
        # Only suggest if we're confident
        if confidence < 0.6:  # Less than 60% confidence
            continue
        
        # Create suggestion
        suggestion = PolarSuggestion(
            tws_range=(bucket.tws_bucket_low, bucket.tws_bucket_high),
            twa_range=(bucket.twa_bucket_low, bucket.twa_bucket_high),
            current_target=current_target,
            suggested_target=calculate_suggested_target(bucket, current_target),
            delta_percent=delta_pct,
            sample_count=bucket.sample_count,
            confidence=confidence,
            avg_achieved=bucket.avg_speed,
            std_dev=bucket.std_dev,
            direction='increase' if delta > 0 else 'decrease'
        )
        
        suggestions.append(suggestion)
    
    # Sort by confidence and impact
    suggestions.sort(key=lambda s: s.confidence * abs(s.delta_percent), reverse=True)
    
    return suggestions
```

### Confidence Calculation

Confidence is based on multiple factors:

```python
def calculate_confidence(bucket):
    """Calculate confidence level for a bucket's statistics."""
    
    # Factor 1: Sample size (more samples = more confidence)
    # Asymptotic - diminishing returns after ~50 samples
    n = bucket.sample_count
    sample_confidence = 1 - exp(-n / 20)  # ~0.63 at n=20, ~0.92 at n=50
    
    # Factor 2: Consistency (lower std dev = more confidence)
    # Normalized by mean to handle different speed ranges
    cv = bucket.std_dev / bucket.avg_speed  # Coefficient of variation
    consistency_confidence = max(0, 1 - cv * 2)  # CV of 0.5 = 0 confidence
    
    # Factor 3: Recency (more recent data = more confidence)
    days_since_last = (now() - bucket.last_sample_time) / SECONDS_PER_DAY
    recency_confidence = exp(-days_since_last / 180)  # Half-life of ~6 months
    
    # Factor 4: Temporal spread (data from multiple sessions = more confidence)
    days_span = (bucket.last_sample_time - bucket.first_sample_time) / SECONDS_PER_DAY
    spread_confidence = min(1, days_span / 30)  # Full confidence if data spans 30+ days
    
    # Combine factors (geometric mean emphasizes all factors)
    confidence = (
        sample_confidence * 
        consistency_confidence * 
        recency_confidence * 
        spread_confidence
    ) ** 0.25
    
    return confidence
```

### Suggested Target Calculation

The suggested target is not simply the average achieved speed - we apply some conservatism:

```python
def calculate_suggested_target(bucket, current_target):
    """Calculate the suggested new polar target."""
    
    avg = bucket.avg_speed
    std = bucket.std_dev
    n = bucket.sample_count
    
    # If we're consistently ABOVE polar, suggest a modest increase
    # (Being conservative - you might have had favorable conditions)
    if avg > current_target:
        # Suggest the lower bound of a 80% confidence interval
        # This is conservative - we're confident you can at least do this
        suggested = avg - 0.84 * std / sqrt(n)  # 80% one-sided CI
        # But don't exceed the average
        suggested = min(suggested, avg)
        # And don't go lower than current
        suggested = max(suggested, current_target)
    
    # If we're consistently BELOW polar, suggest a decrease
    # (More willing to decrease - indicates real limitation)
    else:
        # Use the average, but not lower than -2 sigma
        suggested = max(avg, avg - 2 * std)
        # And don't go higher than current
        suggested = min(suggested, current_target)
    
    return round(suggested, 2)
```

## Filtering & Segmentation

### By Sail Configuration

Users can filter suggestions by sail configuration:

```python
def get_suggestions_by_sail(boat_id, sail_config):
    """Get suggestions filtered to a specific sail."""
    
    # Query buckets where sail_config matches
    buckets = query_buckets(boat_id, sail_config=sail_config)
    
    # Generate suggestions from filtered data
    return generate_polar_suggestions_from_buckets(buckets)
```

This allows building sail-specific polars (e.g., "This is our #1 genoa polar, this is our #2 polar").

### By Port/Starboard Tack

Some boats have asymmetric performance. The system can optionally track tacks separately:

```python
def analyze_tack_asymmetry(boat_id):
    """Identify if there's significant port/starboard difference."""
    
    asymmetries = []
    
    for tws_bucket in TWS_BUCKETS:
        port_buckets = query_buckets(boat_id, tws=tws_bucket, tack='port')
        stbd_buckets = query_buckets(boat_id, tws=tws_bucket, tack='starboard')
        
        for twa in TWA_VALUES:
            port_avg = get_bucket_avg(port_buckets, twa)
            stbd_avg = get_bucket_avg(stbd_buckets, twa)
            
            if port_avg and stbd_avg:
                diff_pct = abs(port_avg - stbd_avg) / max(port_avg, stbd_avg) * 100
                
                if diff_pct > 3:  # More than 3% difference
                    asymmetries.append({
                        'tws': tws_bucket,
                        'twa': twa,
                        'port_speed': port_avg,
                        'starboard_speed': stbd_avg,
                        'difference_pct': diff_pct,
                        'faster_tack': 'port' if port_avg > stbd_avg else 'starboard'
                    })
    
    return asymmetries
```

## Output & Export

### Suggestion Display

```
┌──────────────────────────────────────────────────────────────────────┐
│  POLAR ENHANCEMENT SUGGESTIONS                                       │
│  Based on 1,247 valid samples from 23 races                         │
├──────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  HIGH CONFIDENCE                                                     │
│  ───────────────                                                     │
│                                                                      │
│  ┌────────────────────────────────────────────────────────────────┐ │
│  │ TWS 8-10kt, TWA 40-45° (Upwind)                                │ │
│  │                                                                 │ │
│  │ Current polar:  5.80 kt                                        │ │
│  │ Your average:   6.05 kt  (n=67, σ=0.18)                       │ │
│  │ Suggested:      5.95 kt  (+2.6%)                              │ │
│  │                                                                 │ │
│  │ Confidence: ████████░░ 85%                                     │ │
│  │                                                                 │ │
│  │ [View Samples]  [Accept]  [Dismiss]  [Flag for Review]        │ │
│  └────────────────────────────────────────────────────────────────┘ │
│                                                                      │
│  ┌────────────────────────────────────────────────────────────────┐ │
│  │ TWS 10-12kt, TWA 130-135° (Reaching)                          │ │
│  │                                                                 │ │
│  │ Current polar:  7.20 kt                                        │ │
│  │ Your average:   6.85 kt  (n=34, σ=0.31)                       │ │
│  │ Suggested:      6.90 kt  (-4.2%)                              │ │
│  │                                                                 │ │
│  │ Confidence: ███████░░░ 72%                                     │ │
│  │                                                                 │ │
│  │ Note: Consider checking sail selection for this angle         │ │
│  │                                                                 │ │
│  │ [View Samples]  [Accept]  [Dismiss]  [Flag for Review]        │ │
│  └────────────────────────────────────────────────────────────────┘ │
│                                                                      │
│  MEDIUM CONFIDENCE (12 more)                                        │
│  [Expand...]                                                        │
│                                                                      │
│  ──────────────────────────────────────────────────────────────     │
│  [Export Suggested Polar]  [View All Data]  [Reset Statistics]      │
│                                                                      │
└──────────────────────────────────────────────────────────────────────┘
```

### Visual Polar Comparison

Show current vs suggested polar overlaid:

```
              Current Polar ────
              Suggested    - - -
              
                    0°
                    │
               ╱    │    ╲
             ╱      │      ╲
           ╱   ┌────┴────┐   ╲
         ╱     │ +2.6%   │     ╲
       ╱       │ (8-10kt)│       ╲
      │        └─────────┘        │
      │    ●────────────────●    │    45°
      │   ╱                  ╲   │
       ╲ ╱                    ╲ ╱
        ●                      ●
         ╲                    ╱
          ╲        -4.2%    ╱
           ╲     (10-12kt) ╱           135°
            ╲            ╱
             ╲──────────╱
              
                  180°
```

### Export Formats

**CSV Export:**
```csv
twa,tws_6,tws_8,tws_10,tws_12,tws_14,tws_16,tws_20
40,4.20,5.10,5.95,6.35,6.60,6.75,6.90
45,4.50,5.40,6.10,6.50,6.80,7.00,7.20
...
```

**Expedition .pol format:**
```
! Polar file generated by Sail Analytics
! Based on empirical data from El Sueno
! Generated: 2024-11-15
!
TWA/TWS	6	8	10	12	14	16	20
40	4.20	5.10	5.95	6.35	6.60	6.75	6.90
45	4.50	5.40	6.10	6.50	6.80	7.00	7.20
...
```

**JSON Export (for programmatic use):**
```json
{
  "boat_id": "boat_123",
  "generated_at": "2024-11-15T10:30:00Z",
  "base_polar": "ORC 2024",
  "tws_columns": [6, 8, 10, 12, 14, 16, 20],
  "points": [
    {"twa": 40, "speeds": [4.20, 5.10, 5.95, 6.35, 6.60, 6.75, 6.90]},
    {"twa": 45, "speeds": [4.50, 5.40, 6.10, 6.50, 6.80, 7.00, 7.20]}
  ],
  "modifications": [
    {
      "tws": 10,
      "twa": 40,
      "original": 5.80,
      "new": 5.95,
      "confidence": 0.85,
      "sample_count": 67
    }
  ]
}
```

## Edge Cases & Limitations

### Handling Outliers

Before adding to statistics, filter extreme outliers:

```python
def is_outlier(speed, bucket):
    """Check if a speed value is an outlier for this bucket."""
    
    if bucket.sample_count < 5:
        return False  # Not enough data to determine outliers
    
    # More than 3 standard deviations from mean
    if abs(speed - bucket.avg_speed) > 3 * bucket.std_dev:
        return True
    
    # Physically impossible (e.g., 2x polar)
    if speed > bucket.current_target * 2:
        return True
    
    return False
```

### Seasonal Variation

Performance may vary by season (bottom condition, water temperature). Consider:

1. Adding a `season` or `month` dimension to buckets
2. Weighting recent data more heavily (already in confidence calc)
3. Providing a "reset statistics" option after bottom job

### Sail Inventory Changes

When sails are replaced or added:

1. Mark the date of change in boat settings
2. Optionally discard pre-change data for that sail type
3. Or keep separate statistics: "#1 Genoa (old)" vs "#1 Genoa (new)"

### Current Effects

Current can affect achieved speed vs polar:

1. STW-based calculations should be immune to current
2. But instrument errors (paddle wheel in disturbed flow) can cause issues
3. Consider flagging data when current_drift > 1kt for review

## API Endpoints

```
GET /boats/{boatId}/polar-samples
    Query parameters: tws_min, tws_max, twa_min, twa_max, sail_config
    Returns: Aggregated bucket statistics

GET /boats/{boatId}/polar-suggestions
    Query parameters: min_confidence, min_samples
    Returns: List of suggested polar changes

POST /boats/{boatId}/polar-suggestions/{suggestionId}/accept
    Action: Mark suggestion as accepted (for tracking)

POST /boats/{boatId}/polar-suggestions/{suggestionId}/dismiss
    Action: Mark suggestion as dismissed

GET /boats/{boatId}/polars/export
    Query parameters: format (csv, pol, json), include_suggestions (bool)
    Returns: Polar file with optional suggested modifications

DELETE /boats/{boatId}/polar-samples
    Action: Reset all collected statistics (e.g., after bottom job)
```

## Implementation Notes

### Database Efficiency

The bucket aggregation is designed for efficient incremental updates:

1. No need to store individual samples long-term
2. Running statistics (sum, sum_sq) allow incremental updates
3. Can rebuild from raw data if needed (from data_full/data_sampled)

### Real-Time vs Batch

Two modes of operation:

1. **Real-time**: Update buckets as data streams in during racing
2. **Batch**: Process entire race after completion for consistency

Recommend: Do both. Real-time for live feedback, batch for final statistics.

### Confidence Threshold Tuning

The confidence thresholds (min_samples=10, confidence=0.6) are starting points. Tune based on:

1. How much data you collect per race
2. How variable your conditions are
3. User preference for signal vs noise in suggestions
