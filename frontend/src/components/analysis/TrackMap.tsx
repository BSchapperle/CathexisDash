/** Track map component with performance coloring using D3. */
import { useRef, useEffect, useMemo } from 'react';
import * as d3 from 'd3';

interface TrackPoint {
  timestamp: number;
  lat: number;
  lon: number;
  performance_pct: number | null;
  color: string;
  stw?: number;
  tws?: number;
  twa?: number;
  point_of_sail?: string;
}

interface TrackMapProps {
  track: TrackPoint[];
  width?: number;
  height?: number;
  showMarks?: boolean;
  marks?: { lat: number; lon: number; name: string }[];
  playbackTime?: number;
  onPointClick?: (point: TrackPoint) => void;
}

export function TrackMap({
  track,
  width = 600,
  height = 400,
  showMarks = true,
  marks = [],
  playbackTime,
  onPointClick,
}: TrackMapProps) {
  const svgRef = useRef<SVGSVGElement>(null);

  // Calculate bounds
  const bounds = useMemo(() => {
    if (track.length === 0) return { minLat: 0, maxLat: 0, minLon: 0, maxLon: 0 };
    
    let minLat = Infinity, maxLat = -Infinity;
    let minLon = Infinity, maxLon = -Infinity;
    
    track.forEach(p => {
      minLat = Math.min(minLat, p.lat);
      maxLat = Math.max(maxLat, p.lat);
      minLon = Math.min(minLon, p.lon);
      maxLon = Math.max(maxLon, p.lon);
    });
    
    // Add padding
    const latPad = (maxLat - minLat) * 0.1;
    const lonPad = (maxLon - minLon) * 0.1;
    
    return {
      minLat: minLat - latPad,
      maxLat: maxLat + latPad,
      minLon: minLon - lonPad,
      maxLon: maxLon + lonPad,
    };
  }, [track]);

  // Find playback position
  const playbackPoint = useMemo(() => {
    if (!playbackTime || track.length === 0) return null;
    
    // Find closest point to playback time
    let closest = track[0];
    let minDiff = Math.abs(track[0].timestamp - playbackTime);
    
    track.forEach(p => {
      const diff = Math.abs(p.timestamp - playbackTime);
      if (diff < minDiff) {
        minDiff = diff;
        closest = p;
      }
    });
    
    return closest;
  }, [track, playbackTime]);

  useEffect(() => {
    if (!svgRef.current || track.length === 0) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const margin = { top: 30, right: 20, bottom: 30, left: 20 };
    const chartWidth = width - margin.left - margin.right;
    const chartHeight = height - margin.top - margin.bottom;

    // Background
    svg.append('rect')
      .attr('width', width)
      .attr('height', height)
      .attr('fill', '#0d1117')
      .attr('rx', 12);

    const g = svg.append('g')
      .attr('transform', `translate(${margin.left}, ${margin.top})`);

    // Scales - lon to x, lat to y (flip y for map)
    const xScale = d3.scaleLinear()
      .domain([bounds.minLon, bounds.maxLon])
      .range([0, chartWidth]);

    const yScale = d3.scaleLinear()
      .domain([bounds.minLat, bounds.maxLat])
      .range([chartHeight, 0]);  // Flip for map orientation

    // Draw track segments colored by performance
    for (let i = 1; i < track.length; i++) {
      const prev = track[i - 1];
      const curr = track[i];
      
      g.append('line')
        .attr('x1', xScale(prev.lon))
        .attr('y1', yScale(prev.lat))
        .attr('x2', xScale(curr.lon))
        .attr('y2', yScale(curr.lat))
        .attr('stroke', curr.color)
        .attr('stroke-width', 2)
        .attr('stroke-linecap', 'round')
        .attr('opacity', 0.8);
    }

    // Draw marks
    if (showMarks && marks.length > 0) {
      marks.forEach(mark => {
        g.append('circle')
          .attr('cx', xScale(mark.lon))
          .attr('cy', yScale(mark.lat))
          .attr('r', 8)
          .attr('fill', '#ffaa00')
          .attr('stroke', '#fff')
          .attr('stroke-width', 2);

        g.append('text')
          .attr('x', xScale(mark.lon))
          .attr('y', yScale(mark.lat) - 12)
          .attr('fill', '#fff')
          .attr('font-size', 10)
          .attr('text-anchor', 'middle')
          .text(mark.name);
      });
    }

    // Draw start/finish markers
    if (track.length > 0) {
      const start = track[0];
      const finish = track[track.length - 1];
      
      // Start marker (green)
      g.append('circle')
        .attr('cx', xScale(start.lon))
        .attr('cy', yScale(start.lat))
        .attr('r', 6)
        .attr('fill', '#00ff88')
        .attr('stroke', '#fff')
        .attr('stroke-width', 2);

      // Finish marker (checkered)
      g.append('rect')
        .attr('x', xScale(finish.lon) - 5)
        .attr('y', yScale(finish.lat) - 5)
        .attr('width', 10)
        .attr('height', 10)
        .attr('fill', '#fff')
        .attr('stroke', '#000')
        .attr('stroke-width', 1);
    }

    // Draw playback cursor
    if (playbackPoint) {
      g.append('circle')
        .attr('cx', xScale(playbackPoint.lon))
        .attr('cy', yScale(playbackPoint.lat))
        .attr('r', 8)
        .attr('fill', '#e6ff00')
        .attr('stroke', '#fff')
        .attr('stroke-width', 3)
        .style('filter', 'drop-shadow(0 0 8px #e6ff00)');
    }

    // Title
    svg.append('text')
      .attr('x', width / 2)
      .attr('y', 18)
      .attr('fill', '#e6edf3')
      .attr('font-size', 12)
      .attr('font-weight', 'bold')
      .attr('text-anchor', 'middle')
      .text('Race Track');

    // Legend
    const legend = svg.append('g')
      .attr('transform', `translate(${width - 120}, ${height - 60})`);

    const legendItems = [
      { color: '#00ff88', label: '>105%' },
      { color: '#88ff00', label: '100-105%' },
      { color: '#ffff00', label: '95-100%' },
      { color: '#ff8800', label: '90-95%' },
      { color: '#ff0000', label: '<90%' },
    ];

    legendItems.forEach((item, i) => {
      legend.append('rect')
        .attr('x', 0)
        .attr('y', i * 12)
        .attr('width', 10)
        .attr('height', 8)
        .attr('fill', item.color)
        .attr('rx', 1);

      legend.append('text')
        .attr('x', 15)
        .attr('y', i * 12 + 7)
        .attr('fill', '#8b949e')
        .attr('font-size', 8)
        .text(item.label);
    });

    // North arrow
    const north = svg.append('g')
      .attr('transform', `translate(${width - 30}, 50)`);

    north.append('polygon')
      .attr('points', '0,-15 -5,0 5,0')
      .attr('fill', '#e6edf3');

    north.append('text')
      .attr('y', -18)
      .attr('fill', '#e6edf3')
      .attr('font-size', 10)
      .attr('text-anchor', 'middle')
      .text('N');

  }, [track, bounds, width, height, showMarks, marks, playbackPoint]);

  return (
    <svg ref={svgRef} width={width} height={height} className="rounded-xl" />
  );
}
