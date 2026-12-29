import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { encodeInput, encodeResize, parseServerMessage, terminalWsUrl } from './terminalProtocol';

export type TerminalStatus = 'connecting' | 'open' | 'exited' | 'failed';

export interface TerminalInfo {
  id: string;
  title: string;
  workspace: string;
  status: TerminalStatus;
}

interface Entry extends TerminalInfo {
  term: Terminal;
  fit: FitAddon;
  ws: WebSocket;
}

// Terminals live here, not in React, so a shell keeps running while its tab is hidden.
const entries = new Map<string, Entry>();
const listeners = new Set<() => void>();
let snapshot: TerminalInfo[] = [];
let counter = 0;

function publish(): void {
  snapshot = [...entries.values()].map(({ id, title, workspace, status }) => ({ id, title, workspace, status }));
  listeners.forEach((l) => l());
}

export const subscribeTerminals = (l: () => void): (() => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const getTerminalsSnapshot = (): TerminalInfo[] => snapshot;

function cssVar(name: string, fallback: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

function currentTheme() {
  return {
    background: cssVar('--color-canvas', '#111318'),
    foreground: cssVar('--color-ink-primary', '#e6e9ef'),
    cursor: cssVar('--color-accent', '#5b8def'),
    selectionBackground: cssVar('--color-accent', '#5b8def') + '55',
  };
}

export function createTerminal(workspace: string): string {
  const id = `term-${Date.now()}-${++counter}`;
  const term = new Terminal({
    fontFamily: cssVar('--font-mono', 'monospace'),
    fontSize: 12,
    cursorBlink: true,
    scrollback: 5000,
    theme: currentTheme(),
  });
  const fit = new FitAddon();
  term.loadAddon(fit);
  const ws = new WebSocket(terminalWsUrl(window.location, workspace, term.cols, term.rows));
  const entry: Entry = { id, title: `Terminal ${counter}`, workspace, status: 'connecting', term, fit, ws };
  entries.set(id, entry);

  ws.onopen = () => {
    entry.status = 'open';
    ws.send(encodeResize(term.cols, term.rows));
    publish();
  };
  ws.onmessage = (ev) => {
    const msg = parseServerMessage(String(ev.data));
    if (!msg) return;
    if (msg.type === 'output') term.write(msg.data);
    else {
      entry.status = 'exited';
      term.write(`\r\n\x1b[2m[process exited with code ${msg.code}]\x1b[0m\r\n`);
      publish();
    }
  };
  ws.onclose = () => {
    if (entry.status === 'connecting') {
      entry.status = 'failed';
      term.write(
        '\r\n\x1b[31mCould not start the terminal.\x1b[0m The backend refused the connection: the shell support may be unavailable, or too many terminals are open.\r\n'
      );
    } else if (entry.status === 'open') {
      entry.status = 'exited';
      term.write('\r\n\x1b[2m[connection closed]\x1b[0m\r\n');
    }
    publish();
  };
  term.onData((data) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(encodeInput(data));
  });
  term.onResize(({ cols, rows }) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(encodeResize(cols, rows));
  });
  publish();
  return id;
}

/** Shows a terminal inside `container` (moving it if it was shown elsewhere before). */
export function attachTerminal(id: string, container: HTMLElement): void {
  const e = entries.get(id);
  if (!e) return;
  e.term.options.theme = currentTheme();
  if (e.term.element) container.appendChild(e.term.element);
  else e.term.open(container);
  fitTerminal(id);
  e.term.focus();
}

export function fitTerminal(id: string): void {
  const e = entries.get(id);
  if (!e?.term.element?.isConnected) return;
  try {
    e.fit.fit();
  } catch {
    /* container has no size yet */
  }
}

export function closeTerminal(id: string): void {
  const e = entries.get(id);
  if (!e) return;
  entries.delete(id);
  e.status = 'exited';
  e.ws.close();
  e.term.dispose();
  publish();
}
