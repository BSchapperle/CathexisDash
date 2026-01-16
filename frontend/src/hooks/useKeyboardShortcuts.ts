/** Hook for global keyboard shortcuts. */
import { useEffect, useCallback } from 'react';

interface KeyboardShortcut {
  key: string;
  ctrl?: boolean;
  shift?: boolean;
  alt?: boolean;
  action: () => void;
  description?: string;
}

interface UseKeyboardShortcutsOptions {
  enabled?: boolean;
}

export function useKeyboardShortcuts(
  shortcuts: KeyboardShortcut[],
  options: UseKeyboardShortcutsOptions = {}
) {
  const { enabled = true } = options;

  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (!enabled) return;

      // Ignore if typing in input/textarea
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      for (const shortcut of shortcuts) {
        const keyMatch =
          event.key.toLowerCase() === shortcut.key.toLowerCase() ||
          event.code.toLowerCase() === shortcut.key.toLowerCase();
        const ctrlMatch = !!shortcut.ctrl === (event.ctrlKey || event.metaKey);
        const shiftMatch = !!shortcut.shift === event.shiftKey;
        const altMatch = !!shortcut.alt === event.altKey;

        if (keyMatch && ctrlMatch && shiftMatch && altMatch) {
          event.preventDefault();
          shortcut.action();
          return;
        }
      }
    },
    [shortcuts, enabled]
  );

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);
}

// Predefined shortcut presets
export const PLAYBACK_SHORTCUTS = (controls: {
  play: () => void;
  pause: () => void;
  isPlaying: boolean;
  skipForward: () => void;
  skipBack: () => void;
  speedUp: () => void;
  speedDown: () => void;
}): KeyboardShortcut[] => [
  {
    key: 'Space',
    action: () => (controls.isPlaying ? controls.pause() : controls.play()),
    description: 'Play/Pause',
  },
  {
    key: 'ArrowRight',
    action: controls.skipForward,
    description: 'Skip forward',
  },
  {
    key: 'ArrowLeft',
    action: controls.skipBack,
    description: 'Skip back',
  },
  {
    key: 'ArrowUp',
    action: controls.speedUp,
    description: 'Speed up',
  },
  {
    key: 'ArrowDown',
    action: controls.speedDown,
    description: 'Speed down',
  },
];

export const NAVIGATION_SHORTCUTS = (navigate: (path: string) => void): KeyboardShortcut[] => [
  {
    key: 'h',
    action: () => navigate('#/'),
    description: 'Go to Dashboard',
  },
  {
    key: 'r',
    action: () => navigate('#/races'),
    description: 'Go to Races',
  },
  {
    key: 't',
    action: () => navigate('#/tactical'),
    description: 'Go to Tactical',
  },
  {
    key: 'a',
    action: () => navigate('#/analysis'),
    description: 'Go to Analysis',
  },
  {
    key: 'i',
    action: () => navigate('#/import'),
    description: 'Go to Import',
  },
];
