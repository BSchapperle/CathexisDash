/** Compass widget showing heading, COG, and TWD. */
import { useMemo } from 'react';
import type { WidgetTheme } from '../../types/widgets';

interface CompassProps {
  heading?: number | null;
  cog?: number | null;
  twd?: number | null;
  showCog?: boolean;
  showTwd?: boolean;
  theme?: WidgetTheme;
}

export function Compass({ 
  heading, 
  cog, 
  twd,
  showCog = true,
  showTwd = true,
  theme = 'default'
}: CompassProps) {
  const isNighthawk = theme === 'nighthawk';
  const hdgValue = heading ?? 0;
  
  // Generate compass tick marks (every 10°, major every 30°)
  const ticks = useMemo(() => {
    const result = [];
    for (let angle = 0; angle < 360; angle += 10) {
      const isMajor = angle % 30 === 0;
      const isCardinal = angle % 90 === 0;
      result.push({ angle, isMajor, isCardinal });
    }
    return result;
  }, []);

  const cardinalLabels: Record<number, string> = {
    0: 'N', 90: 'E', 180: 'S', 270: 'W'
  };

  // Calculate relative angles (rotated so heading is at top)
  const cogRelative = cog !== null && cog !== undefined ? (cog - hdgValue + 360) % 360 : null;
  const twdRelative = twd !== null && twd !== undefined ? (twd - hdgValue + 360) % 360 : null;

  const containerClass = isNighthawk
    ? 'widget-nighthawk p-3 h-full flex flex-col'
    : 'bg-[#141414] rounded-lg p-3 h-full flex flex-col';
  
  const labelClass = isNighthawk
    ? 'text-xs text-[#3a5a3a] uppercase tracking-widest mb-2 font-mono'
    : 'text-xs text-gray-400 uppercase tracking-wide mb-2';
  
  const colors = isNighthawk ? {
    bg: '#050a05',
    stroke: '#1a3a1a',
    tick: '#2a4a2a',
    tickMajor: '#3a5a3a',
    cardinal: '#4a6a4a',
    north: '#ff4444',
    heading: '#00ff41',
    cog: '#00aa33',
    twd: '#00ff41',
    boat: '#00ff41'
  } : {
    bg: '#0a0a0a',
    stroke: '#333',
    tick: '#333',
    tickMajor: '#555',
    cardinal: '#888',
    north: '#ff4444',
    heading: '#e6ff00',
    cog: '#3b82f6',
    twd: '#00d4ff',
    boat: '#e6ff00'
  };

  return (
    <div className={containerClass}>
      <div className={labelClass}>Compass</div>
      
      <div className="flex-1 flex items-center justify-center">
        <svg viewBox="-120 -120 240 240" className="w-full h-full max-w-[200px]">
          {/* Background */}
          <circle cx="0" cy="0" r="110" fill={colors.bg} stroke={colors.stroke} strokeWidth="2" />
          
          {/* Compass rose - rotated opposite to heading */}
          <g transform={`rotate(${-hdgValue})`}>
            {/* Tick marks */}
            {ticks.map(({ angle, isMajor, isCardinal }) => {
              const rad = (angle - 90) * Math.PI / 180;
              const innerR = isCardinal ? 75 : isMajor ? 85 : 92;
              const outerR = 100;
              return (
                <g key={angle}>
                  <line
                    x1={Math.cos(rad) * innerR}
                    y1={Math.sin(rad) * innerR}
                    x2={Math.cos(rad) * outerR}
                    y2={Math.sin(rad) * outerR}
                    stroke={isCardinal ? colors.cardinal : isMajor ? colors.tickMajor : colors.tick}
                    strokeWidth={isCardinal ? 3 : isMajor ? 2 : 1}
                  />
                  {isCardinal && (
                    <text
                      x={Math.cos(rad) * 60}
                      y={Math.sin(rad) * 60}
                      fill={angle === 0 ? colors.north : colors.cardinal}
                      fontSize="16"
                      fontWeight="bold"
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fontFamily={isNighthawk ? "JetBrains Mono, monospace" : "Inter, sans-serif"}
                      transform={`rotate(${hdgValue}, ${Math.cos(rad) * 60}, ${Math.sin(rad) * 60})`}
                    >
                      {cardinalLabels[angle]}
                    </text>
                  )}
                  {isMajor && !isCardinal && (
                    <text
                      x={Math.cos(rad) * 65}
                      y={Math.sin(rad) * 65}
                      fill={colors.tickMajor}
                      fontSize="10"
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fontFamily="JetBrains Mono, monospace"
                      transform={`rotate(${hdgValue}, ${Math.cos(rad) * 65}, ${Math.sin(rad) * 65})`}
                    >
                      {angle}
                    </text>
                  )}
                </g>
              );
            })}

            {/* TWD indicator (wind arrow) */}
            {showTwd && twd !== null && twd !== undefined && (
              <g transform={`rotate(${twd})`}>
                <polygon
                  points="0,-105 -8,-85 8,-85"
                  fill={colors.twd}
                  opacity="0.9"
                />
                <line x1="0" y1="-85" x2="0" y2="-50" stroke={colors.twd} strokeWidth="2" opacity="0.7" />
              </g>
            )}

            {/* COG vector */}
            {showCog && cog !== null && cog !== undefined && (
              <g transform={`rotate(${cog})`}>
                <line x1="0" y1="0" x2="0" y2="-75" stroke={colors.cog} strokeWidth="3" strokeDasharray="8,4" />
                <polygon points="0,-80 -5,-70 5,-70" fill={colors.cog} />
              </g>
            )}
          </g>

          {/* Fixed boat icon (always pointing up) */}
          <g>
            <polygon
              points="0,-35 -12,25 0,15 12,25"
              fill={colors.boat}
              stroke="#000"
              strokeWidth="1"
              style={isNighthawk ? { filter: `drop-shadow(0 0 4px ${colors.boat})` } : undefined}
            />
          </g>

          {/* Heading lubber line */}
          <line x1="0" y1="-108" x2="0" y2="-95" stroke={colors.north} strokeWidth="4" />

          {/* Digital heading display */}
          <rect x="-30" y="35" width="60" height="28" rx={isNighthawk ? 0 : 4} fill={colors.bg} stroke={colors.stroke} strokeWidth="1" />
          <text
            x="0"
            y="55"
            fill={colors.heading}
            fontSize="18"
            fontWeight="600"
            textAnchor="middle"
            fontFamily="JetBrains Mono, monospace"
            style={isNighthawk ? { filter: `drop-shadow(0 0 4px ${colors.heading})` } : undefined}
          >
            {heading !== null && heading !== undefined ? `${Math.round(hdgValue)}°` : '--'}
          </text>
        </svg>
      </div>

      {/* Legend */}
      <div className={`flex justify-center gap-4 text-xs mt-1 ${isNighthawk ? 'font-mono' : ''}`}>
        {showTwd && <span style={{ color: colors.twd }}>▲ TWD</span>}
        {showCog && <span style={{ color: colors.cog }}>⤍ COG</span>}
      </div>
    </div>
  );
}
