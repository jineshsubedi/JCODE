export type ServerMessage = { type: 'output'; data: string } | { type: 'exit'; code: number };

export function terminalWsUrl(
  loc: { protocol: string; host: string },
  workspace: string,
  cols: number,
  rows: number
): string {
  const scheme = loc.protocol === 'https:' ? 'wss' : 'ws';
  return `${scheme}://${loc.host}/api/terminal/ws?workspace=${encodeURIComponent(workspace)}&cols=${cols}&rows=${rows}`;
}

export function parseServerMessage(raw: string): ServerMessage | null {
  try {
    const msg = JSON.parse(raw) as { type?: unknown; data?: unknown; code?: unknown };
    if (msg.type === 'output' && typeof msg.data === 'string') return { type: 'output', data: msg.data };
    if (msg.type === 'exit' && typeof msg.code === 'number') return { type: 'exit', code: msg.code };
  } catch {
    /* not JSON */
  }
  return null;
}

export const encodeInput = (data: string): string => JSON.stringify({ type: 'input', data });
export const encodeResize = (cols: number, rows: number): string => JSON.stringify({ type: 'resize', cols, rows });
