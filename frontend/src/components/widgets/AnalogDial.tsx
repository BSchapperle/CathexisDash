/** Analog dial widget for angular values like TWA/AWA. */
import { useMemo } from 'react';
import type { WidgetTheme } from '../../types/widgets';

interface AnalogDialProps {
  label: string;
  value?: number | null;
  targetValue?: number | null;
  min?: number;
  max?: number;
  showTarget?: boolean;
  theme?: WidgetTheme;
}

export function AnalogDial({ 
  label, 
  value, 
  targetValue,
  min = -180, 
  max = 180,
  showTarget = false,
  theme = 'default'
}: AnalogDialProps) {
  const isNighthawk = theme === 'nighthawk';
  const displayValue = value ?? 0;
  const normalizedValue = Math.max(min, Math.min(max, displayValue));
  
  // Convert angle to SVG rotation (0° at top, clockwise positive)
  const needleRotation = useMemo(() => {
    // For wind angles: -180 to 180, 0 is head-to-wind
    return normalizedValue;
  }, [normalizedValue]);

  const targetRotation = useMemo(() => {
    if (!targetValue) return null;
    return Math.max(min, Math.min(max, targetValue));
  }, [targetValue, min, max]);

  // Generate tick marks
  const ticks = useMemo(() => {
    const result = [];
    for (let angle = -180; angle <= 180; angle += 30) {
      const isMajor = angle % 90 === 0;
      result.push({ angle, isMajor });
    }
    return result;
  }, []);

  // Color based on value (port/starboard)
  const needleColor = isNighthawk
    ? (displayValue > 0 ? '#00ff41' : displayValue < 0 ? '#cc0000' : '#00ff41')
    : (displayValue > 0 ? '#00ff88' : displayValue < 0 ? '#ff4444' : '#e6ff00');
  
  const colors = isNighthawk ? {
    bg: '#050a05',
    stroke: '#1a3a1a',
    tick: '#2a4a2a',
    tickMajor: '#3a5a3a',
    port: '#cc0000',
    stbd: '#00ff41',
    center: '#1a3a1a',
    value: '#00ff41'
  } : {
    bg: '#0a0a0a',
    stroke: '#333',
    tick: '#444',
    tickMajor: '#666',
    port: '#ff4444',
    stbd: '#00ff88',
    center: '#333',
    value: '#e6ff00'
  };

  const containerClass = isNighthawk
    ? 'widget-nighthawk p-3 h-full flex flex-col'
    : 'bg-[#141414] rounded-lg p-3 h-full flex flex-col';
  
  const labelClass = isNighthawk
    ? 'text-xs text-[#3a5a3a] uppercase tracking-widest mb-2 font-mono'
    : 'text-xs text-gray-400 uppercase tracking-wide mb-2';

  return (
    <div className={containerClass}>
      <div className={labelClass}>{label}</div>
      
      <div className="flex-1 flex items-center justify-center">
        <svg viewBox="-110 -110 220 220" className="w-full h-full max-w-[180px]">
          {/* Background circle */}
          <circle
            cx="0"
            cy="0"
            r="100"
            fill={colors.bg}
            stroke={colors.stroke}
            strokeWidth="2"
          />
          
          {/* Tick marks */}
          {ticks.map(({ angle, isMajor }) => {
            const rad = (angle - 90) * Math.PI / 180;
            const innerR = isMajor ? 80 : 88;
            const outerR = 95;
            return (
              <g key={angle}>
                <line
                  x1={Math.cos(rad) * innerR}
                  y1={Math.sin(rad) * innerR}
                  x2={Math.cos(rad) * outerR}
                  y2={Math.sin(rad) * outerR}
                  stroke={isMajor ? colors.tickMajor : colors.tick}
                  strokeWidth={isMajor ? 2 : 1}
                />
                {isMajor && (
                  <text
                    x={Math.cos(rad) * 65}
                    y={Math.sin(rad) * 65}
                    fill={colors.tickMajor}
                    fontSize="12"
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {angle === 0 ? '0' : angle === 180 || angle === -180 ? '180' : Math.abs(angle)}
                  </text>
                )}
              </g>
            );
          })}

          {/* Port/Starboard labels */}
          <text x="-45" y="40" fill={colors.port} fontSize="10" textAnchor="middle">PORT</text>
          <text x="45" y="40" fill={colors.stbd} fontSize="10" textAnchor="middle">STBD</text>

          {/* Target indicator */}
          {showTarget && targetRotation !== null && (
            <g transform={`rotate(${targetRotation})`}>
              <line
                x1="0"
                y1="-75"
                x2="0"
                y2="-95"
                stroke={isNighthawk ? '#00aa33' : '#3b82f6'}
                strokeWidth="3"
                opacity="0.7"
              />
            </g>
          )}

          {/* Main needle */}
          <g transform={`rotate(${needleRotation})`}>
            <polygon
              points="0,-85 -6,0 0,15 6,0"
              fill={needleColor}
              stroke="#000"
              strokeWidth="1"
              style={isNighthawk ? { filter: `drop-shadow(0 0 6px ${needleColor})` } : undefined}
            />
          </g>

          {/* Center cap */}
          <circle cx="0" cy="0" r="8" fill={colors.center} stroke={colors.tick} strokeWidth="2" />

          {/* Digital value */}
          <text
            x="0"
            y="75"
            fill={colors.value}
            fontSize="24"
            fontWeight="600"
            textAnchor="middle"
            fontFamily="JetBrains Mono, monospace"
            style={isNighthawk ? { filter: `drop-shadow(0 0 6px ${colors.value})` } : undefined}
          >
            {value !== null && value !== undefined ? `${Math.round(displayValue)}°` : '--'}
          </text>
        </svg>
      </div>
    </div>
  );
}
