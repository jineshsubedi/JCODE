import { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useIdeStore } from '../stores/useIdeStore';
import { calculateHardwareFit } from '../lib/hardwareFit';

export function DownloadConfirmModal() {
  const model = useIdeStore((s) => s.pendingDownloadModel);
  const hardware = useIdeStore((s) => s.hardware);
  const runtimeStatus = useIdeStore((s) => s.runtimeStatus);
  const contextWindow = useIdeStore((s) => s.settings.contextWindow);
  const requestDownloadModel = useIdeStore((s) => s.requestDownloadModel);
  const confirmDownloadModel = useIdeStore((s) => s.confirmDownloadModel);

  const [selectedQuant, setSelectedQuant] = useState<string>('');

  if (!model) return null;

  const activeQuant =
    model.quantizations.find((q) => q.label === selectedQuant) ?? model.quantizations[0];
  const fit = calculateHardwareFit({
    parametersB: model.parametersB,
    bitsPerWeight: activeQuant.bitsPerWeight,
    contextWindow: Math.min(contextWindow, model.contextWindow),
    totalRamGb: hardware?.totalRamGb ?? 16,
    vramGb: hardware?.vramGb ?? null,
    diskFreeGb: hardware?.freeDiskGb ?? null,
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="download-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="w-full max-w-lg rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="download-modal-title" className="font-[var(--font-display)] text-lg font-semibold text-[var(--color-ink-primary)]">
              Confirm Model Download
            </h2>
            <p className="mt-1 text-xs text-[var(--color-ink-secondary)]">
              {model.name} · {model.license}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close download dialog"
            onClick={() => requestDownloadModel(null)}
            className="rounded p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-xs">
          <label className="block space-y-1.5">
            <span className="font-medium text-[var(--color-ink-secondary)]">Quantization</span>
            <select
              value={activeQuant.label}
              onChange={(e) => setSelectedQuant(e.target.value)}
              className="w-full rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-3 py-2 font-mono text-xs text-[var(--color-ink-primary)]"
            >
              {model.quantizations.map((q) => (
                <option key={q.label} value={q.label}>
                  {q.label} — {q.sizeGb} GB download ({q.bitsPerWeight} bpw)
                </option>
              ))}
            </select>
          </label>

          <div className="space-y-1.5 rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] p-3">
            <div className="flex justify-between">
              <span className="text-[var(--color-ink-muted)]">Model weights</span>
              <span className="tabular-nums font-mono text-[var(--color-ink-primary)]">{fit.weightsGb} GB</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--color-ink-muted)]">KV cache ({Math.min(contextWindow, model.contextWindow)} ctx)</span>
              <span className="tabular-nums font-mono text-[var(--color-ink-primary)]">{fit.kvCacheGb} GB</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--color-ink-muted)]">Runtime overhead</span>
              <span className="tabular-nums font-mono text-[var(--color-ink-primary)]">{fit.runtimeOverheadGb} GB</span>
            </div>
            <div className="flex justify-between border-t border-[var(--color-border-hairline)] pt-1.5 font-semibold">
              <span className="text-[var(--color-ink-primary)]">Estimated total memory</span>
              <span className="tabular-nums font-mono text-[var(--color-ink-primary)]">{fit.totalRequiredGb} GB</span>
            </div>
            <p className="pt-1 text-[11px] text-[var(--color-ink-secondary)]">{fit.reason}</p>
          </div>

          {!runtimeStatus?.online && (
            <div className="flex items-start gap-2 rounded border border-[var(--color-caution)]/40 bg-[var(--color-caution)]/10 p-3 text-[var(--color-ink-primary)]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-caution)]" />
              <div className="space-y-1">
                <div className="font-medium">Local runtime not running</div>
                <p className="text-[11px] text-[var(--color-ink-secondary)]">
                  Start Ollama locally and run:{' '}
                  <code className="font-mono text-[var(--color-ink-primary)]">
                    ollama pull {model.ollamaTag ?? model.hfRepo}
                  </code>
                </p>
              </div>
            </div>
          )}

          {!fit.diskSufficient && (
            <div className="flex items-start gap-2 rounded border border-[var(--color-danger)]/40 bg-[var(--color-danger)]/10 p-3 text-[var(--color-danger)]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Available disk space may be insufficient for this model plus buffer.</span>
            </div>
          )}
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => requestDownloadModel(null)}
            className="rounded border border-[var(--color-border-hairline)] px-3.5 py-1.5 text-xs font-medium text-[var(--color-ink-secondary)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void confirmDownloadModel(model, activeQuant.label)}
            className="rounded bg-[var(--color-accent)] px-4 py-1.5 text-xs font-medium text-white hover:bg-[var(--color-accent-hover)]"
          >
            Confirm Download ({activeQuant.sizeGb} GB)
          </button>
        </div>
      </div>
    </div>
  );
}
