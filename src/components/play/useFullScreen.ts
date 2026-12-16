import { RefObject, useEffect, useState } from 'react';

/** `window` fills the browser window instead, where the Fullscreen API is missing (iPhone) or refuses. */
export type FullScreenMode = 'screen' | 'window' | null;

export const useFullScreen = (element: RefObject<HTMLElement | null>) => {
  const [mode, setMode] = useState<FullScreenMode>(null);

  // The browser has the last word: Esc, F11 and system gestures end full screen without asking the page.
  useEffect(() => {
    const onChange = () => setMode(document.fullscreenElement ? 'screen' : null);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggle = async () => {
    if (mode === 'window') {
      setMode(null);
      return;
    }
    if (mode === 'screen') {
      await document.exitFullscreen();
      return;
    }
    try {
      if (!document.fullscreenEnabled || !element.current) throw new Error('No full screen here');
      await element.current.requestFullscreen();
    } catch {
      setMode('window');
    }
  };

  /** The browser handles Esc itself in real full screen. */
  const onEscape = () => { if (mode === 'window') setMode(null); };

  return { mode, toggle, onEscape };
};
