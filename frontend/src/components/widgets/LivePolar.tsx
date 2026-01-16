/** Live polar distribution widget for real-time performance tracking. */
import { useRef, useEffect, useMemo } from 'react';
import * as d3 from 'd3';
import type { WidgetTheme } from '../../types/widgets';
import type { LivePolarBucket } from '../../stores/dashboardStore';

interface LivePolarProps {
  buckets: LivePolarBucket[];
  colorBy?: 'time' | 'performance' | 'count';
  currentTwa?: number | null;
  currentTws?: number | null;
  currentStw?: number | null;
  theme?: WidgetTheme;
}

export function LivePolar({
  buckets,
  colorBy = 'performance',
  currentTwa,
  currentTws,
  currentStw,
  theme = 'default',
}: LivePolarProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const isNighthawk = theme === 'nighthawk';
  
  // Theme colors
  const colors = isNighthawk ? {
    bg: '#050a05',
    grid: '#1a3a1a',
    text: '#3a5a3a',
    excellent: '#00ff41',
    good: '#00cc33',
    ok: '#999900',
    below: '#cc6600',
    poor: '#cc0000',
    current: '#00ff41',
    wind: '#00ff41'
  } : {
    bg: '#0d1117',
    grid: '#21262d',
    text: '#8b949e',
    excellent: '#00ff88',
    good: '#88ff00',
    ok: '#ffff00',
    below: '#ff8800',
    poor: '#ff3333',
    current: '#e6ff00',
    wind: '#00d4ff'
  };

  // Calculate max values for scaling
  const { maxCount, maxTws } = useMemo(() => {
    let maxCount = 0;
    let maxTws = 0;
    
    buckets.forEach(b => {
      maxCount = Math.max(maxCount, b.sample_count);
      maxTws = Math.max(maxTws, b.tws_bucket + 2);
    });
    
    return { maxCount: Math.max(maxCount, 1), maxTws: Math.max(maxTws, 20) };
  }, [buckets]);

  // Color function based on performance
  const getColor = (bucket: LivePolarBucket): string => {
    if (colorBy === 'count') {
      const intensity = Math.min(bucket.sample_count / maxCount, 1);
      return d3.interpolateViridis(intensity);
    }
    
    // Performance-based coloring
    const perf = bucket.sample_count > 0 
      ? bucket.total_performance / bucket.sample_count 
      : 0;
    
    if (perf === 0) return 'rgba(100, 100, 100, 0.3)';
    if (perf >= 105) return colors.excellent;
    if (perf >= 100) return colors.good;
    if (perf >= 95) return colors.ok;
    if (perf >= 90) return colors.below;
    return colors.poor;
  };

  useEffect(() => {
    if (!svgRef.current) return;

    const svg = d3.select(svgRef.current);
    const { width, height } = svgRef.current.getBoundingClientRect();
    
    svg.selectAll('*').remove();

    const margin = 30;
    const centerX = width / 2;
    const centerY = height / 2;
    const radius = Math.min(width, height) / 2 - margin;

    // Background
    svg.append('rect')
      .attr('width', width)
      .attr('height', height)
      .attr('fill', colors.bg)
      .attr('rx', isNighthawk ? 0 : 8);

    const g = svg.append('g')
      .attr('transform', `translate(${centerX}, ${centerY})`);

    // TWS scale
    const twsScale = d3.scaleLinear()
      .domain([0, maxTws])
      .range([0, radius]);

    // Draw grid circles (TWS rings)
    const twsSteps = [5, 10, 15, 20];
    twsSteps.forEach(tws => {
      if (tws <= maxTws) {
        g.append('circle')
          .attr('r', twsScale(tws))
          .attr('fill', 'none')
          .attr('stroke', colors.grid)
          .attr('stroke-width', 1);
        
        // Label
        g.append('text')
          .attr('x', 3)
          .attr('y', -twsScale(tws) - 2)
          .attr('fill', colors.text)
          .attr('font-size', 8)
          .attr('font-family', 'JetBrains Mono, monospace')
          .text(`${tws}`);
      }
    });

    // Draw TWA radial lines
    const twaAngles = [0, 45, 90, 135, 180];
    twaAngles.forEach(twa => {
      const angle = (twa - 90) * Math.PI / 180;
      
      // Both sides
      [-1, 1].forEach(side => {
        if (twa === 0 || twa === 180) {
          if (side === -1) return; // Only draw once for 0 and 180
        }
        
        g.append('line')
          .attr('x1', 0)
          .attr('y1', 0)
          .attr('x2', side * radius * Math.cos(angle))
          .attr('y2', radius * Math.sin(angle))
          .attr('stroke', colors.grid)
          .attr('stroke-width', 1)
          .attr('stroke-dasharray', twa === 90 ? '4,4' : 'none');
      });

      // TWA label
      if (twa > 0 && twa < 180) {
        const labelRadius = radius + 12;
        const labelAngle = (twa - 90) * Math.PI / 180;
        
        g.append('text')
          .attr('x', labelRadius * Math.cos(labelAngle))
          .attr('y', labelRadius * Math.sin(labelAngle))
          .attr('fill', colors.text)
          .attr('font-size', 9)
          .attr('font-family', 'JetBrains Mono, monospace')
          .attr('text-anchor', 'middle')
          .attr('dominant-baseline', 'middle')
          .text(`${twa}°`);
      }
    });

    // Draw heatmap cells
    const twaBucketSize = 5;
    const twsBucketSize = 2;

    buckets.forEach(bucket => {
      const twaMin = bucket.twa_bucket;
      const twaMax = bucket.twa_bucket + twaBucketSize;
      const twsMin = bucket.tws_bucket;
      const twsMax = bucket.tws_bucket + twsBucketSize;

      const arc = d3.arc()
        .innerRadius(twsScale(twsMin))
        .outerRadius(twsScale(twsMax))
        .startAngle((twaMin - 90) * Math.PI / 180)
        .endAngle((twaMax - 90) * Math.PI / 180);

      const arcPort = d3.arc()
        .innerRadius(twsScale(twsMin))
        .outerRadius(twsScale(twsMax))
        .startAngle((-twaMax - 90) * Math.PI / 180)
        .endAngle((-twaMin - 90) * Math.PI / 180);

      const color = getColor(bucket);
      const avgPerf = bucket.sample_count > 0 
        ? (bucket.total_performance / bucket.sample_count).toFixed(0) 
        : '---';

      // Starboard
      g.append('path')
        .attr('d', arc as any)
        .attr('fill', color)
        .attr('stroke', colors.bg)
        .attr('stroke-width', 0.5)
        .attr('opacity', 0.8)
        .style('filter', isNighthawk && bucket.sample_count > 0 ? `drop-shadow(0 0 3px ${color})` : 'none')
        .append('title')
        .text(`TWA: ${twaMin}°-${twaMax}°\nTWS: ${twsMin}-${twsMax}kt\nSamples: ${bucket.sample_count}\nPerf: ${avgPerf}%`);

      // Port (mirror)
      g.append('path')
        .attr('d', arcPort as any)
        .attr('fill', color)
        .attr('stroke', colors.bg)
        .attr('stroke-width', 0.5)
        .attr('opacity', 0.8)
        .style('filter', isNighthawk && bucket.sample_count > 0 ? `drop-shadow(0 0 3px ${color})` : 'none');
    });

    // Current position indicator
    if (currentTwa !== null && currentTwa !== undefined && 
        currentTws !== null && currentTws !== undefined) {
      const angle = (Math.abs(currentTwa) - 90) * Math.PI / 180;
      const sign = currentTwa >= 0 ? 1 : -1;
      const r = twsScale(currentTws);
      
      g.append('circle')
        .attr('cx', sign * r * Math.cos(angle))
        .attr('cy', r * Math.sin(angle))
        .attr('r', 5)
        .attr('fill', colors.current)
        .attr('stroke', isNighthawk ? colors.bg : '#fff')
        .attr('stroke-width', 2)
        .style('filter', `drop-shadow(0 0 ${isNighthawk ? 8 : 4}px ${colors.current})`);
    }

    // Wind direction indicator
    g.append('polygon')
      .attr('points', `0,-${radius + 8} -4,-${radius} 4,-${radius}`)
      .attr('fill', colors.wind);

  }, [buckets, maxCount, maxTws, colorBy, colors, currentTwa, currentTws, isNighthawk]);

  const containerClass = isNighthawk
    ? 'widget-nighthawk h-full flex flex-col'
    : 'bg-[#141414] rounded-lg h-full flex flex-col';
  
  const labelClass = isNighthawk
    ? 'text-xs text-[#3a5a3a] uppercase tracking-widest p-2 font-mono'
    : 'text-xs text-gray-400 uppercase tracking-wide p-2';

  const totalSamples = buckets.reduce((sum, b) => sum + b.sample_count, 0);

  return (
    <div className={containerClass}>
      <div className="flex justify-between items-center">
        <span className={labelClass}>Live Polar</span>
        <span className={`text-xs p-2 ${isNighthawk ? 'text-[#3a5a3a] font-mono' : 'text-gray-500'}`}>
          {totalSamples} samples
        </span>
      </div>
      <div className="flex-1 min-h-0">
        <svg
          ref={svgRef}
          className="w-full h-full"
          style={{ display: 'block' }}
        />
      </div>
      {/* Legend */}
      <div className={`flex justify-center gap-2 p-1 text-xs ${isNighthawk ? 'font-mono' : ''}`}>
        <span style={{ color: colors.poor }}>●&lt;90</span>
        <span style={{ color: colors.below }}>●90</span>
        <span style={{ color: colors.ok }}>●95</span>
        <span style={{ color: colors.good }}>●100</span>
        <span style={{ color: colors.excellent }}>●105+</span>
      </div>
    </div>
  );
}
