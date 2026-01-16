/** Renders a widget based on its type. */
import { useMemo, useEffect } from 'react';
import type { WidgetConfig, MetricType, WidgetTheme } from '../../types/widgets';
import { METRIC_METADATA } from '../../types/widgets';
import { useDataStore } from '../../stores/dataStore';
import { useDashboardStore } from '../../stores/dashboardStore';
import { NumericGauge } from '../widgets/NumericGauge';
import { PerformanceGauge } from '../widgets/PerformanceGauge';
import { AnalogDial } from '../widgets/AnalogDial';
import { Compass } from '../widgets/Compass';
import { StripChart } from '../widgets/StripChart';
import { LivePolar } from '../widgets/LivePolar';
import { X, Settings } from 'lucide-react';

interface WidgetRendererProps {
  widget: WidgetConfig;
  isEditMode: boolean;
  onRemove?: () => void;
  onConfigure?: () => void;
}

// Helper to get metric value from current data
function getMetricValue(current: Record<string, unknown> | null, metric: MetricType): number | null {
  if (!current) return null;
  const value = current[metric];
  if (value === undefined || value === null) return null;
  return typeof value === 'number' ? value : null;
}

// Get theme class for widget wrapper
function getThemeClass(theme?: WidgetTheme): string {
  switch (theme) {
    case 'nighthawk':
      return 'theme-nighthawk';
    default:
      return '';
  }
}

export function WidgetRenderer({ widget, isEditMode, onRemove, onConfigure }: WidgetRendererProps) {
  const { current } = useDataStore();
  const { history, addSmoothedValue, livePolarBuckets, addPolarSample } = useDashboardStore();
  
  const rawValue = useMemo(() => {
    return getMetricValue(current as Record<string, unknown>, widget.metric);
  }, [current, widget.metric]);

  // Apply smoothing if configured
  const smoothingSamples = widget.config?.smoothingSamples ?? 0;
  const value = useMemo(() => {
    if (smoothingSamples > 0 && rawValue !== null) {
      return addSmoothedValue(widget.id, rawValue, smoothingSamples);
    }
    return rawValue;
  }, [rawValue, smoothingSamples, widget.id, addSmoothedValue]);

  const meta = METRIC_METADATA[widget.metric];
  const metricHistory = history[widget.metric] || [];
  const theme = widget.config?.theme;
  const themeClass = getThemeClass(theme);

  // Accumulate live polar data when we have TWA/TWS/STW
  useEffect(() => {
    const twa = getMetricValue(current as Record<string, unknown>, 'twa');
    const tws = getMetricValue(current as Record<string, unknown>, 'tws');
    const stw = getMetricValue(current as Record<string, unknown>, 'stw');
    const performance = getMetricValue(current as Record<string, unknown>, 'performance_pct');
    
    if (twa !== null && tws !== null && stw !== null && widget.type === 'live-polar') {
      addPolarSample(twa, tws, stw, performance);
    }
  }, [current, widget.type, addPolarSample]);

  const renderWidget = () => {
    switch (widget.type) {
      case 'numeric-gauge':
        return (
          <NumericGauge
            label={widget.title}
            value={value}
            unit={meta?.unit || ''}
            precision={meta?.precision ?? 1}
            theme={theme}
          />
        );

      case 'performance-gauge':
        return (
          <PerformanceGauge
            label={widget.title}
            value={value}
            theme={theme}
          />
        );

      case 'analog-dial':
        const targetValue = widget.config?.showTarget 
          ? getMetricValue(current as Record<string, unknown>, 'optimal_twa' as MetricType)
          : null;
        return (
          <AnalogDial
            label={widget.title}
            value={value}
            targetValue={targetValue}
            min={meta?.min ?? -180}
            max={meta?.max ?? 180}
            showTarget={Boolean(widget.config?.showTarget)}
            theme={theme}
          />
        );

      case 'compass':
        return (
          <Compass
            heading={getMetricValue(current as Record<string, unknown>, 'hdg' as MetricType)}
            cog={getMetricValue(current as Record<string, unknown>, 'cog' as MetricType)}
            twd={getMetricValue(current as Record<string, unknown>, 'twd' as MetricType)}
            showCog={widget.config?.showCog !== false}
            showTwd={widget.config?.showTwd !== false}
            theme={theme}
          />
        );

      case 'strip-chart':
        return (
          <StripChart
            label={widget.title}
            value={value}
            unit={meta?.unit || ''}
            history={metricHistory}
            timeWindow={widget.config?.timeWindow ?? 300}
            precision={meta?.precision ?? 1}
            smoothingWindow={widget.config?.smoothingWindow ?? 0}
            theme={theme}
          />
        );

      case 'live-polar':
        return (
          <LivePolar
            buckets={livePolarBuckets}
            colorBy={widget.config?.colorBy ?? 'performance'}
            currentTwa={getMetricValue(current as Record<string, unknown>, 'twa')}
            currentTws={getMetricValue(current as Record<string, unknown>, 'tws')}
            currentStw={getMetricValue(current as Record<string, unknown>, 'stw')}
            theme={theme}
          />
        );

      default:
        return (
          <div className={`bg-[#141414] rounded-lg p-3 h-full flex items-center justify-center text-gray-500 ${themeClass}`}>
            Unknown widget type: {widget.type}
          </div>
        );
    }
  };

  return (
    <div className={`relative h-full group ${themeClass}`}>
      {renderWidget()}
      
      {/* Edit mode overlay */}
      {isEditMode && (
        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg flex items-center justify-center gap-2">
          <button
            onClick={onConfigure}
            className="p-2 bg-gray-700 hover:bg-gray-600 rounded-lg transition-colors"
            title="Configure widget"
          >
            <Settings size={16} className="text-white" />
          </button>
          <button
            onClick={onRemove}
            className="p-2 bg-red-600 hover:bg-red-500 rounded-lg transition-colors"
            title="Remove widget"
          >
            <X size={16} className="text-white" />
          </button>
        </div>
      )}
    </div>
  );
}
