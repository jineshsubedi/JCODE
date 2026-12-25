import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { WORKSPACES_ROOT, resolveWorkspaceRoot } from './security.ts';

const execFileAsync = promisify(execFile);

const SEED_FILES: Record<string, string> = {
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
  'README.md': `# Acme Auth Service

A local-first TypeScript starter workspace inside **OpenCode Studio**.

## Project structure

- \`src/index.ts\` — Entry point and HTTP handler registry
- \`src/auth/password.ts\` — Scrypt password hashing and verification
- \`src/auth/session.ts\` — Signed session token creation and expiry checks
- \`src/config.ts\` — Environment configuration reader
- \`tests/auth.test.ts\` — Unit tests runnable via \`node --test\`

## Next steps

1. Open \`src/auth/session.ts\` and try inline autocomplete or select code to ask AI.
2. Open **Model Manager** to check your local hardware and pick a free coding model.
3. Try **Agent Mode** to draft a plan for adding password reset tokens.
`,
  'src/config.ts': `export interface AppConfig {
  port: number;
  sessionTtlSeconds: number;
  issuer: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const port = Number(env.PORT ?? 4000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(\`Invalid PORT value: \${env.PORT}\`);
  }

  return {
    port,
    sessionTtlSeconds: Number(env.SESSION_TTL_SECONDS ?? 60 * 60 * 24),
    issuer: env.APP_ISSUER ?? 'acme-auth-service',
  };
}
`,
  'src/auth/password.ts': `import crypto from 'node:crypto';

const KEY_LENGTH = 64;
const SCRYPT_COST = 16384;

export function hashPassword(password: string): string {
  if (password.length < 8) {
    throw new Error('Password must be at least 8 characters long.');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, KEY_LENGTH, { N: SCRYPT_COST });
  return \`\${salt}:\${derived.toString('hex')}\`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) {
    return false;
  }
  const expected = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, expected.length, { N: SCRYPT_COST });
  return expected.length === derived.length && crypto.timingSafeEqual(expected, derived);
}
`,
  'src/auth/session.ts': `import crypto from 'node:crypto';

export interface SessionPayload {
  userId: string;
  role: 'member' | 'admin';
  issuedAt: number;
  expiresAt: number;
}

export function createSessionToken(
  userId: string,
  role: SessionPayload['role'],
  ttlSeconds: number,
  secret: string
): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    userId,
    role,
    issuedAt: now,
    expiresAt: now + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64url');
  return \`\${encoded}.\${signature}\`;
}

export function verifySessionToken(token: string, secret: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    const now = Math.floor(Date.now() / 1000);
    if (payload.expiresAt <= now) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}
`,
  'src/index.ts': `import { loadConfig } from './config.ts';
import { hashPassword, verifyPassword } from './auth/password.ts';
import { createSessionToken, verifySessionToken } from './auth/session.ts';

export interface RouteResult {
  status: number;
  body: Record<string, unknown>;
}

const users = new Map<string, { id: string; email: string; hash: string; role: 'member' | 'admin' }>();

export function registerUser(email: string, password: string): RouteResult {
  const normalized = email.trim().toLowerCase();
  if (!normalized.includes('@')) {
    return { status: 400, body: { error: 'Valid email is required.' } };
  }
  if (users.has(normalized)) {
    return { status: 409, body: { error: 'Account already exists.' } };
  }
  const id = \`usr_\${users.size + 1}\`;
  users.set(normalized, { id, email: normalized, hash: hashPassword(password), role: 'member' });
  return { status: 201, body: { id, email: normalized } };
}

export function loginUser(email: string, password: string, secret: string): RouteResult {
  const config = loadConfig();
  const user = users.get(email.trim().toLowerCase());
  if (!user || !verifyPassword(password, user.hash)) {
    return { status: 401, body: { error: 'Invalid credentials.' } };
  }
  const token = createSessionToken(user.id, user.role, config.sessionTtlSeconds, secret);
  return { status: 200, body: { token, user: { id: user.id, email: user.email, role: user.role } } };
}

export function inspectToken(token: string, secret: string): RouteResult {
  const payload = verifySessionToken(token, secret);
  if (!payload) {
    return { status: 401, body: { error: 'Session expired or invalid.' } };
  }
  return { status: 200, body: { session: payload } };
}
`,
  'tests/auth.test.ts': `import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword } from '../src/auth/password.ts';
import { createSessionToken, verifySessionToken } from '../src/auth/session.ts';

test('password hashing verifies matching secret and rejects mismatch', () => {
  const hash = hashPassword('correct-horse-battery');
  assert.equal(verifyPassword('correct-horse-battery', hash), true);
  assert.equal(verifyPassword('wrong-password', hash), false);
});

test('session tokens round-trip and reject tampering', () => {
  const secret = 'local-test-secret-value';
  const token = createSessionToken('usr_1', 'member', 300, secret);
  const payload = verifySessionToken(token, secret);
  assert.equal(payload?.userId, 'usr_1');
  assert.equal(verifySessionToken(token + 'x', secret), null);
});
`,
  'docs/architecture.sql': `-- Local schema blueprint for future PostgreSQL integration
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ
);
`,
  '.gitignore': `node_modules\ndist\n.env\n*.log\n`,
};

export async function ensureSeedWorkspace(): Promise<string> {
  fs.mkdirSync(WORKSPACES_ROOT, { recursive: true });
  const defaultRoot = resolveWorkspaceRoot('acme-auth-service');
  if (!fs.existsSync(defaultRoot)) {
    fs.mkdirSync(defaultRoot, { recursive: true });
    for (const [relPath, content] of Object.entries(SEED_FILES)) {
      const fullPath = path.join(defaultRoot, relPath);
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, content, 'utf8');
    }
    // Initialize a real git repository in the seed workspace so Git integration works live
    try {
      await execFileAsync('git', ['init', '-b', 'main'], { cwd: defaultRoot });
      await execFileAsync('git', ['config', 'user.name', 'OpenCode Developer'], { cwd: defaultRoot });
      await execFileAsync('git', ['config', 'user.email', 'dev@local.invalid'], { cwd: defaultRoot });
      await execFileAsync('git', ['add', '.'], { cwd: defaultRoot });
      await execFileAsync('git', ['commit', '-m', 'Initial workspace commit'], { cwd: defaultRoot });
    } catch {
      // Git binary optional in minimal containers
    }
  }
  return 'acme-auth-service';
}

export function createWorkspaceFromTemplate(workspaceId: string, template: 'typescript' | 'python' | 'empty'): string {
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
  return root;
}

export function listWorkspaces(): Array<{ id: string; fileCount: number }> {
  if (!fs.existsSync(WORKSPACES_ROOT)) return [];
  const entries = fs.readdirSync(WORKSPACES_ROOT, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => {
      const full = path.join(WORKSPACES_ROOT, entry.name);
      return { id: entry.name, fileCount: countFiles(full, 0) };
    });
}

function countFiles(dir: string, depth: number): number {
  if (depth > 4) return 0;
  let total = 0;
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    if (item.name === '.git' || item.name === 'node_modules') continue;
    if (item.isDirectory()) total += countFiles(path.join(dir, item.name), depth + 1);
    else total += 1;
  }
  return total;
}
