const GB = 1024 ** 3;

interface ProgressLike {
  status: string;
  completed: number | null;
  total: number | null;
}

/** Ollama reports progress per layer ("pulling <digest>"); this sums layers into one download total. */
export function createPullTracker() {
  const layers = new Map<string, { completed: number; total: number }>();
  return {
    update(evt: ProgressLike): void {
      if (evt.total === null || evt.completed === null || evt.total <= 0) return;
      const prev = layers.get(evt.status);
      layers.set(evt.status, {
        total: Math.max(evt.total, prev?.total ?? 0),
        completed: Math.max(evt.completed, prev?.completed ?? 0),
      });
    },
    snapshot(): { completedGb: number; totalGb: number } {
      let c = 0;
      let t = 0;
      for (const l of layers.values()) {
        c += l.completed;
        t += l.total;
      }
      return { completedGb: Number((c / GB).toFixed(2)), totalGb: Number((t / GB).toFixed(2)) };
    },
  };
}
