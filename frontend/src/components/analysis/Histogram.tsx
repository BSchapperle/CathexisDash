/** Histogram component for TWA/TWS distribution using D3. */
import { useRef, useEffect } from 'react';
import * as d3 from 'd3';

interface HistogramData {
  min: number;
  max: number;
  count: number;
  time_seconds?: number;
}

interface HistogramProps {
  data: HistogramData[];
  title: string;
  xLabel: string;
  width?: number;
  height?: number;
  colorScheme?: 'blue' | 'cyan' | 'gradient';
}

export function Histogram({
  data,
  title,
  xLabel,
  width = 350,
  height = 200,
  colorScheme = 'cyan'
}: HistogramProps) {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!svgRef.current || data.length === 0) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const margin = { top: 30, right: 20, bottom: 40, left: 50 };
    const chartWidth = width - margin.left - margin.right;
    const chartHeight = height - margin.top - margin.bottom;

    // Background
    svg.append('rect')
      .attr('width', width)
      .attr('height', height)
      .attr('fill', '#0d1117')
      .attr('rx', 8);

    const g = svg.append('g')
      .attr('transform', `translate(${margin.left}, ${margin.top})`);

    // Scales
    const xScale = d3.scaleBand()
      .domain(data.map(d => `${d.min}`))
      .range([0, chartWidth])
      .padding(0.1);

    const maxValue = d3.max(data, d => d.time_seconds ?? d.count) ?? 0;
    const yScale = d3.scaleLinear()
      .domain([0, maxValue * 1.1])
      .range([chartHeight, 0]);

    // Grid lines
    g.append('g')
      .attr('class', 'grid')
      .call(d3.axisLeft(yScale)
        .tickSize(-chartWidth)
        .tickFormat(() => '')
      )
      .selectAll('line')
      .attr('stroke', '#21262d')
      .attr('stroke-dasharray', '2,2');

    g.selectAll('.grid .domain').remove();

    // Bars
    const getBarColor = (d: HistogramData, i: number) => {
      if (colorScheme === 'gradient') {
        const intensity = (d.time_seconds ?? d.count) / maxValue;
        return d3.interpolateViridis(intensity);
      }
      return colorScheme === 'cyan' ? '#00d4ff' : '#3b82f6';
    };

    g.selectAll('.bar')
      .data(data)
      .enter()
      .append('rect')
      .attr('class', 'bar')
      .attr('x', d => xScale(`${d.min}`) ?? 0)
      .attr('y', d => yScale(d.time_seconds ?? d.count))
      .attr('width', xScale.bandwidth())
      .attr('height', d => chartHeight - yScale(d.time_seconds ?? d.count))
      .attr('fill', getBarColor as any)
      .attr('rx', 2)
      .attr('opacity', 0.8)
      .on('mouseover', function() {
        d3.select(this).attr('opacity', 1);
      })
      .on('mouseout', function() {
        d3.select(this).attr('opacity', 0.8);
      })
      .append('title')
      .text(d => {
        const value = d.time_seconds ? `${d.time_seconds.toFixed(1)}s` : `${d.count}`;
        return `${d.min}°-${d.max}°: ${value}`;
      });

    // X axis
    g.append('g')
      .attr('transform', `translate(0, ${chartHeight})`)
      .call(d3.axisBottom(xScale).tickValues(
        data.filter((_, i) => i % 2 === 0).map(d => `${d.min}`)
      ))
      .selectAll('text')
      .attr('fill', '#8b949e')
      .attr('font-size', 10);

    g.selectAll('.domain, .tick line')
      .attr('stroke', '#30363d');

    // Y axis
    g.append('g')
      .call(d3.axisLeft(yScale).ticks(5).tickFormat(d => {
        const val = d as number;
        if (val >= 60) return `${(val / 60).toFixed(0)}m`;
        return `${val.toFixed(0)}s`;
      }))
      .selectAll('text')
      .attr('fill', '#8b949e')
      .attr('font-size', 10);

    // Title
    svg.append('text')
      .attr('x', width / 2)
      .attr('y', 18)
      .attr('fill', '#e6edf3')
      .attr('font-size', 12)
      .attr('font-weight', 'bold')
      .attr('text-anchor', 'middle')
      .text(title);

    // X label
    svg.append('text')
      .attr('x', width / 2)
      .attr('y', height - 5)
      .attr('fill', '#8b949e')
      .attr('font-size', 10)
      .attr('text-anchor', 'middle')
      .text(xLabel);

    // Y label
    svg.append('text')
      .attr('transform', 'rotate(-90)')
      .attr('x', -height / 2)
      .attr('y', 12)
      .attr('fill', '#8b949e')
      .attr('font-size', 10)
      .attr('text-anchor', 'middle')
      .text('Time');

  }, [data, title, xLabel, width, height, colorScheme]);

  return (
    <svg ref={svgRef} width={width} height={height} className="rounded-lg" />
  );
}
