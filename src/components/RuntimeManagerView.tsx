import { useState } from 'react';
import { RefreshCw, CheckCircle2, AlertCircle } from 'lucide-react';
import { useIdeStore } from '../stores/useIdeStore';

export function RuntimeManagerView() {
  const hardware = useIdeStore((s) => s.hardware);
  const runtimeStatus = useIdeStore((s) => s.runtimeStatus);
  const settings = useIdeStore((s) => s.settings);
  const updateSettings = useIdeStore((s) => s.updateSettings);
  const refreshRuntime = useIdeStore((s) => s.refreshRuntime);
  const refreshHardware = useIdeStore((s) => s.refreshHardware);
  const notify = useIdeStore((s) => s.notify);

  const [endpointDraft, setEndpointDraft] = useState(settings.runtimeEndpoint);
  const [checking, setChecking] = useState(false);

  const handleCheck = async () => {
    setChecking(true);
    await updateSettings({ runtimeEndpoint: endpointDraft });
    await refreshRuntime();
    setChecking(false);
  };

  return (
    <div className="h-full min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain bg-[var(--color-canvas)]">
      <div className="mx-auto w-full max-w-4xl space-y-6 p-6 pb-12">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-border-hairline)] pb-5">
          <div>
            <h1 className="font-[var(--font-display)] text-2xl font-semibold tracking-tight text-[var(--color-ink-primary)]">
              Local AI Runtime Manager
            </h1>
            <p className="mt-1 text-sm text-[var(--color-ink-secondary)]">
              Connect Ollama, llama.cpp server, or any local OpenAI-compatible runtime. Zero API keys required.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleCheck()}
            className="flex items-center gap-1.5 rounded bg-[var(--color-accent)] px-3.5 py-2 text-xs font-medium text-white hover:bg-[var(--color-accent-hover)]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
            Check Runtime
          </button>
        </div>

        {/* Provider Selection */}
        <section className="space-y-3 rounded-md border border-[var(--color-border-hairline)] bg-[var(--color-surface)] p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--color-ink-primary)]">Inference Engine</h2>
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                runtimeStatus?.online ? 'text-[var(--color-nominal)]' : 'text-[var(--color-caution)]'
              }`}
            >
              {runtimeStatus?.online ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <AlertCircle className="h-3.5 w-3.5" />
              )}
              {runtimeStatus?.online ? `Connected (${runtimeStatus.version})` : 'Offline'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {(
              [
                { id: 'ollama', title: 'Ollama', defaultUrl: 'http://127.0.0.1:11434', desc: 'Recommended local runtime' },
                { id: 'llamacpp', title: 'llama.cpp', defaultUrl: 'http://127.0.0.1:8080', desc: 'Direct GGUF server' },
                { id: 'openai-compatible', title: 'OpenAI-Compatible', defaultUrl: 'http://127.0.0.1:1234', desc: 'LM Studio / vLLM' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setEndpointDraft(opt.defaultUrl);
                  void updateSettings({ runtimeProvider: opt.id, runtimeEndpoint: opt.defaultUrl });
                }}
                className={`rounded border p-3 text-left transition-colors ${
                  settings.runtimeProvider === opt.id
                    ? 'border-[var(--color-accent)] bg-[var(--color-elevated)]'
                    : 'border-[var(--color-border-hairline)] bg-[var(--color-canvas)] hover:border-[var(--color-border-strong)]'
                }`}
              >
                <div className="text-xs font-semibold text-[var(--color-ink-primary)]">{opt.title}</div>
                <div className="mt-0.5 text-[11px] text-[var(--color-ink-muted)]">{opt.desc}</div>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 pt-2 md:grid-cols-2">
            <label className="space-y-1 text-xs">
              <span className="text-[var(--color-ink-secondary)]">Local Endpoint URL</span>
              <input
                type="url"
                value={endpointDraft}
                onChange={(e) => setEndpointDraft(e.target.value)}
                className="w-full rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-3 py-1.5 font-mono text-xs text-[var(--color-ink-primary)]"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--color-ink-secondary)]">Context Window (tokens)</span>
              <select
                value={settings.contextWindow}
                onChange={(e) => void updateSettings({ contextWindow: Number(e.target.value) })}
                className="w-full rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-3 py-1.5 font-mono text-xs text-[var(--color-ink-primary)]"
              >
                <option value={4096}>4096</option>
                <option value={8192}>8192</option>
                <option value={16384}>16384</option>
                <option value={32768}>32768</option>
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--color-ink-secondary)]">GPU Layers (llama.cpp)</span>
              <input
                type="number"
                min={0}
                max={120}
                value={settings.gpuLayers}
                onChange={(e) => void updateSettings({ gpuLayers: Number(e.target.value) || 0 })}
                className="tabular-nums w-full rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-3 py-1.5 font-mono text-xs text-[var(--color-ink-primary)]"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--color-ink-secondary)]">Sampling Temperature</span>
              <input
                type="number"
                min={0}
                max={2}
                step={0.1}
                value={settings.temperature}
                onChange={(e) => void updateSettings({ temperature: Number(e.target.value) })}
                className="tabular-nums w-full rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-3 py-1.5 font-mono text-xs text-[var(--color-ink-primary)]"
              />
            </label>
          </div>

          {runtimeStatus?.error && (
            <p className="text-xs text-[var(--color-caution)]">{runtimeStatus.error}</p>
          )}
        </section>

        {/* Detected System Hardware */}
        <section className="space-y-3 rounded-md border border-[var(--color-border-hairline)] bg-[var(--color-surface)] p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--color-ink-primary)]">Detected Hardware</h2>
            <button
              type="button"
              onClick={async () => {
                await refreshHardware();
                notify('Refreshed hardware scan.', 'success');
              }}
              className="text-xs text-[var(--color-accent)] hover:underline"
            >
              Re-scan
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4 text-xs md:grid-cols-3">
            <div>
              <div className="text-[var(--color-ink-muted)]">Operating System</div>
              <div className="mt-0.5 font-mono text-[var(--color-ink-primary)]">{hardware?.os ?? '—'}</div>
            </div>
            <div>
              <div className="text-[var(--color-ink-muted)]">CPU</div>
              <div className="mt-0.5 truncate text-[var(--color-ink-primary)]">
                {hardware ? `${hardware.cpuCores} cores` : '—'}
              </div>
              <div className="truncate text-[11px] text-[var(--color-ink-muted)]">{hardware?.cpuModel}</div>
            </div>
            <div>
              <div className="text-[var(--color-ink-muted)]">Memory (RAM)</div>
              <div className="tabular-nums mt-0.5 font-mono text-[var(--color-ink-primary)]">
                {hardware ? `${hardware.totalRamGb} GB (${hardware.freeRamGb} GB free)` : '—'}
              </div>
            </div>
            <div>
              <div className="text-[var(--color-ink-muted)]">GPU / Accelerators</div>
              <div className="mt-0.5 text-[var(--color-ink-primary)]">
                {hardware?.gpuName ?? hardware?.accelerators.join(', ') ?? 'CPU'}
              </div>
            </div>
            <div>
              <div className="text-[var(--color-ink-muted)]">Ollama CLI</div>
              <div className="mt-0.5 font-mono text-[var(--color-ink-primary)]">
                {hardware?.detectedBinaries.ollama ?? 'Not installed'}
              </div>
            </div>
            <div>
              <div className="text-[var(--color-ink-muted)]">llama.cpp CLI</div>
              <div className="mt-0.5 font-mono text-[var(--color-ink-primary)]">
                {hardware?.detectedBinaries.llamaCpp ?? 'Not installed'}
              </div>
            </div>
          </div>
        </section>

        {/* Local setup commands */}
        <section className="space-y-2 rounded-md border border-[var(--color-border-hairline)] bg-[var(--color-surface)] p-4 text-xs">
          <h2 className="text-sm font-semibold text-[var(--color-ink-primary)]">Local Setup Guide</h2>
          <p className="text-[var(--color-ink-secondary)]">
            Run these commands on your workstation to install a free local model with zero subscription fees:
          </p>
          <pre className="overflow-x-auto rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] p-3 font-mono text-[11px] text-[var(--color-ink-primary)]">
{`# Install Ollama (macOS / Linux)
curl -fsSL https://ollama.com/install.sh | sh

# Pull a fast coding model and start the local server
ollama pull qwen2.5-coder:7b
ollama serve`}
          </pre>
        </section>
      </div>
    </div>
  );
}
