type Json = unknown;
interface Message { jsonrpc?: string; id?: number | string; method?: string; params?: any; result?: Json; error?: { code: number; message: string } }

export interface LspClient {
  /** Resolves when the socket is open; rejects if the server refused (not installed, bad token, ...). */
  ready: Promise<void>;
  request<T = any>(method: string, params: Json, timeoutMs?: number): Promise<T>;
  notify(method: string, params: Json): void;
  onNotification(method: string, cb: (params: any) => void): void;
  onClose(cb: (reason: string) => void): void;
  readonly open: boolean;
  close(): void;
}

/** A small JSON-RPC 2.0 client over one WebSocket (one message per text frame). */
export function createLspClient(url: string): LspClient {
  const ws = new WebSocket(url);
  let nextId = 0;
  let isOpen = false;
  let closed = false;
  const pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  const handlers = new Map<string, Array<(p: any) => void>>();
  const closeCallbacks: Array<(reason: string) => void> = [];

  const send = (m: Message) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ jsonrpc: '2.0', ...m }));
  };

  const ready = new Promise<void>((resolve, reject) => {
    ws.addEventListener('open', () => {
      isOpen = true;
      resolve();
    });
    ws.addEventListener('error', () => reject(new Error('Language server connection failed.')));
    ws.addEventListener('close', () => reject(new Error('Language server connection closed.')));
  });
  ready.catch(() => undefined);

  ws.addEventListener('message', (ev) => {
    let m: Message;
    try {
      m = JSON.parse(String(ev.data));
    } catch {
      return;
    }
    if (m.method !== undefined && m.id !== undefined) {
      // A request FROM the server: answer so it never stalls waiting on us.
      if (m.method === 'workspace/configuration') send({ id: m.id, result: (m.params?.items ?? []).map(() => null) });
      else if (m.method === 'client/registerCapability' || m.method === 'client/unregisterCapability' || m.method === 'window/workDoneProgress/create') send({ id: m.id, result: null });
      else send({ id: m.id, error: { code: -32601, message: `Method not supported by the editor: ${m.method}` } });
      return;
    }
    if (m.method !== undefined) {
      for (const cb of handlers.get(m.method) ?? []) cb(m.params);
      return;
    }
    if (typeof m.id === 'number' && pending.has(m.id)) {
      const p = pending.get(m.id)!;
      pending.delete(m.id);
      clearTimeout(p.timer);
      if (m.error) p.reject(new Error(m.error.message));
      else p.resolve(m.result);
    }
  });

  ws.addEventListener('close', (ev) => {
    if (closed) return;
    closed = true;
    isOpen = false;
    for (const p of pending.values()) {
      clearTimeout(p.timer);
      p.reject(new Error('Language server connection closed.'));
    }
    pending.clear();
    closeCallbacks.forEach((cb) => cb(ev.reason ?? ''));
  });

  return {
    ready,
    get open() {
      return isOpen && !closed;
    },
    request<T>(method: string, params: Json, timeoutMs = 15000): Promise<T> {
      if (closed || ws.readyState !== WebSocket.OPEN) return Promise.reject(new Error('Language server connection closed.'));
      const id = ++nextId;
      return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`Language server request timed out: ${method}`));
        }, timeoutMs);
        pending.set(id, { resolve, reject, timer });
        send({ id, method, params });
      });
    },
    notify: (method, params) => send({ method, params }),
    onNotification(method, cb) {
      handlers.set(method, [...(handlers.get(method) ?? []), cb]);
    },
    onClose: (cb) => void closeCallbacks.push(cb),
    close() {
      ws.close();
    },
  };
}
