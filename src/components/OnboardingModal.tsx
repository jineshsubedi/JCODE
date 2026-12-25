import { useState } from 'react';
import { ChevronRight, ChevronLeft, X } from 'lucide-react';
import { useIdeStore } from '../stores/useIdeStore';
import { calculateHardwareFit } from '../lib/hardwareFit';

const STEPS = [
  'Welcome to OpenCode Studio',
  'Detect System Hardware',
  'Configure Local AI Runtime',
  'Recommended Free Models',
  'Download Preferred Model',
  'Open Your First Project',
  'Start Coding Locally',
];

export function OnboardingModal() {
  const open = useIdeStore((s) => s.onboardingOpen);
  const setOnboardingOpen = useIdeStore((s) => s.setOnboardingOpen);
  const hardware = useIdeStore((s) => s.hardware);
  const runtimeStatus = useIdeStore((s) => s.runtimeStatus);
  const catalogModels = useIdeStore((s) => s.catalogModels);
  const workspaces = useIdeStore((s) => s.workspaces);
  const settings = useIdeStore((s) => s.settings);
  const updateSettings = useIdeStore((s) => s.updateSettings);
  const refreshRuntime = useIdeStore((s) => s.refreshRuntime);
  const switchWorkspace = useIdeStore((s) => s.switchWorkspace);
  const requestDownloadModel = useIdeStore((s) => s.requestDownloadModel);

  const [step, setStep] = useState(0);
  const [selectedModelId, setSelectedModelId] = useState<string>('');

  if (!open) return null;

  const recommended = catalogModels
    .map((m) => ({
      model: m,
      fit: calculateHardwareFit({
        parametersB: m.parametersB,
        bitsPerWeight: m.quantizations[0].bitsPerWeight,
        contextWindow: 8192,
        totalRamGb: hardware?.totalRamGb ?? 16,
        vramGb: hardware?.vramGb ?? null,
        diskFreeGb: hardware?.freeDiskGb ?? null,
      }),
    }))
    .filter((entry) => entry.fit.tier !== 'exceeds')
    .slice(0, 4);

  const finish = async () => {
    await updateSettings({ onboardingCompleted: true });
    setOnboardingOpen(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="flex w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--color-border-hairline)] px-6 py-4">
          <div className="space-y-0.5">
            <div className="tabular-nums text-[11px] font-medium text-[var(--color-ink-muted)]">
              Step {step + 1} of {STEPS.length}
            </div>
            <h2
              id="onboarding-title"
              className="font-[var(--font-display)] text-lg font-semibold text-[var(--color-ink-primary)]"
            >
              {STEPS[step]}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Skip setup wizard"
            onClick={() => void finish()}
            className="rounded p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-[240px] space-y-4 p-6 text-sm text-[var(--color-ink-secondary)]">
          {step === 0 && (
            <div className="space-y-3">
              <p className="leading-relaxed">
                OpenCode Studio is a free, local-first AI code editor inspired by VS Code, Cursor, and Windsurf.
              </p>
              <ul className="space-y-1.5 text-xs text-[var(--color-ink-muted)]">
                <li>• Zero mandatory subscriptions, accounts, or paid API keys.</li>
                <li>• Zero telemetry and no automatic source code uploads.</li>
                <li>• Run open-weight coding models directly on your machine with Ollama or llama.cpp.</li>
              </ul>
            </div>
          )}

          {step === 1 && (
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div className="rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] p-3">
                <div className="text-[var(--color-ink-muted)]">Operating System</div>
                <div className="mt-1 font-mono text-[var(--color-ink-primary)]">{hardware?.os ?? 'Detecting...'}</div>
              </div>
              <div className="rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] p-3">
                <div className="text-[var(--color-ink-muted)]">System Memory</div>
                <div className="tabular-nums mt-1 font-mono text-[var(--color-ink-primary)]">
                  {hardware ? `${hardware.totalRamGb} GB RAM (${hardware.freeRamGb} GB free)` : '—'}
                </div>
              </div>
              <div className="rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] p-3">
                <div className="text-[var(--color-ink-muted)]">CPU Cores</div>
                <div className="tabular-nums mt-1 font-mono text-[var(--color-ink-primary)]">
                  {hardware ? `${hardware.cpuCores} cores` : '—'}
                </div>
              </div>
              <div className="rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] p-3">
                <div className="text-[var(--color-ink-muted)]">Accelerators</div>
                <div className="mt-1 font-mono text-[var(--color-ink-primary)]">
                  {hardware?.gpuName ?? hardware?.accelerators.join(' / ') ?? 'CPU'}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3 text-xs">
              <p>Choose your preferred local inference engine. You can change this anytime in Settings.</p>
              <div className="grid grid-cols-3 gap-2">
                {(['ollama', 'llamacpp', 'openai-compatible'] as const).map((prov) => (
                  <button
                    key={prov}
                    type="button"
                    onClick={() => void updateSettings({ runtimeProvider: prov })}
                    className={`rounded border p-3 text-left font-medium ${
                      settings.runtimeProvider === prov
                        ? 'border-[var(--color-accent)] bg-[var(--color-elevated)] text-[var(--color-ink-primary)]'
                        : 'border-[var(--color-border-hairline)] bg-[var(--color-canvas)] text-[var(--color-ink-secondary)]'
                    }`}
                  >
                    {prov}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between pt-2">
                <span className={runtimeStatus?.online ? 'text-[var(--color-nominal)]' : 'text-[var(--color-caution)]'}>
                  {runtimeStatus?.online ? 'Runtime detected and online' : 'Runtime offline — you can still edit code offline'}
                </span>
                <button
                  type="button"
                  onClick={() => void refreshRuntime()}
                  className="rounded border border-[var(--color-border-hairline)] px-3 py-1 text-[var(--color-ink-primary)] hover:bg-[var(--color-hover)]"
                >
                  Test Connection
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-2 text-xs">
              <p className="mb-2">Models sized for your detected memory ({hardware?.totalRamGb ?? 16} GB RAM):</p>
              {recommended.map(({ model, fit }) => (
                <button
                  key={model.id}
                  type="button"
                  onClick={() => setSelectedModelId(model.id)}
                  className={`flex w-full items-center justify-between rounded border p-3 text-left ${
                    selectedModelId === model.id
                      ? 'border-[var(--color-accent)] bg-[var(--color-elevated)]'
                      : 'border-[var(--color-border-hairline)] bg-[var(--color-canvas)]'
                  }`}
                >
                  <div>
                    <div className="font-medium text-[var(--color-ink-primary)]">{model.name}</div>
                    <div className="text-[11px] text-[var(--color-ink-muted)]">
                      {model.parametersLabel} · {model.license} · {model.quantizations[0].sizeGb} GB download
                    </div>
                  </div>
                  <span className="text-[11px] font-medium text-[var(--color-nominal)]">{fit.label}</span>
                </button>
              ))}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-3 text-xs">
              <p>
                OpenCode Studio never downloads model weights automatically. Click below to review the quantization, memory estimate, and confirmation dialog.
              </p>
              {recommended[0] && (
                <button
                  type="button"
                  onClick={() => {
                    const chosen =
                      catalogModels.find((m) => m.id === selectedModelId) ?? recommended[0].model;
                    requestDownloadModel(chosen);
                  }}
                  className="rounded bg-[var(--color-accent)] px-4 py-2 font-medium text-white hover:bg-[var(--color-accent-hover)]"
                >
                  Review Download for {(catalogModels.find((m) => m.id === selectedModelId) ?? recommended[0].model).name}
                </button>
              )}
            </div>
          )}

          {step === 5 && (
            <div className="space-y-2 text-xs">
              <p>Select a workspace folder to open in the editor:</p>
              {workspaces.map((ws) => (
                <button
                  key={ws.id}
                  type="button"
                  onClick={() => void switchWorkspace(ws.id)}
                  className="flex w-full items-center justify-between rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] p-3 text-left hover:border-[var(--color-accent)]"
                >
                  <span className="font-mono text-[var(--color-ink-primary)]">{ws.id}</span>
                  <span className="tabular-nums text-[var(--color-ink-muted)]">{ws.fileCount} files</span>
                </button>
              ))}
            </div>
          )}

          {step === 6 && (
            <div className="space-y-2 text-xs">
              <p className="text-sm font-medium text-[var(--color-ink-primary)]">You are ready to code locally.</p>
              <p className="leading-relaxed">
                Press <kbd className="rounded border border-[var(--color-border-hairline)] px-1.5 py-0.5 font-mono">Ctrl+Shift+P</kbd> anytime to open the Command Palette, switch workspaces, inspect your runtime, or browse open-weight models.
              </p>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--color-border-hairline)] px-6 py-3">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="flex items-center gap-1 rounded px-3 py-1.5 text-xs font-medium text-[var(--color-ink-secondary)] hover:bg-[var(--color-hover)] disabled:opacity-30"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Back
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void finish()}
              className="rounded px-3 py-1.5 text-xs text-[var(--color-ink-muted)] hover:text-[var(--color-ink-primary)]"
            >
              Skip
            </button>
            {step < STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
                className="flex items-center gap-1 rounded bg-[var(--color-accent)] px-4 py-1.5 text-xs font-medium text-white hover:bg-[var(--color-accent-hover)]"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void finish()}
                className="rounded bg-[var(--color-accent)] px-4 py-1.5 text-xs font-medium text-white hover:bg-[var(--color-accent-hover)]"
              >
                Start Coding
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
