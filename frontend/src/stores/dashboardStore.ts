/** Dashboard configuration store. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { DashboardConfig, WidgetConfig, WidgetLayout } from '../types/widgets';
import { DEFAULT_DASHBOARD } from '../types/widgets';

interface HistoryDataPoint {
  timestamp: number;
  value: number;
}

// Live polar distribution bucket
export interface LivePolarBucket {
  twa_bucket: number; // e.g., 40 for 40-45 degrees
  tws_bucket: number; // e.g., 10 for 10-12 knots
  sample_count: number;
  total_stw: number;
  total_performance: number;
}

// Smoothing buffer for per-widget smoothing
interface SmoothingBuffer {
  values: number[];
  maxSize: number;
}

interface DashboardStore {
  // Current dashboard config
  dashboard: DashboardConfig;
  
  // Edit mode state
  isEditMode: boolean;
  
  // Historical data for strip charts (keyed by metric)
  history: Record<string, HistoryDataPoint[]>;
  
  // Smoothing buffers per widget (keyed by widget ID)
  smoothingBuffers: Record<string, SmoothingBuffer>;
  
  // Live polar distribution data (accumulated during session)
  livePolarBuckets: LivePolarBucket[];
  
  // Actions
  setEditMode: (editing: boolean) => void;
  updateLayouts: (layouts: WidgetLayout[]) => void;
  addWidget: (widget: WidgetConfig, layout: WidgetLayout) => void;
  removeWidget: (widgetId: string) => void;
  updateWidgetConfig: (widgetId: string, config: Partial<WidgetConfig>) => void;
  resetDashboard: () => void;
  loadDashboard: (config: DashboardConfig) => void;
  
  // History management
  addHistoryPoint: (metric: string, value: number) => void;
  clearHistory: () => void;
  
  // Smoothing
  addSmoothedValue: (widgetId: string, value: number, bufferSize: number) => number;
  getSmoothedValue: (widgetId: string) => number | null;
  
  // Live polar
  addPolarSample: (twa: number, tws: number, stw: number, performance: number | null) => void;
  clearLivePolar: () => void;
}

const MAX_HISTORY_POINTS = 3600; // 1 hour at 1Hz

// TWA bucket size (degrees)
const TWA_BUCKET_SIZE = 5;
// TWS bucket size (knots)
const TWS_BUCKET_SIZE = 2;

export const useDashboardStore = create<DashboardStore>()(
  persist(
    (set, get) => ({
      dashboard: DEFAULT_DASHBOARD,
      isEditMode: false,
      history: {},
      smoothingBuffers: {},
      livePolarBuckets: [],

      setEditMode: (editing) => set({ isEditMode: editing }),

      updateLayouts: (layouts) => set((state) => ({
        dashboard: {
          ...state.dashboard,
          layouts,
        },
      })),

      addWidget: (widget, layout) => set((state) => ({
        dashboard: {
          ...state.dashboard,
          widgets: [...state.dashboard.widgets, widget],
          layouts: [...state.dashboard.layouts, layout],
        },
      })),

      removeWidget: (widgetId) => set((state) => ({
        dashboard: {
          ...state.dashboard,
          widgets: state.dashboard.widgets.filter(w => w.id !== widgetId),
          layouts: state.dashboard.layouts.filter(l => l.i !== widgetId),
        },
      })),

      updateWidgetConfig: (widgetId, config) => set((state) => ({
        dashboard: {
          ...state.dashboard,
          widgets: state.dashboard.widgets.map(w =>
            w.id === widgetId ? { ...w, ...config } : w
          ),
        },
      })),

      resetDashboard: () => set({ dashboard: DEFAULT_DASHBOARD }),

      loadDashboard: (config) => set({ dashboard: config }),

      addHistoryPoint: (metric, value) => {
        if (value === null || value === undefined || isNaN(value)) return;
        
        set((state) => {
          const now = Date.now() / 1000;
          const currentHistory = state.history[metric] || [];
          
          // Add new point
          const newHistory = [...currentHistory, { timestamp: now, value }];
          
          // Trim old points (keep last hour)
          const cutoff = now - 3600;
          const trimmedHistory = newHistory.filter(p => p.timestamp >= cutoff);
          
          // Also limit total points
          const limitedHistory = trimmedHistory.slice(-MAX_HISTORY_POINTS);
          
          return {
            history: {
              ...state.history,
              [metric]: limitedHistory,
            },
          };
        });
      },

      clearHistory: () => set({ history: {} }),

      // Smoothing functions
      addSmoothedValue: (widgetId, value, bufferSize) => {
        if (value === null || value === undefined || isNaN(value)) {
          return get().getSmoothedValue(widgetId) ?? value;
        }

        const state = get();
        const buffer = state.smoothingBuffers[widgetId] || { values: [], maxSize: bufferSize };
        
        // Add new value
        const newValues = [...buffer.values, value];
        
        // Trim to buffer size
        const trimmedValues = newValues.slice(-bufferSize);
        
        // Calculate average
        const avg = trimmedValues.reduce((sum, v) => sum + v, 0) / trimmedValues.length;
        
        // Update buffer
        set((state) => ({
          smoothingBuffers: {
            ...state.smoothingBuffers,
            [widgetId]: { values: trimmedValues, maxSize: bufferSize },
          },
        }));
        
        return avg;
      },

      getSmoothedValue: (widgetId) => {
        const buffer = get().smoothingBuffers[widgetId];
        if (!buffer || buffer.values.length === 0) return null;
        return buffer.values.reduce((sum, v) => sum + v, 0) / buffer.values.length;
      },

      // Live polar functions
      addPolarSample: (twa, tws, stw, performance) => {
        if (twa === null || tws === null || stw === null) return;
        if (isNaN(twa) || isNaN(tws) || isNaN(stw)) return;
        
        // Calculate bucket indices
        const twaBucket = Math.floor(Math.abs(twa) / TWA_BUCKET_SIZE) * TWA_BUCKET_SIZE;
        const twsBucket = Math.floor(tws / TWS_BUCKET_SIZE) * TWS_BUCKET_SIZE;
        
        set((state) => {
          const buckets = [...state.livePolarBuckets];
          
          // Find existing bucket
          const idx = buckets.findIndex(
            b => b.twa_bucket === twaBucket && b.tws_bucket === twsBucket
          );
          
          if (idx >= 0) {
            // Update existing bucket
            buckets[idx] = {
              ...buckets[idx],
              sample_count: buckets[idx].sample_count + 1,
              total_stw: buckets[idx].total_stw + stw,
              total_performance: buckets[idx].total_performance + (performance ?? 0),
            };
          } else {
            // Add new bucket
            buckets.push({
              twa_bucket: twaBucket,
              tws_bucket: twsBucket,
              sample_count: 1,
              total_stw: stw,
              total_performance: performance ?? 0,
            });
          }
          
          return { livePolarBuckets: buckets };
        });
      },

      clearLivePolar: () => set({ livePolarBuckets: [] }),
    }),
    {
      name: 'dashboard-config',
      partialize: (state) => ({ dashboard: state.dashboard }),
    }
  )
);
