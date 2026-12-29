export interface UserProfile {
  designation: string;
  interests: string[];
  languages: string[];
}

export const DESIGNATION_OPTIONS = [
  'Student',
  'Hobbyist',
  'Frontend developer',
  'Backend developer',
  'Full-stack developer',
  'Data / ML engineer',
  'DevOps / SRE',
  'Systems / embedded',
  'Mobile developer',
  'Other',
] as const;

export const INTEREST_OPTIONS = [
  'Web apps',
  'APIs and backends',
  'Data and ML',
  'Systems and embedded',
  'DevOps and cloud',
  'Mobile apps',
  'Databases',
  'Security',
  'Local AI',
  'Scripting and automation',
] as const;

export const LANGUAGE_OPTIONS = [
  'TypeScript / JavaScript',
  'Python',
  'Go',
  'Rust',
  'C / C++',
  'Java',
  'Kotlin',
  'C#',
  'PHP',
  'Ruby',
  'Swift',
  'Dart',
  'SQL',
  'Shell',
  'Zig',
] as const;

const BY_LANGUAGE: Record<string, string[]> = {
  'TypeScript / JavaScript': ['local-lsp', 'prettier-fmt', 'eslint-lint', 'vitest-runner'],
  Python: ['python-pyright', 'ruff-python', 'pytest-runner', 'uv-python'],
  Go: ['gopls-lsp'],
  Rust: ['rust-analyzer'],
  'C / C++': ['clangd-cpp', 'cmake-tools'],
  Java: ['java-jdtls', 'gradle-maven'],
  Kotlin: ['kotlin-lsp'],
  'C#': ['csharp-dotnet'],
  PHP: ['php-intelephense'],
  Ruby: ['ruby-lsp'],
  Swift: ['swift-lsp'],
  Dart: ['flutter-dart'],
  SQL: ['sqltools-core', 'sqlite-viewer'],
  Shell: ['shellcheck-bash'],
  Zig: ['zig-lsp'],
};

const BY_INTEREST: Record<string, string[]> = {
  'Web apps': ['tailwind-intellisense', 'react-devtools'],
  'APIs and backends': ['rest-tester', 'openapi-swagger'],
  'Data and ML': ['jupyter-notebooks', 'python-pyright'],
  'Systems and embedded': ['clangd-cpp', 'rust-analyzer'],
  'DevOps and cloud': ['docker-helper', 'github-actions', 'terraform-hcl', 'k8s-helm'],
  'Mobile apps': ['flutter-dart', 'kotlin-lsp'],
  Databases: ['db-explorer', 'sqlite-viewer'],
  Security: ['gitleaks-secrets', 'semgrep-security'],
  'Local AI': ['runtime-mgr', 'continue-fim', 'local-embeddings'],
  'Scripting and automation': ['shellcheck-bash', 'python-pyright'],
};

const BY_DESIGNATION: Record<string, string[]> = {
  Student: ['markdown-all-in-one'],
  'Data / ML engineer': ['jupyter-notebooks'],
  'DevOps / SRE': ['docker-helper', 'github-actions'],
  'Frontend developer': ['tailwind-intellisense'],
  'Backend developer': ['rest-tester'],
};

const ALWAYS = ['error-lens', 'gitlens-local'];

export function referencedExtensionIds(): string[] {
  const all = [BY_LANGUAGE, BY_INTEREST, BY_DESIGNATION].flatMap((m) => Object.values(m).flat());
  return [...new Set([...all, ...ALWAYS])];
}

export function recommendExtensions(profile: UserProfile, max = 14): Array<{ id: string; reason: string }> {
  const out: Array<{ id: string; reason: string }> = [];
  const seen = new Set<string>();
  const add = (ids: string[] | undefined, reason: string) => {
    for (const id of ids ?? []) {
      if (!seen.has(id)) {
        seen.add(id);
        out.push({ id, reason });
      }
    }
  };
  for (const l of profile.languages) add(BY_LANGUAGE[l], `You code in ${l}`);
  for (const i of profile.interests) add(BY_INTEREST[i], `You are interested in ${i.toLowerCase()}`);
  add(BY_DESIGNATION[profile.designation], `Handy as a ${profile.designation.toLowerCase()}`);
  add(ALWAYS, 'Useful for everyone');
  return out.slice(0, max);
}
