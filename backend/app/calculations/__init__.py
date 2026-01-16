# Calculations module
from .true_wind import calculate_true_wind
from .current import calculate_current
from .performance import calculate_performance, calculate_vmg
from .tactics import (
    calculate_laylines, calculate_mark_info, calculate_lift_header,
    detect_tack, detect_gybe, Position, LaylineResult, MarkResult
)
