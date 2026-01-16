/** Polar heatmap component using D3 - Tactiqs-inspired visualization. */
import { useRef, useEffect, useMemo } from 'react';
import * as d3 from 'd3';

interface PolarBucket {
  twa_min: number;
  twa_max: number;
  tws_min: number;
  tws_max: number;
  sample_count: number;
  total_time_seconds: number;
  avg_stw: number;
  avg_performance_pct: number | null;
  target_speed: number | null;
}

interface PolarHeatmapProps {
  buckets: PolarBucket[];
  colorBy?: 'time' | 'performance' | 'count';
  showPolarCurve?: boolean;
  polarCurve?: { twa: number; speed: number }[];
  currentTwa?: number;
  currentTws?: number;
  currentStw?: number;
  width?: number;
  height?: number;
}

export function PolarHeatmap({
  buckets,
  colorBy = 'time',
  showPolarCurve = true,
  polarCurve,
  currentTwa,
  currentTws,
  currentStw,
  width = 400,
  height = 400,
}: PolarHeatmapProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  
  // Calculate max values for scaling
  const { maxTime, maxCount, maxTws } = useMemo(() => {
    let maxTime = 0;
    let maxCount = 0;
    let maxTws = 0;
    
    buckets.forEach(b => {
      maxTime = Math.max(maxTime, b.total_time_seconds);
      maxCount = Math.max(maxCount, b.sample_count);
      maxTws = Math.max(maxTws, b.tws_max);
    });
    
    return { maxTime, maxCount, maxTws: Math.max(maxTws, 20) };
  }, [buckets]);

  // Color scale based on selected metric
  const getColor = (bucket: PolarBucket): string => {
    if (colorBy === 'performance') {
      const perf = bucket.avg_performance_pct;
      if (perf === null || perf === undefined) return 'rgba(100, 100, 100, 0.3)';
      if (perf >= 105) return '#00ff88';
      if (perf >= 100) return '#88ff00';
      if (perf >= 95) return '#ffff00';
      if (perf >= 90) return '#ff8800';
      return '#ff3333';
    }
    
    // Time or count based coloring
    const value = colorBy === 'time' ? bucket.total_time_seconds : bucket.sample_count;
    const maxValue = colorBy === 'time' ? maxTime : maxCount;
    const intensity = Math.min(value / maxValue, 1);
    
    // Blue to cyan to yellow gradient
    const colorScale = d3.scaleSequential()
      .domain([0, 1])
      .interpolator(d3.interpolateViridis);
    
    return colorScale(intensity);
  };

  useEffect(() => {
    if (!svgRef.current || buckets.length === 0) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const margin = 40;
    const centerX = width / 2;
    const centerY = height / 2;
    const radius = Math.min(width, height) / 2 - margin;

    // Background
    svg.append('rect')
      .attr('width', width)
      .attr('height', height)
      .attr('fill', '#0d1117')
      .attr('rx', 12);

    const g = svg.append('g')
      .attr('transform', `translate(${centerX}, ${centerY})`);

    // Draw grid circles (TWS rings)
    const twsSteps = [5, 10, 15, 20, 25];
    const twsScale = d3.scaleLinear()
      .domain([0, maxTws])
      .range([0, radius]);

    twsSteps.forEach(tws => {
      if (tws <= maxTws) {
        g.append('circle')
          .attr('r', twsScale(tws))
          .attr('fill', 'none')
          .attr('stroke', '#21262d')
          .attr('stroke-width', 1);
        
        // Label
        g.append('text')
          .attr('x', 5)
          .attr('y', -twsScale(tws) - 2)
          .attr('fill', '#8b949e')
          .attr('font-size', 8)
          .text(`${tws}kt`);
      }
    });

    // Draw TWA radial lines
    const twaAngles = [0, 30, 45, 60, 90, 120, 135, 150, 180];
    twaAngles.forEach(twa => {
      const angle = (twa - 90) * Math.PI / 180;
      
      // Port side (negative TWA)
      g.append('line')
        .attr('x1', 0)
        .attr('y1', 0)
        .attr('x2', -radius * Math.cos(angle))
        .attr('y2', radius * Math.sin(angle))
        .attr('stroke', '#21262d')
        .attr('stroke-width', 1)
        .attr('stroke-dasharray', twa === 90 ? '4,4' : 'none');
      
      // Starboard side (positive TWA)
      if (twa !== 0 && twa !== 180) {
        g.append('line')
          .attr('x1', 0)
          .attr('y1', 0)
          .attr('x2', radius * Math.cos(angle))
          .attr('y2', radius * Math.sin(angle))
          .attr('stroke', '#21262d')
          .attr('stroke-width', 1)
          .attr('stroke-dasharray', twa === 90 ? '4,4' : 'none');
      }

      // TWA labels
      const labelRadius = radius + 15;
      const labelAngle = (twa - 90) * Math.PI / 180;
      
      if (twa <= 180) {
        g.append('text')
          .attr('x', labelRadius * Math.cos(labelAngle))
          .attr('y', labelRadius * Math.sin(labelAngle))
          .attr('fill', '#8b949e')
          .attr('font-size', 9)
          .attr('text-anchor', 'middle')
          .attr('dominant-baseline', 'middle')
          .text(`${twa}°`);
      }
    });

    // Draw heatmap cells (arc segments)
    const arc = d3.arc<PolarBucket>()
      .innerRadius(d => twsScale(d.tws_min))
      .outerRadius(d => twsScale(d.tws_max))
      .startAngle(d => ((d.twa_min - 90) * Math.PI) / 180)
      .endAngle(d => ((d.twa_max - 90) * Math.PI) / 180);

    // Port side (mirror)
    const arcPort = d3.arc<PolarBucket>()
      .innerRadius(d => twsScale(d.tws_min))
      .outerRadius(d => twsScale(d.tws_max))
      .startAngle(d => ((-d.twa_max - 90) * Math.PI) / 180)
      .endAngle(d => ((-d.twa_min - 90) * Math.PI) / 180);

    // Draw cells - starboard
    g.selectAll('.heatmap-cell-stbd')
      .data(buckets)
      .enter()
      .append('path')
      .attr('class', 'heatmap-cell-stbd')
      .attr('d', arc as any)
      .attr('fill', d => getColor(d))
      .attr('stroke', '#0d1117')
      .attr('stroke-width', 0.5)
      .attr('opacity', 0.8)
      .on('mouseover', function(event, d) {
        d3.select(this).attr('opacity', 1).attr('stroke', '#fff');
      })
      .on('mouseout', function(event, d) {
        d3.select(this).attr('opacity', 0.8).attr('stroke', '#0d1117');
      })
      .append('title')
      .text(d => {
        const perf = d.avg_performance_pct?.toFixed(1) ?? '---';
        return `TWA: ${d.twa_min}°-${d.twa_max}°\nTWS: ${d.tws_min}-${d.tws_max}kt\nTime: ${d.total_time_seconds.toFixed(1)}s\nPerf: ${perf}%`;
      });

    // Draw cells - port (mirror)
    g.selectAll('.heatmap-cell-port')
      .data(buckets)
      .enter()
      .append('path')
      .attr('class', 'heatmap-cell-port')
      .attr('d', arcPort as any)
      .attr('fill', d => getColor(d))
      .attr('stroke', '#0d1117')
      .attr('stroke-width', 0.5)
      .attr('opacity', 0.8)
      .on('mouseover', function() {
        d3.select(this).attr('opacity', 1).attr('stroke', '#fff');
      })
      .on('mouseout', function() {
        d3.select(this).attr('opacity', 0.8).attr('stroke', '#0d1117');
      });

    // Draw polar curve if provided
    if (showPolarCurve && polarCurve && polarCurve.length > 0) {
      const line = d3.lineRadial<{ twa: number; speed: number }>()
        .angle(d => (d.twa - 90) * Math.PI / 180)
        .radius(d => twsScale(d.speed * 2))  // Scale speed to TWS ring
        .curve(d3.curveCardinal);

      g.append('path')
        .datum(polarCurve)
        .attr('d', line)
        .attr('fill', 'none')
        .attr('stroke', '#58a6ff')
        .attr('stroke-width', 2)
        .attr('opacity', 0.8);
    }

    // Draw current position if available
    if (currentTwa !== undefined && currentTws !== undefined) {
      const angle = (Math.abs(currentTwa) - 90) * Math.PI / 180;
      const sign = currentTwa >= 0 ? 1 : -1;
      const r = twsScale(currentTws);
      
      g.append('circle')
        .attr('cx', sign * r * Math.cos(angle))
        .attr('cy', r * Math.sin(angle))
        .attr('r', 6)
        .attr('fill', '#e6ff00')
        .attr('stroke', '#fff')
        .attr('stroke-width', 2)
        .style('filter', 'drop-shadow(0 0 8px #e6ff00)');
    }

    // Wind direction indicator
    g.append('text')
      .attr('x', 0)
      .attr('y', -radius - 25)
      .attr('fill', '#00d4ff')
      .attr('font-size', 10)
      .attr('text-anchor', 'middle')
      .text('WIND');

    g.append('polygon')
      .attr('points', '0,-' + (radius + 15) + ' -5,-' + (radius + 5) + ' 5,-' + (radius + 5))
      .attr('fill', '#00d4ff');

  }, [buckets, colorBy, width, height, maxTime, maxCount, maxTws, showPolarCurve, polarCurve, currentTwa, currentTws]);

  return (
    <div className="relative">
      <svg
        ref={svgRef}
        width={width}
        height={height}
        className="rounded-xl"
      />
      
      {/* Legend */}
      <div className="absolute bottom-2 left-2 text-xs text-gray-400">
        <div className="flex items-center gap-2 mb-1">
          <span>Color: {colorBy === 'time' ? 'Time' : colorBy === 'performance' ? 'Performance' : 'Count'}</span>
        </div>
        {colorBy === 'performance' && (
          <div className="flex items-center gap-1">
            <span className="w-3 h-3 bg-[#ff3333] rounded-sm"></span>
            <span>&lt;90%</span>
            <span className="w-3 h-3 bg-[#ff8800] rounded-sm"></span>
            <span>90-95%</span>
            <span className="w-3 h-3 bg-[#ffff00] rounded-sm"></span>
            <span>95-100%</span>
            <span className="w-3 h-3 bg-[#88ff00] rounded-sm"></span>
            <span>100-105%</span>
            <span className="w-3 h-3 bg-[#00ff88] rounded-sm"></span>
            <span>&gt;105%</span>
          </div>
        )}
      </div>
    </div>
  );
}
