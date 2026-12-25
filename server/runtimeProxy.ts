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

/**
 * Streams token deltas from local Ollama (NDJSON) or OpenAI-compatible/llama.cpp (SSE)
 * runtimes so AI Activity and the chat panel reflect live progress and allow cancellation.
 */
export async function streamLocalChat(params: {
  provider: 'ollama' | 'llamacpp' | 'openai-compatible';
  endpoint: string;
  model: string;
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  temperature: number;
  contextWindow: number;
  signal: AbortSignal;
  onDelta: (text: string) => void;
}): Promise<{ content: string; model: string; evalMs: number; tokenCount: number }> {
  const endpoint = validateRuntimeEndpoint(params.endpoint);
  const started = Date.now();
  let fullContent = '';
  let resolvedModel = params.model;
  let tokenCount = 0;

  if (params.provider === 'ollama') {
    const res = await fetch(`${endpoint}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: params.signal,
      body: JSON.stringify({
        model: params.model,
        messages: params.messages,
        stream: true,
        options: {
          temperature: params.temperature,
          num_ctx: params.contextWindow,
        },
      }),
    });
    if (!res.ok || !res.body) {
      const text = await res.text().catch(() => '');
      throw new Error(`Ollama error (${res.status}): ${text || res.statusText}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const parsed = JSON.parse(trimmed) as {
            model?: string;
            message?: { content?: string };
            eval_count?: number;
            error?: string;
          };
          if (parsed.error) throw new Error(parsed.error);
          if (parsed.model) resolvedModel = parsed.model;
          const chunk = parsed.message?.content ?? '';
          if (chunk) {
            fullContent += chunk;
            tokenCount += 1;
            params.onDelta(chunk);
          }
          if (typeof parsed.eval_count === 'number' && parsed.eval_count > 0) {
            tokenCount = parsed.eval_count;
          }
        } catch (err) {
          if (err instanceof Error && !err.message.includes('JSON')) {
            throw err;
          }
        }
      }
    }

    return {
      content: fullContent,
      model: resolvedModel,
      evalMs: Date.now() - started,
      tokenCount,
    };
  }

  // OpenAI-compatible / llama.cpp SSE stream
  const res = await fetch(`${endpoint}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: params.signal,
    body: JSON.stringify({
      model: params.model,
      messages: params.messages,
      temperature: params.temperature,
      stream: true,
    }),
  });
  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => '');
    throw new Error(`Runtime error (${res.status}): ${text || res.statusText}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        const parsed = JSON.parse(payload) as {
          model?: string;
          choices?: Array<{ delta?: { content?: string } }>;
        };
        if (parsed.model) resolvedModel = parsed.model;
        const chunk = parsed.choices?.[0]?.delta?.content ?? '';
        if (chunk) {
          fullContent += chunk;
          tokenCount += 1;
          params.onDelta(chunk);
        }
      } catch {
        // Ignore partial SSE comment frames
      }
    }
  }

  return {
    content: fullContent,
    model: resolvedModel,
    evalMs: Date.now() - started,
    tokenCount,
  };
}

