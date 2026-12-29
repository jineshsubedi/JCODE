import * as monaco from 'monaco-editor';
import type { DiagnosticItem } from '../../types/ide';
import { createLspClient, type LspClient } from './client';
import {
  completionKind, fromLspRange, lspLanguageId, lspWsUrl, markerSeverity, markupToString, monacoLanguageFor,
  pathToUri, problemSeverity, toLspPosition, uriToPath, type LspRange,
} from './convert';
import { canStartTsSession, planTsModel } from './tsMute';
import { useLspStore, type LspServerInfo } from './useLspStore';

export interface LspDeps {
  getWorkspace: () => string | null;
  /** Open a workspace file at a line (go-to-definition into another file). */
  openAt: (path: string, line: number) => void;
  setProblems: (path: string, items: DiagnosticItem[]) => void;
}

interface Session {
  server: LspServerInfo;
  client: LspClient;
  state: 'starting' | 'ready' | 'error';
  caps: any;
  versions: Map<string, number>;
  timers: Map<string, ReturnType<typeof setTimeout>>;
  diagnostics: Map<string, any[]>;
}

const SYNC_DEBOUNCE_MS = 120;
const sessions = new Map<string, Session>();
const starting = new Map<string, Promise<void>>();
let deps: LspDeps | null = null;
let initialised = false;
let generation = 0;

const store = () => useLspStore.getState();
const modelUri = (model: monaco.editor.ITextModel): { rel: string; uri: string } | null => {
  if (model.uri.scheme !== 'file') return null;
  const rel = model.uri.path.replace(/^\/+/, '');
  const root = store().rootUri;
  return rel && root ? { rel, uri: pathToUri(root, rel) } : null;
};

const serverFor = (languageId: string): LspServerInfo | undefined =>
  store().servers.find((s) => s.status === 'ready' && s.languages.includes(languageId));

function toMonacoUri(rel: string): monaco.Uri {
  return monaco.Uri.from({ scheme: 'file', path: `/${rel}` });
}

// ---- Monaco's built-in TS/JS service duplicates what the server does. Its switches are read once, when it sets
// up on the first TS/JS model, so muting must happen before that (see tsMute.ts). ----
let tsMuted = false;
let tsSetupUnmuted = false;

function muteBuiltInTypeScript(): void {
  for (const d of [monaco.typescript.typescriptDefaults, monaco.typescript.javascriptDefaults]) {
    d.setModeConfiguration({ ...d.modeConfiguration, completionItems: false, hovers: false, definitions: false, signatureHelp: false, diagnostics: false });
  }
  tsMuted = true;
}

function noteTsModel(model: monaco.editor.ITextModel): void {
  const lang = model.getLanguageId();
  if (lang !== 'typescript' && lang !== 'javascript') return;
  const serverReady = store().servers.some((x) => x.id === 'typescript' && x.status === 'ready');
  const plan = planTsModel({ muted: tsMuted, setupUnmuted: tsSetupUnmuted, serverReady });
  if (plan === 'mute') muteBuiltInTypeScript();
  else if (plan === 'setup-unmuted') tsSetupUnmuted = true;
}

function publishProblems(rel: string, diagnostics: any[]): void {
  const items: DiagnosticItem[] = [];
  for (const d of diagnostics) {
    const sev = problemSeverity(d.severity);
    if (!sev) continue;
    items.push({
      path: rel,
      line: d.range.start.line + 1,
      column: d.range.start.character + 1,
      severity: sev,
      message: d.message,
      source: d.source ?? 'language server',
      origin: 'lsp',
    });
  }
  deps?.setProblems(rel, items);
}

function applyDiagnostics(session: Session, uri: string, diagnostics: any[]): void {
  const root = store().rootUri;
  const rel = root ? uriToPath(root, uri) : null;
  if (!rel) return;
  session.diagnostics.set(uri, diagnostics);
  const model = monaco.editor.getModel(toMonacoUri(rel));
  if (model) {
    monaco.editor.setModelMarkers(
      model,
      `lsp-${session.server.id}`,
      diagnostics.map((d) => ({
        ...fromLspRange(d.range as LspRange),
        severity: markerSeverity(d.severity),
        message: d.message,
        source: d.source,
        code: d.code !== undefined ? String(d.code) : undefined,
      }))
    );
  }
  publishProblems(rel, diagnostics);
}

function flush(session: Session, model: monaco.editor.ITextModel): void {
  const ids = modelUri(model);
  if (!ids || !session.versions.has(ids.uri)) return;
  const timer = session.timers.get(ids.uri);
  if (timer === undefined) return;
  clearTimeout(timer);
  session.timers.delete(ids.uri);
  const version = (session.versions.get(ids.uri) ?? 0) + 1;
  session.versions.set(ids.uri, version);
  session.client.notify('textDocument/didChange', { textDocument: { uri: ids.uri, version }, contentChanges: [{ text: model.getValue() }] });
}

function openDocument(session: Session, model: monaco.editor.ITextModel): void {
  const ids = modelUri(model);
  if (!ids || session.versions.has(ids.uri) || session.state !== 'ready') return;
  session.versions.set(ids.uri, 1);
  session.client.notify('textDocument/didOpen', {
    textDocument: { uri: ids.uri, languageId: lspLanguageId(ids.rel), version: 1, text: model.getValue() },
  });
  const cached = session.diagnostics.get(ids.uri);
  if (cached) applyDiagnostics(session, ids.uri, cached);
}

function closeDocument(session: Session, model: monaco.editor.ITextModel): void {
  const ids = modelUri(model);
  if (!ids || !session.versions.has(ids.uri)) return;
  clearTimeout(session.timers.get(ids.uri));
  session.timers.delete(ids.uri);
  session.versions.delete(ids.uri);
  session.diagnostics.delete(ids.uri);
  monaco.editor.setModelMarkers(model, `lsp-${session.server.id}`, []);
  if (session.client.open) session.client.notify('textDocument/didClose', { textDocument: { uri: ids.uri } });
  deps?.setProblems(ids.rel, []);
}

function sessionFor(model: monaco.editor.ITextModel): { session: Session; uri: string } | null {
  const ids = modelUri(model);
  if (!ids) return null;
  const server = serverFor(monacoLanguageFor(lspLanguageId(ids.rel)));
  const session = server && sessions.get(server.id);
  if (!session || session.state !== 'ready' || !session.versions.has(ids.uri)) return null;
  return { session, uri: ids.uri };
}

async function startSession(server: LspServerInfo): Promise<void> {
  const workspace = deps?.getWorkspace();
  const rootUri = store().rootUri;
  if (!workspace || !rootUri || sessions.has(server.id)) return;
  const myGeneration = generation;
  store().setSession(server.id, { state: 'starting' });
  const client = createLspClient(lspWsUrl(window.location, workspace, server.id));
  const session: Session = { server, client, state: 'starting', caps: {}, versions: new Map(), timers: new Map(), diagnostics: new Map() };
  sessions.set(server.id, session);

  const fail = (message: string) => {
    if (sessions.get(server.id) !== session) return;
    session.state = 'error';
    for (const model of monaco.editor.getModels()) monaco.editor.setModelMarkers(model, `lsp-${server.id}`, []);
    for (const uri of session.diagnostics.keys()) {
      const rel = uriToPath(rootUri, uri);
      if (rel) deps?.setProblems(rel, []);
    }
    session.versions.clear();
    store().setSession(server.id, { state: 'error', message });
    sessions.delete(server.id);
  };

  client.onClose((reason) => fail(reason ? `The language server stopped: ${reason}` : 'The language server stopped. Reopen a file to restart it.'));
  client.onNotification('textDocument/publishDiagnostics', (p) => applyDiagnostics(session, p.uri, p.diagnostics ?? []));

  try {
    await client.ready;
    const init = await client.request('initialize', {
      processId: null,
      clientInfo: { name: 'OpenCode Studio' },
      rootUri,
      capabilities: {
        textDocument: {
          synchronization: { didSave: true, dynamicRegistration: false },
          completion: {
            contextSupport: true,
            completionItem: { snippetSupport: true, documentationFormat: ['markdown', 'plaintext'], resolveSupport: { properties: ['documentation', 'detail', 'additionalTextEdits'] } },
          },
          hover: { contentFormat: ['markdown', 'plaintext'] },
          signatureHelp: { signatureInformation: { documentationFormat: ['markdown', 'plaintext'] } },
          definition: { linkSupport: true },
          publishDiagnostics: { relatedInformation: false },
        },
        workspace: { configuration: true, workspaceFolders: true },
      },
    }, 60_000);
    if (myGeneration !== generation) {
      client.close();
      return;
    }
    session.caps = init?.capabilities ?? {};
    client.notify('initialized', {});
    session.state = 'ready';
    store().setSession(server.id, { state: 'ready' });
    for (const model of monaco.editor.getModels()) {
      const ids = modelUri(model);
      if (ids && serverFor(monacoLanguageFor(lspLanguageId(ids.rel)))?.id === server.id) openDocument(session, model);
    }
  } catch (err) {
    fail(err instanceof Error ? err.message : 'Could not start the language server.');
  }
}

function ensureForModel(model: monaco.editor.ITextModel): void {
  const ids = modelUri(model);
  if (!ids) return;
  const server = serverFor(monacoLanguageFor(lspLanguageId(ids.rel)));
  if (!server) return;
  if (server.id === 'typescript') {
    const gate = canStartTsSession({ muted: tsMuted, setupUnmuted: tsSetupUnmuted });
    if (gate.needsReload) {
      store().setNeedsReload(true);
      return;
    }
  }
  const existing = sessions.get(server.id);
  if (existing) {
    openDocument(existing, model);
    return;
  }
  if (!starting.has(server.id)) {
    starting.set(server.id, startSession(server).finally(() => starting.delete(server.id)));
  }
}

const parseLocations = (res: any): Array<{ uri: string; range: LspRange }> => {
  const list = Array.isArray(res) ? res : res ? [res] : [];
  return list
    .map((l: any) => ({ uri: l.targetUri ?? l.uri, range: l.targetSelectionRange ?? l.targetRange ?? l.range }))
    .filter((l) => l.uri && l.range);
};

function registerProviders(): void {
  const languages = ['typescript', 'javascript', 'python', 'go', 'rust', 'c', 'cpp'];
  const resolveItems = new WeakMap<object, { session: Session; item: any }>();

  for (const language of languages) {
    monaco.languages.registerCompletionItemProvider(language, {
      triggerCharacters: ['.', ':', '<', '"', "'", '/', '@', '(', '#'],
      async provideCompletionItems(model, position, context) {
        const ctx = sessionFor(model);
        if (!ctx) return { suggestions: [] };
        flush(ctx.session, model);
        try {
          const res: any = await ctx.session.client.request('textDocument/completion', {
            textDocument: { uri: ctx.uri },
            position: toLspPosition(position),
            context: { triggerKind: context.triggerKind + 1, triggerCharacter: context.triggerCharacter },
          });
          const items: any[] = Array.isArray(res) ? res : (res?.items ?? []);
          const word = model.getWordUntilPosition(position);
          const fallback = { startLineNumber: position.lineNumber, startColumn: word.startColumn, endLineNumber: position.lineNumber, endColumn: word.endColumn };
          const suggestions = items.map((item) => {
            const edit = item.textEdit;
            const editRange: LspRange | undefined = edit?.range ?? edit?.replace;
            const range = editRange && editRange.start.line === editRange.end.line && editRange.start.line + 1 === position.lineNumber ? fromLspRange(editRange) : fallback;
            const suggestion: monaco.languages.CompletionItem = {
              label: item.labelDetails?.detail ? { label: item.label, detail: item.labelDetails.detail } : item.label,
              kind: completionKind(item.kind) as monaco.languages.CompletionItemKind,
              detail: item.detail,
              documentation: item.documentation ? { value: markupToString(item.documentation) } : undefined,
              insertText: edit?.newText ?? item.insertText ?? item.label,
              insertTextRules: item.insertTextFormat === 2 ? monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet : undefined,
              range,
              sortText: item.sortText,
              filterText: item.filterText,
              preselect: item.preselect,
              commitCharacters: item.commitCharacters,
              tags: item.deprecated || item.tags?.includes(1) ? [monaco.languages.CompletionItemTag.Deprecated] : undefined,
              additionalTextEdits: item.additionalTextEdits?.map((e: any) => ({ range: fromLspRange(e.range), text: e.newText })),
            };
            resolveItems.set(suggestion, { session: ctx.session, item });
            return suggestion;
          });
          return { suggestions, incomplete: Boolean(res?.isIncomplete) };
        } catch {
          return { suggestions: [] };
        }
      },
      async resolveCompletionItem(suggestion) {
        const entry = resolveItems.get(suggestion);
        if (!entry || !entry.session.caps?.completionProvider?.resolveProvider || entry.session.state !== 'ready') return suggestion;
        try {
          const full: any = await entry.session.client.request('completionItem/resolve', entry.item, 5000);
          if (full?.documentation) suggestion.documentation = { value: markupToString(full.documentation) };
          if (full?.detail) suggestion.detail = full.detail;
          if (full?.additionalTextEdits) suggestion.additionalTextEdits = full.additionalTextEdits.map((e: any) => ({ range: fromLspRange(e.range), text: e.newText }));
        } catch {
          /* keep the unresolved item */
        }
        return suggestion;
      },
    });

    monaco.languages.registerHoverProvider(language, {
      async provideHover(model, position) {
        const ctx = sessionFor(model);
        if (!ctx) return null;
        flush(ctx.session, model);
        try {
          const res: any = await ctx.session.client.request('textDocument/hover', { textDocument: { uri: ctx.uri }, position: toLspPosition(position) });
          const text = markupToString(res?.contents);
          if (!text) return null;
          return { range: res.range ? fromLspRange(res.range) : undefined, contents: [{ value: text }] };
        } catch {
          return null;
        }
      },
    });

    monaco.languages.registerDefinitionProvider(language, {
      async provideDefinition(model, position) {
        const ctx = sessionFor(model);
        const root = store().rootUri;
        if (!ctx || !root) return null;
        flush(ctx.session, model);
        try {
          const res = await ctx.session.client.request('textDocument/definition', { textDocument: { uri: ctx.uri }, position: toLspPosition(position) });
          const out: monaco.languages.Location[] = [];
          for (const loc of parseLocations(res)) {
            const rel = uriToPath(root, loc.uri);
            if (rel) out.push({ uri: toMonacoUri(rel), range: fromLspRange(loc.range) }); // outside the workspace: not openable
          }
          return out;
        } catch {
          return null;
        }
      },
    });

    monaco.languages.registerSignatureHelpProvider(language, {
      signatureHelpTriggerCharacters: ['(', ','],
      signatureHelpRetriggerCharacters: [')'],
      async provideSignatureHelp(model, position) {
        const ctx = sessionFor(model);
        if (!ctx) return null;
        flush(ctx.session, model);
        try {
          const res: any = await ctx.session.client.request('textDocument/signatureHelp', { textDocument: { uri: ctx.uri }, position: toLspPosition(position) });
          if (!res?.signatures?.length) return null;
          return {
            value: {
              activeSignature: res.activeSignature ?? 0,
              activeParameter: res.activeParameter ?? 0,
              signatures: res.signatures.map((s: any) => ({
                label: s.label,
                documentation: s.documentation ? { value: markupToString(s.documentation) } : undefined,
                parameters: (s.parameters ?? []).map((p: any) => ({
                  label: p.label,
                  documentation: p.documentation ? { value: markupToString(p.documentation) } : undefined,
                })),
              })),
            },
            dispose() {},
          };
        } catch {
          return null;
        }
      },
    });
  }

  // Go-to-definition into a file that is not the current one: open it as an editor tab at that line.
  monaco.editor.registerEditorOpener({
    openCodeEditor(source, resource, selectionOrPosition) {
      if (resource.scheme !== 'file' || source.getModel()?.uri.toString() === resource.toString()) return false;
      const line = selectionOrPosition ? ('startLineNumber' in selectionOrPosition ? selectionOrPosition.startLineNumber : selectionOrPosition.lineNumber) : 1;
      deps?.openAt(resource.path.replace(/^\/+/, ''), line);
      return true;
    },
  });
}

export function initLsp(d: LspDeps): void {
  deps = d;
  if (initialised) return;
  initialised = true;
  registerProviders();

  const track = (model: monaco.editor.ITextModel) => {
    noteTsModel(model); // every TS/JS model counts, whether or not a server exists yet
    ensureForModel(model);
    model.onDidChangeContent(() => {
      const ctx = sessionFor(model);
      if (!ctx) return;
      const ids = modelUri(model)!;
      clearTimeout(ctx.session.timers.get(ids.uri));
      ctx.session.timers.set(ids.uri, setTimeout(() => flush(ctx.session, model), SYNC_DEBOUNCE_MS));
    });
  };
  monaco.editor.onDidCreateModel(track);
  monaco.editor.onWillDisposeModel((model) => {
    for (const s of sessions.values()) closeDocument(s, model);
  });
  monaco.editor.getModels().forEach(track);
}

/** Make sure the server list is current for this workspace, then start servers for open files. */
export async function syncLspWorkspace(workspace: string | null): Promise<void> {
  if (workspace !== store().workspace || (workspace && store().rootUri === null)) {
    await stopAllLsp();
    if (workspace) await store().refresh(workspace);
  }
  for (const model of monaco.editor.getModels()) ensureForModel(model);
}

export async function stopAllLsp(): Promise<void> {
  generation++;
  for (const s of [...sessions.values()]) {
    s.client.close();
  }
  sessions.clear();
  starting.clear();
  for (const id of Object.keys(store().sessions)) store().setSession(id, null);
}

/** The built-in service already set up unmuted and a TS server is now installed: only a reload can switch over. */
function checkTsReload(): void {
  const ready = store().servers.some((x) => x.id === 'typescript' && x.status === 'ready');
  if (ready && tsSetupUnmuted && !tsMuted) store().setNeedsReload(true);
}

export async function refreshAfterInstall(): Promise<void> {
  const ws = deps?.getWorkspace();
  if (ws) await store().refresh(ws);
  checkTsReload();
  for (const model of monaco.editor.getModels()) ensureForModel(model);
}

/** True while a ready language server owns diagnostics for this file (the offline analyzer then stays quiet). */
export function isLspActiveFor(path: string): boolean {
  const server = serverFor(monacoLanguageFor(lspLanguageId(path)));
  return Boolean(server && sessions.get(server.id)?.state === 'ready');
}

/** Tell the server a file was written to disk (some servers only run their checks on save). */
export function lspDidSave(path: string): void {
  const root = store().rootUri;
  if (!root) return;
  const uri = pathToUri(root, path);
  const model = monaco.editor.getModel(toMonacoUri(path));
  for (const session of sessions.values()) {
    if (session.state !== 'ready' || !session.versions.has(uri)) continue;
    if (model) flush(session, model);
    session.client.notify('textDocument/didSave', { textDocument: { uri } });
  }
}
