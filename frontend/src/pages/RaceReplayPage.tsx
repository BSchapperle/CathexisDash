/** Race replay and analysis page. */
import { useState, useEffect, useCallback, useMemo } from 'react';
import { PolarHeatmap } from '../components/analysis/PolarHeatmap';
import { Histogram } from '../components/analysis/Histogram';
import { TrackMap } from '../components/analysis/TrackMap';
import { GapAnalysisPanel } from '../components/analysis/GapAnalysisPanel';
import { Play, Pause, SkipBack, SkipForward, ChevronLeft } from 'lucide-react';

const API_BASE = 'http://localhost:8000/api';

interface ReplayRange {
  start_time: number;
  end_time: number;
  duration_ms: number;
  data_points: number;
}

interface PlaybackFrame {
  timestamp: number;
  lat: number;
  lon: number;
  stw: number;
  tws: number;
  twa: number;
  hdg: number;
  performance_pct: number;
}

export function RaceReplayPage() {
  const [raceId, setRaceId] = useState<string | null>(null);
  const [races, setRaces] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Data states
  const [polarDistribution, setPolarDistribution] = useState<any>(null);
  const [twaHistogram, setTwaHistogram] = useState<any[]>([]);
  const [twsHistogram, setTwsHistogram] = useState<any[]>([]);
  const [gapBreakdown, setGapBreakdown] = useState<any>(null);
  const [track, setTrack] = useState<any[]>([]);
  const [replayRange, setReplayRange] = useState<ReplayRange | null>(null);
  const [polarSummary, setPolarSummary] = useState<any>(null);

  // Playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackTime, setPlaybackTime] = useState<number | null>(null);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [currentFrame, setCurrentFrame] = useState<PlaybackFrame | null>(null);

  // Color mode for polar heatmap
  const [polarColorBy, setPolarColorBy] = useState<'time' | 'performance'>('performance');

  // Load races list
  useEffect(() => {
    const loadRaces = async () => {
      try {
        const response = await fetch(`${API_BASE}/races`);
        if (response.ok) {
          const data = await response.json();
          setRaces(data);
          // Auto-select first race with data
          const raceWithData = data.find((r: any) => r.data_points > 0);
          if (raceWithData) {
            setRaceId(raceWithData.id);
          }
        }
      } catch (err) {
        setError('Failed to load races');
      } finally {
        setLoading(false);
      }
    };
    loadRaces();
  }, []);

  // Load race data when race is selected
  useEffect(() => {
    if (!raceId) return;

    const loadRaceData = async () => {
      setLoading(true);
      setError(null);

      try {
        // Load all data in parallel
        const [
          polarRes,
          twaRes,
          twsRes,
          gapRes,
          trackRes,
          rangeRes,
          summaryRes,
        ] = await Promise.all([
          fetch(`${API_BASE}/races/${raceId}/polar-distribution`),
          fetch(`${API_BASE}/races/${raceId}/histograms/twa`),
          fetch(`${API_BASE}/races/${raceId}/histograms/tws`),
          fetch(`${API_BASE}/races/${raceId}/gap-analysis`),
          fetch(`${API_BASE}/races/${raceId}/track?simplify=true&max_points=500`),
          fetch(`${API_BASE}/races/${raceId}/replay-range`),
          fetch(`${API_BASE}/races/${raceId}/polar-distribution/summary`),
        ]);

        if (polarRes.ok) setPolarDistribution(await polarRes.json());
        if (twaRes.ok) {
          const data = await twaRes.json();
          setTwaHistogram(data.data.map((d: any) => ({
            min: d.twa_min,
            max: d.twa_max,
            count: d.count,
            time_seconds: d.time_seconds,
          })));
        }
        if (twsRes.ok) {
          const data = await twsRes.json();
          setTwsHistogram(data.data.map((d: any) => ({
            min: d.tws_min,
            max: d.tws_max,
            count: d.count,
            time_seconds: d.time_seconds,
          })));
        }
        if (gapRes.ok) setGapBreakdown(await gapRes.json());
        if (trackRes.ok) {
          const data = await trackRes.json();
          setTrack(data.points || []);
        }
        if (rangeRes.ok) {
          const range = await rangeRes.json();
          setReplayRange(range);
          setPlaybackTime(range.start_time);
        }
        if (summaryRes.ok) setPolarSummary(await summaryRes.json());

      } catch (err) {
        setError('Failed to load race data');
      } finally {
        setLoading(false);
      }
    };

    loadRaceData();
  }, [raceId]);

  // Playback loop
  useEffect(() => {
    if (!isPlaying || !replayRange || playbackTime === null) return;

    const interval = setInterval(() => {
      setPlaybackTime(prev => {
        if (prev === null) return replayRange.start_time;
        const next = prev + (100 * playbackSpeed);  // Advance by 100ms * speed
        if (next >= replayRange.end_time) {
          setIsPlaying(false);
          return replayRange.end_time;
        }
        return next;
      });
    }, 100);

    return () => clearInterval(interval);
  }, [isPlaying, replayRange, playbackSpeed, playbackTime]);

  // Fetch frame at playback time
  useEffect(() => {
    if (!raceId || playbackTime === null) return;

    const fetchFrame = async () => {
      try {
        const res = await fetch(`${API_BASE}/races/${raceId}/playback?timestamp=${playbackTime}`);
        if (res.ok) {
          const frame = await res.json();
          setCurrentFrame(frame);
        }
      } catch (err) {
        // Silently fail
      }
    };

    fetchFrame();
  }, [raceId, playbackTime]);

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = parseInt(e.target.value);
    setPlaybackTime(time);
    setIsPlaying(false);
  };

  const formatTimestamp = (ms: number): string => {
    const totalSeconds = Math.floor(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const selectedRace = races.find(r => r.id === raceId);

  if (loading && races.length === 0) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] text-white flex items-center justify-center">
        <div className="text-gray-400">Loading races...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-[#0a0a0a]/95 backdrop-blur border-b border-gray-800">
        <div className="max-w-[1920px] mx-auto px-4 py-3 flex justify-between items-center">
          <div className="flex items-center gap-4">
            <a href="#/" className="text-gray-400 hover:text-white flex items-center gap-1">
              <ChevronLeft size={16} /> Dashboard
            </a>
            <h1 className="text-xl font-bold">Race Analysis</h1>
          </div>
          
          {/* Race selector */}
          <select
            value={raceId || ''}
            onChange={(e) => setRaceId(e.target.value || null)}
            className="bg-gray-800 border border-gray-700 rounded px-3 py-1.5 text-sm"
          >
            <option value="">Select Race</option>
            {races.filter(r => r.data_points > 0).map(race => (
              <option key={race.id} value={race.id}>
                {race.name} ({race.data_points} pts)
              </option>
            ))}
          </select>
        </div>
      </header>

      {/* Main content */}
      <main className="max-w-[1920px] mx-auto p-4">
        {!raceId ? (
          <div className="text-center py-20 text-gray-400">
            Select a race to view analysis
          </div>
        ) : loading ? (
          <div className="text-center py-20 text-gray-400">
            Loading race data...
          </div>
        ) : error ? (
          <div className="text-center py-20 text-red-400">{error}</div>
        ) : (
          <div className="space-y-6">
            {/* Race header */}
            {selectedRace && (
              <div className="bg-[#141414] rounded-xl p-4">
                <h2 className="text-2xl font-bold">{selectedRace.name}</h2>
                <p className="text-gray-400 text-sm">
                  {selectedRace.data_points} data points
                  {replayRange && ` • Duration: ${formatTimestamp(replayRange.duration_ms)}`}
                </p>
              </div>
            )}

            {/* Playback controls */}
            {replayRange && (
              <div className="bg-[#141414] rounded-xl p-4">
                <div className="flex items-center gap-4 mb-3">
                  <button
                    onClick={() => setPlaybackTime(replayRange.start_time)}
                    className="p-2 rounded hover:bg-gray-700 transition-colors"
                    title="Go to start"
                  >
                    <SkipBack size={20} />
                  </button>
                  
                  <button
                    onClick={() => setIsPlaying(!isPlaying)}
                    className="p-3 rounded-full bg-[#00d4ff] text-black hover:bg-[#00b8e0] transition-colors"
                  >
                    {isPlaying ? <Pause size={24} /> : <Play size={24} />}
                  </button>
                  
                  <button
                    onClick={() => setPlaybackTime(replayRange.end_time)}
                    className="p-2 rounded hover:bg-gray-700 transition-colors"
                    title="Go to end"
                  >
                    <SkipForward size={20} />
                  </button>

                  <span className="font-mono text-lg">
                    {playbackTime !== null ? formatTimestamp(playbackTime - replayRange.start_time) : '0:00'}
                    <span className="text-gray-500 mx-2">/</span>
                    {formatTimestamp(replayRange.duration_ms)}
                  </span>

                  <div className="flex items-center gap-2 ml-auto">
                    <span className="text-sm text-gray-400">Speed:</span>
                    {[1, 2, 5, 10].map(speed => (
                      <button
                        key={speed}
                        onClick={() => setPlaybackSpeed(speed)}
                        className={`px-2 py-1 rounded text-sm ${
                          playbackSpeed === speed
                            ? 'bg-[#00d4ff] text-black'
                            : 'bg-gray-700 hover:bg-gray-600'
                        }`}
                      >
                        {speed}x
                      </button>
                    ))}
                  </div>
                </div>

                {/* Timeline slider */}
                <input
                  type="range"
                  min={replayRange.start_time}
                  max={replayRange.end_time}
                  value={playbackTime || replayRange.start_time}
                  onChange={handleSeek}
                  className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer"
                />

                {/* Current metrics */}
                {currentFrame && (
                  <div className="grid grid-cols-6 gap-4 mt-4 text-center">
                    <div>
                      <div className="text-xs text-gray-400">STW</div>
                      <div className="text-lg font-mono">{currentFrame.stw?.toFixed(1) ?? '--'} kt</div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-400">TWS</div>
                      <div className="text-lg font-mono">{currentFrame.tws?.toFixed(1) ?? '--'} kt</div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-400">TWA</div>
                      <div className="text-lg font-mono">{currentFrame.twa?.toFixed(0) ?? '--'}°</div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-400">HDG</div>
                      <div className="text-lg font-mono">{currentFrame.hdg?.toFixed(0) ?? '--'}°</div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-400">Perf</div>
                      <div className={`text-lg font-mono ${
                        (currentFrame.performance_pct ?? 0) >= 100 ? 'text-green-400' : 'text-orange-400'
                      }`}>
                        {currentFrame.performance_pct?.toFixed(0) ?? '--'}%
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-400">Position</div>
                      <div className="text-sm font-mono text-gray-300">
                        {currentFrame.lat?.toFixed(4)}, {currentFrame.lon?.toFixed(4)}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Main grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Track Map */}
              <div className="bg-[#141414] rounded-xl p-4">
                <h3 className="text-sm font-medium text-white mb-3">Race Track</h3>
                {track.length > 0 ? (
                  <TrackMap
                    track={track}
                    width={550}
                    height={400}
                    playbackTime={playbackTime ?? undefined}
                  />
                ) : (
                  <div className="h-[400px] flex items-center justify-center text-gray-500">
                    No track data
                  </div>
                )}
              </div>

              {/* Polar Heatmap */}
              <div className="bg-[#141414] rounded-xl p-4">
                <div className="flex justify-between items-center mb-3">
                  <h3 className="text-sm font-medium text-white">Polar Distribution</h3>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setPolarColorBy('time')}
                      className={`px-2 py-1 text-xs rounded ${
                        polarColorBy === 'time' ? 'bg-[#00d4ff] text-black' : 'bg-gray-700'
                      }`}
                    >
                      Time
                    </button>
                    <button
                      onClick={() => setPolarColorBy('performance')}
                      className={`px-2 py-1 text-xs rounded ${
                        polarColorBy === 'performance' ? 'bg-[#00d4ff] text-black' : 'bg-gray-700'
                      }`}
                    >
                      Performance
                    </button>
                  </div>
                </div>
                {polarDistribution && polarDistribution.buckets.length > 0 ? (
                  <PolarHeatmap
                    buckets={polarDistribution.buckets}
                    colorBy={polarColorBy}
                    width={400}
                    height={400}
                    currentTwa={currentFrame?.twa}
                    currentTws={currentFrame?.tws}
                    currentStw={currentFrame?.stw}
                  />
                ) : (
                  <div className="h-[400px] flex items-center justify-center text-gray-500">
                    No polar data
                  </div>
                )}
              </div>

              {/* Gap Analysis */}
              {gapBreakdown && (
                <div className="bg-[#141414] rounded-xl p-4">
                  <h3 className="text-sm font-medium text-white mb-3">Gap Analysis</h3>
                  <GapAnalysisPanel breakdown={gapBreakdown} />
                </div>
              )}

              {/* Histograms */}
              <div className="bg-[#141414] rounded-xl p-4 space-y-4">
                <h3 className="text-sm font-medium text-white mb-3">Distributions</h3>
                
                <div className="grid grid-cols-2 gap-4">
                  {twaHistogram.length > 0 && (
                    <Histogram
                      data={twaHistogram}
                      title="TWA Distribution"
                      xLabel="TWA (°)"
                      width={260}
                      height={180}
                      colorScheme="cyan"
                    />
                  )}
                  
                  {twsHistogram.length > 0 && (
                    <Histogram
                      data={twsHistogram}
                      title="TWS Distribution"
                      xLabel="TWS (kt)"
                      width={260}
                      height={180}
                      colorScheme="gradient"
                    />
                  )}
                </div>

                {/* Polar Summary */}
                {polarSummary && (
                  <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
                    {polarSummary.upwind && (
                      <div className="bg-[#0d1117] rounded-lg p-3">
                        <div className="text-xs text-gray-400 mb-1">UPWIND</div>
                        <div className="font-mono">
                          <div>Time: {(polarSummary.upwind.time_seconds / 60).toFixed(1)} min</div>
                          <div>Avg TWA: {polarSummary.upwind.avg_twa?.toFixed(1)}°</div>
                          <div className={polarSummary.upwind.avg_performance_pct >= 100 ? 'text-green-400' : 'text-orange-400'}>
                            Perf: {polarSummary.upwind.avg_performance_pct?.toFixed(1)}%
                          </div>
                        </div>
                      </div>
                    )}
                    {polarSummary.reaching && (
                      <div className="bg-[#0d1117] rounded-lg p-3">
                        <div className="text-xs text-gray-400 mb-1">REACHING</div>
                        <div className="font-mono">
                          <div>Time: {(polarSummary.reaching.time_seconds / 60).toFixed(1)} min</div>
                          <div>Avg TWA: {polarSummary.reaching.avg_twa?.toFixed(1)}°</div>
                          <div className={polarSummary.reaching.avg_performance_pct >= 100 ? 'text-green-400' : 'text-orange-400'}>
                            Perf: {polarSummary.reaching.avg_performance_pct?.toFixed(1)}%
                          </div>
                        </div>
                      </div>
                    )}
                    {polarSummary.downwind && (
                      <div className="bg-[#0d1117] rounded-lg p-3">
                        <div className="text-xs text-gray-400 mb-1">DOWNWIND</div>
                        <div className="font-mono">
                          <div>Time: {(polarSummary.downwind.time_seconds / 60).toFixed(1)} min</div>
                          <div>Avg TWA: {polarSummary.downwind.avg_twa?.toFixed(1)}°</div>
                          <div className={polarSummary.downwind.avg_performance_pct >= 100 ? 'text-green-400' : 'text-orange-400'}>
                            Perf: {polarSummary.downwind.avg_performance_pct?.toFixed(1)}%
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
