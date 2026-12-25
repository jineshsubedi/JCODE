import { useState } from 'react';
import { Send } from 'lucide-react';
import { api } from '../services/api';

export function ApiClientView() {
  const [method, setMethod] = useState<'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'>('GET');
  const [url, setUrl] = useState('http://127.0.0.1:11434/api/tags');
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ status: number; statusText: string; durationMs: number; body: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await api.sendRestRequest({
        url,
        method,
        body: ['GET', 'DELETE'].includes(method) ? undefined : body,
        headers: body.trim() ? { 'Content-Type': 'application/json' } : undefined,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[var(--color-canvas)] p-6">
      <div className="mb-4 space-y-1">
        <h1 className="font-[var(--font-display)] text-lg font-semibold text-[var(--color-ink-primary)]">
          REST API Client
        </h1>
        <p className="text-xs text-[var(--color-ink-secondary)]">
          Test public APIs or local AI runtime endpoints (Ollama, llama.cpp, LM Studio). Private network ranges are blocked.
        </p>
      </div>

      <div className="flex gap-2">
        <select
          aria-label="HTTP method"
          value={method}
          onChange={(e) => setMethod(e.target.value as typeof method)}
          className="rounded border border-[var(--color-border-hairline)] bg-[var(--color-surface)] px-3 py-2 font-mono text-xs text-[var(--color-ink-primary)]"
        >
          {(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const).map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <input
          type="url"
          aria-label="Request URL"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          className="min-w-0 flex-1 rounded border border-[var(--color-border-hairline)] bg-[var(--color-surface)] px-3 py-2 font-mono text-xs text-[var(--color-ink-primary)] outline-none focus:border-[var(--color-accent)]"
        />
        <button
          type="button"
          onClick={() => void send()}
          disabled={loading}
          className="flex items-center gap-1.5 rounded bg-[var(--color-accent)] px-4 py-2 text-xs font-medium text-white hover:bg-[var(--color-accent-hover)] disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
          {loading ? 'Sending...' : 'Send'}
        </button>
      </div>

      {!['GET', 'DELETE'].includes(method) && (
        <textarea
          rows={5}
          aria-label="Request JSON body"
          placeholder='{"key": "value"}'
          value={body}
          onChange={(e) => setBody(e.target.value)}
          className="mt-3 w-full rounded border border-[var(--color-border-hairline)] bg-[var(--color-surface)] p-3 font-mono text-xs text-[var(--color-ink-primary)] outline-none focus:border-[var(--color-accent)]"
        />
      )}

      {error && (
        <div className="mt-4 rounded border border-[var(--color-danger)]/40 bg-[var(--color-surface)] p-3 text-xs text-[var(--color-danger)]">
          {error}
        </div>
      )}

      {result && (
        <div className="mt-4 flex min-h-0 flex-1 flex-col overflow-hidden rounded border border-[var(--color-border-hairline)] bg-[var(--color-surface)]">
          <div className="flex items-center justify-between border-b border-[var(--color-border-hairline)] px-3 py-2 text-xs">
            <span className="font-medium text-[var(--color-ink-primary)]">
              HTTP {result.status} {result.statusText}
            </span>
            <span className="tabular-nums font-mono text-[var(--color-ink-muted)]">
              {result.durationMs} ms
            </span>
          </div>
          <pre className="flex-1 overflow-auto p-3 font-mono text-xs text-[var(--color-ink-secondary)]">
            {result.body}
          </pre>
        </div>
      )}
    </div>
  );
}
