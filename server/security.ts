import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { loadServerConfig } from './config.ts';

const serverConfig = loadServerConfig(process.env, process.cwd());

export const WORKSPACES_ROOT = serverConfig.workspacesRoot;
export const DATA_ROOT = serverConfig.dataDir;

const BLOCKED_ROOT_DIRS = new Set([
  '/',
  '/etc',
  '/proc',
  '/sys',
  '/dev',
  '/boot',
  '/sbin',
  '/bin',
  '/lib',
  '/lib64',
  '/usr/bin',
  '/usr/sbin',
  '/var/run',
]);

export const ALLOWED_RUNTIME_ORIGINS = new Set([
  'http://127.0.0.1:11434',
  'http://localhost:11434',
  'http://127.0.0.1:8080',
  'http://localhost:8080',
  'http://127.0.0.1:1234',
  'http://localhost:1234',
  'http://127.0.0.1:11435',
  'http://localhost:11435',
  'http://127.0.0.1:8000',
  'http://localhost:8000',
]);

export function sanitizeWorkspaceId(id: string): string {
  const cleaned = id.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleaned || cleaned.length > 64) {
    throw new Error('Invalid workspace name.');
  }
  return cleaned;
}

export function expandUserPath(rawPath: string): string {
  const trimmed = rawPath.trim();
  if (!trimmed || trimmed.includes('\0')) {
    throw new Error('Invalid folder path.');
  }
  if (trimmed === '~') return os.homedir();
  if (trimmed.startsWith('~/') || trimmed.startsWith('~\\')) {
    return path.join(os.homedir(), trimmed.slice(2));
  }
  return trimmed;
}

/**
 * Validates a user-chosen local folder before mounting it as a workspace.
 * Resolves symlinks and rejects sensitive system root directories.
 */
export function validateExternalFolderPath(rawPath: string): string {
  const expanded = expandUserPath(rawPath);
  const resolved = path.resolve(expanded);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Folder does not exist: ${resolved}`);
  }
  const stat = fs.statSync(resolved);
  if (!stat.isDirectory()) {
    throw new Error(`Path is not a folder: ${resolved}`);
  }
  const real = fs.realpathSync(resolved);
  const normalized = real.replace(/\\/g, '/').toLowerCase();
  if (BLOCKED_ROOT_DIRS.has(real) || BLOCKED_ROOT_DIRS.has(normalized)) {
    throw new Error(`Refusing to open system directory: ${real}`);
  }
  if (/^[a-z]:\/windows(\/|$)/i.test(normalized)) {
    throw new Error(`Refusing to open system directory: ${real}`);
  }
  return real;
}

function findRegisteredWorkspacePath(workspaceId: string): string | null {
  const storeFile = path.join(DATA_ROOT, 'store.json');
  if (!fs.existsSync(storeFile)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(storeFile, 'utf8')) as {
      registeredWorkspaces?: Array<{ id?: string; path?: string }>;
    };
    const match = raw.registeredWorkspaces?.find((w) => w.id === workspaceId);
    if (match?.path && typeof match.path === 'string') {
      return validateExternalFolderPath(match.path);
    }
  } catch {
    return null;
  }
  return null;
}

export function resolveWorkspaceRoot(workspaceId: string): string {
  if (!workspaceId || !workspaceId.trim()) {
    throw new Error('No workspace is currently open.');
  }
  const safeId = sanitizeWorkspaceId(workspaceId);
  const registered = findRegisteredWorkspacePath(safeId);
  if (registered) {
    return registered;
  }
  const resolved = path.resolve(WORKSPACES_ROOT, safeId);
  if (!resolved.startsWith(WORKSPACES_ROOT + path.sep)) {
    throw new Error('Workspace path escapes workspaces root.');
  }
  return resolved;
}

/**
 * Resolves a relative path strictly inside the workspace root.
 * Blocks absolute paths, null bytes, and parent-directory traversal.
 */
export function resolveInsideWorkspace(workspaceRoot: string, relativePath: string): string {
  if (typeof relativePath !== 'string' || relativePath.includes('\0')) {
    throw new Error('Invalid file path.');
  }
  const normalizedRoot = path.resolve(workspaceRoot);
  const trimmed = relativePath.replace(/^[/\\]+/, '');
  if (!trimmed || trimmed === '.') {
    return normalizedRoot;
  }
  const resolved = path.resolve(normalizedRoot, trimmed);
  if (resolved !== normalizedRoot && !resolved.startsWith(normalizedRoot + path.sep)) {
    throw new Error('Path traversal outside workspace is not allowed.');
  }
  // If path exists, also verify realpath stays inside workspace (blocks symlink escape)
  if (fs.existsSync(resolved)) {
    const realRoot = fs.realpathSync(normalizedRoot);
    const realTarget = fs.realpathSync(resolved);
    if (realTarget !== realRoot && !realTarget.startsWith(realRoot + path.sep)) {
      throw new Error('Symlink target outside workspace is not allowed.');
    }
  }
  return resolved;
}

/**
 * Validates a local inference endpoint URL strictly against an explicit
 * allowlist of loopback local AI runtime origins (Ollama, llama.cpp, LM Studio, vLLM).
 * Prevents SSRF to cloud metadata endpoints or internal network hosts.
 */
export function validateRuntimeEndpoint(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid runtime endpoint URL.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https runtime endpoints are supported.');
  }
  const origin = `${parsed.protocol}//${parsed.host}`.toLowerCase();
  if (!ALLOWED_RUNTIME_ORIGINS.has(origin)) {
    throw new Error(
      `Runtime origin "${origin}" is not in the local inference allowlist. Allowed local runtimes: localhost/127.0.0.1 on ports 11434 (Ollama), 8080 (llama.cpp), 1234 (LM Studio), 8000 (vLLM).`
    );
  }
  return origin;
}

/**
 * Restricts remote URL tests from the REST client to safe https public hosts or explicit local inference ports.
 */
export function validateSafeRestUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Please enter a valid URL.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https URLs are allowed.');
  }
  const host = parsed.hostname.toLowerCase();
  // Block link-local metadata & private RFC1918 networks
  if (
    host === '169.254.169.254' ||
    host === 'metadata.google.internal' ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    throw new Error('Requests to private or metadata addresses are blocked.');
  }
  if ((host === '127.0.0.1' || host === 'localhost') && !ALLOWED_RUNTIME_ORIGINS.has(`${parsed.protocol}//${parsed.host}`.toLowerCase())) {
    throw new Error('Only local inference ports (11434, 8080, 1234, 8000) are reachable on localhost.');
  }
  return parsed;
}
