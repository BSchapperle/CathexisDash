/** Gap analysis breakdown panel component. */
interface GapBreakdown {
  total_delta_seconds: number;
  routing_delta_seconds: number;
  conditions_delta_seconds: number;
  execution_delta_seconds: number;
  residual_seconds: number;
  routing_pct: number;
  conditions_pct: number;
  execution_pct: number;
  actual_distance_nm: number;
  planned_distance_nm: number;
  actual_time_seconds: number;
  planned_time_seconds: number | null;
  avg_actual_speed: number;
  avg_target_speed: number;
  avg_performance_pct: number;
}

interface GapAnalysisPanelProps {
  breakdown: GapBreakdown;
  legName?: string;
}

export function GapAnalysisPanel({ breakdown, legName }: GapAnalysisPanelProps) {
  const formatTime = (seconds: number): string => {
    const absSeconds = Math.abs(seconds);
    const mins = Math.floor(absSeconds / 60);
    const secs = Math.floor(absSeconds % 60);
    const sign = seconds >= 0 ? '+' : '-';
    return `${sign}${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const totalDelta = breakdown.total_delta_seconds;
  const isAhead = totalDelta < 0;

  return (
    <div className="bg-[#0d1117] rounded-xl p-4">
      {/* Header */}
      {legName && (
        <h3 className="text-lg font-bold text-white mb-4">{legName}</h3>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-2 gap-4 mb-6 text-sm">
        <div className="bg-[#161b22] rounded-lg p-3">
          <div className="text-gray-400 text-xs mb-1">PLANNED</div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="text-gray-500">Distance</span>
              <div className="text-white font-mono">{breakdown.planned_distance_nm.toFixed(2)} nm</div>
            </div>
            <div>
              <span className="text-gray-500">Target BSP</span>
              <div className="text-white font-mono">{breakdown.avg_target_speed.toFixed(1)} kt</div>
            </div>
            {breakdown.planned_time_seconds && (
              <div>
                <span className="text-gray-500">Expected</span>
                <div className="text-white font-mono">{formatDuration(breakdown.planned_time_seconds)}</div>
              </div>
            )}
          </div>
        </div>

        <div className="bg-[#161b22] rounded-lg p-3">
          <div className="text-gray-400 text-xs mb-1">ACTUAL</div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="text-gray-500">Distance</span>
              <div className="text-white font-mono">
                {breakdown.actual_distance_nm.toFixed(2)} nm
                <span className={`ml-1 text-xs ${breakdown.actual_distance_nm > breakdown.planned_distance_nm ? 'text-red-400' : 'text-green-400'}`}>
                  ({breakdown.actual_distance_nm > breakdown.planned_distance_nm ? '+' : ''}{(breakdown.actual_distance_nm - breakdown.planned_distance_nm).toFixed(2)})
                </span>
              </div>
            </div>
            <div>
              <span className="text-gray-500">Actual BSP</span>
              <div className="text-white font-mono">{breakdown.avg_actual_speed.toFixed(1)} kt</div>
            </div>
            <div>
              <span className="text-gray-500">Actual Time</span>
              <div className="text-white font-mono">{formatDuration(breakdown.actual_time_seconds)}</div>
            </div>
            <div>
              <span className="text-gray-500">Performance</span>
              <div className={`font-mono ${breakdown.avg_performance_pct >= 100 ? 'text-green-400' : 'text-orange-400'}`}>
                {breakdown.avg_performance_pct.toFixed(1)}%
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Total Delta */}
      <div className={`text-center py-3 mb-4 rounded-lg ${isAhead ? 'bg-green-500/20' : 'bg-red-500/20'}`}>
        <div className="text-xs text-gray-400 mb-1">TOTAL TIME DELTA</div>
        <div className={`text-2xl font-mono font-bold ${isAhead ? 'text-green-400' : 'text-red-400'}`}>
          {formatTime(totalDelta)}
        </div>
        <div className="text-sm text-gray-400">
          {isAhead ? 'ahead of plan' : 'behind plan'}
        </div>
      </div>

      {/* Breakdown Bars */}
      <div className="space-y-4">
        <h4 className="text-sm font-medium text-white">BREAKDOWN</h4>

        {/* Routing */}
        <div className="bg-[#161b22] rounded-lg p-3">
          <div className="flex justify-between items-center mb-2">
            <span className="text-sm text-white">Extra Distance</span>
            <span className={`font-mono ${breakdown.routing_delta_seconds >= 0 ? 'text-red-400' : 'text-green-400'}`}>
              {formatTime(breakdown.routing_delta_seconds)} ({breakdown.routing_pct.toFixed(0)}%)
            </span>
          </div>
          <div className="w-full bg-gray-700 rounded-full h-2 overflow-hidden">
            <div
              className="bg-orange-500 h-full rounded-full transition-all duration-300"
              style={{ width: `${Math.min(breakdown.routing_pct, 100)}%` }}
            />
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Sailed {(breakdown.actual_distance_nm - breakdown.planned_distance_nm).toFixed(2)}nm extra distance
          </p>
        </div>

        {/* Conditions */}
        <div className="bg-[#161b22] rounded-lg p-3">
          <div className="flex justify-between items-center mb-2">
            <span className="text-sm text-white">Wind Conditions</span>
            <span className={`font-mono ${breakdown.conditions_delta_seconds >= 0 ? 'text-red-400' : 'text-green-400'}`}>
              {formatTime(breakdown.conditions_delta_seconds)} ({breakdown.conditions_pct.toFixed(0)}%)
            </span>
          </div>
          <div className="w-full bg-gray-700 rounded-full h-2 overflow-hidden">
            <div
              className="bg-blue-500 h-full rounded-full transition-all duration-300"
              style={{ width: `${Math.min(breakdown.conditions_pct, 100)}%` }}
            />
          </div>
          <p className="text-xs text-gray-500 mt-1">
            {breakdown.conditions_delta_seconds >= 0 
              ? 'Conditions lighter than expected' 
              : 'Conditions stronger than expected'}
          </p>
        </div>

        {/* Execution */}
        <div className="bg-[#161b22] rounded-lg p-3">
          <div className="flex justify-between items-center mb-2">
            <span className="text-sm text-white">Execution (vs Polar)</span>
            <span className={`font-mono ${breakdown.execution_delta_seconds >= 0 ? 'text-red-400' : 'text-green-400'}`}>
              {formatTime(breakdown.execution_delta_seconds)} ({breakdown.execution_pct.toFixed(0)}%)
            </span>
          </div>
          <div className="w-full bg-gray-700 rounded-full h-2 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                breakdown.execution_delta_seconds >= 0 ? 'bg-red-500' : 'bg-green-500'
              }`}
              style={{ width: `${Math.min(breakdown.execution_pct, 100)}%` }}
            />
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Averaged {breakdown.avg_performance_pct.toFixed(1)}% of polar target
          </p>
        </div>

        {/* Residual if significant */}
        {Math.abs(breakdown.residual_seconds) > 5 && (
          <div className="bg-[#161b22] rounded-lg p-3 opacity-60">
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-400">Unattributed</span>
              <span className="text-gray-400 font-mono">
                {formatTime(breakdown.residual_seconds)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Key Insights */}
      <div className="mt-6 p-3 bg-[#161b22] rounded-lg">
        <h4 className="text-sm font-medium text-white mb-2">KEY INSIGHTS</h4>
        <ul className="text-xs text-gray-400 space-y-1">
          {breakdown.routing_pct > 50 && (
            <li>• Most time was lost to routing - consider layline discipline</li>
          )}
          {breakdown.conditions_pct > 50 && (
            <li>• Conditions were the main factor - outside your control</li>
          )}
          {breakdown.execution_pct > 30 && breakdown.avg_performance_pct < 98 && (
            <li>• Boatspeed was below target - focus on trim and helming</li>
          )}
          {breakdown.avg_performance_pct >= 100 && (
            <li>• Excellent boatspeed - execution was solid</li>
          )}
        </ul>
      </div>
    </div>
  );
}
