/** Strip chart widget for time-series data. */
import { useRef, useEffect, useMemo } from 'react';
import type { WidgetTheme } from '../../types/widgets';

interface DataPoint {
  timestamp: number;
  value: number;
}

interface StripChartProps {
  label: string;
  value?: number | null;
  unit?: string;
  history: DataPoint[];
  timeWindow?: number; // seconds
  min?: number;
  max?: number;
  precision?: number;
  color?: string;
  showStats?: boolean;
  smoothingWindow?: number; // Moving average window (0 = disabled)
  theme?: WidgetTheme;
}

// Apply moving average to data
function applyMovingAverage(data: DataPoint[], window: number): DataPoint[] {
  if (window <= 1 || data.length === 0) return data;
  
  return data.map((point, i) => {
    const start = Math.max(0, i - window + 1);
    const slice = data.slice(start, i + 1);
    const avg = slice.reduce((sum, p) => sum + p.value, 0) / slice.length;
    return { ...point, value: avg };
  });
}

export function StripChart({
  label,
  value,
  unit = '',
  history,
  timeWindow = 300, // 5 minutes default
  min: fixedMin,
  max: fixedMax,
  precision = 1,
  color = '#3b82f6',
  showStats = true,
  smoothingWindow = 0,
  theme = 'default',
}: StripChartProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isNighthawk = theme === 'nighthawk';
  
  // Theme colors
  const themeColors = isNighthawk ? {
    bg: '#050a05',
    grid: '#1a3a1a',
    text: '#3a5a3a',
    line: '#00ff41',
    rawLine: '#1a5a1a',
    dot: '#00ff41',
    avg: '#2a4a2a',
    value: '#00ff41',
    label: '#3a5a3a'
  } : {
    bg: '#0d1117',
    grid: '#222',
    text: '#666',
    line: color,
    rawLine: 'rgba(59, 130, 246, 0.3)',
    dot: color,
    avg: '#444',
    value: '#e6ff00',
    label: '#9ca3af'
  };

  // Filter data to time window
  const filteredData = useMemo(() => {
    const now = Date.now() / 1000;
    const cutoff = now - timeWindow;
    return history.filter(p => p.timestamp >= cutoff);
  }, [history, timeWindow]);

  // Apply smoothing if configured
  const smoothedData = useMemo(() => {
    if (smoothingWindow > 1) {
      return applyMovingAverage(filteredData, smoothingWindow);
    }
    return filteredData;
  }, [filteredData, smoothingWindow]);

  // Calculate stats (from raw data)
  const stats = useMemo(() => {
    if (filteredData.length === 0) return { min: 0, max: 0, avg: 0 };
    const values = filteredData.map(p => p.value);
    return {
      min: Math.min(...values),
      max: Math.max(...values),
      avg: values.reduce((a, b) => a + b, 0) / values.length,
    };
  }, [filteredData]);

  // Auto-scale Y axis
  const yRange = useMemo(() => {
    if (fixedMin !== undefined && fixedMax !== undefined) {
      return { min: fixedMin, max: fixedMax };
    }
    const dataMin = filteredData.length > 0 ? stats.min : 0;
    const dataMax = filteredData.length > 0 ? stats.max : 100;
    const range = dataMax - dataMin || 10;
    const padding = range * 0.1;
    return {
      min: fixedMin ?? dataMin - padding,
      max: fixedMax ?? dataMax + padding,
    };
  }, [filteredData, fixedMin, fixedMax, stats]);

  // Draw chart
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = rect.height;
    const padding = { top: 10, right: 40, bottom: 25, left: 10 };
    const chartWidth = width - padding.left - padding.right;
    const chartHeight = height - padding.top - padding.bottom;

    // Clear
    ctx.fillStyle = themeColors.bg;
    ctx.fillRect(0, 0, width, height);

    // Grid lines
    ctx.strokeStyle = themeColors.grid;
    ctx.lineWidth = 1;
    
    // Horizontal grid lines
    const ySteps = 4;
    for (let i = 0; i <= ySteps; i++) {
      const y = padding.top + (i / ySteps) * chartHeight;
      ctx.beginPath();
      ctx.moveTo(padding.left, y);
      ctx.lineTo(width - padding.right, y);
      ctx.stroke();

      // Y-axis labels
      const yValue = yRange.max - (i / ySteps) * (yRange.max - yRange.min);
      ctx.fillStyle = themeColors.text;
      ctx.font = '10px JetBrains Mono';
      ctx.textAlign = 'left';
      ctx.fillText(yValue.toFixed(precision), width - padding.right + 5, y + 4);
    }

    // Time labels
    ctx.fillStyle = themeColors.text;
    ctx.font = '10px JetBrains Mono';
    ctx.textAlign = 'center';
    const timeSteps = 5;
    for (let i = 0; i <= timeSteps; i++) {
      const x = padding.left + (i / timeSteps) * chartWidth;
      const timeAgo = Math.round(timeWindow * (1 - i / timeSteps));
      const timeLabel = timeAgo === 0 ? 'now' : `-${Math.floor(timeAgo / 60)}:${(timeAgo % 60).toString().padStart(2, '0')}`;
      ctx.fillText(timeLabel, x, height - 5);
    }

    const now = Date.now() / 1000;

    // Draw raw data line (faded) if smoothing is active
    if (smoothingWindow > 1 && filteredData.length > 1) {
      ctx.beginPath();
      ctx.strokeStyle = themeColors.rawLine;
      ctx.lineWidth = 1;
      ctx.lineJoin = 'round';

      filteredData.forEach((point, i) => {
        const x = padding.left + ((point.timestamp - (now - timeWindow)) / timeWindow) * chartWidth;
        const y = padding.top + (1 - (point.value - yRange.min) / (yRange.max - yRange.min)) * chartHeight;
        
        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      });
      
      ctx.stroke();
    }

    // Draw smoothed (or raw if no smoothing) data line
    const displayData = smoothingWindow > 1 ? smoothedData : filteredData;
    if (displayData.length > 1) {
      ctx.beginPath();
      ctx.strokeStyle = themeColors.line;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';

      displayData.forEach((point, i) => {
        const x = padding.left + ((point.timestamp - (now - timeWindow)) / timeWindow) * chartWidth;
        const y = padding.top + (1 - (point.value - yRange.min) / (yRange.max - yRange.min)) * chartHeight;
        
        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      });
      
      ctx.stroke();

      // Glow effect for nighthawk
      if (isNighthawk) {
        ctx.shadowColor = themeColors.line;
        ctx.shadowBlur = 8;
        ctx.stroke();
        ctx.shadowBlur = 0;
      }

      // Current value dot
      if (displayData.length > 0) {
        const lastPoint = displayData[displayData.length - 1];
        const x = padding.left + ((lastPoint.timestamp - (now - timeWindow)) / timeWindow) * chartWidth;
        const y = padding.top + (1 - (lastPoint.value - yRange.min) / (yRange.max - yRange.min)) * chartHeight;
        
        ctx.beginPath();
        ctx.fillStyle = themeColors.dot;
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fill();
        
        if (!isNighthawk) {
          ctx.beginPath();
          ctx.fillStyle = '#fff';
          ctx.arc(x, y, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Average line
    if (filteredData.length > 0) {
      const avgY = padding.top + (1 - (stats.avg - yRange.min) / (yRange.max - yRange.min)) * chartHeight;
      ctx.beginPath();
      ctx.strokeStyle = themeColors.avg;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.moveTo(padding.left, avgY);
      ctx.lineTo(width - padding.right, avgY);
      ctx.stroke();
      ctx.setLineDash([]);
    }

  }, [filteredData, smoothedData, timeWindow, yRange, themeColors, precision, stats, smoothingWindow, isNighthawk]);

  const containerClass = isNighthawk
    ? 'widget-nighthawk p-3 h-full flex flex-col'
    : 'bg-[#141414] rounded-lg p-3 h-full flex flex-col';
  
  const labelClass = isNighthawk
    ? 'text-xs text-[#3a5a3a] uppercase tracking-widest font-mono'
    : 'text-xs text-gray-400 uppercase tracking-wide';
  
  const statsClass = isNighthawk
    ? 'flex gap-3 text-xs text-[#2a4a2a] font-mono'
    : 'flex gap-3 text-xs text-gray-500';
  
  const valueClass = isNighthawk
    ? 'text-lg font-semibold text-[#00ff41] font-mono drop-shadow-[0_0_6px_#00ff41]'
    : 'text-lg font-semibold text-[#e6ff00] font-mono';
  
  const unitClass = isNighthawk
    ? 'text-xs text-[#3a5a3a] ml-1'
    : 'text-xs text-gray-500 ml-1';

  return (
    <div className={containerClass}>
      {/* Header */}
      <div className="flex justify-between items-center mb-2">
        <span className={labelClass}>{label}</span>
        {showStats && filteredData.length > 0 && (
          <div className={statsClass}>
            <span>↓{stats.min.toFixed(precision)}</span>
            <span>μ{stats.avg.toFixed(precision)}</span>
            <span>↑{stats.max.toFixed(precision)}</span>
          </div>
        )}
        <span className={valueClass}>
          {value !== null && value !== undefined ? value.toFixed(precision) : '--'}
          <span className={unitClass}>{unit}</span>
        </span>
      </div>
      
      {/* Chart */}
      <div className="flex-1 min-h-0">
        <canvas 
          ref={canvasRef} 
          className="w-full h-full"
          style={{ display: 'block' }}
        />
      </div>
      
      {/* Smoothing indicator */}
      {smoothingWindow > 1 && (
        <div className={`text-xs mt-1 ${isNighthawk ? 'text-[#2a4a2a]' : 'text-gray-600'}`}>
          {smoothingWindow}-pt avg
        </div>
      )}
    </div>
  );
}
