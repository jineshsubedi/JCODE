# Phase 6: Open VSX Data Extensions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Search Open VSX from inside the app and install the *data* parts of VS Code extensions: color themes, TextMate grammars, snippets and language configuration. Extensions that need code execution are labelled honestly.

**Architecture:** The backend talks to Open VSX (fixed host), downloads a `.vsix` (a zip), verifies its sha256, and extracts **only** the files its `package.json` declares as data contributions into `<dataDir>/extensions/<id>/`. It serves a normalized description of what is installed. The browser registers it with Monaco: themes become Monaco themes, snippets become completion items, language configs become Monaco language configurations, and grammars drive a `vscode-textmate` tokenizer (WASM Oniguruma, bundled locally, so still fully offline at runtime).

**Tech Stack:** `fflate` (zip), `vscode-textmate`, `vscode-oniguruma`, Monaco 0.58, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-29-ai-code-editor-design.md` (Phase 6).

## Global Constraints

- The only network use is the user pressing Search / confirming Install. Host is fixed to `https://open-vsx.org` (overridable only by the launcher's env var `OPENCODE_OPENVSX_URL`, never by the browser). API, metadata and checksum requests never leave that origin, and the download URL the API names must be on it. *Ruling (revised after testing the real registry, which 302-redirects both files to `openvsx.eclipsecontent.org`):* the checksum file and the `.vsix` may be redirected (https only, 4 hops) to the registry's own file storage. Trust therefore rests on TLS to open-vsx.org and its redirects; the sha256 catches truncated or corrupted downloads but is not independent proof of authenticity (Open VSX's signature files are not verified: deferred).
- Install needs `confirmed: true`. Extension ids (`namespace`, `name`, `version`) are validated against `^[A-Za-z0-9][A-Za-z0-9._-]*$` before use in URLs or paths.
- **Never execute anything from an extension.** Only declared data files are extracted; `main`/`browser`, scripts and everything else are ignored. Entries are never materialized by name: only the files `package.json` declares are inflated (streamed, aborted at 5 MB of real output, so lying zip headers do not help) and written to paths we compute. *Ruling:* zip symlink entries therefore cannot do anything and are not specially refused. Caps: 50 MB archive, 5 MB per extracted file, 200 declared files.
- sha256 from Open VSX's metadata must match the downloaded bytes or nothing is installed. Install is atomic (temp dir, then rename).
- Workbench chrome keeps the app's light/dark theme; an extension theme styles the **editor** only.
- Extensions with no data contribution are "Not supported (needs code)"; ones with data plus code install with a visible "code features not available" note.
- A broken extension (bad JSON, missing file) is skipped with a message, never breaks the editor or other extensions.

## Review Focus

- Zip with `../x`, absolute path, symlink, huge entry, zip bomb (small archive, huge declared size) must install nothing.
- Declared contribution path escaping the extension (`../../etc/passwd`) must not be read.
- Hash mismatch / truncated download / redirect to another host must install nothing.
- JSONC theme and snippet files (comments, trailing commas, BOM), themes using `include`, `%key%` titles from `package.nls.json`.
- A hostile grammar must not freeze typing: lines over 2000 chars are left untokenized and tokenization has a 50 ms limit per line. *Known limit:* one runaway regex inside a single Oniguruma match cannot be interrupted.
- Uninstall removes the files and everything the extension registered; a theme that is uninstalled while selected falls back to the app theme.

---

### Task 1: Manifest parsing and safe `.vsix` reading (server)

**Files:** Create `server/vsx/jsonc.ts`, `server/vsx/manifest.ts`, `server/vsx/vsix.ts`; tests alongside. Add dependency `fflate`.

**Interfaces:**
- `parseJsonc(text: string): unknown` (strips BOM, `//` and `/* */` comments outside strings, trailing commas; throws on invalid).
- `describeExtension(pkg: unknown, nls?: Record<string, string>): ExtDescription | null` with `ExtDescription = { id: string /* publisher.name */, name: string, publisher: string, version: string, description: string, hasCode: boolean, themes: {label: string; uiTheme: 'vs'|'vs-dark'|'hc-black'|'hc-light'; path: string}[], grammars: {language?: string; scopeName: string; path: string; embeddedLanguages?: Record<string,string>}[], snippets: {language: string; path: string}[], languages: {id: string; aliases: string[]; extensions: string[]; filenames: string[]; configuration?: string}[], support: 'data' | 'data-and-code' | 'code-only' }`. Paths are normalized relative to `extension/`; any path that is absolute or escapes is dropped. `%key%` strings resolve through `nls`.
- `readVsix(bytes: Buffer): { files: Map<string, Buffer>; pkg: unknown; description: ExtDescription }` reads only `extension/package.json`, `extension/package.nls.json` (optional), and the declared data files (plus theme `include` targets, `extension/LICENSE*`/`README.md` ignored). Throws `Error` with a plain message for every refusal in Global Constraints.

- [ ] Failing tests (vsix built in-test with `fflate.zipSync`): JSONC cases; description for a theme pack, a language pack with grammar+snippets+config, a code-only extension; `%title%` via nls; `../` and absolute declared paths dropped; archive with `../evil` entry, symlink-mode entry, oversize entry (declared `originalSize` over cap), >200 files each refuse; missing declared file skipped with warning list.
- [ ] Implement; run; commit.

### Task 2: Open VSX client, installed-store and routes (server)

**Files:** Create `server/vsx/openvsx.ts`, `server/vsx/store.ts`, `server/vsx/routes.ts`; Modify `server.ts` (mount before the SPA catch-all, next to LSP routes); tests alongside.

**Interfaces:**
- `createOpenVsxClient({ baseUrl, fetchJson, fetchBytes })`: `search(q: string, size?: number): Promise<SearchHit[]>` with `SearchHit = { id: 'ns.name', namespace, name, displayName, version, description, downloads: number, license?: string, iconUrl?: string }`; `resolve(namespace, name, version?)`: `{ version, downloadUrl, sha256Url, size? }`. Refuses URLs whose origin differs from `baseUrl`.
- `createExtensionStore(dir)`: `install(bytes, expectedSha256): Promise<ExtDescription>`, `list(): InstalledExt[]` (description plus `installedAt`), `contents(id): ExtContents` (`{ themes: {label, uiTheme, json}[], grammars: {language?, scopeName, embeddedLanguages?, json | plist text, format}[], snippets: {language, json}[], languages: {..., configuration?: json}[] }`, themes already with `include` merged), `remove(id)`.
- Routes (all under the existing token/host guard): `GET /api/extensions/search?q=`, `GET /api/extensions/installed`, `GET /api/extensions/installed/:id/contents`, `POST /api/extensions/install {namespace,name,version?,confirmed:true}` (400/404/409 concurrent/422 for "not supported (needs code)" or hash/zip refusal with message), `DELETE /api/extensions/installed/:id`.

- [ ] Failing tests with fake fetchers and a real temp dir: search maps fields; install happy path writes only declared files; wrong sha256 leaves no directory; redirect-to-other-origin URL refused; code-only extension → 422; reinstall replaces atomically; ids with `../` refused at route level; `confirmed` missing → 400; remove deletes; contents merges theme `include`.
- [ ] Implement; whole suite; commit.

### Task 3: Client converters (pure)

**Files:** Create `src/lib/vsx/themeConvert.ts`, `snippets.ts`, `langConfig.ts`; tests alongside.

**Interfaces:**
- `toMonacoTheme(json: {type?, colors?, tokenColors?: {scope?: string|string[]; settings: {foreground?, background?, fontStyle?}}[]}, uiTheme): monaco.editor.IStandaloneThemeData` (`base` from uiTheme, `inherit: true`, `rules` one per scope, `#RRGGBBAA` kept, editor `colors` passed through).
- `toCompletionItems(snippetJson: unknown): {label, prefix: string[], body: string, description?}[]` (body arrays joined by `\n`).
- `toLanguageConfiguration(json: unknown): monaco.languages.LanguageConfiguration` (comments, brackets, autoClosingPairs string or `{open, close, notIn}`, surroundingPairs, folding markers, wordPattern, indentationRules; regex strings compiled, invalid ones dropped).

- [ ] Failing tests per function with realistic JSON from well-known themes/snippet files; invalid regex dropped, not thrown.
- [ ] Implement; run; commit.

### Task 4: TextMate tokenizer for Monaco

**Files:** Create `src/lib/vsx/textmate.ts`, test `src/lib/vsx/textmate.test.ts`. Add dependencies `vscode-textmate`, `vscode-oniguruma`.

**Interfaces:**
- `createTextMateRegistry(opts: { wasm: ArrayBuffer | Response; grammars: Record<string, string /* scopeName → raw grammar text (json or plist) */> })`.
- `createTokensProvider(registry, scopeName, embedded?): Promise<monaco.languages.TokensProvider>` returning, per token, the most specific scope as Monaco token type; lines longer than 2000 characters yield one empty token; a `timeLimit` of 50 ms per line (`stopped` → one empty token for the line).

- [ ] Failing test (Node, wasm read from `node_modules/vscode-oniguruma/release/onig.wasm`): a mini grammar tokenizes `let x = "a"` into keyword/string scopes across two lines with state carried (multi-line string); a >2000-char line returns without scanning.
- [ ] Implement; run; commit.

### Task 5: Browser runtime, store and UI

**Files:** Create `src/lib/vsx/runtime.ts`, `src/stores/useVsxStore.ts`; Modify `src/services/api.ts`, `src/components/sidebars/ExtensionsSidebar.tsx` (new "Open VSX" section: search, results, install with named-host confirmation, installed list with contributions summary and Uninstall), editor theme picker (Settings or command palette entry "Color Theme: …"), `src/lib/monacoSetup.ts` (wasm via `?url`), `src/components/LspBootstrap.tsx` (or a sibling `VsxBootstrap`) to load installed extensions at start.

**Interfaces:**
- `applyInstalled(list)`: registers languages Monaco does not already know (id, aliases, extensions, filenames), language configurations, TextMate token providers (only for languages Monaco does not already tokenize itself), snippet completion providers per language, and defines themes `vsx:<extId>:<label>`; `useVsxStore`: `{ results, installed, selectedTheme: string | null, search(q), install(ns, name), uninstall(id), selectTheme(name | null), error }`; selected theme persists in `localStorage`; falls back to the app theme if the theme no longer exists.

- [ ] Wire it; `npm run lint`; a small test for the pure registration planning (`planRegistrations(installed, knownLanguageIds)`), written first.
- [ ] Commit.

### Task 6: End-to-end, packaging, docs

- [ ] `scripts/dev-fake-openvsx.mjs`: tiny Open VSX-compatible server serving three real `.vsix` fixtures built with `fflate` (theme, language pack with grammar+snippets+config, code-only).
- [ ] Browser e2e against the fake (production build): search → install theme → editor colors change; install language pack → `.foo` file highlighted, snippet completion appears, bracket pairs work; code-only shows "Not supported"; uninstall reverts; page makes no external request.
- [ ] Real Open VSX check once the host is allowed: install one real theme and one real grammar extension.
- [ ] Packaged Linux app: install from the fake, confirm wasm loads from the bundle. README; full `npm test`, lint, build, `smoke:server`; commit; push to `claude/pensive-johnson-7rjalm`.
