/** LSP base protocol: `Content-Length: <bytes>\r\n\r\n<json>`. Lengths are in BYTES, not characters. */

export function encodeMessage(msg: unknown): Buffer {
  const body = Buffer.from(JSON.stringify(msg), 'utf8');
  return Buffer.concat([Buffer.from(`Content-Length: ${body.length}\r\n\r\n`, 'ascii'), body]);
}

export interface FrameParserOptions {
  maxBytes?: number;
  onError?: (message: string) => void;
}

export function createFrameParser(onMessage: (msg: unknown) => void, opts: FrameParserOptions = {}) {
  const maxBytes = opts.maxBytes ?? 32 * 1024 * 1024;
  let buffer: Buffer = Buffer.alloc(0);
  let expected: number | null = null;
  let broken = false;

  const fail = (message: string) => {
    broken = true;
    buffer = Buffer.alloc(0);
    opts.onError?.(message);
  };

  function drain(): void {
    while (!broken) {
      if (expected === null) {
        const end = buffer.indexOf('\r\n\r\n');
        if (end === -1) return;
        const header = buffer.subarray(0, end).toString('ascii');
        buffer = buffer.subarray(end + 4);
        const m = /^content-length:\s*(\d+)\s*$/im.exec(header);
        if (!m) return fail('Language server sent a message without Content-Length.');
        const length = Number(m[1]);
        if (length > maxBytes) return fail(`Language server message too large (${length} bytes).`);
        expected = length;
      }
      if (buffer.length < expected) return;
      const body = buffer.subarray(0, expected);
      buffer = buffer.subarray(expected);
      expected = null;
      try {
        onMessage(JSON.parse(body.toString('utf8')));
      } catch {
        opts.onError?.('Language server sent invalid JSON.');
      }
    }
  }

  return {
    push(chunk: Buffer): void {
      if (broken) return;
      buffer = buffer.length ? Buffer.concat([buffer, chunk]) : chunk;
      drain();
    },
  };
}
