import { useMemo, useState } from 'react';
import {
  Search,
  Download,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
} from 'lucide-react';
import { useIdeStore } from '../stores/useIdeStore';
import { CAPABILITY_HINT, modelCapability } from '../../shared/modelCapabilities';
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

const MODEL_FAMILIES: Array<{ id: string; label: string; query: string }> = [
  { id: 'all', label: 'Featured', query: '' },
  { id: 'qwen', label: 'Qwen Coder', query: 'qwen coder' },
  { id: 'deepseek', label: 'DeepSeek Coder', query: 'deepseek coder' },
  { id: 'starcoder2', label: 'StarCoder2', query: 'starcoder2' },
  { id: 'codegemma', label: 'CodeGemma', query: 'codegemma' },
  { id: 'granite', label: 'Granite Code', query: 'granite code' },
  { id: 'llama', label: 'Llama', query: 'llama' },
  { id: 'gemma', label: 'Gemma', query: 'gemma' },
  { id: 'codestral', label: 'Codestral', query: 'codestral' },
  { id: 'embed', label: 'Embeddings', query: 'embed code' },
];

export function ModelMarketplace() {
  const models = useIdeStore((s) => s.catalogModels);
  const loading = useIdeStore((s) => s.catalogLoading);
  const loadingMore = useIdeStore((s) => s.catalogLoadingMore);
  const hasMore = useIdeStore((s) => s.catalogHasMore);
  const catalogQuery = useIdeStore((s) => s.catalogQuery);
  const sourceNote = useIdeStore((s) => s.catalogSourceNote);
  const registryStatus = useIdeStore((s) => s.catalogRegistryStatus);
  const hardware = useIdeStore((s) => s.hardware);
  const runtimeStatus = useIdeStore((s) => s.runtimeStatus);
  const settings = useIdeStore((s) => s.settings);
  const discoverModels = useIdeStore((s) => s.discoverModels);
  const loadMoreModels = useIdeStore((s) => s.loadMoreModels);
  const requestDownloadModel = useIdeStore((s) => s.requestDownloadModel);
  const updateSettings = useIdeStore((s) => s.updateSettings);
  const openSpecialTab = useIdeStore((s) => s.openSpecialTab);
  const notify = useIdeStore((s) => s.notify);

  const [query, setQuery] = useState(catalogQuery);
  const [activeFamily, setActiveFamily] = useState('all');
  const [category, setCategory] = useState<'all' | ModelCategory>('all');
  const [fitFilter, setFitFilter] = useState<'all' | 'fits'>('all');
  const [maxParams, setMaxParams] = useState<number>(0);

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

  const queryMatchesServer = query.trim().toLowerCase() === catalogQuery.trim().toLowerCase();

  const filtered = enriched.filter(({ model, fit }) => {
    if (category !== 'all' && !model.categories.includes(category)) return false;
    if (fitFilter === 'fits' && fit.tier === 'exceeds') return false;
    if (maxParams > 0 && model.parametersB > maxParams) return false;
    // Only apply client-side substring filtering while the user is typing a new unsubmitted query
    if (query.trim() && !queryMatchesServer) {
      const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
      const haystack = `${model.name} ${model.family} ${model.provider} ${model.hfRepo}`.toLowerCase();
      return tokens.every((tok) => haystack.includes(tok));
    }
    return true;
  });

  const handleFamilySelect = (familyId: string, familyQuery: string) => {
    setActiveFamily(familyId);
    setQuery(familyQuery);
    setCategory('all');
    void discoverModels(familyQuery);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    const matchingFamily = MODEL_FAMILIES.find((f) => f.query.toLowerCase() === trimmed.toLowerCase());
    setActiveFamily(matchingFamily?.id ?? 'custom');
    void discoverModels(trimmed);
  };

  return (
    <div
      data-testid="model-marketplace-scroll"
      className="h-full min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain bg-[var(--color-canvas)]"
    >
      <div className="mx-auto w-full max-w-6xl space-y-5 p-5 pb-12">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--color-border-hairline)] pb-4">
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
              onClick={() => void discoverModels(query.trim())}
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

        {/* Search, Families & Filters */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <form onSubmit={handleSearchSubmit} className="flex min-w-[260px] flex-1 items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-ink-muted)]" />
                <input
                  type="search"
                  aria-label="Search Hugging Face and local models"
                  placeholder="Search Qwen Coder, DeepSeek, StarCoder2, CodeGemma, Granite, Llama..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="w-full rounded border border-[var(--color-border-hairline)] bg-[var(--color-surface)] py-2 pl-9 pr-3 text-xs text-[var(--color-ink-primary)] outline-none focus:border-[var(--color-accent)]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="shrink-0 whitespace-nowrap rounded border border-[var(--color-border-hairline)] bg-[var(--color-elevated)] px-3 py-2 text-xs font-medium text-[var(--color-ink-primary)] hover:bg-[var(--color-hover)] disabled:opacity-50"
              >
                Search HF
              </button>
            </form>

            <select
              aria-label="Filter by parameter size"
              value={maxParams}
              onChange={(e) => setMaxParams(Number(e.target.value))}
              className="rounded border border-[var(--color-border-hairline)] bg-[var(--color-surface)] px-3 py-2 text-xs text-[var(--color-ink-primary)]"
            >
              <option value={0}>All sizes</option>
              <option value={4}>Up to 4B</option>
              <option value={8}>Up to 8B</option>
              <option value={16}>Up to 16B</option>
              <option value={35}>Up to 35B</option>
              <option value={80}>Up to 80B</option>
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

          {/* Quick model family browse strip */}
          <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 border-b border-[var(--color-border-hairline)] pb-2">
            {MODEL_FAMILIES.map((fam) => (
              <button
                key={fam.id}
                type="button"
                onClick={() => handleFamilySelect(fam.id, fam.query)}
                className={`whitespace-nowrap border-b-2 px-2 py-1 text-xs font-medium transition-colors ${
                  activeFamily === fam.id
                    ? 'border-[var(--color-accent)] text-[var(--color-ink-primary)]'
                    : 'border-transparent text-[var(--color-ink-muted)] hover:text-[var(--color-ink-secondary)]'
                }`}
              >
                {fam.label}
              </button>
            ))}
          </div>

          {/* Category segmented control */}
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

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-ink-muted)]">
            <span>{sourceNote || 'Querying free open-weight coding models.'}</span>
            <span className="tabular-nums font-mono">
              Showing {filtered.length} of {models.length} loaded
            </span>
          </div>
        </div>

        {/* Model list — clean single-level grid with unboxed metadata */}
        {loading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[1, 2, 3, 4, 5, 6].map((n) => (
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
            <div className="mt-3 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setCategory('all');
                  setFitFilter('all');
                  setMaxParams(0);
                  setQuery('');
                  setActiveFamily('all');
                  void discoverModels('');
                }}
                className="rounded border border-[var(--color-border-hairline)] px-3 py-1.5 text-xs font-medium text-[var(--color-ink-primary)] hover:bg-[var(--color-hover)]"
              >
                Reset Filters
              </button>
              {query.trim() && (
                <button
                  type="button"
                  onClick={() => void discoverModels(query.trim())}
                  className="rounded bg-[var(--color-accent)] px-3 py-1.5 text-xs font-medium text-white hover:bg-[var(--color-accent-hover)]"
                >
                  Search Hugging Face for “{query.trim()}”
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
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
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[var(--color-ink-muted)]">
                          <span className="truncate">{model.provider}</span>
                          <span className="tabular-nums whitespace-nowrap font-mono">· {model.parametersLabel}</span>
                          <span className="whitespace-nowrap">· {model.license}</span>
                          <span
                            title={CAPABILITY_HINT}
                            className={`whitespace-nowrap rounded border px-1.5 text-[10px] font-medium ${
                              modelCapability(model.ollamaTag ?? model.hfRepo) === 'agent-capable'
                                ? 'border-[var(--color-nominal)] text-[var(--color-nominal)]'
                                : 'border-[var(--color-border-strong)] text-[var(--color-ink-muted)]'
                            }`}
                          >
                            {modelCapability(model.ollamaTag ?? model.hfRepo) === 'agent-capable' ? 'Agent-capable' : 'Chat only'}
                          </span>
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
                      {typeof model.downloads === 'number' && model.downloads > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums font-mono">
                            {model.downloads.toLocaleString()} dl
                          </span>
                        </>
                      )}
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

            {/* Pagination / Load More */}
            <div className="flex flex-col items-center gap-2 pt-2">
              {hasMore ? (
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => void loadMoreModels()}
                  className="flex items-center gap-2 rounded border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-5 py-2.5 text-xs font-medium text-[var(--color-ink-primary)] hover:bg-[var(--color-hover)] disabled:opacity-60"
                >
                  {loadingMore ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Loading more models...
                    </>
                  ) : (
                    'Load More Models'
                  )}
                </button>
              ) : (
                <p className="text-xs text-[var(--color-ink-muted)]">
                  {registryStatus === 'live'
                    ? 'All matching Hugging Face GGUF models loaded. Try another family or search term above.'
                    : 'Showing offline starter index. Search while online to browse hundreds more GGUF models on Hugging Face.'}
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
