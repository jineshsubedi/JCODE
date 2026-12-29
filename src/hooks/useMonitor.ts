import { useEffect, useRef, useState } from 'react';
import type { MonitorSnapshot } from '../../shared/monitor';
import { api } from '../services/api';
import { pushSample } from '../lib/monitorHistory';

/** Polls /api/system/monitor about once a second while `active`; stops (and clears the timer) otherwise. */
export function useMonitor(active: boolean): {
  snapshot: MonitorSnapshot | null;
  history: MonitorSnapshot[];
  error: string | null;
} {
  const [history, setHistory] = useState<MonitorSnapshot[]>([]);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const tick = async () => {
      if (inFlight.current || document.hidden) return;
      inFlight.current = true;
      try {
        const snap = await api.getMonitor();
        if (!cancelled) {
          setHistory((h) => pushSample(h, snap));
          setError(null);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Monitor unavailable.');
      } finally {
        inFlight.current = false;
      }
    };
    void tick();
    const timer = setInterval(() => void tick(), 1000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [active]);

  return { snapshot: history[history.length - 1] ?? null, history, error };
}
