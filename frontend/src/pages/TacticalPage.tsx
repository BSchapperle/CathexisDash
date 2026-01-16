/** Tactical racing page with windward/leeward display. */
import { useState, useCallback, useEffect } from 'react';
import { useWebSocket } from '../hooks/useWebSocket';
import { useDataStore } from '../stores/dataStore';
import { WindwardLeeward } from '../components/tactical/WindwardLeeward';
import { ConnectionStatus } from '../components/common/ConnectionStatus';
import { MapPin, RefreshCw, Crosshair } from 'lucide-react';

const API_BASE = 'http://localhost:8000/api';

interface Mark {
  name: string;
  lat: number;
  lon: number;
}

interface TacticalData {
  laylines?: {
    port: number;
    starboard: number;
    portDistance: number;
    starboardDistance: number;
    timeToPort?: number;
    timeToStarboard?: number;
  };
  liftHeader?: {
    degrees: number;
    direction: 'lift' | 'header';
  };
  markInfo?: {
    bearing: number;
    distance: number;
    timeToMark?: number;
  };
}

export function TacticalPage() {
  useWebSocket();
  const { current } = useDataStore();
  
  const [marks, setMarks] = useState<Mark[]>([]);
  const [tacticalData, setTacticalData] = useState<TacticalData>({});
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Form state for adding marks
  const [newMarkName, setNewMarkName] = useState('');
  const [showMarkForm, setShowMarkForm] = useState(false);

  // Load marks
  const loadMarks = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE}/marks`);
      if (response.ok) {
        const data = await response.json();
        setMarks(data);
      }
    } catch (err) {
      console.error('Failed to load marks:', err);
    }
  }, []);

  useEffect(() => {
    loadMarks();
  }, [loadMarks]);

  // Drop mark at current position
  const dropMark = useCallback(async (name: string) => {
    if (!current?.latitude || !current?.longitude) {
      setError('No GPS position available');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(`${API_BASE}/marks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          lat: current.latitude,
          lon: current.longitude,
        }),
      });

      if (!response.ok) throw new Error('Failed to drop mark');
      
      await loadMarks();
      setShowMarkForm(false);
      setNewMarkName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to drop mark');
    } finally {
      setIsLoading(false);
    }
  }, [current, loadMarks]);

  // Set reference TWD
  const setReferenceTwd = useCallback(async () => {
    if (!current?.twd) {
      setError('No wind direction available');
      return;
    }

    try {
      await fetch(`${API_BASE}/tactics/set-reference-twd?twd=${current.twd}`, {
        method: 'POST',
      });
    } catch (err) {
      setError('Failed to set reference TWD');
    }
  }, [current]);

  // Fetch tactical data periodically
  useEffect(() => {
    if (!current?.latitude || !current?.longitude) return;

    const fetchTactical = async () => {
      try {
        const response = await fetch(`${API_BASE}/tactics/summary`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            boat_lat: current.latitude,
            boat_lon: current.longitude,
            hdg: current.hdg ?? 0,
            stw: current.stw ?? 0,
            twa: current.twa ?? 0,
            twd: current.twd ?? 0,
            tws: current.tws ?? 0,
            optimal_twa: current.optimal_twa,
            current_set: current.current_set,
            current_drift: current.current_drift,
          }),
        });

        if (response.ok) {
          const data = await response.json();
          
          setTacticalData({
            laylines: data.laylines ? {
              port: data.laylines.port_layline,
              starboard: data.laylines.starboard_layline,
              portDistance: data.laylines.port_distance,
              starboardDistance: data.laylines.starboard_distance,
              timeToPort: data.laylines.time_to_port,
              timeToStarboard: data.laylines.time_to_starboard,
            } : undefined,
            liftHeader: data.lift_header ? {
              degrees: data.lift_header.shift_degrees,
              direction: data.lift_header.direction,
            } : undefined,
            markInfo: data.windward_mark ? {
              bearing: data.windward_mark.bearing,
              distance: data.windward_mark.distance,
              timeToMark: data.windward_mark.time_to_mark,
            } : undefined,
          });
        }
      } catch (err) {
        // Silently fail - tactical data is optional
      }
    };

    fetchTactical();
    const interval = setInterval(fetchTactical, 2000);
    return () => clearInterval(interval);
  }, [current]);

  const windwardMark = marks.find(m => 
    m.name.toLowerCase().includes('windward') || m.name.toLowerCase() === 'wm'
  );
  const leewardMark = marks.find(m => 
    m.name.toLowerCase().includes('leeward') || m.name.toLowerCase() === 'lm'
  );

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-[#0a0a0a]/95 backdrop-blur border-b border-gray-800">
        <div className="max-w-[1920px] mx-auto px-4 py-3 flex justify-between items-center">
          <div className="flex items-center gap-4">
            <a href="#/" className="text-gray-400 hover:text-white">← Dashboard</a>
            <h1 className="text-xl font-bold">Tactical Display</h1>
          </div>
          <ConnectionStatus />
        </div>
      </header>

      <main className="max-w-[1920px] mx-auto p-4">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Main tactical display */}
          <div className="lg:col-span-2">
            <WindwardLeeward
              windwardMark={windwardMark}
              leewardMark={leewardMark}
              laylines={tacticalData.laylines}
              liftHeader={tacticalData.liftHeader}
            />
          </div>

          {/* Controls sidebar */}
          <div className="space-y-4">
            {/* Mark Management */}
            <div className="bg-[#141414] rounded-xl p-4">
              <h3 className="text-sm font-medium text-white mb-3 flex items-center gap-2">
                <MapPin size={16} />
                Marks
              </h3>

              {/* Current marks */}
              {marks.length > 0 ? (
                <div className="space-y-2 mb-4">
                  {marks.map(mark => (
                    <div 
                      key={mark.name}
                      className="flex justify-between items-center p-2 bg-gray-800/50 rounded"
                    >
                      <div>
                        <span className="text-white font-medium">{mark.name}</span>
                        <div className="text-xs text-gray-400">
                          {mark.lat.toFixed(5)}°, {mark.lon.toFixed(5)}°
                        </div>
                      </div>
                      <button
                        onClick={async () => {
                          await fetch(`${API_BASE}/marks/${mark.name}`, { method: 'DELETE' });
                          loadMarks();
                        }}
                        className="text-red-400 hover:text-red-300 text-sm"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-gray-500 text-sm mb-4">No marks set</p>
              )}

              {/* Quick drop buttons */}
              <div className="flex gap-2 mb-3">
                <button
                  onClick={() => dropMark('Windward')}
                  disabled={!current?.latitude}
                  className="flex-1 px-3 py-2 bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-sm rounded transition-colors flex items-center justify-center gap-1"
                >
                  <Crosshair size={14} />
                  Drop WM
                </button>
                <button
                  onClick={() => dropMark('Leeward')}
                  disabled={!current?.latitude}
                  className="flex-1 px-3 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm rounded transition-colors flex items-center justify-center gap-1"
                >
                  <Crosshair size={14} />
                  Drop LM
                </button>
              </div>

              {/* Custom mark form */}
              {showMarkForm ? (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newMarkName}
                    onChange={(e) => setNewMarkName(e.target.value)}
                    placeholder="Mark name..."
                    className="flex-1 px-3 py-2 bg-gray-800 border border-gray-600 rounded text-white text-sm"
                    autoFocus
                  />
                  <button
                    onClick={() => dropMark(newMarkName)}
                    disabled={!newMarkName.trim()}
                    className="px-3 py-2 bg-[#00ff88] text-black text-sm rounded disabled:opacity-50"
                  >
                    Drop
                  </button>
                  <button
                    onClick={() => {
                      setShowMarkForm(false);
                      setNewMarkName('');
                    }}
                    className="px-3 py-2 text-gray-400 text-sm"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setShowMarkForm(true)}
                  className="w-full px-3 py-2 bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm rounded transition-colors"
                >
                  + Custom Mark
                </button>
              )}

              {error && (
                <p className="text-red-400 text-sm mt-2">{error}</p>
              )}
            </div>

            {/* Wind Reference */}
            <div className="bg-[#141414] rounded-xl p-4">
              <h3 className="text-sm font-medium text-white mb-3 flex items-center gap-2">
                <RefreshCw size={16} />
                Lift/Header Reference
              </h3>
              
              <p className="text-sm text-gray-400 mb-3">
                Set current wind direction as reference for lift/header calculations.
              </p>
              
              <button
                onClick={setReferenceTwd}
                disabled={!current?.twd}
                className="w-full px-3 py-2 bg-[#00d4ff] hover:bg-[#00b8e0] disabled:opacity-50 text-black font-medium text-sm rounded transition-colors"
              >
                Set TWD {current?.twd?.toFixed(0) ?? '--'}° as Reference
              </button>
            </div>

            {/* Current Data */}
            <div className="bg-[#141414] rounded-xl p-4">
              <h3 className="text-sm font-medium text-white mb-3">Current Conditions</h3>
              
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <span className="text-gray-500">TWD</span>
                  <span className="float-right text-[#00d4ff]">{current?.twd?.toFixed(0) ?? '--'}°</span>
                </div>
                <div>
                  <span className="text-gray-500">TWS</span>
                  <span className="float-right text-[#00d4ff]">{current?.tws?.toFixed(1) ?? '--'} kt</span>
                </div>
                <div>
                  <span className="text-gray-500">TWA</span>
                  <span className="float-right text-[#e6ff00]">{current?.twa?.toFixed(0) ?? '--'}°</span>
                </div>
                <div>
                  <span className="text-gray-500">HDG</span>
                  <span className="float-right text-[#e6ff00]">{current?.hdg?.toFixed(0) ?? '--'}°</span>
                </div>
                <div>
                  <span className="text-gray-500">STW</span>
                  <span className="float-right text-white">{current?.stw?.toFixed(1) ?? '--'} kt</span>
                </div>
                <div>
                  <span className="text-gray-500">SOG</span>
                  <span className="float-right text-white">{current?.sog?.toFixed(1) ?? '--'} kt</span>
                </div>
              </div>
            </div>

            {/* Mark Info */}
            {tacticalData.markInfo && (
              <div className="bg-[#141414] rounded-xl p-4">
                <h3 className="text-sm font-medium text-white mb-3">To Windward Mark</h3>
                
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <span className="text-gray-500">Bearing</span>
                    <span className="float-right text-[#ffaa00]">
                      {tacticalData.markInfo.bearing.toFixed(0)}°
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-500">Distance</span>
                    <span className="float-right text-[#ffaa00]">
                      {tacticalData.markInfo.distance.toFixed(2)} nm
                    </span>
                  </div>
                  {tacticalData.markInfo.timeToMark && (
                    <div className="col-span-2">
                      <span className="text-gray-500">ETA</span>
                      <span className="float-right text-white">
                        {Math.floor(tacticalData.markInfo.timeToMark / 60)}:
                        {Math.floor(tacticalData.markInfo.timeToMark % 60).toString().padStart(2, '0')}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
