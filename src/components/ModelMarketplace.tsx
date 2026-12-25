import { useMemo, useState } from 'react';
import { Search, Download, RefreshCw, CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import { useIdeStore } from '../stores/useIdeStore';
import { calculateHardwareFit } from '../lib/hardwareFit';
import type { ModelCategory } from '../types/ide';

const CATEGORIES: Array<{ id: 'all' | ModelCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'general-coding', label: 'Coding' },
  { id: 'completion', label: 'Completion' },
  { id: 'explanation', label: 'Explain' },
  { id: 'chat', label: 'Chat' },
  { id: 'agentic', label: 'Agentic' },
  { id: 'repo-understanding', label: 'Repo' },
  { id: 'embeddings', label: 'Embeddings' },
];

export function ModelMarketplace() {
  const models = useIdeStore((s) => s.catalogModels);
  const loading = useIdeStore((s) => s.catalogLoading);
  const sourceNote = useIdeStore((s) => s.catalogSourceNote);
  const registryStatus = useIdeStore((s) => s.catalogRegistryStatus);
  const hardware = useIdeStore((s) => s.hardware);
  const runtimeStatus = useIdeStore((s) => s.runtimeStatus);
  const settings = useIdeStore((s) => s.settings);
  const discoverModels = useIdeStore((s) => s.discoverModels);
  const requestDownloadModel = useIdeStore((s) => s.requestDownloadModel);
  const updateSettings = useIdeStore((s) => s.updateSettings);
  const openSpecialTab = useIdeStore((s) => s.openSpecialTab);
  const notify = useIdeStore((s) => s.notify);

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | ModelCategory>('all');
  const [fitFilter, setFitFilter] = useState<'all' | 'fits'>('all');
  const [maxParams, setMaxParams] = useState<number>(100);

  const enriched = useMemo(() => {
    const totalRam = hardware?.totalRamGb ?? 16;
    const vram = hardware?.vramGb ?? null;
    const disk = hardware?.freeDiskGb ?? null;

    return models.map((m) => {
      const q = m.quantizations[0];
      const fit = calculateHardwareFit({
        parametersB: m.parametersB,
        bitsPerWeight: q.bitsPerWeight,
        contextWindow: Math.min(settings.contextWindow, m.contextWindow),
        totalRamGb: totalRam,
        vramGb: vram,
        diskFreeGb: disk,
      });
      const installed =
        runtimeStatus?.models.some((rm) => m.ollamaTag && rm.name.startsWith(m.ollamaTag.split(':')[0])) ?? false;
      return { model: m, fit, quant: q, installed };
    });
  }, [models, hardware, runtimeStatus, settings.contextWindow]);

  const filtered = enriched.filter(({ model, fit }) => {
    if (category !== 'all' && !model.categories.includes(category)) return false;
    if (fitFilter === 'fits' && fit.tier === 'exceeds') return false;
    if (model.parametersB > maxParams) return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      return (
        model.name.toLowerCase().includes(q) ||
        model.family.toLowerCase().includes(q) ||
        model.provider.toLowerCase().includes(q) ||
        model.hfRepo.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="flex flex-1 flex-col overflow-y-auto bg-[var(--color-canvas)]">
      <div className="mx-auto w-full max-w-6xl space-y-6 p-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-border-hairline)] pb-5">
          <div className="space-y-1">
            <h1 className="font-[var(--font-display)] text-2xl font-semibold tracking-tight text-[var(--color-ink-primary)]">
              Model Marketplace
            </h1>
            <p className="text-sm text-[var(--color-ink-secondary)]">
              Discover free, open-weight coding models for local execution. Every download requires explicit confirmation.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openSpecialTab('runtime', 'Runtime Manager')}
              className="rounded border border-[var(--color-border-hairline)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-medium text-[var(--color-ink-primary)] hover:bg-[var(--color-hover)]"
            >
              Runtime Settings
            </button>
            <button
              type="button"
              onClick={() => void discoverModels(query)}
              className="flex items-center gap-1.5 rounded bg-[var(--color-accent)] px-3 py-1.5 text-xs font-medium text-white hover:bg-[var(--color-accent-hover)]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh Registry
            </button>
          </div>
        </div>

        {/* Detected hardware strip (4-column flat hairline layout) */}
        <div className="grid grid-cols-2 gap-4 border-b border-[var(--color-border-hairline)] pb-5 md:grid-cols-4">
          <div>
            <div className="text-xs text-[var(--color-ink-muted)]">System RAM</div>
            <div className="tabular-nums mt-0.5 font-mono text-base font-semibold text-[var(--color-ink-primary)]">
              {hardware ? `${hardware.totalRamGb} GB` : 'Detecting...'}
            </div>
            <div className="text-[11px] text-[var(--color-ink-muted)]">
              {hardware ? `${hardware.freeRamGb} GB currently free` : ''}
            </div>
          </div>
          <div>
            <div className="text-xs text-[var(--color-ink-muted)]">GPU / Accelerator</div>
            <div className="mt-0.5 truncate text-base font-semibold text-[var(--color-ink-primary)]">
              {hardware?.gpuName ?? 'CPU Inference'}
            </div>
            <div className="text-[11px] text-[var(--color-ink-muted)]">
              {hardware?.vramGb ? `${hardware.vramGb} GB VRAM` : hardware?.accelerators.join(' · ') ?? 'CPU'}
            </div>
          </div>
          <div>
            <div className="text-xs text-[var(--color-ink-muted)]">Free Disk Space</div>
            <div className="tabular-nums mt-0.5 font-mono text-base font-semibold text-[var(--color-ink-primary)]">
              {hardware?.freeDiskGb !== null && hardware?.freeDiskGb !== undefined
                ? `${hardware.freeDiskGb} GB`
                : 'Unknown'}
            </div>
            <div className="text-[11px] text-[var(--color-ink-muted)]">
              Local model directory
            </div>
          </div>
          <div>
            <div className="text-xs text-[var(--color-ink-muted)]">Local AI Runtime</div>
            <div className="mt-0.5 text-base font-semibold text-[var(--color-ink-primary)]">
              {runtimeStatus?.online ? `${runtimeStatus.provider} online` : `${settings.runtimeProvider} offline`}
            </div>
            <div className="text-[11px] text-[var(--color-ink-muted)]">
              {registryStatus === 'live' ? 'Live Hugging Face registry' : 'Offline starter index'}
            </div>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void discoverModels(query);
              }}
              className="relative min-w-[240px] flex-1"
            >
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-ink-muted)]" />
              <input
                type="search"
                aria-label="Search Hugging Face and local models"
                placeholder="Search Qwen Coder, DeepSeek, StarCoder2, CodeGemma, Granite, Llama..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full rounded border border-[var(--color-border-hairline)] bg-[var(--color-surface)] py-2 pl-9 pr-3 text-xs text-[var(--color-ink-primary)] outline-none focus:border-[var(--color-accent)]"
              />
            </form>

            <select
              aria-label="Filter by parameter size"
              value={maxParams}
              onChange={(e) => setMaxParams(Number(e.target.value))}
              className="rounded border border-[var(--color-border-hairline)] bg-[var(--color-surface)] px-3 py-2 text-xs text-[var(--color-ink-primary)]"
            >
              <option value={100}>All sizes</option>
              <option value={4}>Up to 4B</option>
              <option value={8}>Up to 8B</option>
              <option value={16}>Up to 16B</option>
            </select>

            <button
              type="button"
              onClick={() => setFitFilter((f) => (f === 'all' ? 'fits' : 'all'))}
              className={`whitespace-nowrap rounded border px-3 py-2 text-xs font-medium transition-colors ${
                fitFilter === 'fits'
                  ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/15 text-[var(--color-accent)]'
                  : 'border-[var(--color-border-hairline)] bg-[var(--color-surface)] text-[var(--color-ink-secondary)] hover:text-[var(--color-ink-primary)]'
              }`}
            >
              Fits my hardware
            </button>
          </div>

          <div className="flex flex-nowrap items-center gap-1 overflow-x-auto rounded-md bg-[var(--color-surface)] p-1">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`whitespace-nowrap rounded px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  category === cat.id
                    ? 'bg-[var(--color-elevated)] text-[var(--color-ink-primary)]'
                    : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink-secondary)]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {sourceNote && (
            <p className="text-xs text-[var(--color-ink-muted)]">{sourceNote}</p>
          )}
        </div>

        {/* Model list — clean single-level grid with unboxed metadata */}
        {loading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-44 animate-pulse rounded border border-[var(--color-border-hairline)] bg-[var(--color-surface)]"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded border border-[var(--color-border-hairline)] bg-[var(--color-surface)] p-10 text-center">
            <p className="text-sm text-[var(--color-ink-secondary)]">
              No models match your current filters.
            </p>
            <button
              type="button"
              onClick={() => {
                setCategory('all');
                setFitFilter('all');
                setMaxParams(100);
                setQuery('');
              }}
              className="mt-3 rounded border border-[var(--color-border-hairline)] px-3 py-1.5 text-xs font-medium text-[var(--color-ink-primary)] hover:bg-[var(--color-hover)]"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filtered.map(({ model, fit, quant, installed }) => (
              <article
                key={model.id}
                className="flex flex-col justify-between gap-4 rounded-md border border-[var(--color-border-hairline)] bg-[var(--color-surface)] p-4 transition-colors hover:border-[var(--color-border-strong)]"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="truncate font-[var(--font-display)] text-[15px] font-semibold text-[var(--color-ink-primary)]">
                        {model.name}
                      </h2>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--color-ink-muted)]">
                        <span>{model.provider}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums font-mono">{model.parametersLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{model.license}</span>
                      </div>
                    </div>

                    <span
                      className={`inline-flex shrink-0 items-center gap-1 text-xs font-medium ${
                        fit.tier === 'fits-gpu' || fit.tier === 'fits-ram'
                          ? 'text-[var(--color-nominal)]'
                          : fit.tier === 'tight'
                            ? 'text-[var(--color-caution)]'
                            : 'text-[var(--color-danger)]'
                      }`}
                    >
                      {fit.tier === 'exceeds' ? (
                        <XCircle className="h-3.5 w-3.5" />
                      ) : fit.tier === 'tight' ? (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      {fit.label}
                    </span>
                  </div>

                  <p className="text-xs leading-relaxed text-[var(--color-ink-secondary)]">
                    {model.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--color-ink-muted)]">
                    <span className="tabular-nums font-mono">
                      {quant.label} · {quant.sizeGb} GB download
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums font-mono">
                      Est. {fit.totalRequiredGb} GB RAM
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums font-mono">
                      {Math.round(model.contextWindow / 1024)}k ctx
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-hairline)] pt-3">
                  <span className="text-[11px] text-[var(--color-ink-muted)]">
                    {model.runtimeCompatibility.join(' / ')}
                    {model.source === 'huggingface-live' ? ' · live HF' : ''}
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const chosen = model.ollamaTag ?? model.hfRepo;
                        void updateSettings({
                          defaultChatModel: chosen,
                        });
                        notify(`Default chat model set to ${chosen}.`, 'success');
                      }}
                      className="rounded border border-[var(--color-border-hairline)] px-2.5 py-1 text-xs font-medium text-[var(--color-ink-secondary)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
                    >
                      Set Default
                    </button>
                    <button
                      type="button"
                      onClick={() => requestDownloadModel(model)}
                      className="flex items-center gap-1.5 rounded bg-[var(--color-accent)] px-3 py-1 text-xs font-medium text-white hover:bg-[var(--color-accent-hover)]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {installed ? 'Manage' : 'Download'}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
