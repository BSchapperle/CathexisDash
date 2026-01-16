/** Error message component. */
import { AlertTriangle, RefreshCw, X } from 'lucide-react';

interface ErrorMessageProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  onDismiss?: () => void;
  variant?: 'inline' | 'toast' | 'fullscreen';
}

export function ErrorMessage({
  title = 'Error',
  message,
  onRetry,
  onDismiss,
  variant = 'inline',
}: ErrorMessageProps) {
  if (variant === 'toast') {
    return (
      <div className="fixed bottom-4 right-4 z-50 bg-red-500/10 border border-red-500/30 rounded-lg p-4 max-w-md shadow-lg backdrop-blur">
        <div className="flex items-start gap-3">
          <AlertTriangle className="text-red-500 flex-shrink-0 mt-0.5" size={20} />
          <div className="flex-1">
            <h4 className="text-red-400 font-medium">{title}</h4>
            <p className="text-red-300/80 text-sm mt-1">{message}</p>
            <div className="flex gap-2 mt-3">
              {onRetry && (
                <button
                  onClick={onRetry}
                  className="flex items-center gap-1 px-2 py-1 bg-red-500/20 hover:bg-red-500/30 text-red-300 text-sm rounded transition-colors"
                >
                  <RefreshCw size={14} /> Retry
                </button>
              )}
              {onDismiss && (
                <button
                  onClick={onDismiss}
                  className="flex items-center gap-1 px-2 py-1 text-red-400 hover:text-red-300 text-sm"
                >
                  Dismiss
                </button>
              )}
            </div>
          </div>
          {onDismiss && (
            <button onClick={onDismiss} className="text-red-400 hover:text-red-300">
              <X size={16} />
            </button>
          )}
        </div>
      </div>
    );
  }

  if (variant === 'fullscreen') {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center p-4">
        <div className="text-center max-w-md">
          <AlertTriangle className="text-red-500 mx-auto mb-4" size={48} />
          <h1 className="text-2xl font-bold text-white mb-2">{title}</h1>
          <p className="text-gray-400 mb-6">{message}</p>
          {onRetry && (
            <button
              onClick={onRetry}
              className="px-4 py-2 bg-[#00d4ff] hover:bg-[#00b8e0] text-black font-medium rounded transition-colors"
            >
              Try Again
            </button>
          )}
        </div>
      </div>
    );
  }

  // Inline variant
  return (
    <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4">
      <div className="flex items-start gap-3">
        <AlertTriangle className="text-red-500 flex-shrink-0 mt-0.5" size={20} />
        <div className="flex-1">
          <h4 className="text-red-400 font-medium">{title}</h4>
          <p className="text-red-300/80 text-sm mt-1">{message}</p>
          {onRetry && (
            <button
              onClick={onRetry}
              className="flex items-center gap-1 mt-2 text-red-400 hover:text-red-300 text-sm"
            >
              <RefreshCw size={14} /> Retry
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
