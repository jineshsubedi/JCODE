import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  WORKSPACES_ROOT,
  expandUserPath,
  resolveWorkspaceRoot,
  validateExternalFolderPath,
} from './security.ts';
import { readLocalStore, writeLocalStore } from './store.ts';

const execFileAsync = promisify(execFile);

export interface WorkspaceEntry {
  id: string;
  name: string;
  path: string;
  kind: 'local' | 'managed';
  fileCount: number;
}

const SAMPLE_FILES: Record<string, string> = {
  'package.json': JSON.stringify(
    {
      name: 'acme-auth-service',
      version: '0.1.0',
      private: true,
      type: 'module',
      scripts: {
        dev: 'node --watch src/index.ts',
        test: 'node --test tests/*.test.ts',
        build: 'tsc --noEmit',
      },
      dependencies: {
        zod: '^3.23.8',
      },
    },
    null,
    2
  ),
  'tsconfig.json': JSON.stringify(
    {
      compilerOptions: {
        target: 'ES2022',
        module: 'ESNext',
        moduleResolution: 'bundler',
        strict: true,
        noEmit: true,
      },
      include: ['src', 'tests'],
    },
    null,
    2
  ),
  'README.md': `# Acme Auth Service (Optional Sample)

A starter TypeScript workspace inside **OpenCode Studio**. You can open any local folder on your machine instead via **Open Local Folder** in the Explorer.
`,
  'src/index.ts': `export interface SessionPayload {
  userId: string;
  role: 'member' | 'admin';
  issuedAt: number;
  expiresAt: number;
}

export function isExpired(session: SessionPayload, now = Math.floor(Date.now() / 1000)): boolean {
  return session.expiresAt <= now;
}
`,
  'tests/auth.test.ts': `import test from 'node:test';
import assert from 'node:assert/strict';
import { isExpired } from '../src/index.ts';

test('detects expired sessions', () => {
  assert.equal(isExpired({ userId: 'u1', role: 'member', issuedAt: 1, expiresAt: 10 }, 20), true);
  assert.equal(isExpired({ userId: 'u1', role: 'member', issuedAt: 1, expiresAt: 100 }, 20), false);
});
`,
  '.gitignore': `node_modules\ndist\n.env\n*.log\n`,
};

/**
 * Only creates the optional sample project when explicitly requested by the user.
 */
export async function createSampleWorkspace(): Promise<string> {
  fs.mkdirSync(WORKSPACES_ROOT, { recursive: true });
  const id = 'acme-auth-service';
  const root = resolveWorkspaceRoot(id);
  if (!fs.existsSync(root)) {
    fs.mkdirSync(root, { recursive: true });
    for (const [relPath, content] of Object.entries(SAMPLE_FILES)) {
      const fullPath = path.join(root, relPath);
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, content, 'utf8');
    }
    try {
      await execFileAsync('git', ['init', '-b', 'main'], { cwd: root });
      await execFileAsync('git', ['config', 'user.name', 'OpenCode Developer'], { cwd: root });
      await execFileAsync('git', ['config', 'user.email', 'dev@local.invalid'], { cwd: root });
      await execFileAsync('git', ['add', '.'], { cwd: root });
      await execFileAsync('git', ['commit', '-m', 'Initial sample commit'], { cwd: root });
    } catch {
      // Git binary optional
    }
  }
  const store = readLocalStore();
  store.lastWorkspaceId = id;
  writeLocalStore(store);
  return id;
}

export function createWorkspaceFromTemplate(
  workspaceId: string,
  template: 'typescript' | 'python' | 'empty'
): string {
  fs.mkdirSync(WORKSPACES_ROOT, { recursive: true });
  const root = resolveWorkspaceRoot(workspaceId);
  if (fs.existsSync(root)) {
    throw new Error(`Workspace "${workspaceId}" already exists.`);
  }
  fs.mkdirSync(root, { recursive: true });
  if (template === 'typescript') {
    fs.writeFileSync(
      path.join(root, 'package.json'),
      JSON.stringify({ name: workspaceId, private: true, type: 'module', scripts: { test: 'node --test' } }, null, 2)
    );
    fs.writeFileSync(
      path.join(root, 'main.ts'),
      `export function greet(name: string): string {\n  return \`Hello, \${name}!\`;\n}\n\nconsole.log(greet('OpenCode Studio'));\n`
    );
  } else if (template === 'python') {
    fs.writeFileSync(
      path.join(root, 'main.py'),
      `def greet(name: str) -> str:\n    return f"Hello, {name}!"\n\n\nif __name__ == "__main__":\n    print(greet("OpenCode Studio"))\n`
    );
    fs.writeFileSync(path.join(root, 'README.md'), `# ${workspaceId}\n\nLocal Python project created in OpenCode Studio.\n`);
  } else {
    fs.writeFileSync(path.join(root, 'README.md'), `# ${workspaceId}\n`);
  }
  const store = readLocalStore();
  store.lastWorkspaceId = workspaceId;
  writeLocalStore(store);
  return root;
}

function makeWorkspaceIdFromPath(folderPath: string, existingIds: Set<string>): string {
  const baseName = path.basename(folderPath) || 'project';
  const slug = baseName
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'local-folder';
  if (!existingIds.has(slug)) return slug;
  let counter = 2;
  while (existingIds.has(`${slug}-${counter}`)) {
    counter += 1;
  }
  return `${slug}-${counter}`;
}

export function registerLocalWorkspace(rawFolderPath: string): WorkspaceEntry {
  const validPath = validateExternalFolderPath(rawFolderPath);
  const store = readLocalStore();

  const existingByPath = store.registeredWorkspaces.find((w) => w.path === validPath);
  if (existingByPath) {
    store.lastWorkspaceId = existingByPath.id;
    writeLocalStore(store);
    return {
      id: existingByPath.id,
      name: existingByPath.name,
      path: existingByPath.path,
      kind: 'local',
      fileCount: countFiles(existingByPath.path, 0),
    };
  }

  const existingIds = new Set<string>([
    ...store.registeredWorkspaces.map((w) => w.id),
    ...listManagedWorkspaceIds(),
  ]);
  const id = makeWorkspaceIdFromPath(validPath, existingIds);
  const name = path.basename(validPath) || id;

  store.registeredWorkspaces.push({
    id,
    name,
    path: validPath,
    addedAt: new Date().toISOString(),
  });
  store.lastWorkspaceId = id;
  writeLocalStore(store);

  return {
    id,
    name,
    path: validPath,
    kind: 'local',
    fileCount: countFiles(validPath, 0),
  };
}

export function unregisterLocalWorkspace(workspaceId: string): void {
  const store = readLocalStore();
  store.registeredWorkspaces = store.registeredWorkspaces.filter((w) => w.id !== workspaceId);
  if (store.lastWorkspaceId === workspaceId) {
    store.lastWorkspaceId = null;
  }
  writeLocalStore(store);
}

export function setLastWorkspace(workspaceId: string | null): void {
  const store = readLocalStore();
  store.lastWorkspaceId = workspaceId;
  writeLocalStore(store);
}

function listManagedWorkspaceIds(): string[] {
  if (!fs.existsSync(WORKSPACES_ROOT)) return [];
  return fs
    .readdirSync(WORKSPACES_ROOT, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => entry.name);
}

export function listWorkspaces(): WorkspaceEntry[] {
  const store = readLocalStore();
  const entries: WorkspaceEntry[] = [];

  for (const reg of store.registeredWorkspaces) {
    if (!fs.existsSync(reg.path)) continue;
    try {
      const stat = fs.statSync(reg.path);
      if (!stat.isDirectory()) continue;
      entries.push({
        id: reg.id,
        name: reg.name,
        path: reg.path,
        kind: 'local',
        fileCount: countFiles(reg.path, 0),
      });
    } catch {
      // Skip unreadable folders
    }
  }

  if (fs.existsSync(WORKSPACES_ROOT)) {
    for (const item of fs.readdirSync(WORKSPACES_ROOT, { withFileTypes: true })) {
      if (!item.isDirectory() || item.name.startsWith('.')) continue;
      const full = path.join(WORKSPACES_ROOT, item.name);
      entries.push({
        id: item.name,
        name: item.name,
        path: full,
        kind: 'managed',
        fileCount: countFiles(full, 0),
      });
    }
  }

  return entries;
}

export function getDefaultWorkspaceId(): string | null {
  const store = readLocalStore();
  const all = listWorkspaces();
  if (store.lastWorkspaceId && all.some((w) => w.id === store.lastWorkspaceId)) {
    return store.lastWorkspaceId;
  }
  return all[0]?.id ?? null;
}

/**
 * Lists subdirectories safely so web-mode users can browse and pick local folders
 * without needing a native Electron file dialog.
 */
export function browseDirectories(rawPath?: string): {
  currentPath: string;
  parentPath: string | null;
  homePath: string;
  directories: Array<{ name: string; path: string }>;
} {
  const homePath = os.homedir();
  const target = rawPath?.trim() ? path.resolve(expandUserPath(rawPath)) : homePath;
  if (!fs.existsSync(target) || !fs.statSync(target).isDirectory()) {
    throw new Error(`Directory not found: ${target}`);
  }
  const real = fs.realpathSync(target);
  const parent = path.dirname(real);
  const dirents = fs.readdirSync(real, { withFileTypes: true });
  const directories = dirents
    .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 120)
    .map((d) => ({
      name: d.name,
      path: path.join(real, d.name),
    }));

  return {
    currentPath: real,
    parentPath: parent !== real ? parent : null,
    homePath,
    directories,
  };
}

function countFiles(dir: string, depth: number): number {
  if (depth > 3) return 0;
  let total = 0;
  try {
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      if (item.name === '.git' || item.name === 'node_modules' || item.name === 'dist' || item.name === '.next') {
        continue;
      }
      if (item.isDirectory()) total += countFiles(path.join(dir, item.name), depth + 1);
      else total += 1;
      if (total > 5000) return total;
    }
  } catch {
    return total;
  }
  return total;
}
