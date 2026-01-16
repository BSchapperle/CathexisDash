/** Numeric gauge widget for displaying instrument values. */
import type { WidgetTheme } from '../../types/widgets';

interface NumericGaugeProps {
  label: string;
  value: number | null | undefined;
  unit?: string;
  precision?: number;
  className?: string;
  theme?: WidgetTheme;
}

export function NumericGauge({ 
  label, 
  value, 
  unit = '', 
  precision = 1,
  className = '',
  theme = 'default'
}: NumericGaugeProps) {
  const displayValue = value !== null && value !== undefined 
    ? value.toFixed(precision) 
    : '---';
  
  const isNighthawk = theme === 'nighthawk';
  
  const containerClass = isNighthawk
    ? 'widget-nighthawk p-4 h-full flex flex-col justify-center'
    : 'bg-[#141414] rounded-lg p-4 h-full flex flex-col justify-center';
  
  const labelClass = isNighthawk
    ? 'text-xs text-[#3a5a3a] uppercase tracking-widest mb-2 font-mono'
    : 'text-xs text-gray-400 uppercase tracking-wide mb-2';
  
  const valueClass = isNighthawk
    ? 'text-4xl font-mono font-bold text-[#00ff41] drop-shadow-[0_0_8px_#00ff41]'
    : 'text-4xl font-mono font-semibold text-[#e6ff00]';
  
  const unitClass = isNighthawk
    ? 'text-sm text-[#3a5a3a] ml-1 font-mono'
    : 'text-lg text-gray-500 ml-1';
  
  return (
    <div className={`${containerClass} ${className}`}>
      <div className={labelClass}>
        {label}
      </div>
      <div className="flex items-baseline justify-center gap-1">
        <span className={valueClass}>
          {displayValue}
        </span>
        {unit && (
          <span className={unitClass}>
            {unit}
          </span>
        )}
      </div>
    </div>
  );
}
