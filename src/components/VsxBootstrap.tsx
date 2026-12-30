import { useEffect } from 'react';
import { useVsxStore } from '../stores/useVsxStore';

/** Loads the extensions installed from Open VSX once at start-up. Renders nothing. */
export function VsxBootstrap() {
  useEffect(() => {
    void useVsxStore.getState().loadInstalled();
  }, []);
  return null;
}
