/** Import page for NMEA logs and GPX routes. */
import { useState, useCallback } from 'react';
import { Upload, FileText, Map, CheckCircle, AlertCircle, ChevronLeft, Download } from 'lucide-react';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { ErrorMessage } from '../components/common/ErrorMessage';

const API_BASE = 'http://localhost:8000/api';

interface ImportResult {
  success: boolean;
  race_id?: string;
  race_name?: string;
  data_points?: number;
  duration_seconds?: number;
  message: string;
  errors?: string[];
}

export function ImportPage() {
  const [isLoading, setIsLoading] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [raceName, setRaceName] = useState('');

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      setImportResult(null);
      setError(null);
      // Set default race name from filename
      setRaceName(file.name.replace(/\.(txt|nmea|log|gpx)$/i, ''));
    }
  };

  const handleImportNmea = useCallback(async () => {
    if (!selectedFile) return;

    setIsLoading(true);
    setError(null);
    setImportResult(null);

    const formData = new FormData();
    formData.append('file', selectedFile);
    if (raceName) {
      formData.append('race_name', raceName);
    }

    try {
      const response = await fetch(`${API_BASE}/import/nmea-log`, {
        method: 'POST',
        body: formData,
      });

      const result = await response.json();

      if (response.ok) {
        setImportResult(result);
      } else {
        setError(result.detail || 'Import failed');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import file');
    } finally {
      setIsLoading(false);
    }
  }, [selectedFile, raceName]);

  const handleImportGpx = useCallback(async () => {
    if (!selectedFile) return;

    setIsLoading(true);
    setError(null);
    setImportResult(null);

    const formData = new FormData();
    formData.append('file', selectedFile);

    try {
      const response = await fetch(`${API_BASE}/import/gpx-route`, {
        method: 'POST',
        body: formData,
      });

      const result = await response.json();

      if (response.ok) {
        setImportResult({
          success: true,
          race_name: result.name,
          data_points: result.waypoints?.length || 0,
          message: `Imported ${result.waypoints?.length || 0} waypoints`,
        });
      } else {
        setError(result.detail || 'Import failed');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import file');
    } finally {
      setIsLoading(false);
    }
  }, [selectedFile]);

  const formatDuration = (seconds: number): string => {
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    if (hours > 0) {
      return `${hours}h ${mins}m`;
    }
    return `${mins}m`;
  };

  const isGpxFile = selectedFile?.name.toLowerCase().endsWith('.gpx');
  const isNmeaFile =
    selectedFile?.name.toLowerCase().endsWith('.txt') ||
    selectedFile?.name.toLowerCase().endsWith('.nmea') ||
    selectedFile?.name.toLowerCase().endsWith('.log');

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-[#0a0a0a]/95 backdrop-blur border-b border-gray-800">
        <div className="max-w-[1920px] mx-auto px-4 py-3 flex justify-between items-center">
          <div className="flex items-center gap-4">
            <a
              href="#/"
              className="text-gray-400 hover:text-white flex items-center gap-1"
            >
              <ChevronLeft size={16} /> Dashboard
            </a>
            <h1 className="text-xl font-bold">Import Data</h1>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto p-6">
        {/* File upload area */}
        <div className="bg-[#141414] rounded-xl p-6 mb-6">
          <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <Upload size={20} />
            Select File
          </h2>

          <div
            className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
              selectedFile
                ? 'border-[#00d4ff]/50 bg-[#00d4ff]/5'
                : 'border-gray-700 hover:border-gray-600'
            }`}
          >
            <input
              type="file"
              accept=".txt,.nmea,.log,.gpx"
              onChange={handleFileSelect}
              className="hidden"
              id="file-input"
            />
            <label
              htmlFor="file-input"
              className="cursor-pointer flex flex-col items-center gap-3"
            >
              {selectedFile ? (
                <>
                  <FileText size={48} className="text-[#00d4ff]" />
                  <span className="text-lg font-medium">{selectedFile.name}</span>
                  <span className="text-sm text-gray-400">
                    {(selectedFile.size / 1024).toFixed(1)} KB
                  </span>
                </>
              ) : (
                <>
                  <Upload size={48} className="text-gray-500" />
                  <span className="text-gray-400">
                    Click to select or drag and drop
                  </span>
                  <span className="text-sm text-gray-500">
                    Supports: .txt, .nmea, .log (NMEA), .gpx (Routes)
                  </span>
                </>
              )}
            </label>
          </div>

          {selectedFile && isNmeaFile && (
            <div className="mt-4">
              <label className="block text-sm text-gray-400 mb-1">Race Name</label>
              <input
                type="text"
                value={raceName}
                onChange={(e) => setRaceName(e.target.value)}
                placeholder="Enter race name..."
                className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-white"
              />
            </div>
          )}

          {selectedFile && (
            <div className="mt-4 flex gap-3">
              {isNmeaFile && (
                <button
                  onClick={handleImportNmea}
                  disabled={isLoading}
                  className="flex-1 px-4 py-3 bg-[#00d4ff] hover:bg-[#00b8e0] disabled:opacity-50 text-black font-medium rounded-lg transition-colors flex items-center justify-center gap-2"
                >
                  {isLoading ? (
                    <LoadingSpinner size="sm" />
                  ) : (
                    <FileText size={20} />
                  )}
                  Import NMEA Log
                </button>
              )}
              {isGpxFile && (
                <button
                  onClick={handleImportGpx}
                  disabled={isLoading}
                  className="flex-1 px-4 py-3 bg-[#00ff88] hover:bg-[#00e077] disabled:opacity-50 text-black font-medium rounded-lg transition-colors flex items-center justify-center gap-2"
                >
                  {isLoading ? <LoadingSpinner size="sm" /> : <Map size={20} />}
                  Import GPX Route
                </button>
              )}
            </div>
          )}
        </div>

        {/* Error display */}
        {error && (
          <div className="mb-6">
            <ErrorMessage
              message={error}
              onDismiss={() => setError(null)}
              onRetry={() => (isGpxFile ? handleImportGpx() : handleImportNmea())}
            />
          </div>
        )}

        {/* Success result */}
        {importResult && importResult.success && (
          <div className="bg-green-500/10 border border-green-500/30 rounded-xl p-6 mb-6">
            <div className="flex items-start gap-4">
              <CheckCircle className="text-green-500 flex-shrink-0" size={32} />
              <div className="flex-1">
                <h3 className="text-xl font-semibold text-green-400">
                  Import Successful!
                </h3>
                <p className="text-green-300/80 mt-1">{importResult.message}</p>

                <div className="grid grid-cols-3 gap-4 mt-4">
                  {importResult.race_name && (
                    <div className="bg-[#0a0a0a] rounded-lg p-3">
                      <div className="text-xs text-gray-500">Race Name</div>
                      <div className="font-medium">{importResult.race_name}</div>
                    </div>
                  )}
                  {importResult.data_points !== undefined && (
                    <div className="bg-[#0a0a0a] rounded-lg p-3">
                      <div className="text-xs text-gray-500">Data Points</div>
                      <div className="font-mono font-medium">
                        {importResult.data_points.toLocaleString()}
                      </div>
                    </div>
                  )}
                  {importResult.duration_seconds !== undefined && (
                    <div className="bg-[#0a0a0a] rounded-lg p-3">
                      <div className="text-xs text-gray-500">Duration</div>
                      <div className="font-mono font-medium">
                        {formatDuration(importResult.duration_seconds)}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex gap-3 mt-4">
                  {importResult.race_id && (
                    <a
                      href={`#/analysis`}
                      className="px-4 py-2 bg-[#00d4ff] hover:bg-[#00b8e0] text-black font-medium rounded transition-colors"
                    >
                      View Analysis
                    </a>
                  )}
                  <button
                    onClick={() => {
                      setSelectedFile(null);
                      setImportResult(null);
                      setRaceName('');
                    }}
                    className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded transition-colors"
                  >
                    Import Another
                  </button>
                </div>
              </div>
            </div>

            {/* Show errors if any */}
            {importResult.errors && importResult.errors.length > 0 && (
              <div className="mt-4 p-3 bg-yellow-500/10 border border-yellow-500/30 rounded-lg">
                <div className="flex items-center gap-2 text-yellow-400 text-sm mb-2">
                  <AlertCircle size={16} />
                  {importResult.errors.length} warnings during import
                </div>
                <ul className="text-xs text-yellow-300/70 space-y-1 max-h-32 overflow-y-auto">
                  {importResult.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* Export section */}
        <div className="bg-[#141414] rounded-xl p-6">
          <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <Download size={20} />
            Export Data
          </h2>

          <p className="text-gray-400 text-sm mb-4">
            Export race data from the Analysis page. Supported formats:
          </p>

          <div className="grid grid-cols-3 gap-4">
            <div className="p-4 bg-[#0a0a0a] rounded-lg">
              <div className="font-medium text-[#00d4ff]">CSV</div>
              <p className="text-xs text-gray-500 mt-1">
                Time-series data for spreadsheet analysis
              </p>
            </div>
            <div className="p-4 bg-[#0a0a0a] rounded-lg">
              <div className="font-medium text-[#00ff88]">GPX</div>
              <p className="text-xs text-gray-500 mt-1">
                Track with extensions for Google Earth / mapping
              </p>
            </div>
            <div className="p-4 bg-[#0a0a0a] rounded-lg">
              <div className="font-medium text-[#e6ff00]">JSON</div>
              <p className="text-xs text-gray-500 mt-1">
                Full data export for API consumption
              </p>
            </div>
          </div>
        </div>

        {/* Keyboard shortcuts info */}
        <div className="mt-6 text-center text-xs text-gray-500">
          <p>Keyboard shortcuts: Press <kbd className="px-1 py-0.5 bg-gray-800 rounded">?</kbd> for help</p>
        </div>
      </main>
    </div>
  );
}
