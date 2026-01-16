/** Main dashboard page with configurable widgets. */
import { useEffect, useRef, useState } from 'react';
import { useWebSocket } from '../hooks/useWebSocket';
import { useDashboardStore } from '../stores/dashboardStore';
import { ConfigurableDashboard } from '../components/dashboard/ConfigurableDashboard';
import { ConnectionStatus } from '../components/common/ConnectionStatus';
import { RecordingControls } from '../components/common/RecordingControls';
import { Settings, RotateCcw, Check, X } from 'lucide-react';

export function DashboardPage() {
  useWebSocket();
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(1200);
  const { isEditMode, setEditMode, resetDashboard, dashboard } = useDashboardStore();

  // Track container width for responsive grid
  useEffect(() => {
    const updateWidth = () => {
      if (containerRef.current) {
        setContainerWidth(containerRef.current.offsetWidth);
      }
    };

    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  const handleReset = () => {
    if (window.confirm('Reset dashboard to default layout? This will remove all customizations.')) {
      resetDashboard();
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-[#00ff88]">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-[#0a0a0a]/95 backdrop-blur border-b border-gray-800">
        <div className="max-w-[1920px] mx-auto px-4 py-3 flex justify-between items-center">
          <div className="flex items-center gap-4">
            <h1 className="text-xl font-bold text-white">Cathexis Dash</h1>
            <a 
              href="#/races"
              className="px-3 py-1 text-sm text-gray-400 hover:text-white bg-gray-800/50 hover:bg-gray-700/50 rounded transition-colors"
            >
              Races
            </a>
            <a 
              href="#/tactical"
              className="px-3 py-1 text-sm text-gray-400 hover:text-white bg-gray-800/50 hover:bg-gray-700/50 rounded transition-colors"
            >
              Tactical
            </a>
            <a 
              href="#/analysis"
              className="px-3 py-1 text-sm text-gray-400 hover:text-white bg-gray-800/50 hover:bg-gray-700/50 rounded transition-colors"
            >
              Analysis
            </a>
            <a 
              href="#/import"
              className="px-3 py-1 text-sm text-gray-400 hover:text-white bg-gray-800/50 hover:bg-gray-700/50 rounded transition-colors"
            >
              Import
            </a>
            <span className="text-xs text-gray-500 hidden md:inline">
              {dashboard.name}
            </span>
          </div>
          
          <div className="flex items-center gap-3">
            {/* Edit mode controls */}
            {isEditMode ? (
              <div className="flex items-center gap-2 px-3 py-1.5 bg-amber-500/20 border border-amber-500/50 rounded-lg">
                <span className="text-amber-400 text-sm font-medium">Edit Mode</span>
                <button
                  onClick={handleReset}
                  className="p-1 hover:bg-amber-500/20 rounded transition-colors"
                  title="Reset to default"
                >
                  <RotateCcw size={16} className="text-amber-400" />
                </button>
                <button
                  onClick={() => setEditMode(false)}
                  className="p-1 hover:bg-green-500/20 rounded transition-colors"
                  title="Save & exit edit mode"
                >
                  <Check size={16} className="text-green-400" />
                </button>
                <button
                  onClick={() => {
                    // TODO: Revert changes
                    setEditMode(false);
                  }}
                  className="p-1 hover:bg-red-500/20 rounded transition-colors"
                  title="Cancel"
                >
                  <X size={16} className="text-red-400" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setEditMode(true)}
                className="p-2 text-gray-400 hover:text-white bg-gray-800 hover:bg-gray-700 rounded-lg transition-colors"
                title="Edit dashboard"
              >
                <Settings size={18} />
              </button>
            )}

            <RecordingControls />
            <ConnectionStatus />
          </div>
        </div>
      </header>

      {/* Dashboard grid */}
      <main ref={containerRef} className="max-w-[1920px] mx-auto p-4">
        <ConfigurableDashboard width={containerWidth - 32} />
      </main>

      {/* Edit mode hint */}
      {isEditMode && (
        <div className="fixed bottom-6 left-6 px-4 py-2 bg-gray-800 text-gray-300 text-sm rounded-lg shadow-lg">
          💡 Drag widgets by the handle • Resize from corners • Click + to add
        </div>
      )}
    </div>
  );
}
