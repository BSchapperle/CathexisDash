/** Windward/Leeward tactical display component. */
import { useMemo } from 'react';
import { useDataStore } from '../../stores/dataStore';

interface WindwardLeewardProps {
  windwardMark?: { lat: number; lon: number; name?: string };
  leewardMark?: { lat: number; lon: number; name?: string };
  laylines?: {
    port: number;
    starboard: number;
    portDistance: number;
    starboardDistance: number;
    timeToPort?: number;
    timeToStarboard?: number;
  };
  liftHeader?: {
    degrees: number;
    direction: 'lift' | 'header';
  };
}

export function WindwardLeeward({
  windwardMark,
  leewardMark,
  laylines,
  liftHeader,
}: WindwardLeewardProps) {
  const { current } = useDataStore();
  
  const twd = current?.twd ?? 0;
  const twa = current?.twa ?? 0;
  const hdg = current?.hdg ?? 0;
  const stw = current?.stw ?? 0;
  
  // Determine tack
  const tack = twa >= 0 ? 'starboard' : 'port';
  const isUpwind = Math.abs(twa) < 90;
  
  // Optimal TWA for layline display (from polar or default)
  const optimalTwa = current?.optimal_twa ?? 45;
  
  // Calculate display angles (wind at bottom, mark at top)
  const portLaylineAngle = laylines?.port ?? (twd - optimalTwa);
  const starboardLaylineAngle = laylines?.starboard ?? (twd + optimalTwa);
  
  // Time formatting
  const formatTime = (seconds: number | undefined) => {
    if (!seconds || seconds < 0) return '--:--';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Distance formatting
  const formatDistance = (nm: number | undefined) => {
    if (!nm) return '--';
    if (nm < 0.1) return `${Math.round(nm * 1852)}m`;
    return `${nm.toFixed(2)}nm`;
  };

  return (
    <div className="bg-[#0d1117] rounded-xl p-4 h-full flex flex-col">
      {/* Header */}
      <div className="flex justify-between items-center mb-3">
        <div className="flex items-center gap-3">
          <h3 className="text-sm font-medium text-white">W/L Tactical</h3>
          <span className={`px-2 py-0.5 text-xs rounded ${
            isUpwind ? 'bg-blue-500/20 text-blue-400' : 'bg-orange-500/20 text-orange-400'
          }`}>
            {isUpwind ? 'Beat' : 'Run'}
          </span>
          <span className={`px-2 py-0.5 text-xs rounded ${
            tack === 'starboard' ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'
          }`}>
            {tack === 'starboard' ? 'STBD' : 'PORT'}
          </span>
        </div>
        <div className="text-xs text-gray-400">
          TWD: {twd?.toFixed(0)}° TWS: {current?.tws?.toFixed(1) ?? '--'}kt
        </div>
      </div>

      {/* Tactical Display */}
      <div className="flex-1 relative min-h-[300px]">
        <svg viewBox="0 0 400 400" className="w-full h-full">
          {/* Background */}
          <rect width="400" height="400" fill="#0d1117" />
          
          {/* Grid lines */}
          <g stroke="#21262d" strokeWidth="1">
            <line x1="200" y1="0" x2="200" y2="400" />
            <line x1="0" y1="200" x2="400" y2="200" />
          </g>

          {/* Wind direction indicator at bottom */}
          <g transform="translate(200, 380)">
            <polygon
              points="0,-20 -8,0 8,0"
              fill="#00d4ff"
              transform={`rotate(180)`}
            />
            <text
              y="15"
              fill="#00d4ff"
              fontSize="10"
              textAnchor="middle"
            >
              WIND {twd?.toFixed(0)}°
            </text>
          </g>

          {/* Windward mark */}
          {windwardMark && (
            <g transform="translate(200, 50)">
              <polygon
                points="0,-15 -10,10 10,10"
                fill="#ffaa00"
                stroke="#fff"
                strokeWidth="1"
              />
              <text
                y="25"
                fill="#fff"
                fontSize="10"
                textAnchor="middle"
              >
                {windwardMark.name || 'WM'}
              </text>
            </g>
          )}

          {/* Leeward mark */}
          {leewardMark && (
            <g transform="translate(200, 350)">
              <circle r="8" fill="#ffaa00" stroke="#fff" strokeWidth="1" />
              <text
                y="20"
                fill="#fff"
                fontSize="10"
                textAnchor="middle"
              >
                {leewardMark.name || 'LM'}
              </text>
            </g>
          )}

          {/* Laylines */}
          {isUpwind && windwardMark && (
            <g>
              {/* Port layline (red) */}
              <line
                x1="200"
                y1="50"
                x2={200 - 180 * Math.sin(Math.PI * optimalTwa / 180)}
                y2={50 + 180 * Math.cos(Math.PI * optimalTwa / 180)}
                stroke="#ff4444"
                strokeWidth="2"
                strokeDasharray="8,4"
                opacity="0.7"
              />
              <text
                x={200 - 150 * Math.sin(Math.PI * optimalTwa / 180) - 15}
                y={50 + 150 * Math.cos(Math.PI * optimalTwa / 180)}
                fill="#ff4444"
                fontSize="10"
                textAnchor="end"
              >
                P
              </text>

              {/* Starboard layline (green) */}
              <line
                x1="200"
                y1="50"
                x2={200 + 180 * Math.sin(Math.PI * optimalTwa / 180)}
                y2={50 + 180 * Math.cos(Math.PI * optimalTwa / 180)}
                stroke="#00ff88"
                strokeWidth="2"
                strokeDasharray="8,4"
                opacity="0.7"
              />
              <text
                x={200 + 150 * Math.sin(Math.PI * optimalTwa / 180) + 15}
                y={50 + 150 * Math.cos(Math.PI * optimalTwa / 180)}
                fill="#00ff88"
                fontSize="10"
                textAnchor="start"
              >
                S
              </text>
            </g>
          )}

          {/* Boat icon at center */}
          <g transform={`translate(200, 200) rotate(${hdg - twd})`}>
            {/* Boat shape */}
            <polygon
              points="0,-20 -8,15 0,8 8,15"
              fill="#e6ff00"
              stroke="#000"
              strokeWidth="1"
            />
            {/* Heading vector */}
            <line
              x1="0"
              y1="-20"
              x2="0"
              y2="-40"
              stroke="#e6ff00"
              strokeWidth="2"
            />
          </g>

          {/* Lift/Header indicator */}
          {liftHeader && liftHeader.degrees > 2 && (
            <g transform="translate(350, 50)">
              <rect
                x="-35"
                y="-15"
                width="70"
                height="30"
                rx="4"
                fill={liftHeader.direction === 'lift' ? '#00ff8820' : '#ff444420'}
                stroke={liftHeader.direction === 'lift' ? '#00ff88' : '#ff4444'}
              />
              <text
                y="-2"
                fill={liftHeader.direction === 'lift' ? '#00ff88' : '#ff4444'}
                fontSize="10"
                textAnchor="middle"
                fontWeight="bold"
              >
                {liftHeader.direction === 'lift' ? '▲' : '▼'} {liftHeader.degrees.toFixed(0)}°
              </text>
              <text
                y="10"
                fill={liftHeader.direction === 'lift' ? '#00ff88' : '#ff4444'}
                fontSize="8"
                textAnchor="middle"
              >
                {liftHeader.direction.toUpperCase()}
              </text>
            </g>
          )}
        </svg>
      </div>

      {/* Metrics bar */}
      <div className="mt-3 grid grid-cols-4 gap-2 text-center">
        {/* Time to layline */}
        <div className="bg-[#161b22] rounded p-2">
          <div className="text-xs text-gray-500 mb-1">To Layline</div>
          <div className={`text-lg font-mono font-semibold ${
            tack === 'starboard' ? 'text-red-400' : 'text-green-400'
          }`}>
            {formatTime(tack === 'starboard' ? laylines?.timeToPort : laylines?.timeToStarboard)}
          </div>
          <div className="text-xs text-gray-500">
            ({tack === 'starboard' ? 'P' : 'S'})
          </div>
        </div>

        {/* Distance to mark */}
        <div className="bg-[#161b22] rounded p-2">
          <div className="text-xs text-gray-500 mb-1">To Mark</div>
          <div className="text-lg font-mono font-semibold text-[#e6ff00]">
            {formatDistance(laylines?.portDistance)}
          </div>
        </div>

        {/* VMG */}
        <div className="bg-[#161b22] rounded p-2">
          <div className="text-xs text-gray-500 mb-1">VMG</div>
          <div className="text-lg font-mono font-semibold text-[#00ff88]">
            {current?.vmg?.toFixed(1) ?? '--'}
          </div>
          <div className="text-xs text-gray-500">kt</div>
        </div>

        {/* Performance */}
        <div className="bg-[#161b22] rounded p-2">
          <div className="text-xs text-gray-500 mb-1">Perf</div>
          <div className={`text-lg font-mono font-semibold ${
            (current?.performance_pct ?? 0) >= 100 ? 'text-[#00ff88]' : 'text-[#ff8800]'
          }`}>
            {current?.performance_pct?.toFixed(0) ?? '--'}%
          </div>
        </div>
      </div>
    </div>
  );
}
