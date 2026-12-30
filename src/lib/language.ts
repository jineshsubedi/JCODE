export interface ExtensionFileType {
  id: string;
  extensions: string[];
  filenames: string[];
}

let extensionFileTypes: ExtensionFileType[] = [];

/** File types added by installed extensions; consulted only after the built-in ones. */
export function setExtensionFileTypes(types: ExtensionFileType[]): void {
  extensionFileTypes = types;
}

function extensionLanguage(filePath: string): string | null {
  const lower = filePath.toLowerCase();
  const base = filePath.split(/[\\/]/).pop() ?? filePath;
  for (const t of extensionFileTypes) {
    if (t.filenames.includes(base)) return t.id;
    if (t.extensions.some((e) => lower.endsWith(e.toLowerCase()))) return t.id;
  }
  return null;
}

export function getLanguageFromPath(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.tsx') || lower.endsWith('.ts')) return 'typescript';
  if (lower.endsWith('.jsx') || lower.endsWith('.js') || lower.endsWith('.mjs')) return 'javascript';
  if (lower.endsWith('.py')) return 'python';
  if (lower.endsWith('.php')) return 'php';
  if (lower.endsWith('.go')) return 'go';
  if (lower.endsWith('.java')) return 'java';
  if (lower.endsWith('.c') || lower.endsWith('.h')) return 'c';
  if (lower.endsWith('.cpp') || lower.endsWith('.hpp') || lower.endsWith('.cc')) return 'cpp';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.css') || lower.endsWith('.scss')) return 'css';
  if (lower.endsWith('.sql')) return 'sql';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.yaml') || lower.endsWith('.yml')) return 'yaml';
  if (lower.endsWith('.md')) return 'markdown';
  if (lower.endsWith('.sh') || lower.endsWith('.bash')) return 'shell';
  return extensionLanguage(filePath) ?? 'plaintext';
}

export function getFileDisplayLabel(language: string): string {
  const map: Record<string, string> = {
    typescript: 'TypeScript',
    javascript: 'JavaScript',
    python: 'Python',
    php: 'PHP',
    go: 'Go',
    java: 'Java',
    c: 'C',
    cpp: 'C++',
    html: 'HTML',
    css: 'CSS',
    sql: 'SQL',
    json: 'JSON',
    yaml: 'YAML',
    markdown: 'Markdown',
    shell: 'Shell',
    plaintext: 'Plain Text',
  };
  return map[language] ?? language;
}

export function formatBytes(bytes?: number): string {
  if (bytes === undefined || !Number.isFinite(bytes)) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
