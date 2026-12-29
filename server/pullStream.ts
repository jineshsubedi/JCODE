export type PullEvent =
  | { kind: 'progress'; status: string; completed: number | null; total: number | null }
  | { kind: 'done' }
  | { kind: 'error'; error: string };

export function parsePullLine(line: string): PullEvent | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  let obj: { status?: unknown; error?: unknown; total?: unknown; completed?: unknown };
  try {
    obj = JSON.parse(trimmed);
  } catch {
    return null;
  }
  if (typeof obj.error === 'string') return { kind: 'error', error: obj.error };
  if (obj.status === 'success') return { kind: 'done' };
  if (typeof obj.status !== 'string') return null;
  return {
    kind: 'progress',
    status: obj.status,
    completed: typeof obj.completed === 'number' ? obj.completed : null,
    total: typeof obj.total === 'number' ? obj.total : null,
  };
}

/** Streams `ollama pull`. `endpoint` must already be validated by the caller. Resolves only after Ollama reports success. */
export async function streamOllamaPull(params: {
  endpoint: string;
  model: string;
  onEvent: (event: PullEvent) => void;
  signal?: AbortSignal;
}): Promise<void> {
  const res = await fetch(`${params.endpoint}/api/pull`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: params.model, stream: true }),
    signal: params.signal,
  });
  if (!res.ok || !res.body) throw new Error(`Ollama pull failed with HTTP ${res.status}`);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finished = false;

  const handle = (line: string) => {
    const evt = parsePullLine(line);
    if (!evt) return;
    params.onEvent(evt);
    if (evt.kind === 'error') throw new Error(evt.error);
    if (evt.kind === 'done') finished = true;
  };

  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buffer.indexOf('\n')) >= 0) {
      handle(buffer.slice(0, nl));
      buffer = buffer.slice(nl + 1);
    }
  }
  if (buffer.trim()) handle(buffer);
  if (!finished) throw new Error('The download ended before Ollama reported success.');
}
