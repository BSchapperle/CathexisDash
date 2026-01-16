/** Connection status indicator. */
import { useDataStore } from '../../stores/dataStore';
import { Wifi, WifiOff, FileText } from 'lucide-react';

export function ConnectionStatus() {
  const { status } = useDataStore();
  
  const getIcon = () => {
    if (!status.nmea_connected) {
      return <WifiOff className="w-4 h-4 text-red-500" />;
    }
    if (status.nmea_mode === 'replay') {
      return <FileText className="w-4 h-4 text-yellow-500" />;
    }
    return <Wifi className="w-4 h-4 text-green-500" />;
  };

  const getText = () => {
    if (!status.nmea_connected) {
      return 'Disconnected';
    }
    if (status.nmea_mode === 'replay') {
      return 'Replay Mode';
    }
    return 'Connected';
  };

  return (
    <div className="flex items-center gap-2 px-4 py-2 bg-black/50 rounded">
      {getIcon()}
      <span className="text-sm text-[#00ff88]">{getText()}</span>
    </div>
  );
}
