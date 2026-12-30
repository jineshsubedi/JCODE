import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { loadServerConfig } from './server/config.ts';
import { createDefaultCollector } from './server/monitor/snapshot.ts';
import {
  appendMessage,
  createConversation,
  deleteConversation,
  renameConversation,
  summarize,
} from './server/conversations.ts';
import { streamOllamaPull } from './server/pullStream.ts';
import { createRequestGuard } from './server/auth.ts';
import { attachLspSocket } from './server/lsp/socket.ts';
import { registerLspRoutes } from './server/lsp/routes.ts';
import { registerVsxRoutes } from './server/vsx/routes.ts';
import { attachTerminalSocket } from './server/terminal/socket.ts';
import { createTerminalManager } from './server/terminal/sessions.ts';
import { sanitizedChildEnv } from './server/childEnv.ts';
import { exitWhenParentGone, reportReady } from './server/lifecycle.ts';
import {
  DATA_ROOT,
  WORKSPACES_ROOT,
  resolveInsideWorkspace,
  resolveWorkspaceRoot,
  validateRuntimeEndpoint,
  validateSafeRestUrl,
} from './server/security.ts';
import {
  browseDirectories,
  createSampleWorkspace,
  createWorkspaceFromTemplate,
  getDefaultWorkspaceId,
  listWorkspaces,
  registerLocalWorkspace,
  setLastWorkspace,
  unregisterLocalWorkspace,
} from './server/workspaceSeed.ts';
import { detectHardware } from './server/hardware.ts';
import { readLocalStore, writeLocalStore } from './server/store.ts';
import { discoverModels } from './server/modelRegistry.ts';
import { checkRuntimeStatus, runLocalChat, streamLocalChat } from './server/runtimeProxy.ts';
import {
  commitGitChanges,
  getGitDiff,
  getGitStatus,
  initGitRepo,
  stageGitFile,
  unstageGitFile,
} from './server/gitService.ts';
import { runWorkspaceCommand } from './server/terminalService.ts';

interface FileNode {
  name: string;
  path: string;
  type: 'file' | 'folder';
  size?: number;
  children?: FileNode[];
}

const IGNORED_TREE_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'dist-electron',
  '.next',
  '__pycache__',
  '.venv',
  'venv',
  'target',
]);

function buildFileTree(rootDir: string, currentDir: string, depth = 0): FileNode[] {
  if (depth > 6) return [];
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(currentDir, { withFileTypes: true });
  } catch {
    return [];
  }
  const sorted = [...entries].sort((a, b) => {
    if (a.isDirectory() && !b.isDirectory()) return -1;
    if (!a.isDirectory() && b.isDirectory()) return 1;
    return a.name.localeCompare(b.name);
  });

  const nodes: FileNode[] = [];
  for (const entry of sorted) {
    if (IGNORED_TREE_DIRS.has(entry.name)) continue;
    const full = path.join(currentDir, entry.name);
    const rel = path.relative(rootDir, full).replace(/\\/g, '/');
    try {
      if (entry.isDirectory()) {
        nodes.push({
          name: entry.name,
          path: rel,
          type: 'folder',
          children: buildFileTree(rootDir, full, depth + 1),
        });
      } else {
        const stat = fs.statSync(full);
        nodes.push({
          name: entry.name,
          path: rel,
          type: 'file',
          size: stat.size,
        });
      }
    } catch {
      // Skip unreadable entries inside large local folders
    }
  }
  return nodes;
}

function searchWorkspaceFiles(
  rootDir: string,
  currentDir: string,
  query: string,
  isRegex: boolean,
  caseSensitive: boolean,
  results: Array<{ path: string; line: number; text: string }>
): void {
  if (results.length >= 150) return;
  const matcher = isRegex
    ? new RegExp(query, caseSensitive ? '' : 'i')
    : null;
  const needle = caseSensitive ? query : query.toLowerCase();

  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(currentDir, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (results.length >= 150) return;
    if (IGNORED_TREE_DIRS.has(entry.name)) continue;
    const full = path.join(currentDir, entry.name);
    try {
      if (entry.isDirectory()) {
        searchWorkspaceFiles(rootDir, full, query, isRegex, caseSensitive, results);
        continue;
      }
      const stat = fs.statSync(full);
      if (stat.size > 512 * 1024) continue;
      const rel = path.relative(rootDir, full).replace(/\\/g, '/');
      const content = fs.readFileSync(full, 'utf8');
      const lines = content.split('\n');
      for (let i = 0; i < lines.length; i++) {
        const lineText = lines[i];
        const matched = matcher
          ? matcher.test(lineText)
          : (caseSensitive ? lineText : lineText.toLowerCase()).includes(needle);
        if (matched) {
          results.push({ path: rel, line: i + 1, text: lineText.trim().slice(0, 180) });
          if (results.length >= 150) return;
        }
      }
    } catch {
      // Skip unreadable files
    }
  }
}

async function startServer() {
  const config = loadServerConfig(process.env, process.cwd());
  exitWhenParentGone();
  const defaultWorkspace = '';
  const app = express();
  let boundPort = config.port;
  app.use(createRequestGuard({ token: config.token, port: () => boundPort }));
  app.use(express.json({ limit: '2mb' }));

  // --- Workspaces ---
  app.get('/api/workspaces', (_req, res) => {
    res.json({
      defaultWorkspace: getDefaultWorkspaceId(),
      workspaces: listWorkspaces(),
      workspacesRoot: WORKSPACES_ROOT,
    });
  });

  app.get('/api/workspaces/browse-dirs', (req, res) => {
    try {
      const target = typeof req.query.path === 'string' ? req.query.path : undefined;
      res.json(browseDirectories(target));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to browse directory.' });
    }
  });

  app.post('/api/workspaces/open-local', (req, res) => {
    const parsed = z.object({ path: z.string().min(1).max(1024) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid local folder path.' });
      return;
    }
    try {
      const workspace = registerLocalWorkspace(parsed.data.path);
      res.status(201).json({ workspace, workspaces: listWorkspaces() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Could not open local folder.' });
    }
  });

  app.post('/api/workspaces/select', (req, res) => {
    const parsed = z.object({ id: z.string().nullable() }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid workspace id.' });
      return;
    }
    setLastWorkspace(parsed.data.id);
    res.json({ ok: true });
  });

  app.post('/api/workspaces/remove', (req, res) => {
    const parsed = z.object({ id: z.string().min(1) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid workspace id.' });
      return;
    }
    unregisterLocalWorkspace(parsed.data.id);
    res.json({ ok: true, workspaces: listWorkspaces(), defaultWorkspace: getDefaultWorkspaceId() });
  });

  app.post('/api/workspaces/sample', async (_req, res) => {
    try {
      const id = await createSampleWorkspace();
      res.status(201).json({ id, workspaces: listWorkspaces() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Could not create sample project.' });
    }
  });

  app.post('/api/workspaces', (req, res) => {
    const parsed = z
      .object({
        name: z.string().min(1).max(64),
        template: z.enum(['typescript', 'python', 'empty']).default('typescript'),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid workspace name or template.' });
      return;
    }
    try {
      const id = parsed.data.name.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-');
      createWorkspaceFromTemplate(id, parsed.data.template);
      res.status(201).json({ id, workspaces: listWorkspaces() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Could not create workspace.' });
    }
  });

  // --- Filesystem CRUD (Strictly confined to workspace root) ---
  app.get('/api/fs/tree', (req, res) => {
    try {
      const wsId = String(req.query.workspace ?? defaultWorkspace);
      const root = resolveWorkspaceRoot(wsId);
      const tree = buildFileTree(root, root);
      res.json({ workspace: wsId, workspacePath: root, tree });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to list files.' });
    }
  });

  app.get('/api/fs/read', (req, res) => {
    try {
      const wsId = String(req.query.workspace ?? defaultWorkspace);
      const relPath = String(req.query.path ?? '');
      const root = resolveWorkspaceRoot(wsId);
      const target = resolveInsideWorkspace(root, relPath);
      if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
        res.status(404).json({ error: 'File not found.' });
        return;
      }
      const stat = fs.statSync(target);
      if (stat.size > 2 * 1024 * 1024) {
        res.status(413).json({ error: 'File exceeds 2 MB editor preview limit.' });
        return;
      }
      const content = fs.readFileSync(target, 'utf8');
      res.json({ path: relPath, content, size: stat.size, updatedAt: stat.mtime.toISOString() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to read file.' });
    }
  });

  app.post('/api/fs/write', (req, res) => {
    const parsed = z
      .object({
        workspace: z.string().default(defaultWorkspace),
        path: z.string().min(1),
        content: z.string(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid write payload.' });
      return;
    }
    try {
      const root = resolveWorkspaceRoot(parsed.data.workspace);
      const target = resolveInsideWorkspace(root, parsed.data.path);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, parsed.data.content, 'utf8');
      res.json({ ok: true, path: parsed.data.path, size: Buffer.byteLength(parsed.data.content, 'utf8') });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save file.' });
    }
  });

  app.post('/api/fs/create', (req, res) => {
    const parsed = z
      .object({
        workspace: z.string().default(defaultWorkspace),
        path: z.string().min(1),
        type: z.enum(['file', 'folder']),
        content: z.string().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid create payload.' });
      return;
    }
    try {
      const root = resolveWorkspaceRoot(parsed.data.workspace);
      const target = resolveInsideWorkspace(root, parsed.data.path);
      if (fs.existsSync(target)) {
        res.status(409).json({ error: 'A file or folder already exists at that path.' });
        return;
      }
      if (parsed.data.type === 'folder') {
        fs.mkdirSync(target, { recursive: true });
      } else {
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, parsed.data.content ?? '', 'utf8');
      }
      res.status(201).json({ ok: true, path: parsed.data.path });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create entry.' });
    }
  });

  app.post('/api/fs/rename', (req, res) => {
    const parsed = z
      .object({
        workspace: z.string().default(defaultWorkspace),
        oldPath: z.string().min(1),
        newPath: z.string().min(1),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid rename payload.' });
      return;
    }
    try {
      const root = resolveWorkspaceRoot(parsed.data.workspace);
      const src = resolveInsideWorkspace(root, parsed.data.oldPath);
      const dest = resolveInsideWorkspace(root, parsed.data.newPath);
      if (!fs.existsSync(src)) {
        res.status(404).json({ error: 'Source path not found.' });
        return;
      }
      if (fs.existsSync(dest)) {
        res.status(409).json({ error: 'Destination path already exists.' });
        return;
      }
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.renameSync(src, dest);
      res.json({ ok: true, oldPath: parsed.data.oldPath, newPath: parsed.data.newPath });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to rename entry.' });
    }
  });

  app.post('/api/fs/delete', (req, res) => {
    const parsed = z
      .object({
        workspace: z.string().default(defaultWorkspace),
        path: z.string().min(1),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid delete payload.' });
      return;
    }
    try {
      const root = resolveWorkspaceRoot(parsed.data.workspace);
      const target = resolveInsideWorkspace(root, parsed.data.path);
      if (target === root) {
        res.status(400).json({ error: 'Cannot delete workspace root.' });
        return;
      }
      if (!fs.existsSync(target)) {
        res.status(404).json({ error: 'Path not found.' });
        return;
      }
      fs.rmSync(target, { recursive: true, force: true });
      res.json({ ok: true, path: parsed.data.path });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete entry.' });
    }
  });

  app.get('/api/fs/search', (req, res) => {
    try {
      const wsId = String(req.query.workspace ?? defaultWorkspace);
      const query = String(req.query.q ?? '').trim();
      const isRegex = req.query.regex === 'true';
      const caseSensitive = req.query.case === 'true';
      if (!query) {
        res.json({ results: [] });
        return;
      }
      const root = resolveWorkspaceRoot(wsId);
      const results: Array<{ path: string; line: number; text: string }> = [];
      searchWorkspaceFiles(root, root, query, isRegex, caseSensitive, results);
      res.json({ results });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid search query.' });
    }
  });

  // --- Hardware & Local Store ---
  const collectMonitor = createDefaultCollector();
  app.get('/api/system/monitor', async (_req, res) => {
    try {
      res.json(await collectMonitor());
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Monitor failed.' });
    }
  });

  app.get('/api/system/hardware', async (_req, res) => {
    try {
      const hardware = await detectHardware();
      res.json(hardware);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Hardware detection failed.' });
    }
  });

  app.get('/api/store', (_req, res) => {
    const store = readLocalStore();
    res.json({ ...store, conversations: summarize(store.conversations) });
  });

  app.post('/api/store/settings', (req, res) => {
    const store = readLocalStore();
    const patch = req.body as Partial<typeof store.settings>;
    if (patch.runtimeEndpoint) {
      try {
        patch.runtimeEndpoint = validateRuntimeEndpoint(patch.runtimeEndpoint);
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid runtime endpoint.' });
        return;
      }
    }
    store.settings = { ...store.settings, ...patch };
    writeLocalStore(store);
    res.json({ settings: store.settings });
  });

  const messageSchema = z.object({
    id: z.string(),
    role: z.enum(['user', 'assistant', 'system']),
    content: z.string(),
    model: z.string().optional(),
    mode: z.enum(['chat', 'agent']),
    timestamp: z.string(),
    contextFiles: z.array(z.string()).optional(),
  });

  app.get('/api/conversations', (_req, res) => {
    const store = readLocalStore();
    res.json({ conversations: summarize(store.conversations), lastConversationId: store.lastConversationId });
  });

  app.post('/api/conversations', (_req, res) => {
    const store = readLocalStore();
    const id = `conv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    store.conversations = createConversation(store.conversations, id, new Date().toISOString());
    store.lastConversationId = id;
    writeLocalStore(store);
    res.json({ id });
  });

  app.get('/api/conversations/:id', (req, res) => {
    const store = readLocalStore();
    const conv = store.conversations.find((c) => c.id === req.params.id);
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    store.lastConversationId = conv.id;
    writeLocalStore(store);
    res.json({ conversation: conv });
  });

  app.patch('/api/conversations/:id', (req, res) => {
    const parsed = z.object({ title: z.string() }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid title.' });
      return;
    }
    const store = readLocalStore();
    store.conversations = renameConversation(store.conversations, req.params.id, parsed.data.title);
    writeLocalStore(store);
    res.json({ conversations: summarize(store.conversations) });
  });

  app.delete('/api/conversations/:id', (req, res) => {
    const store = readLocalStore();
    store.conversations = deleteConversation(store.conversations, req.params.id);
    if (store.lastConversationId === req.params.id) store.lastConversationId = null;
    writeLocalStore(store);
    res.json({ conversations: summarize(store.conversations) });
  });

  app.post('/api/conversations/:id/messages', (req, res) => {
    const parsed = messageSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid chat message.' });
      return;
    }
    const store = readLocalStore();
    try {
      store.conversations = appendMessage(store.conversations, req.params.id, parsed.data, new Date().toISOString());
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Conversation not found.' });
      return;
    }
    writeLocalStore(store);
    res.json({ ok: true, conversations: summarize(store.conversations) });
  });

  app.delete('/api/conversations/:id/messages', (req, res) => {
    const store = readLocalStore();
    store.conversations = store.conversations.map((c) => (c.id === req.params.id ? { ...c, messages: [] } : c));
    writeLocalStore(store);
    res.json({ ok: true, conversations: summarize(store.conversations) });
  });

  app.post('/api/store/agent-history', (req, res) => {
    const parsed = z
      .object({
        id: z.string(),
        tool: z.string(),
        summary: z.string(),
        status: z.enum(['approved', 'rejected', 'executed', 'failed']),
        timestamp: z.string(),
        output: z.string().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid agent log entry.' });
      return;
    }
    const store = readLocalStore();
    store.agentHistory.unshift(parsed.data);
    store.agentHistory = store.agentHistory.slice(0, 200);
    writeLocalStore(store);
    res.json({ ok: true });
  });

  // --- Model Marketplace (Dynamic Hugging Face Hub Discovery) ---
  app.get('/api/models/discover', async (req, res) => {
    const query = String(req.query.q ?? '');
    const limit = Number(req.query.limit ?? 24);
    const offset = Number(req.query.offset ?? 0);
    const data = await discoverModels(query, {
      limit: Number.isFinite(limit) ? limit : 24,
      offset: Number.isFinite(offset) ? offset : 0,
    });
    res.json(data);
  });

  // --- Local AI Runtime Proxy (Ollama / llama.cpp / OpenAI-compatible) ---
  app.get('/api/runtime/status', async (req, res) => {
    const store = readLocalStore();
    const provider = String(req.query.provider ?? store.settings.runtimeProvider) as
      | 'ollama'
      | 'llamacpp'
      | 'openai-compatible';
    const endpoint = String(req.query.endpoint ?? store.settings.runtimeEndpoint);
    const status = await checkRuntimeStatus(provider, endpoint);
    res.json(status);
  });

  app.post('/api/runtime/pull', async (req, res) => {
    const parsed = z
      .object({
        endpoint: z.string().optional(),
        model: z.string().min(1),
        confirmed: z.literal(true),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Explicit user confirmation is required before downloading any model.' });
      return;
    }
    const store = readLocalStore();
    let endpoint: string;
    try {
      endpoint = validateRuntimeEndpoint(parsed.data.endpoint ?? store.settings.runtimeEndpoint);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid endpoint.' });
      return;
    }
    try {
      const pullRes = await fetch(`${endpoint}/api/pull`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: parsed.data.model, stream: false }),
      });
      if (!pullRes.ok) {
        throw new Error(`Ollama pull failed with HTTP ${pullRes.status}`);
      }
      const data = await pullRes.json();
      res.json({ ok: true, result: data });
    } catch (err) {
      res.status(503).json({
        error:
          err instanceof Error
            ? `Could not pull via local Ollama runtime (${err.message}). Make sure Ollama is running at ${endpoint}.`
            : 'Ollama runtime unavailable.',
      });
    }
  });

  app.post('/api/runtime/pull/stream', async (req, res) => {
    const parsed = z
      .object({ endpoint: z.string().optional(), model: z.string().min(1), confirmed: z.literal(true) })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Explicit user confirmation is required before downloading any model.' });
      return;
    }
    const store = readLocalStore();
    let endpoint: string;
    try {
      endpoint = validateRuntimeEndpoint(parsed.data.endpoint ?? store.settings.runtimeEndpoint);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid endpoint.' });
      return;
    }
    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.flushHeaders?.();
    const write = (evt: Record<string, unknown>) => {
      if (!res.writableEnded) res.write(`${JSON.stringify(evt)}\n`);
    };
    try {
      await streamOllamaPull({
        endpoint,
        model: parsed.data.model,
        signal: controller.signal,
        onEvent: (e) => write(e as unknown as Record<string, unknown>),
      });
    } catch (err) {
      const aborted = controller.signal.aborted || (err instanceof Error && err.name === 'AbortError');
      write({
        kind: aborted ? 'aborted' : 'error',
        error: aborted
          ? 'Download cancelled.'
          : err instanceof Error
            ? `${err.message} (Is Ollama running at ${endpoint}?)`
            : 'Download failed.',
      });
    } finally {
      if (!res.writableEnded) res.end();
    }
  });

  app.post('/api/ai/chat', async (req, res) => {
    const parsed = z
      .object({
        model: z.string().min(1),
        messages: z.array(
          z.object({
            role: z.enum(['system', 'user', 'assistant']),
            content: z.string(),
          })
        ),
        temperature: z.number().min(0).max(2).optional(),
        contextWindow: z.number().min(512).max(131072).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid chat payload.' });
      return;
    }
    const store = readLocalStore();
    try {
      const result = await runLocalChat({
        provider: store.settings.runtimeProvider,
        endpoint: store.settings.runtimeEndpoint,
        model: parsed.data.model,
        messages: parsed.data.messages,
        temperature: parsed.data.temperature ?? store.settings.temperature,
        contextWindow: parsed.data.contextWindow ?? store.settings.contextWindow,
      });
      res.json(result);
    } catch (err) {
      res.status(503).json({
        error:
          err instanceof Error
            ? err.message
            : 'Local AI runtime is not reachable. Start Ollama or configure a local OpenAI-compatible endpoint.',
      });
    }
  });

  app.post('/api/ai/chat/stream', async (req, res) => {
    const parsed = z
      .object({
        model: z.string().min(1),
        messages: z.array(
          z.object({
            role: z.enum(['system', 'user', 'assistant']),
            content: z.string(),
          })
        ),
        temperature: z.number().min(0).max(2).optional(),
        contextWindow: z.number().min(512).max(131072).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid chat stream payload.' });
      return;
    }

    const store = readLocalStore();
    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const writeEvent = (evt: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`${JSON.stringify(evt)}\n`);
      }
    };

    writeEvent({
      type: 'start',
      provider: store.settings.runtimeProvider,
      endpoint: store.settings.runtimeEndpoint,
      model: parsed.data.model,
    });

    try {
      const result = await streamLocalChat({
        provider: store.settings.runtimeProvider,
        endpoint: store.settings.runtimeEndpoint,
        model: parsed.data.model,
        messages: parsed.data.messages,
        temperature: parsed.data.temperature ?? store.settings.temperature,
        contextWindow: parsed.data.contextWindow ?? store.settings.contextWindow,
        signal: controller.signal,
        onDelta: (text) => {
          writeEvent({ type: 'delta', text });
        },
      });
      writeEvent({
        type: 'done',
        model: result.model,
        evalMs: result.evalMs,
        tokenCount: result.tokenCount,
      });
    } catch (err) {
      const aborted = controller.signal.aborted || (err instanceof Error && err.name === 'AbortError');
      writeEvent({
        type: aborted ? 'aborted' : 'error',
        error: aborted
          ? 'Generation stopped by user.'
          : err instanceof Error
            ? err.message
            : 'Local AI stream failed.',
      });
    } finally {
      if (!res.writableEnded) res.end();
    }
  });

  // --- Git Integration ---
  app.get('/api/git/status', async (req, res) => {
    try {
      const root = resolveWorkspaceRoot(String(req.query.workspace ?? defaultWorkspace));
      res.json(await getGitStatus(root));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Git status failed.' });
    }
  });

  app.get('/api/git/diff', async (req, res) => {
    try {
      const root = resolveWorkspaceRoot(String(req.query.workspace ?? defaultWorkspace));
      const rel = req.query.path ? String(req.query.path) : undefined;
      const diff = await getGitDiff(root, rel);
      res.json({ diff });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Git diff failed.' });
    }
  });

  app.post('/api/git/stage', async (req, res) => {
    try {
      const root = resolveWorkspaceRoot(String(req.body.workspace ?? defaultWorkspace));
      await stageGitFile(root, String(req.body.path ?? ''));
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Git stage failed.' });
    }
  });

  app.post('/api/git/unstage', async (req, res) => {
    try {
      const root = resolveWorkspaceRoot(String(req.body.workspace ?? defaultWorkspace));
      await unstageGitFile(root, String(req.body.path ?? ''));
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Git unstage failed.' });
    }
  });

  app.post('/api/git/commit', async (req, res) => {
    const parsed = z
      .object({
        workspace: z.string().default(defaultWorkspace),
        message: z.string().min(1),
        confirmed: z.literal(true),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Commit message and explicit confirmation required.' });
      return;
    }
    try {
      const root = resolveWorkspaceRoot(parsed.data.workspace);
      const output = await commitGitChanges(root, parsed.data.message);
      res.json({ ok: true, output });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Git commit failed.' });
    }
  });

  app.post('/api/git/init', async (req, res) => {
    try {
      const root = resolveWorkspaceRoot(String(req.body.workspace ?? defaultWorkspace));
      await initGitRepo(root);
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Git init failed.' });
    }
  });

  // --- Sandboxed Workspace Terminal ---
  app.post('/api/terminal/exec', async (req, res) => {
    const parsed = z
      .object({
        workspace: z.string().default(defaultWorkspace),
        command: z.string().min(1).max(500),
        confirmed: z.literal(true),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Explicit approval is required before executing terminal commands.' });
      return;
    }
    try {
      const root = resolveWorkspaceRoot(parsed.data.workspace);
      const result = await runWorkspaceCommand(root, parsed.data.command);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Command rejected.' });
    }
  });

  registerLspRoutes(app, { dataDir: DATA_ROOT, resolveCwd: resolveWorkspaceRoot });
  registerVsxRoutes(app, { dir: path.join(DATA_ROOT, 'extensions'), baseUrl: process.env.OPENCODE_OPENVSX_URL || undefined });

  // --- Built-in REST API Client proxy (SSRF-safe) ---
  app.post('/api/rest/send', async (req, res) => {
    const parsed = z
      .object({
        url: z.string().url(),
        method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']),
        headers: z.record(z.string(), z.string()).optional(),
        body: z.string().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid REST request payload.' });
      return;
    }
    try {
      const safeUrl = validateSafeRestUrl(parsed.data.url);
      const started = Date.now();
      const response = await fetch(safeUrl.toString(), {
        method: parsed.data.method,
        headers: parsed.data.headers,
        body: ['GET', 'DELETE'].includes(parsed.data.method) ? undefined : parsed.data.body,
      });
      const text = await response.text();
      res.json({
        status: response.status,
        statusText: response.statusText,
        durationMs: Date.now() - started,
        headers: Object.fromEntries(response.headers.entries()),
        body: text.slice(0, 64 * 1024),
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Request failed.' });
    }
  });

  const isProduction = config.isProduction;
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = config.staticDir;
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const terminals = createTerminalManager();
  const httpServer = app.listen(config.port, config.host, () => {
    const addr = httpServer.address();
    boundPort = typeof addr === 'object' && addr ? addr.port : config.port;
    console.log(`OpenCode Studio server listening on http://${config.host}:${boundPort}`);
    reportReady(boundPort);
  });
  attachTerminalSocket(httpServer, {
    token: config.token,
    port: () => boundPort,
    resolveCwd: resolveWorkspaceRoot,
    env: sanitizedChildEnv(process.env),
    manager: terminals,
  });
  attachLspSocket(httpServer, {
    token: config.token,
    port: () => boundPort,
    resolveCwd: resolveWorkspaceRoot,
    dataDir: DATA_ROOT,
    env: process.env,
  });
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      terminals.killAll();
      process.exit(0);
    });
  }
  process.once('exit', () => terminals.killAll());
}

startServer().catch((err) => {
  console.error('Failed to start OpenCode Studio server:', err);
  process.exit(1);
});
