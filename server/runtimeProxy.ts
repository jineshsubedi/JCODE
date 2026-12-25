import { validateRuntimeEndpoint } from './security.ts';

export interface RuntimeStatus {
  online: boolean;
  provider: 'ollama' | 'llamacpp' | 'openai-compatible';
  endpoint: string;
  version: string | null;
  models: Array<{
    name: string;
    sizeGb: number;
    modifiedAt?: string;
    family?: string;
  }>;
  error: string | null;
  checkedAt: string;
}

export async function checkRuntimeStatus(
  provider: 'ollama' | 'llamacpp' | 'openai-compatible',
  rawEndpoint: string
): Promise<RuntimeStatus> {
  let endpoint: string;
  try {
    endpoint = validateRuntimeEndpoint(rawEndpoint);
  } catch (err) {
    return {
      online: false,
      provider,
      endpoint: rawEndpoint,
      version: null,
      models: [],
      error: err instanceof Error ? err.message : 'Invalid endpoint.',
      checkedAt: new Date().toISOString(),
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2200);

  try {
    if (provider === 'ollama') {
      const [verRes, tagsRes] = await Promise.all([
        fetch(`${endpoint}/api/version`, { signal: controller.signal }).catch(() => null),
        fetch(`${endpoint}/api/tags`, { signal: controller.signal }),
      ]);
      clearTimeout(timeout);
      if (!tagsRes.ok) {
        throw new Error(`Ollama responded with HTTP ${tagsRes.status}`);
      }
      const verData = verRes && verRes.ok ? ((await verRes.json()) as { version?: string }) : {};
      const tagsData = (await tagsRes.json()) as {
        models?: Array<{
          name: string;
          size?: number;
          modified_at?: string;
          details?: { family?: string };
        }>;
      };
      return {
        online: true,
        provider,
        endpoint,
        version: verData.version ?? 'detected',
        models: (tagsData.models ?? []).map((m) => ({
          name: m.name,
          sizeGb: Number(((m.size ?? 0) / 1024 ** 3).toFixed(2)),
          modifiedAt: m.modified_at,
          family: m.details?.family,
        })),
        error: null,
        checkedAt: new Date().toISOString(),
      };
    }

    // OpenAI-compatible / llama.cpp server
    const res = await fetch(`${endpoint}/v1/models`, { signal: controller.signal });
    clearTimeout(timeout);
    if (!res.ok) {
      throw new Error(`Server responded with HTTP ${res.status}`);
    }
    const data = (await res.json()) as { data?: Array<{ id: string }> };
    return {
      online: true,
      provider,
      endpoint,
      version: 'OpenAI-compatible API',
      models: (data.data ?? []).map((m) => ({
        name: m.id,
        sizeGb: 0,
      })),
      error: null,
      checkedAt: new Date().toISOString(),
    };
  } catch (err) {
    clearTimeout(timeout);
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? `Connection timed out at ${endpoint}`
        : `No local runtime reachable at ${endpoint}`;
    return {
      online: false,
      provider,
      endpoint,
      version: null,
      models: [],
      error: msg,
      checkedAt: new Date().toISOString(),
    };
  }
}

export async function runLocalChat(params: {
  provider: 'ollama' | 'llamacpp' | 'openai-compatible';
  endpoint: string;
  model: string;
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  temperature: number;
  contextWindow: number;
}): Promise<{ content: string; model: string; evalMs?: number }> {
  const endpoint = validateRuntimeEndpoint(params.endpoint);
  const started = Date.now();

  if (params.provider === 'ollama') {
    const res = await fetch(`${endpoint}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: params.model,
        messages: params.messages,
        stream: false,
        options: {
          temperature: params.temperature,
          num_ctx: params.contextWindow,
        },
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Ollama error (${res.status}): ${text || res.statusText}`);
    }
    const data = (await res.json()) as { message?: { content?: string }; model?: string };
    return {
      content: data.message?.content ?? '',
      model: data.model ?? params.model,
      evalMs: Date.now() - started,
    };
  }

  const res = await fetch(`${endpoint}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: params.model,
      messages: params.messages,
      temperature: params.temperature,
      stream: false,
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Runtime error (${res.status}): ${text || res.statusText}`);
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    model?: string;
  };
  return {
    content: data.choices?.[0]?.message?.content ?? '',
    model: data.model ?? params.model,
    evalMs: Date.now() - started,
  };
}
