/** Performance gauge widget showing percentage with color coding. */
import type { WidgetTheme } from '../../types/widgets';

interface PerformanceGaugeProps {
  label: string;
  value: number | null | undefined;
  target?: number;
  className?: string;
  theme?: WidgetTheme;
}

export function PerformanceGauge({ 
  label, 
  value, 
  target = 100,
  className = '',
  theme = 'default'
}: PerformanceGaugeProps) {
  const displayValue = value !== null && value !== undefined 
    ? value.toFixed(0) 
    : '---';
  
  const isNighthawk = theme === 'nighthawk';
  
  // Color based on performance
  const getColor = () => {
    if (value === null || value === undefined) return isNighthawk ? '#1a3a1a' : '#666';
    if (isNighthawk) {
      if (value >= 105) return '#00ff41';  // F117 green
      if (value >= 100) return '#00cc33';
      if (value >= 95) return '#999900';
      if (value >= 90) return '#cc6600';
      return '#cc0000';
    }
    if (value >= 105) return '#00ff88';  // Excellent - bright green
    if (value >= 100) return '#88ff00';  // Good - yellow-green
    if (value >= 95) return '#ffff00';   // OK - yellow
    if (value >= 90) return '#ff8800';   // Below - orange
    return '#ff4444';                     // Poor - red
  };
  
  const barWidth = value !== null && value !== undefined 
    ? Math.min(Math.max(value / 120 * 100, 0), 100)  // Scale to 120% max
    : 0;
  
  const containerClass = isNighthawk
    ? 'widget-nighthawk p-4 h-full flex flex-col justify-center'
    : 'bg-[#141414] rounded-lg p-4 h-full flex flex-col justify-center';
  
  const labelClass = isNighthawk
    ? 'text-xs text-[#3a5a3a] uppercase tracking-widest mb-2 font-mono'
    : 'text-xs text-gray-400 uppercase tracking-wide mb-2';
  
  const unitClass = isNighthawk
    ? 'text-sm text-[#3a5a3a] font-mono'
    : 'text-lg text-gray-500';
  
  const barBgClass = isNighthawk
    ? 'mt-3 h-1 bg-[#0a1a0a] overflow-hidden relative'
    : 'mt-3 h-2 bg-black/50 rounded-full overflow-hidden relative';
  
  const barClass = isNighthawk
    ? 'h-full transition-all duration-300'
    : 'h-full transition-all duration-300 rounded-full';
  
  return (
    <div className={`${containerClass} ${className}`}>
      <div className={labelClass}>
        {label}
      </div>
      <div className="flex items-baseline justify-center gap-1">
        <span 
          className={`text-4xl font-mono font-semibold transition-colors duration-300 ${isNighthawk ? 'drop-shadow-[0_0_8px_currentColor]' : ''}`}
          style={{ color: getColor() }}
        >
          {displayValue}
        </span>
        <span className={unitClass}>%</span>
      </div>
      
      {/* Performance bar */}
      <div className={barBgClass}>
        <div 
          className={barClass}
          style={{ 
            width: `${barWidth}%`,
            backgroundColor: getColor(),
            boxShadow: isNighthawk ? `0 0 6px ${getColor()}` : undefined
          }}
        />
        {/* Target marker at 100% */}
        <div 
          className={`absolute top-0 bottom-0 w-0.5 ${isNighthawk ? 'bg-[#3a5a3a]' : 'bg-white/40'}`}
          style={{ left: `${100/120*100}%` }}
        />
      </div>
    </div>
  );
}
