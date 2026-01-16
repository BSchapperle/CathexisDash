/** Configurable dashboard with draggable/resizable widgets. */
import { useCallback, useState, useEffect } from 'react';
import GridLayout from 'react-grid-layout';
import { useDashboardStore } from '../../stores/dashboardStore';
import { useDataStore } from '../../stores/dataStore';
import { WidgetRenderer } from './WidgetRenderer';
import { WidgetSelector } from './WidgetSelector';
import type { WidgetLayout } from '../../types/widgets';
import 'react-grid-layout/css/styles.css';

interface ConfigurableDashboardProps {
  width?: number;
}

export function ConfigurableDashboard({ width = 1200 }: ConfigurableDashboardProps) {
  const { dashboard, isEditMode, updateLayouts, removeWidget, addHistoryPoint, addPolarSample } = useDashboardStore();
  const { current } = useDataStore();
  const [showWidgetSelector, setShowWidgetSelector] = useState(false);

  // Update history when data changes
  useEffect(() => {
    if (!current) return;
    
    // Track history for all metrics that have strip charts
    const stripChartMetrics = dashboard.widgets
      .filter(w => w.type === 'strip-chart')
      .map(w => w.metric);
    
    // Also always track common metrics
    const metricsToTrack = new Set([
      ...stripChartMetrics,
      'twd', 'tws', 'twa', 'stw', 'sog', 'performance_pct'
    ]);

    metricsToTrack.forEach(metric => {
      const value = (current as Record<string, unknown>)[metric];
      if (typeof value === 'number' && !isNaN(value)) {
        addHistoryPoint(metric, value);
      }
    });

    // Feed live polar data if we have a live-polar widget
    const hasLivePolar = dashboard.widgets.some(w => w.type === 'live-polar');
    if (hasLivePolar) {
      const twa = (current as Record<string, unknown>).twa as number | undefined;
      const tws = (current as Record<string, unknown>).tws as number | undefined;
      const stw = (current as Record<string, unknown>).stw as number | undefined;
      const perf = (current as Record<string, unknown>).performance_pct as number | undefined;
      
      if (twa !== undefined && tws !== undefined && stw !== undefined) {
        addPolarSample(twa, tws, stw, perf ?? null);
      }
    }
  }, [current, dashboard.widgets, addHistoryPoint, addPolarSample]);

  const handleLayoutChange = useCallback((newLayout: GridLayout.Layout[]) => {
    if (!isEditMode) return;
    
    const layouts: WidgetLayout[] = newLayout.map(l => ({
      i: l.i,
      x: l.x,
      y: l.y,
      w: l.w,
      h: l.h,
      minW: l.minW,
      minH: l.minH,
      maxW: l.maxW,
      maxH: l.maxH,
    }));
    
    updateLayouts(layouts);
  }, [isEditMode, updateLayouts]);

  const handleRemoveWidget = useCallback((widgetId: string) => {
    if (window.confirm('Remove this widget?')) {
      removeWidget(widgetId);
    }
  }, [removeWidget]);

  return (
    <div className="relative">
      <GridLayout
        className="layout"
        layout={dashboard.layouts}
        cols={dashboard.cols}
        rowHeight={dashboard.rowHeight}
        width={width}
        isDraggable={isEditMode}
        isResizable={isEditMode}
        onLayoutChange={handleLayoutChange}
        draggableHandle=".drag-handle"
        margin={[8, 8]}
        containerPadding={[4, 4]}
        compactType="vertical"
        preventCollision={false}
      >
        {dashboard.widgets.map(widget => {
          const layout = dashboard.layouts.find(l => l.i === widget.id);
          if (!layout) return null;

          return (
            <div key={widget.id} className="relative">
              {/* Drag handle for edit mode */}
              {isEditMode && (
                <div className="drag-handle absolute inset-x-0 top-0 h-6 bg-gray-800/80 rounded-t-lg cursor-move flex items-center justify-center z-10">
                  <div className="flex gap-0.5">
                    <span className="w-1 h-1 bg-gray-500 rounded-full" />
                    <span className="w-1 h-1 bg-gray-500 rounded-full" />
                    <span className="w-1 h-1 bg-gray-500 rounded-full" />
                  </div>
                </div>
              )}
              
              <div className={isEditMode ? 'pt-6 h-full' : 'h-full'}>
                <WidgetRenderer
                  widget={widget}
                  isEditMode={isEditMode}
                  onRemove={() => handleRemoveWidget(widget.id)}
                  onConfigure={() => {/* TODO: open config modal */}}
                />
              </div>
            </div>
          );
        })}
      </GridLayout>

      {/* Add widget button (edit mode) */}
      {isEditMode && (
        <button
          onClick={() => setShowWidgetSelector(true)}
          className="fixed bottom-6 right-6 px-6 py-3 bg-[#00ff88] hover:bg-[#00dd77] text-black font-semibold rounded-lg shadow-lg transition-colors flex items-center gap-2"
        >
          <span className="text-xl">+</span>
          Add Widget
        </button>
      )}

      {/* Widget selector modal */}
      {showWidgetSelector && (
        <WidgetSelector onClose={() => setShowWidgetSelector(false)} />
      )}
    </div>
  );
}
