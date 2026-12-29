import path from 'node:path';

export interface PackageSpec {
  name: string;
  version: string;
  /** sha512 SSRI string from the registry, pinned here so only reviewed bytes are ever installed. */
  integrity: string;
}

export interface LspServerDef {
  id: string;
  name: string;
  /** Monaco language ids this server handles. */
  languages: string[];
  /** Packages the app can install itself (npm tarballs, no install scripts, no npm needed). */
  packages?: PackageSpec[];
  /** For app-managed installs: entry script inside `packages[0]`, run through Node. */
  entry?: string;
  /** Executable looked up on PATH when there is no app-managed install. */
  binary: string;
  args: string[];
  hint: string;
}

export const LSP_SERVERS: LspServerDef[] = [
  {
    id: 'typescript',
    name: 'TypeScript / JavaScript',
    languages: ['typescript', 'javascript'],
    packages: [
      {
        name: 'typescript-language-server',
        version: '6.1.0',
        integrity: 'sha512-/O/dr2CbvDS1W9jKJcBQxk4WagUQ97oBb8k/eq9cOslsbtAuC2BDPpkcULxE2SEZiPIJvVNLeNjLZe9hQl1zCQ==',
      },
      {
        name: 'typescript',
        version: '5.9.3',
        integrity: 'sha512-jl1vZzPDinLr9eUt3J/t7V6FgNEw9QjvBPdysz9KfQDD41fQrC2Y4vKQdiaUpFT4bXlb1RHhLpp8wtm6M5TgSw==',
      },
    ],
    entry: 'lib/cli.mjs',
    binary: 'typescript-language-server',
    args: ['--stdio'],
    hint: 'npm install -g typescript-language-server typescript',
  },
  {
    id: 'python',
    name: 'Python (Pyright)',
    languages: ['python'],
    packages: [
      {
        name: 'pyright',
        version: '1.1.414',
        integrity: 'sha512-FPZZb51jepDX4eP7TEYDeNFtmE3WgwkkEcJpvH3/QmUSsj0EAy3LXu+xB4T/FWDejtsXlCfFr/rbWFjwuwuXww==',
      },
    ],
    entry: 'langserver.index.js',
    binary: 'pyright-langserver',
    args: ['--stdio'],
    hint: 'npm install -g pyright',
  },
  { id: 'go', name: 'Go (gopls)', languages: ['go'], binary: 'gopls', args: [], hint: 'go install golang.org/x/tools/gopls@latest' },
  { id: 'rust', name: 'Rust (rust-analyzer)', languages: ['rust'], binary: 'rust-analyzer', args: [], hint: 'rustup component add rust-analyzer' },
  { id: 'cpp', name: 'C / C++ (clangd)', languages: ['c', 'cpp'], binary: 'clangd', args: [], hint: 'sudo apt install clangd' },
];

export function findServerForLanguage(languageId: string): LspServerDef | undefined {
  return LSP_SERVERS.find((s) => s.languages.includes(languageId));
}

export interface ResolveContext {
  dataDir: string;
  env: NodeJS.ProcessEnv;
  platform: NodeJS.Platform;
  exists: (p: string) => boolean;
}

export interface ResolvedServer {
  source: 'app' | 'path';
  /** A script path when `viaNode`, otherwise the executable to launch. */
  command: string;
  args: string[];
  viaNode: boolean;
  /** Merged over the browser's `initializationOptions` by the bridge; the server side always wins. */
  initializationOptions?: Record<string, unknown>;
}

/**
 * Finds a launchable server. Looks ONLY in the app-managed folder and on PATH: a project
 * you just opened must never be able to supply the program that gets executed.
 */
export function resolveServer(def: LspServerDef, ctx: ResolveContext): ResolvedServer | null {
  const p = ctx.platform === 'win32' ? path.win32 : path.posix;

  if (def.packages && def.entry) {
    const root = p.join(ctx.dataDir, 'lsp', def.id, 'node_modules');
    const script = p.join(root, def.packages[0].name, def.entry);
    if (ctx.exists(script)) {
      let initializationOptions: Record<string, unknown> | undefined;
      const tsserver = p.join(root, 'typescript', 'lib', 'tsserver.js');
      if (def.id === 'typescript' && ctx.exists(tsserver)) {
        // Use our own TypeScript (a project's node_modules copy is project-controlled code) and never let
        // tsserver run `npm` in the background to fetch typings.
        initializationOptions = { tsserver: { path: tsserver }, disableAutomaticTypingAcquisition: true };
      }
      return { source: 'app', command: script, args: [...def.args], viaNode: true, initializationOptions };
    }
  }

  const sep = ctx.platform === 'win32' ? ';' : ':';
  const names = ctx.platform === 'win32' ? [`${def.binary}.exe`] : [def.binary];
  for (const dir of (ctx.env.PATH ?? ctx.env.Path ?? '').split(sep).filter(Boolean)) {
    for (const name of names) {
      const candidate = p.join(dir, name);
      if (ctx.exists(candidate)) return { source: 'path', command: candidate, args: [...def.args], viaNode: false };
    }
  }
  return null;
}
