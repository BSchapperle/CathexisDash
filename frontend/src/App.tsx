import { useState, useEffect, useCallback } from 'react';
import { DashboardPage } from './pages/DashboardPage';
import { RacesPage } from './pages/RacesPage';
import { TacticalPage } from './pages/TacticalPage';
import { RaceReplayPage } from './pages/RaceReplayPage';
import { ImportPage } from './pages/ImportPage';
import { useKeyboardShortcuts, NAVIGATION_SHORTCUTS } from './hooks/useKeyboardShortcuts';
import './App.css';

function App() {
  const [route, setRoute] = useState(window.location.hash || '#/');
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    const handleHashChange = () => setRoute(window.location.hash || '#/');
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const navigate = useCallback((path: string) => {
    window.location.hash = path;
  }, []);

  // Global keyboard shortcuts
  useKeyboardShortcuts([
    ...NAVIGATION_SHORTCUTS(navigate),
    {
      key: '?',
      shift: true,
      action: () => setShowHelp(!showHelp),
      description: 'Toggle help',
    },
    {
      key: 'Escape',
      action: () => setShowHelp(false),
      description: 'Close dialogs',
    },
  ]);

  // Help modal
  const HelpModal = () => (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setShowHelp(false)}>
      <div className="bg-[#141414] rounded-xl p-6 max-w-md w-full" onClick={e => e.stopPropagation()}>
        <h2 className="text-xl font-bold text-white mb-4">Keyboard Shortcuts</h2>
        <div className="space-y-3 text-sm">
          <div className="border-b border-gray-700 pb-2">
            <div className="text-gray-400 text-xs mb-1">NAVIGATION</div>
            <div className="grid grid-cols-2 gap-2">
              <div><kbd className="bg-gray-800 px-2 py-0.5 rounded">H</kbd> Dashboard</div>
              <div><kbd className="bg-gray-800 px-2 py-0.5 rounded">R</kbd> Races</div>
              <div><kbd className="bg-gray-800 px-2 py-0.5 rounded">T</kbd> Tactical</div>
              <div><kbd className="bg-gray-800 px-2 py-0.5 rounded">A</kbd> Analysis</div>
              <div><kbd className="bg-gray-800 px-2 py-0.5 rounded">I</kbd> Import</div>
            </div>
          </div>
          <div className="border-b border-gray-700 pb-2">
            <div className="text-gray-400 text-xs mb-1">PLAYBACK (Analysis)</div>
            <div className="grid grid-cols-2 gap-2">
              <div><kbd className="bg-gray-800 px-2 py-0.5 rounded">Space</kbd> Play/Pause</div>
              <div><kbd className="bg-gray-800 px-2 py-0.5 rounded">←</kbd> Skip Back</div>
              <div><kbd className="bg-gray-800 px-2 py-0.5 rounded">→</kbd> Skip Forward</div>
              <div><kbd className="bg-gray-800 px-2 py-0.5 rounded">↑↓</kbd> Speed</div>
            </div>
          </div>
          <div>
            <div className="text-gray-400 text-xs mb-1">GENERAL</div>
            <div><kbd className="bg-gray-800 px-2 py-0.5 rounded">?</kbd> Toggle Help</div>
            <div><kbd className="bg-gray-800 px-2 py-0.5 rounded">Esc</kbd> Close Dialog</div>
          </div>
        </div>
        <button
          onClick={() => setShowHelp(false)}
          className="mt-4 w-full py-2 bg-gray-800 hover:bg-gray-700 rounded transition-colors"
        >
          Close
        </button>
      </div>
    </div>
  );

  // Simple hash-based routing
  let content;
  switch (route) {
    case '#/races':
      content = <RacesPage />;
      break;
    case '#/tactical':
      content = <TacticalPage />;
      break;
    case '#/analysis':
      content = <RaceReplayPage />;
      break;
    case '#/import':
      content = <ImportPage />;
      break;
    case '#/':
    default:
      content = <DashboardPage />;
  }

  return (
    <>
      {content}
      {showHelp && <HelpModal />}
    </>
  );
}

export default App;
