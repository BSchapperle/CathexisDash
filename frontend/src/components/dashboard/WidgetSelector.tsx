/** Widget selector modal for adding new widgets. */
import { useState } from 'react';
import { X } from 'lucide-react';
import { useDashboardStore } from '../../stores/dashboardStore';
import type { WidgetType, MetricType, WidgetConfig, WidgetLayout } from '../../types/widgets';
import { METRIC_METADATA } from '../../types/widgets';

interface WidgetSelectorProps {
  onClose: () => void;
}

const WIDGET_TYPES: { type: WidgetType; label: string; description: string }[] = [
  { type: 'numeric-gauge', label: 'Numeric Gauge', description: 'Large number display' },
  { type: 'performance-gauge', label: 'Performance Gauge', description: 'Percentage with color coding' },
  { type: 'analog-dial', label: 'Analog Dial', description: 'Circular gauge for angles' },
  { type: 'compass', label: 'Compass', description: 'Heading with COG/TWD overlay' },
  { type: 'strip-chart', label: 'Strip Chart', description: 'Time-series line chart' },
  { type: 'live-polar', label: 'Live Polar', description: 'Real-time polar distribution' },
];

const METRIC_GROUPS = {
  'Speed': ['stw', 'sog', 'vmg', 'target_speed'] as MetricType[],
  'Wind': ['tws', 'twa', 'twd', 'aws', 'awa'] as MetricType[],
  'Course': ['hdg', 'cog'] as MetricType[],
  'Performance': ['performance_pct', 'vmg_pct', 'twa_delta', 'optimal_twa'] as MetricType[],
  'Other': ['depth', 'current_drift', 'current_set'] as MetricType[],
};

export function WidgetSelector({ onClose }: WidgetSelectorProps) {
  const { dashboard, addWidget } = useDashboardStore();
  const [selectedType, setSelectedType] = useState<WidgetType | null>(null);
  const [selectedMetric, setSelectedMetric] = useState<MetricType | null>(null);
  const [title, setTitle] = useState('');

  const handleAdd = () => {
    if (!selectedType || !selectedMetric) return;

    // Generate unique ID
    const id = `w${Date.now()}`;
    
    // Find lowest available position
    const maxY = Math.max(0, ...dashboard.layouts.map(l => l.y + l.h));
    
    // Default sizes based on widget type
    const defaultSizes: Record<WidgetType, { w: number; h: number; minW: number; minH: number }> = {
      'numeric-gauge': { w: 3, h: 2, minW: 2, minH: 2 },
      'performance-gauge': { w: 3, h: 2, minW: 2, minH: 2 },
      'analog-dial': { w: 3, h: 3, minW: 3, minH: 3 },
      'compass': { w: 3, h: 3, minW: 3, minH: 3 },
      'strip-chart': { w: 6, h: 2, minW: 4, minH: 2 },
      'wind-rose': { w: 3, h: 3, minW: 3, minH: 3 },
      'polar-position': { w: 4, h: 4, minW: 3, minH: 3 },
      'live-polar': { w: 6, h: 4, minW: 4, minH: 3 },
    };

    const sizes = defaultSizes[selectedType] || { w: 3, h: 2, minW: 2, minH: 2 };

    const getWidgetConfig = () => {
      if (selectedType === 'strip-chart') return { timeWindow: 300, smoothingWindow: 10 };
      if (selectedType === 'live-polar') return { colorBy: 'performance' };
      return {};
    };

    const getWidgetTitle = () => {
      if (title) return title;
      if (selectedType === 'live-polar') return 'Live Polar';
      if (selectedType === 'compass') return 'Compass';
      return selectedMetric ? METRIC_METADATA[selectedMetric].label : 'Widget';
    };

    const widget: WidgetConfig = {
      id,
      type: selectedType,
      title: getWidgetTitle(),
      metric: selectedMetric,
      config: getWidgetConfig(),
    };

    const layout: WidgetLayout = {
      i: id,
      x: 0,
      y: maxY,
      ...sizes,
    };

    addWidget(widget, layout);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50" onClick={onClose}>
      <div 
        className="bg-gray-900 border border-gray-700 rounded-xl p-6 max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-bold text-white">Add Widget</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-white">
            <X size={24} />
          </button>
        </div>

        {/* Step 1: Select widget type */}
        <div className="mb-6">
          <h3 className="text-sm font-medium text-gray-400 mb-3">1. Select Widget Type</h3>
          <div className="grid grid-cols-2 gap-2">
            {WIDGET_TYPES.map(({ type, label, description }) => (
              <button
                key={type}
                onClick={() => setSelectedType(type)}
                className={`p-3 rounded-lg text-left transition-colors ${
                  selectedType === type
                    ? 'bg-[#00ff88]/20 border-2 border-[#00ff88]'
                    : 'bg-gray-800 border border-gray-700 hover:border-gray-600'
                }`}
              >
                <div className="font-medium text-white">{label}</div>
                <div className="text-xs text-gray-400">{description}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Step 2: Select metric (except for compass and live-polar) */}
        {selectedType && selectedType !== 'compass' && selectedType !== 'live-polar' && (
          <div className="mb-6">
            <h3 className="text-sm font-medium text-gray-400 mb-3">2. Select Metric</h3>
            <div className="space-y-4">
              {Object.entries(METRIC_GROUPS).map(([group, metrics]) => (
                <div key={group}>
                  <div className="text-xs text-gray-500 uppercase mb-2">{group}</div>
                  <div className="flex flex-wrap gap-2">
                    {metrics.map(metric => (
                      <button
                        key={metric}
                        onClick={() => setSelectedMetric(metric)}
                        className={`px-3 py-1.5 rounded text-sm transition-colors ${
                          selectedMetric === metric
                            ? 'bg-[#00ff88] text-black font-medium'
                            : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                        }`}
                      >
                        {METRIC_METADATA[metric].label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Step 3: Custom title */}
        {(selectedType === 'compass' || selectedType === 'live-polar' || selectedMetric) && (
          <div className="mb-6">
            <h3 className="text-sm font-medium text-gray-400 mb-3">
              {(selectedType === 'compass' || selectedType === 'live-polar') ? '2' : '3'}. Custom Title (optional)
            </h3>
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder={
                selectedType === 'compass' ? 'Compass' : 
                selectedType === 'live-polar' ? 'Live Polar' : 
                selectedMetric ? METRIC_METADATA[selectedMetric].label : ''
              }
              className="w-full px-4 py-2 bg-gray-800 border border-gray-600 rounded-lg text-white focus:outline-none focus:border-[#00ff88]"
            />
          </div>
        )}

        {/* Actions */}
        <div className="flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-400 hover:text-white transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              if (selectedType === 'compass') {
                setSelectedMetric('hdg');
                handleAdd();
              } else if (selectedType === 'live-polar') {
                setSelectedMetric('performance_pct');
                handleAdd();
              } else {
                handleAdd();
              }
            }}
            disabled={!selectedType || (!selectedMetric && selectedType !== 'compass' && selectedType !== 'live-polar')}
            className="px-6 py-2 bg-[#00ff88] hover:bg-[#00dd77] text-black font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Add Widget
          </button>
        </div>
      </div>
    </div>
  );
}
