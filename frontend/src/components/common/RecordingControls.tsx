/** Recording controls component with start/stop button. */
import { useState, useCallback } from 'react';
import { useDataStore } from '../../stores/dataStore';
import { createRace, startRecording, stopRecording } from '../../api/races';

export function RecordingControls() {
  const { status, updateStatus } = useDataStore();
  const [isLoading, setIsLoading] = useState(false);
  const [showNewRaceForm, setShowNewRaceForm] = useState(false);
  const [raceName, setRaceName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleStartRecording = useCallback(async () => {
    if (!raceName.trim()) {
      setError('Please enter a race name');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      // Create new race
      const race = await createRace({ name: raceName.trim() });
      
      // Start recording
      await startRecording(race.id);
      
      // Update store
      updateStatus({
        recording: true,
        recording_race_id: race.id,
        recording_race_name: race.name,
      });

      // Reset form
      setShowNewRaceForm(false);
      setRaceName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start recording');
    } finally {
      setIsLoading(false);
    }
  }, [raceName, updateStatus]);

  const handleStopRecording = useCallback(async () => {
    if (!status.recording_race_id) return;

    setIsLoading(true);
    setError(null);

    try {
      await stopRecording(status.recording_race_id);
      
      // Update store
      updateStatus({
        recording: false,
        recording_race_id: null,
        recording_race_name: null,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to stop recording');
    } finally {
      setIsLoading(false);
    }
  }, [status.recording_race_id, updateStatus]);

  // If recording, show stop button and recording indicator
  if (status.recording) {
    return (
      <div className="flex items-center gap-3">
        {/* Recording indicator */}
        <div className="flex items-center gap-2 px-3 py-1.5 bg-red-900/30 border border-red-500/50 rounded-lg">
          <span className="w-2.5 h-2.5 bg-red-500 rounded-full animate-pulse" />
          <span className="text-red-400 text-sm font-medium">
            REC: {status.recording_race_name}
          </span>
        </div>
        
        {/* Stop button */}
        <button
          onClick={handleStopRecording}
          disabled={isLoading}
          className="px-4 py-1.5 bg-red-600 hover:bg-red-700 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isLoading ? 'Stopping...' : 'Stop'}
        </button>

        {error && (
          <span className="text-red-400 text-sm">{error}</span>
        )}
      </div>
    );
  }

  // Not recording - show start button or new race form
  if (showNewRaceForm) {
    return (
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={raceName}
          onChange={(e) => setRaceName(e.target.value)}
          placeholder="Race name..."
          className="px-3 py-1.5 bg-gray-800 border border-gray-600 rounded-lg text-white text-sm focus:outline-none focus:border-[#00ff88] w-48"
          autoFocus
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleStartRecording();
            if (e.key === 'Escape') {
              setShowNewRaceForm(false);
              setRaceName('');
              setError(null);
            }
          }}
        />
        
        <button
          onClick={handleStartRecording}
          disabled={isLoading || !raceName.trim()}
          className="px-4 py-1.5 bg-[#00ff88] hover:bg-[#00dd77] text-black text-sm font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isLoading ? 'Starting...' : 'Start'}
        </button>
        
        <button
          onClick={() => {
            setShowNewRaceForm(false);
            setRaceName('');
            setError(null);
          }}
          className="px-3 py-1.5 text-gray-400 hover:text-white text-sm transition-colors"
        >
          Cancel
        </button>

        {error && (
          <span className="text-red-400 text-sm">{error}</span>
        )}
      </div>
    );
  }

  // Show record button
  return (
    <button
      onClick={() => setShowNewRaceForm(true)}
      className="flex items-center gap-2 px-4 py-1.5 bg-gray-800 hover:bg-gray-700 border border-gray-600 text-white text-sm font-medium rounded-lg transition-colors"
    >
      <span className="w-2.5 h-2.5 bg-red-500 rounded-full" />
      Record
    </button>
  );
}
