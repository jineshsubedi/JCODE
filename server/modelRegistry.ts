export type ModelCategory =
  | 'general-coding'
  | 'completion'
  | 'explanation'
  | 'chat'
  | 'agentic'
  | 'repo-understanding'
  | 'embeddings';

export interface CatalogModel {
  id: string;
  name: string;
  family: string;
  provider: string;
  ollamaTag: string | null;
  hfRepo: string;
  parametersB: number;
  parametersLabel: string;
  quantizations: Array<{
    label: string;
    sizeGb: number;
    bitsPerWeight: number;
  }>;
  defaultQuantization: string;
  contextWindow: number;
  license: string;
  categories: ModelCategory[];
  runtimeCompatibility: Array<'ollama' | 'llama.cpp'>;
  description: string;
  downloads?: number;
  likes?: number;
  source: 'huggingface-live' | 'offline-index';
  benchmarkNote?: string;
}

const OFFLINE_FAMILY_INDEX: CatalogModel[] = [
  {
    id: 'qwen-coder-2.5-1.5b',
    name: 'Qwen2.5 Coder 1.5B',
    family: 'Qwen Coder',
    provider: 'Alibaba / Qwen',
    ollamaTag: 'qwen2.5-coder:1.5b',
    hfRepo: 'Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF',
    parametersB: 1.5,
    parametersLabel: '1.5B',
    quantizations: [
      { label: 'Q4_K_M', sizeGb: 1.0, bitsPerWeight: 4.8 },
      { label: 'Q8_0', sizeGb: 1.6, bitsPerWeight: 8.5 },
    ],
    defaultQuantization: 'Q4_K_M',
    contextWindow: 32768,
    license: 'Apache-2.0',
    categories: ['completion', 'general-coding', 'explanation'],
    runtimeCompatibility: ['ollama', 'llama.cpp'],
    description: 'Fast fill-in-the-middle completion model suited for inline ghost text on laptops and CPU-only machines.',
    source: 'offline-index',
    benchmarkNote: 'Lightweight FIM specialist',
  },
  {
    id: 'qwen-coder-2.5-7b',
    name: 'Qwen2.5 Coder 7B',
    family: 'Qwen Coder',
    provider: 'Alibaba / Qwen',
    ollamaTag: 'qwen2.5-coder:7b',
    hfRepo: 'Qwen/Qwen2.5-Coder-7B-Instruct-GGUF',
    parametersB: 7.6,
    parametersLabel: '7B',
    quantizations: [
      { label: 'Q4_K_M', sizeGb: 4.7, bitsPerWeight: 4.8 },
      { label: 'Q5_K_M', sizeGb: 5.4, bitsPerWeight: 5.7 },
      { label: 'Q8_0', sizeGb: 8.1, bitsPerWeight: 8.5 },
    ],
    defaultQuantization: 'Q4_K_M',
    contextWindow: 32768,
    license: 'Apache-2.0',
    categories: ['general-coding', 'agentic', 'chat', 'explanation'],
    runtimeCompatibility: ['ollama', 'llama.cpp'],
    description: 'Balanced all-round coding model for multi-file refactoring, explanations, unit tests, and tool-calling agents.',
    source: 'offline-index',
    benchmarkNote: 'Strong 7B class coder',
  },
  {
    id: 'qwen-coder-2.5-14b',
    name: 'Qwen2.5 Coder 14B',
    family: 'Qwen Coder',
    provider: 'Alibaba / Qwen',
    ollamaTag: 'qwen2.5-coder:14b',
    hfRepo: 'Qwen/Qwen2.5-Coder-14B-Instruct-GGUF',
    parametersB: 14.8,
    parametersLabel: '14B',
    quantizations: [
      { label: 'Q4_K_M', sizeGb: 9.0, bitsPerWeight: 4.8 },
      { label: 'Q6_K', sizeGb: 12.1, bitsPerWeight: 6.6 },
    ],
    defaultQuantization: 'Q4_K_M',
    contextWindow: 32768,
    license: 'Apache-2.0',
    categories: ['agentic', 'repo-understanding', 'general-coding', 'chat'],
    runtimeCompatibility: ['ollama', 'llama.cpp'],
    description: 'High-capability local model for repository analysis, complex refactors, and autonomous agent workflows.',
    source: 'offline-index',
  },
  {
    id: 'deepseek-coder-v2-lite',
    name: 'DeepSeek Coder V2 Lite',
    family: 'DeepSeek Coder',
    provider: 'DeepSeek',
    ollamaTag: 'deepseek-coder-v2:16b',
    hfRepo: 'deepseek-ai/DeepSeek-Coder-V2-Lite-Instruct',
    parametersB: 15.7,
    parametersLabel: '16B MoE',
    quantizations: [
      { label: 'Q4_K_M', sizeGb: 8.9, bitsPerWeight: 4.8 },
      { label: 'Q8_0', sizeGb: 16.5, bitsPerWeight: 8.5 },
    ],
    defaultQuantization: 'Q4_K_M',
    contextWindow: 65536,
    license: 'DeepSeek License',
    categories: ['repo-understanding', 'general-coding', 'agentic'],
    runtimeCompatibility: ['ollama', 'llama.cpp'],
    description: 'Mixture-of-Experts coding model with long 64k context for navigating large repositories.',
    source: 'offline-index',
  },
  {
    id: 'starcoder2-3b',
    name: 'StarCoder2 3B',
    family: 'StarCoder2',
    provider: 'BigCode',
    ollamaTag: 'starcoder2:3b',
    hfRepo: 'bigcode/starcoder2-3b',
    parametersB: 3.0,
    parametersLabel: '3B',
    quantizations: [
      { label: 'Q4_K_M', sizeGb: 1.9, bitsPerWeight: 4.8 },
      { label: 'Q8_0', sizeGb: 3.2, bitsPerWeight: 8.5 },
    ],
    defaultQuantization: 'Q4_K_M',
    contextWindow: 16384,
    license: 'BigCode OpenRAIL-M',
    categories: ['completion', 'general-coding'],
    runtimeCompatibility: ['ollama', 'llama.cpp'],
    description: 'Permissively trained open code model focused on fast multi-language autocomplete and fill-in-the-middle.',
    source: 'offline-index',
  },
  {
    id: 'codegemma-7b',
    name: 'CodeGemma 7B',
    family: 'CodeGemma',
    provider: 'Google',
    ollamaTag: 'codegemma:7b',
    hfRepo: 'google/codegemma-7b-it',
    parametersB: 7.0,
    parametersLabel: '7B',
    quantizations: [
      { label: 'Q4_K_M', sizeGb: 4.9, bitsPerWeight: 4.8 },
      { label: 'Q8_0', sizeGb: 7.8, bitsPerWeight: 8.5 },
    ],
    defaultQuantization: 'Q4_K_M',
    contextWindow: 8192,
    license: 'Gemma Terms',
    categories: ['completion', 'explanation', 'general-coding'],
    runtimeCompatibility: ['ollama', 'llama.cpp'],
    description: 'Google open-weight coding model supporting inline code infilling and instruction-based code chat.',
    source: 'offline-index',
  },
  {
    id: 'granite-code-8b',
    name: 'IBM Granite Code 8B',
    family: 'IBM Granite Code',
    provider: 'IBM',
    ollamaTag: 'granite-code:8b',
    hfRepo: 'ibm-granite/granite-8b-code-instruct-4k',
    parametersB: 8.0,
    parametersLabel: '8B',
    quantizations: [
      { label: 'Q4_K_M', sizeGb: 4.9, bitsPerWeight: 4.8 },
      { label: 'Q8_0', sizeGb: 8.5, bitsPerWeight: 8.5 },
    ],
    defaultQuantization: 'Q4_K_M',
    contextWindow: 8192,
    license: 'Apache-2.0',
    categories: ['general-coding', 'explanation', 'repo-understanding'],
    runtimeCompatibility: ['ollama', 'llama.cpp'],
    description: 'Enterprise-friendly Apache-2.0 coding model optimized for bug fixing, refactoring, and code explanation.',
    source: 'offline-index',
  },
  {
    id: 'gemma-3-4b',
    name: 'Gemma 3 4B',
    family: 'Gemma',
    provider: 'Google',
    ollamaTag: 'gemma3:4b',
    hfRepo: 'google/gemma-3-4b-it',
    parametersB: 4.0,
    parametersLabel: '4B',
    quantizations: [
      { label: 'Q4_K_M', sizeGb: 3.3, bitsPerWeight: 4.8 },
      { label: 'Q8_0', sizeGb: 4.5, bitsPerWeight: 8.5 },
    ],
    defaultQuantization: 'Q4_K_M',
    contextWindow: 32768,
    license: 'Gemma Terms',
    categories: ['chat', 'explanation', 'general-coding'],
    runtimeCompatibility: ['ollama', 'llama.cpp'],
    description: 'Compact, crisp instruction model ideal for architectural Q&A, docs drafting, and everyday explanations.',
    source: 'offline-index',
  },
  {
    id: 'llama-3.2-3b',
    name: 'Llama 3.2 3B',
    family: 'Llama',
    provider: 'Meta',
    ollamaTag: 'llama3.2:3b',
    hfRepo: 'meta-llama/Llama-3.2-3B-Instruct',
    parametersB: 3.2,
    parametersLabel: '3B',
    quantizations: [
      { label: 'Q4_K_M', sizeGb: 2.0, bitsPerWeight: 4.8 },
      { label: 'Q8_0', sizeGb: 3.4, bitsPerWeight: 8.5 },
    ],
    defaultQuantization: 'Q4_K_M',
    contextWindow: 32768,
    license: 'Llama 3.2 Community',
    categories: ['chat', 'explanation'],
    runtimeCompatibility: ['ollama', 'llama.cpp'],
    description: 'Low-memory local chat assistant suitable for constrained laptops and quick documentation helpers.',
    source: 'offline-index',
  },
  {
    id: 'qwen-coder-2.5-0.5b',
    name: 'Qwen2.5 Coder 0.5B',
    family: 'Qwen Coder',
    provider: 'Alibaba / Qwen',
    ollamaTag: 'qwen2.5-coder:0.5b',
    hfRepo: 'Qwen/Qwen2.5-Coder-0.5B-Instruct-GGUF',
    parametersB: 0.5,
    parametersLabel: '0.5B',
    quantizations: [
      { label: 'Q4_K_M', sizeGb: 0.4, bitsPerWeight: 4.8 },
      { label: 'Q8_0', sizeGb: 0.6, bitsPerWeight: 8.5 },
    ],
    defaultQuantization: 'Q4_K_M',
    contextWindow: 32768,
    license: 'Apache-2.0',
    categories: ['completion', 'general-coding'],
    runtimeCompatibility: ['ollama', 'llama.cpp'],
    description: 'Ultra-compact fill-in-the-middle coding model for low-RAM laptops and instant keystroke autocomplete.',
    source: 'offline-index',
  },
  {
    id: 'qwen-coder-2.5-32b',
    name: 'Qwen2.5 Coder 32B',
    family: 'Qwen Coder',
    provider: 'Alibaba / Qwen',
    ollamaTag: 'qwen2.5-coder:32b',
    hfRepo: 'Qwen/Qwen2.5-Coder-32B-Instruct-GGUF',
    parametersB: 32.5,
    parametersLabel: '32B',
    quantizations: [
      { label: 'Q4_K_M', sizeGb: 19.8, bitsPerWeight: 4.8 },
      { label: 'Q6_K', sizeGb: 26.6, bitsPerWeight: 6.6 },
    ],
    defaultQuantization: 'Q4_K_M',
    contextWindow: 32768,
    license: 'Apache-2.0',
    categories: ['agentic', 'repo-understanding', 'general-coding', 'chat'],
    runtimeCompatibility: ['ollama', 'llama.cpp'],
    description: 'Flagship open-weight coding model suited for workstation GPUs (24 GB+ VRAM) or 32–64 GB RAM machines.',
    source: 'offline-index',
  },
  {
    id: 'deepseek-coder-6.7b',
    name: 'DeepSeek Coder 6.7B',
    family: 'DeepSeek Coder',
    provider: 'DeepSeek',
    ollamaTag: 'deepseek-coder:6.7b',
    hfRepo: 'deepseek-ai/deepseek-coder-6.7b-instruct',
    parametersB: 6.7,
    parametersLabel: '6.7B',
    quantizations: [
      { label: 'Q4_K_M', sizeGb: 3.8, bitsPerWeight: 4.8 },
      { label: 'Q8_0', sizeGb: 7.2, bitsPerWeight: 8.5 },
    ],
    defaultQuantization: 'Q4_K_M',
    contextWindow: 16384,
    license: 'DeepSeek License',
    categories: ['general-coding', 'completion', 'explanation'],
    runtimeCompatibility: ['ollama', 'llama.cpp'],
    description: 'Dedicated code generation and completion model balanced for mid-range laptops and 8–16 GB desktops.',
    source: 'offline-index',
  },
  {
    id: 'starcoder2-7b',
    name: 'StarCoder2 7B',
    family: 'StarCoder2',
    provider: 'BigCode',
    ollamaTag: 'starcoder2:7b',
    hfRepo: 'bigcode/starcoder2-7b',
    parametersB: 7.0,
    parametersLabel: '7B',
    quantizations: [
      { label: 'Q4_K_M', sizeGb: 4.0, bitsPerWeight: 4.8 },
      { label: 'Q8_0', sizeGb: 7.5, bitsPerWeight: 8.5 },
    ],
    defaultQuantization: 'Q4_K_M',
    contextWindow: 16384,
    license: 'BigCode OpenRAIL-M',
    categories: ['completion', 'general-coding', 'repo-understanding'],
    runtimeCompatibility: ['ollama', 'llama.cpp'],
    description: 'Larger permissively trained fill-in-the-middle model covering 600+ programming languages.',
    source: 'offline-index',
  },
  {
    id: 'codegemma-2b',
    name: 'CodeGemma 2B',
    family: 'CodeGemma',
    provider: 'Google',
    ollamaTag: 'codegemma:2b',
    hfRepo: 'google/codegemma-2b',
    parametersB: 2.0,
    parametersLabel: '2B',
    quantizations: [
      { label: 'Q4_K_M', sizeGb: 1.6, bitsPerWeight: 4.8 },
      { label: 'Q8_0', sizeGb: 2.6, bitsPerWeight: 8.5 },
    ],
    defaultQuantization: 'Q4_K_M',
    contextWindow: 8192,
    license: 'Gemma Terms',
    categories: ['completion', 'general-coding'],
    runtimeCompatibility: ['ollama', 'llama.cpp'],
    description: 'Compact code-infilling model built for low-latency inline ghost completions on local hardware.',
    source: 'offline-index',
  },
  {
    id: 'granite-code-3b',
    name: 'IBM Granite Code 3B',
    family: 'IBM Granite Code',
    provider: 'IBM',
    ollamaTag: 'granite-code:3b',
    hfRepo: 'ibm-granite/granite-3b-code-instruct-2k',
    parametersB: 3.0,
    parametersLabel: '3B',
    quantizations: [
      { label: 'Q4_K_M', sizeGb: 2.0, bitsPerWeight: 4.8 },
      { label: 'Q8_0', sizeGb: 3.5, bitsPerWeight: 8.5 },
    ],
    defaultQuantization: 'Q4_K_M',
    contextWindow: 8192,
    license: 'Apache-2.0',
    categories: ['general-coding', 'completion', 'explanation'],
    runtimeCompatibility: ['ollama', 'llama.cpp'],
    description: 'Lightweight Apache-2.0 IBM model tuned for code completion, bug fixes, and concise explanations.',
    source: 'offline-index',
  },
  {
    id: 'llama-3.1-8b',
    name: 'Llama 3.1 8B',
    family: 'Llama',
    provider: 'Meta',
    ollamaTag: 'llama3.1:8b',
    hfRepo: 'meta-llama/Llama-3.1-8B-Instruct',
    parametersB: 8.0,
    parametersLabel: '8B',
    quantizations: [
      { label: 'Q4_K_M', sizeGb: 4.9, bitsPerWeight: 4.8 },
      { label: 'Q8_0', sizeGb: 8.5, bitsPerWeight: 8.5 },
    ],
    defaultQuantization: 'Q4_K_M',
    contextWindow: 65536,
    license: 'Llama 3.1 Community',
    categories: ['chat', 'explanation', 'agentic'],
    runtimeCompatibility: ['ollama', 'llama.cpp'],
    description: 'Versatile open-weight instruction model with strong tool calling and documentation writing.',
    source: 'offline-index',
  },
  {
    id: 'codestral-22b',
    name: 'Codestral 22B',
    family: 'Codestral',
    provider: 'Mistral AI',
    ollamaTag: 'codestral:22b',
    hfRepo: 'mistralai/Codestral-22B-v0.1',
    parametersB: 22.0,
    parametersLabel: '22B',
    quantizations: [
      { label: 'Q4_K_M', sizeGb: 13.0, bitsPerWeight: 4.8 },
      { label: 'Q6_K', sizeGb: 18.0, bitsPerWeight: 6.6 },
    ],
    defaultQuantization: 'Q4_K_M',
    contextWindow: 32768,
    license: 'MNPL-0.1',
    categories: ['general-coding', 'completion', 'repo-understanding'],
    runtimeCompatibility: ['ollama', 'llama.cpp'],
    description: 'Long-context Mistral coding specialist supporting 80+ languages and fill-in-the-middle.',
    source: 'offline-index',
  },
  {
    id: 'nomic-embed-code',
    name: 'Nomic Embed Text',
    family: 'Embeddings',
    provider: 'Nomic AI',
    ollamaTag: 'nomic-embed-text:latest',
    hfRepo: 'nomic-ai/nomic-embed-text-v1.5-GGUF',
    parametersB: 0.14,
    parametersLabel: '137M',
    quantizations: [{ label: 'F16', sizeGb: 0.3, bitsPerWeight: 16 }],
    defaultQuantization: 'F16',
    contextWindow: 8192,
    license: 'Apache-2.0',
    categories: ['embeddings', 'repo-understanding'],
    runtimeCompatibility: ['ollama', 'llama.cpp'],
    description: 'Local vector embedding model for semantic code search and repository-aware context retrieval.',
    source: 'offline-index',
  },
];

interface HfModelItem {
  id: string;
  likes?: number;
  downloads?: number;
  tags?: string[];
  pipeline_tag?: string;
}

function estimateParamsFromId(id: string): number {
  const match = id.match(/(\d+(?:\.\d+)?)\s*[bB]\b/);
  if (match) {
    const val = Number(match[1]);
    if (Number.isFinite(val) && val > 0 && val < 500) return val;
  }
  return 7;
}

function inferFamily(id: string): string {
  const lower = id.toLowerCase();
  if (lower.includes('qwen')) return 'Qwen Coder';
  if (lower.includes('deepseek')) return 'DeepSeek Coder';
  if (lower.includes('starcoder')) return 'StarCoder2';
  if (lower.includes('codegemma')) return 'CodeGemma';
  if (lower.includes('granite')) return 'IBM Granite Code';
  if (lower.includes('gemma')) return 'Gemma';
  if (lower.includes('llama')) return 'Llama';
  if (lower.includes('embed') || lower.includes('nomic')) return 'Embeddings';
  return 'Community GGUF';
}

function inferCategories(id: string, pipelineTag?: string): ModelCategory[] {
  const lower = id.toLowerCase();
  if (lower.includes('embed') || pipelineTag === 'feature-extraction') {
    return ['embeddings', 'repo-understanding'];
  }
  if (lower.includes('1.5b') || lower.includes('3b') || lower.includes('fim') || lower.includes('starcoder')) {
    return ['completion', 'general-coding'];
  }
  if (lower.includes('coder') || lower.includes('code')) {
    return ['general-coding', 'agentic', 'explanation', 'chat'];
  }
  return ['chat', 'explanation'];
}

function extractLicense(tags?: string[]): string {
  if (!tags) return 'Check model card';
  const lic = tags.find((t) => t.startsWith('license:'));
  return lic ? lic.replace('license:', '') : 'Check model card';
}

export async function discoverModels(
  query: string,
  options?: { limit?: number; offset?: number }
): Promise<{
  models: CatalogModel[];
  registryStatus: 'live' | 'offline-fallback';
  sourceNote: string;
  hasMore: boolean;
  nextOffset: number;
}> {
  const limit = Math.min(48, Math.max(8, Math.floor(options?.limit ?? 24)));
  const offset = Math.max(0, Math.floor(options?.offset ?? 0));
  const searchTerm = query.trim() || 'coder gguf';

  try {
    const url = new URL('https://huggingface.co/api/models');
    url.searchParams.set('search', searchTerm);
    url.searchParams.set('filter', 'gguf');
    url.searchParams.set('sort', 'downloads');
    url.searchParams.set('direction', '-1');
    // Fetch a bit more than requested when filtering noisy forks
    const fetchLimit = Math.min(60, limit + 12);
    url.searchParams.set('limit', String(fetchLimit));
    if (offset > 0) {
      url.searchParams.set('skip', String(offset));
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url.toString(), {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timer);

    if (!res.ok) {
      throw new Error(`Registry HTTP ${res.status}`);
    }

    const fetched = (await res.json()) as HfModelItem[];
    const rawList = (Array.isArray(fetched) ? fetched : [])
      .filter((item) => {
        const lower = item.id.toLowerCase();
        return (
          !lower.includes('abliterated') &&
          !lower.includes('uncensored') &&
          !lower.includes('heretic')
        );
      })
      .slice(0, limit);

    if (rawList.length === 0) {
      return {
        models: offset > 0 ? [] : OFFLINE_FAMILY_INDEX,
        registryStatus: offset > 0 ? 'live' : 'offline-fallback',
        sourceNote:
          offset > 0
            ? 'Reached the end of matching Hugging Face GGUF models.'
            : 'No live GGUF matches found; showing local family index.',
        hasMore: false,
        nextOffset: offset,
      };
    }

    const liveModels: CatalogModel[] = rawList.map((item) => {
      const paramsB = estimateParamsFromId(item.id);
      const [owner, repoName] = item.id.split('/');
      const q4Size = Number(Math.max(0.4, paramsB * 0.62).toFixed(1));
      const q8Size = Number(Math.max(0.8, paramsB * 1.08).toFixed(1));
      return {
        id: `hf-${item.id.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        name: repoName || item.id,
        family: inferFamily(item.id),
        provider: owner || 'Hugging Face',
        ollamaTag: null,
        hfRepo: item.id,
        parametersB: paramsB,
        parametersLabel: `${paramsB}B`,
        quantizations: [
          { label: 'Q4_K_M', sizeGb: q4Size, bitsPerWeight: 4.8 },
          { label: 'Q8_0', sizeGb: q8Size, bitsPerWeight: 8.5 },
        ],
        defaultQuantization: 'Q4_K_M',
        contextWindow: paramsB >= 14 ? 32768 : 16384,
        license: extractLicense(item.tags),
        categories: inferCategories(item.id, item.pipeline_tag),
        runtimeCompatibility: ['llama.cpp', 'ollama'],
        description: `Live GGUF repository fetched from Hugging Face (${item.id}). Verify exact quantization file sizes before downloading.`,
        downloads: item.downloads,
        likes: item.likes,
        source: 'huggingface-live',
      };
    });

    const merged =
      offset > 0 || query.trim()
        ? liveModels
        : [
            ...OFFLINE_FAMILY_INDEX,
            ...liveModels.filter(
              (lm) => !OFFLINE_FAMILY_INDEX.some((om) => om.hfRepo === lm.hfRepo)
            ),
          ];

    const hasMore = fetched.length >= fetchLimit;

    return {
      models: merged,
      registryStatus: 'live',
      sourceNote:
        offset > 0
          ? `Loaded ${liveModels.length} more GGUF models from Hugging Face Hub.`
          : `Showing ${merged.length} models (${liveModels.length} fetched live from Hugging Face Hub).`,
      hasMore,
      nextOffset: offset + fetched.length,
    };
  } catch {
    return {
      models: offset > 0 ? [] : OFFLINE_FAMILY_INDEX,
      registryStatus: 'offline-fallback',
      sourceNote:
        'Hugging Face Hub unreachable right now — displaying offline starter model family index.',
      hasMore: false,
      nextOffset: offset,
    };
  }
}
