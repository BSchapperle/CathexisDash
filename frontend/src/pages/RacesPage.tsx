/** Races list page for managing recorded races. */
import { useState, useEffect, useCallback } from 'react';
import { listRaces, deleteRace, getRace } from '../api/races';
import type { Race, RaceSummary } from '../api/races';

function formatDate(timestamp: number): string {
  return new Date(timestamp * 1000).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDuration(startTime?: number, endTime?: number): string {
  if (!startTime || !endTime) return '-';
  const seconds = endTime - startTime;
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  return `${minutes}m`;
}

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    recording: 'bg-red-500/20 text-red-400 border-red-500/50',
    complete: 'bg-[#00ff88]/20 text-[#00ff88] border-[#00ff88]/50',
    pending: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/50',
    archived: 'bg-gray-500/20 text-gray-400 border-gray-500/50',
  };

  return (
    <span className={`px-2 py-0.5 text-xs font-medium rounded border ${colors[status] || colors.pending}`}>
      {status}
    </span>
  );
}

interface RaceDetailProps {
  race: RaceSummary;
  onClose: () => void;
  onDelete: () => void;
}

function RaceDetail({ race, onClose, onDelete }: RaceDetailProps) {
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDelete = async () => {
    if (!window.confirm(`Delete race "${race.name}"? This will permanently delete all recorded data.`)) {
      return;
    }
    
    setIsDeleting(true);
    try {
      await deleteRace(race.id);
      onDelete();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to delete race');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={onClose}>
      <div 
        className="bg-gray-900 border border-gray-700 rounded-xl p-6 max-w-lg w-full mx-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-start mb-4">
          <div>
            <h2 className="text-xl font-bold text-white">{race.name}</h2>
            {race.event && <p className="text-gray-400 text-sm">{race.event}</p>}
          </div>
          <StatusBadge status={race.data_status} />
        </div>

        <div className="grid grid-cols-2 gap-4 mb-6">
          <div>
            <p className="text-gray-500 text-xs uppercase">Location</p>
            <p className="text-white">{race.location || '-'}</p>
          </div>
          <div>
            <p className="text-gray-500 text-xs uppercase">Duration</p>
            <p className="text-white">{formatDuration(race.start_time, race.end_time)}</p>
          </div>
          <div>
            <p className="text-gray-500 text-xs uppercase">Data Points</p>
            <p className="text-white">{race.data_points.toLocaleString()}</p>
          </div>
          <div>
            <p className="text-gray-500 text-xs uppercase">Created</p>
            <p className="text-white">{formatDate(race.created_at)}</p>
          </div>
        </div>

        {(race.avg_stw || race.avg_tws || race.avg_performance) && (
          <div className="border-t border-gray-700 pt-4 mb-6">
            <h3 className="text-sm font-medium text-gray-400 mb-3">Performance Summary</h3>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <p className="text-gray-500 text-xs uppercase">Avg STW</p>
                <p className="text-[#00ff88] text-lg font-semibold">
                  {race.avg_stw?.toFixed(1) || '-'} kt
                </p>
              </div>
              <div>
                <p className="text-gray-500 text-xs uppercase">Avg TWS</p>
                <p className="text-[#00ff88] text-lg font-semibold">
                  {race.avg_tws?.toFixed(1) || '-'} kt
                </p>
              </div>
              <div>
                <p className="text-gray-500 text-xs uppercase">Avg Performance</p>
                <p className="text-[#00ff88] text-lg font-semibold">
                  {race.avg_performance?.toFixed(1) || '-'}%
                </p>
              </div>
            </div>
          </div>
        )}

        {race.notes && (
          <div className="border-t border-gray-700 pt-4 mb-6">
            <h3 className="text-sm font-medium text-gray-400 mb-2">Notes</h3>
            <p className="text-white text-sm">{race.notes}</p>
          </div>
        )}

        <div className="flex justify-between">
          <button
            onClick={handleDelete}
            disabled={isDeleting || race.data_status === 'recording'}
            className="px-4 py-2 bg-red-600/20 hover:bg-red-600/40 text-red-400 text-sm font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isDeleting ? 'Deleting...' : 'Delete Race'}
          </button>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white text-sm font-medium rounded-lg transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export function RacesPage() {
  const [races, setRaces] = useState<Race[]>([]);
  const [selectedRace, setSelectedRace] = useState<RaceSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadRaces = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await listRaces();
      setRaces(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load races');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRaces();
  }, [loadRaces]);

  const handleSelectRace = async (race: Race) => {
    try {
      const details = await getRace(race.id);
      setSelectedRace(details);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to load race details');
    }
  };

  const handleDeleteRace = () => {
    setSelectedRace(null);
    loadRaces();
  };

  return (
    <div className="min-h-screen p-4 bg-[#0a0a0a] text-[#00ff88]">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="text-2xl font-bold text-white">Races</h1>
            <p className="text-gray-400 text-sm">Recorded sailing sessions</p>
          </div>
          <a 
            href="#/"
            className="px-4 py-2 bg-gray-800 hover:bg-gray-700 text-white text-sm font-medium rounded-lg transition-colors"
          >
            ← Dashboard
          </a>
        </div>

        {/* Error message */}
        {error && (
          <div className="mb-6 p-4 bg-red-900/30 border border-red-500/50 rounded-lg text-red-400">
            {error}
          </div>
        )}

        {/* Loading state */}
        {isLoading && (
          <div className="text-center py-12 text-gray-400">
            Loading races...
          </div>
        )}

        {/* Empty state */}
        {!isLoading && races.length === 0 && (
          <div className="text-center py-12">
            <p className="text-gray-400 mb-4">No races recorded yet</p>
            <p className="text-gray-500 text-sm">
              Start recording from the dashboard to capture race data
            </p>
          </div>
        )}

        {/* Races list */}
        {!isLoading && races.length > 0 && (
          <div className="space-y-2">
            {races.map((race) => (
              <button
                key={race.id}
                onClick={() => handleSelectRace(race)}
                className="w-full text-left p-4 bg-gray-900/50 hover:bg-gray-800/50 border border-gray-800 hover:border-gray-700 rounded-lg transition-colors"
              >
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <h3 className="text-white font-medium">{race.name}</h3>
                    {race.event && (
                      <p className="text-gray-400 text-sm">{race.event}</p>
                    )}
                  </div>
                  <StatusBadge status={race.data_status} />
                </div>
                
                <div className="flex gap-6 text-sm text-gray-500">
                  <span>{formatDate(race.created_at)}</span>
                  <span>{race.data_points.toLocaleString()} points</span>
                  {race.location && <span>{race.location}</span>}
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Race detail modal */}
        {selectedRace && (
          <RaceDetail
            race={selectedRace}
            onClose={() => setSelectedRace(null)}
            onDelete={handleDeleteRace}
          />
        )}
      </div>
    </div>
  );
}
