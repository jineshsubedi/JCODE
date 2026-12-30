import { useEffect, useRef, useState } from 'react';
import Editor, { DiffEditor, type OnMount } from '@monaco-editor/react';
import '../lib/monacoSetup';
import {
  X,
  Columns2,
  Eye,
  Save,
  Sparkles,
  FileCode2,
  Cpu,
  Globe,
  Database,
  FolderInput,
  Search,
  Wand2,
  MonitorCog,
  Braces,
} from 'lucide-react';
import { useIdeStore } from '../stores/useIdeStore';
import { SystemHomeView } from './SystemHomeView';
import { LanguageServersView } from './LanguageServersView';
import { useEditorTheme } from '../stores/useVsxStore';
import { ModelMarketplace } from './ModelMarketplace';
import { RuntimeManagerView } from './RuntimeManagerView';
import { ApiClientView } from './ApiClientView';
import { DatabaseExplorerView } from './DatabaseExplorerView';

function renderSimpleMarkdown(md: string): string[] {
  return md.split('\n');
}

export function EditorPane() {
  const tabs = useIdeStore((s) => s.tabs);
  const activeTabId = useIdeStore((s) => s.activeTabId);
  const secondaryTabId = useIdeStore((s) => s.secondaryTabId);
  const splitEditorOpen = useIdeStore((s) => s.splitEditorOpen);
  const markdownPreviewOpen = useIdeStore((s) => s.markdownPreviewOpen);
  const settings = useIdeStore((s) => s.settings);
  const editorTheme = useEditorTheme(settings.theme === 'dark' ? 'dark' : 'light');
  const vsxTheme = editorTheme.startsWith('vsx:') ? editorTheme : null;
  const editorThemeRef = useRef(editorTheme);
  editorThemeRef.current = editorTheme;
  const activeWorkspace = useIdeStore((s) => s.activeWorkspace);
  const goToLineTarget = useIdeStore((s) => s.goToLineTarget);
  const editorActionRequest = useIdeStore((s) => s.editorActionRequest);
  const setActiveTab = useIdeStore((s) => s.setActiveTab);
  const closeTab = useIdeStore((s) => s.closeTab);
  const closeOtherTabs = useIdeStore((s) => s.closeOtherTabs);
  const closeAllTabs = useIdeStore((s) => s.closeAllTabs);
  const updateTabContent = useIdeStore((s) => s.updateTabContent);
  const saveActiveFile = useIdeStore((s) => s.saveActiveFile);
  const toggleSplitEditor = useIdeStore((s) => s.toggleSplitEditor);
  const toggleMarkdownPreview = useIdeStore((s) => s.toggleMarkdownPreview);
  const setCursorPosition = useIdeStore((s) => s.setCursorPosition);
  const setSelectedCode = useIdeStore((s) => s.setSelectedCode);
  const setPendingDiff = useIdeStore((s) => s.setPendingDiff);
  const openSpecialTab = useIdeStore((s) => s.openSpecialTab);
  const sendChatMessage = useIdeStore((s) => s.sendChatMessage);
  const pickAndOpenLocalFolder = useIdeStore((s) => s.pickAndOpenLocalFolder);
  const createSampleProject = useIdeStore((s) => s.createSampleProject);
  const notify = useIdeStore((s) => s.notify);
  const runtimeOnline = useIdeStore((s) => Boolean(s.runtimeStatus?.online));

  const providerRegistered = useRef(false);
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null);
  const [tabMenu, setTabMenu] = useState<{ x: number; y: number; tabId: string; path?: string } | null>(null);

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? null;
  const secondaryTab = tabs.find((t) => t.id === secondaryTabId) ?? null;

  useEffect(() => {
    if (!tabMenu) return;
    const close = () => setTabMenu(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [tabMenu]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void saveActiveFile();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [saveActiveFile]);

  // Honor Go to Line jumps from Quick Open (:42) or Problems panel
  useEffect(() => {
    if (!goToLineTarget || goToLineTarget.tabId !== activeTabId) return;
    const editor = editorRef.current;
    if (!editor) return;
    const timer = setTimeout(() => {
      editor.revealLineInCenter(goToLineTarget.line);
      editor.setPosition({ lineNumber: goToLineTarget.line, column: 1 });
      editor.focus();
    }, 60);
    return () => clearTimeout(timer);
  }, [goToLineTarget, activeTabId]);

  // Honor toolbar / command-palette Find or Format Document actions
  useEffect(() => {
    if (!editorActionRequest) return;
    const editor = editorRef.current;
    if (!editor) return;
    if (editorActionRequest.action === 'find') {
      editor.trigger('keyboard', 'actions.find', null);
    } else if (editorActionRequest.action === 'format') {
      editor.trigger('editor', 'editor.action.formatDocument', null);
    }
  }, [editorActionRequest]);

  const handleBeforeMount = (monaco: Parameters<OnMount>[1]) => {
    monaco.editor.defineTheme('opencode-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: 'comment', foreground: '647084', fontStyle: 'italic' },
        { token: 'keyword', foreground: '8ba9e8' },
        { token: 'string', foreground: '7ec699' },
        { token: 'type', foreground: 'e0a44a' },
      ],
      colors: {
        'editor.background': '#111318',
        'editorGutter.background': '#111318',
        'minimap.background': '#111318',
        'editorLineNumber.foreground': '#4f5a6e',
        'editorLineNumber.activeForeground': '#98a2b3',
        'editor.lineHighlightBackground': '#171b23',
        'editorIndentGuide.background': '#232833',
        'editor.selectionBackground': '#5b8def33',
        'editorCursor.foreground': '#5b8def',
      },
    });
    const tsLang = monaco.languages.typescript as unknown as {
      typescriptDefaults?: {
        setDiagnosticsOptions: (opts: { noSemanticValidation: boolean; noSyntaxValidation: boolean }) => void;
        setCompilerOptions: (opts: { target: number; allowNonTsExtensions: boolean; noEmit: boolean }) => void;
      };
      ScriptTarget?: { ES2022: number };
    };
    tsLang?.typescriptDefaults?.setDiagnosticsOptions({
      noSemanticValidation: true,
      noSyntaxValidation: false,
    });
    if (tsLang?.ScriptTarget?.ES2022 !== undefined) {
      tsLang.typescriptDefaults?.setCompilerOptions({
        target: tsLang.ScriptTarget.ES2022,
        allowNonTsExtensions: true,
        noEmit: true,
      });
    }
  };

  const handleEditorMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monaco.editor.setTheme(editorThemeRef.current);

    editor.onDidChangeCursorPosition((e) => {
      setCursorPosition({ line: e.position.lineNumber, column: e.position.column });
    });

    editor.onDidChangeCursorSelection(() => {
      const model = editor.getModel();
      const selection = editor.getSelection();
      if (model && selection && !selection.isEmpty()) {
        setSelectedCode(model.getValueInRange(selection));
      } else {
        setSelectedCode('');
      }
    });

    editor.addAction({
      id: 'opencode-ask-ai-selection',
      label: 'OpenCode: Ask AI About Selection',
      contextMenuGroupId: 'navigation',
      contextMenuOrder: 1,
      run: () => {
        const model = editor.getModel();
        const selection = editor.getSelection();
        const code = model && selection ? model.getValueInRange(selection) : '';
        if (code.trim()) {
          void sendChatMessage(
            'Explain this selected code and highlight any potential bugs or edge cases.',
            activeTab?.path ? [activeTab.path] : [],
            code
          );
        }
      },
    });

    editor.addAction({
      id: 'opencode-preview-refactor-diff',
      label: 'OpenCode: Preview Refactor Diff (Add JSDoc)',
      contextMenuGroupId: 'navigation',
      contextMenuOrder: 2,
      run: () => {
        const model = editor.getModel();
        if (!model || !activeTab?.path) return;
        const original = model.getValue();
        const modified = original.startsWith('/**')
          ? original
          : `/**\n * Module: ${activeTab.path}\n * Review before applying changes in OpenCode Studio.\n */\n${original}`;
        setPendingDiff({
          path: activeTab.path,
          title: `Review proposed header documentation for ${activeTab.path}`,
          original,
          modified,
          source: 'assistant',
        });
      },
    });

    if (!providerRegistered.current) {
      providerRegistered.current = true;
      monaco.languages.registerInlineCompletionsProvider('typescript', {
        provideInlineCompletions: async (
          model: { getLineContent: (lineNumber: number) => string },
          position: { lineNumber: number; column: number }
        ) => {
          const state = useIdeStore.getState();
          if (!state.settings.autocompleteEnabled || !state.runtimeStatus?.online) {
            return { items: [] };
          }
          const linePrefix = model.getLineContent(position.lineNumber).slice(0, position.column - 1);
          if (linePrefix.trim().length < 4) return { items: [] };
          return { items: [] };
        },
        disposeInlineCompletions: () => {},
      });
    }
  };

  const tabIcon = (kind: string) => {
    if (kind === 'system') return <MonitorCog className="h-3.5 w-3.5 text-[var(--color-nominal)]" />;
    if (kind === 'languages') return <Braces className="h-3.5 w-3.5 text-[var(--color-accent)]" />;
    if (kind === 'marketplace') return <Cpu className="h-3.5 w-3.5 text-[var(--color-accent)]" />;
    if (kind === 'runtime') return <Cpu className="h-3.5 w-3.5 text-[var(--color-nominal)]" />;
    if (kind === 'rest') return <Globe className="h-3.5 w-3.5 text-[var(--color-accent)]" />;
    if (kind === 'database') return <Database className="h-3.5 w-3.5 text-[var(--color-caution)]" />;
    return <FileCode2 className="h-3.5 w-3.5 text-[var(--color-ink-muted)]" />;
  };

  const breadcrumbs = activeTab?.path
    ? [activeWorkspace || 'workspace', ...activeTab.path.split('/')]
    : activeTab
      ? [activeWorkspace || 'OpenCode Studio', activeTab.title]
      : [activeWorkspace || 'No folder opened'];

  return (
    <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[var(--color-canvas)]">
      {/* Tabs bar */}
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-[var(--color-border-hairline)] bg-[var(--color-chrome)]">
        <div role="tablist" aria-label="Open editor tabs" className="flex h-full min-w-0 flex-1 items-center overflow-x-auto">
          {tabs.map((tab) => {
            const active = tab.id === activeTabId;
            return (
              <div
                key={tab.id}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setTabMenu({ x: e.clientX, y: e.clientY, tabId: tab.id, path: tab.path });
                }}
                className={`group flex h-full shrink-0 items-center gap-2 border-r border-[var(--color-border-hairline)] px-3 text-xs transition-colors ${
                  active
                    ? 'bg-[var(--color-canvas)] text-[var(--color-ink-primary)]'
                    : 'bg-[var(--color-chrome)] text-[var(--color-ink-muted)] hover:bg-[var(--color-surface)] hover:text-[var(--color-ink-secondary)]'
                }`}
              >
                <button
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className="flex items-center gap-1.5 whitespace-nowrap"
                >
                  {tabIcon(tab.kind)}
                  <span>{tab.title}</span>
                  {tab.dirty && (
                    <span title="Unsaved changes" className="text-[var(--color-accent)]">
                      *
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  aria-label={`Close ${tab.title}`}
                  onClick={() => closeTab(tab.id)}
                  className="rounded p-0.5 text-[var(--color-ink-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-1 px-2">
          {activeTab?.kind === 'file' && (
            <>
              <button
                type="button"
                title="Find in file (Ctrl/Cmd+F)"
                aria-label="Find in file"
                onClick={() => editorRef.current?.trigger('keyboard', 'actions.find', null)}
                className="rounded p-1.5 text-[var(--color-ink-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
              >
                <Search className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Format document (Shift+Alt+F)"
                aria-label="Format document"
                onClick={() => editorRef.current?.trigger('editor', 'editor.action.formatDocument', null)}
                className="rounded p-1.5 text-[var(--color-ink-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
              >
                <Wand2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Save file (Ctrl/Cmd+S)"
                aria-label="Save active file"
                onClick={() => void saveActiveFile()}
                className="rounded p-1.5 text-[var(--color-ink-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
              >
                <Save className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          {activeTab?.language === 'markdown' && (
            <button
              type="button"
              title="Toggle Markdown Preview"
              aria-label="Toggle Markdown Preview"
              onClick={toggleMarkdownPreview}
              className={`rounded p-1.5 hover:bg-[var(--color-hover)] ${
                markdownPreviewOpen ? 'text-[var(--color-accent)]' : 'text-[var(--color-ink-muted)]'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            title="Toggle Split Editor"
            aria-label="Toggle Split Editor"
            onClick={toggleSplitEditor}
            className={`rounded p-1.5 hover:bg-[var(--color-hover)] ${
              splitEditorOpen ? 'text-[var(--color-accent)]' : 'text-[var(--color-ink-muted)]'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Breadcrumbs */}
      <div className="flex h-7 shrink-0 items-center justify-between border-b border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-3 text-[11px] text-[var(--color-ink-muted)]">
        <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
          {breadcrumbs.map((seg, i) => (
            <span key={`${seg}-${i}`} className="flex items-center gap-1.5 truncate">
              {i > 0 && <span aria-hidden="true">/</span>}
              <span className={i === breadcrumbs.length - 1 ? 'text-[var(--color-ink-secondary)]' : ''}>
                {seg}
              </span>
            </span>
          ))}
        </div>
        {activeTab?.kind === 'file' && (
          <div className="hidden items-center gap-2 text-[11px] lg:flex">
            <span className="text-[var(--color-ink-muted)]">
              {settings.autocompleteEnabled
                ? runtimeOnline
                  ? 'Ghost text active'
                  : 'Autocomplete waiting for local runtime'
                : 'Autocomplete paused'}
            </span>
          </div>
        )}
      </div>

      {/* Active Content Area */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {!activeTab ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-6 overflow-y-auto p-8 text-center">
            <div className="space-y-2">
              <h1 className="font-[var(--font-display)] text-2xl font-semibold tracking-tight text-[var(--color-ink-primary)]">
                OpenCode Studio
              </h1>
              <p className="max-w-md text-sm text-[var(--color-ink-secondary)]">
                Local-first AI IDE with zero mandatory subscriptions, no cloud uploads, and full ownership of your models and projects.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => void pickAndOpenLocalFolder()}
                className="flex items-center gap-2 rounded-md bg-[var(--color-accent)] px-4 py-2 text-xs font-medium text-white hover:bg-[var(--color-accent-hover)]"
              >
                <FolderInput className="h-3.5 w-3.5" />
                Open Local Folder
              </button>
              <button
                type="button"
                onClick={() => openSpecialTab('marketplace', 'Model Marketplace')}
                className="flex items-center gap-2 rounded-md border border-[var(--color-border-hairline)] bg-[var(--color-surface)] px-4 py-2 text-xs font-medium text-[var(--color-ink-primary)] hover:bg-[var(--color-hover)]"
              >
                <Cpu className="h-3.5 w-3.5" />
                Browse Free Models
              </button>
              <button
                type="button"
                onClick={() => openSpecialTab('runtime', 'Runtime Manager')}
                className="flex items-center gap-2 rounded-md border border-[var(--color-border-hairline)] bg-[var(--color-surface)] px-4 py-2 text-xs font-medium text-[var(--color-ink-primary)] hover:bg-[var(--color-hover)]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Configure Local Runtime
              </button>
            </div>

            {!activeWorkspace && (
              <button
                type="button"
                onClick={() => void createSampleProject()}
                className="text-xs text-[var(--color-ink-muted)] underline-offset-4 hover:text-[var(--color-ink-secondary)] hover:underline"
              >
                Or load optional sample project (acme-auth-service)
              </button>
            )}

            <div className="grid grid-cols-2 gap-x-8 gap-y-2 border-t border-[var(--color-border-hairline)] pt-5 text-left text-[11px] text-[var(--color-ink-muted)] sm:grid-cols-3">
              <div><span className="font-mono text-[var(--color-ink-secondary)]">Ctrl+P</span> Quick Open File</div>
              <div><span className="font-mono text-[var(--color-ink-secondary)]">Ctrl+Shift+P</span> Commands</div>
              <div><span className="font-mono text-[var(--color-ink-secondary)]">Ctrl+G</span> Go to Line</div>
              <div><span className="font-mono text-[var(--color-ink-secondary)]">Ctrl+S</span> Save File</div>
              <div><span className="font-mono text-[var(--color-ink-secondary)]">Ctrl+B</span> Toggle Sidebar</div>
              <div><span className="font-mono text-[var(--color-ink-secondary)]">Alt+Click</span> Multi-Cursor</div>
            </div>
          </div>
        ) : activeTab.kind === 'system' ? (
          <SystemHomeView />
        ) : activeTab.kind === 'languages' ? (
          <LanguageServersView />
        ) : activeTab.kind === 'marketplace' ? (
          <ModelMarketplace />
        ) : activeTab.kind === 'runtime' ? (
          <RuntimeManagerView />
        ) : activeTab.kind === 'rest' ? (
          <ApiClientView />
        ) : activeTab.kind === 'database' ? (
          <DatabaseExplorerView />
        ) : activeTab.kind === 'diff' ? (
          <div className="flex-1">
            <DiffEditor
              height="100%"
              language={activeTab.language ?? 'plaintext'}
              original={activeTab.diffOriginal ?? ''}
              modified={activeTab.diffModified ?? ''}
              theme={vsxTheme ?? (settings.theme === 'dark' ? 'vs-dark' : 'vs')}
              options={{
                readOnly: true,
                fontSize: settings.fontSize,
                fontFamily: 'JetBrains Mono, ui-monospace, monospace',
                renderSideBySide: true,
                minimap: { enabled: false },
              }}
            />
          </div>
        ) : (
          <div className="flex min-w-0 flex-1 overflow-hidden">
            <div className="min-w-0 flex-1">
              <Editor
                height="100%"
                path={activeTab.path}
                language={activeTab.language ?? 'plaintext'}
                value={activeTab.content ?? ''}
                theme={editorTheme}
                beforeMount={handleBeforeMount}
                onMount={handleEditorMount}
                onChange={(val) => updateTabContent(activeTab.id, val ?? '')}
                options={{
                  fontSize: settings.fontSize,
                  tabSize: settings.tabSize,
                  fontFamily: 'JetBrains Mono, ui-monospace, monospace',
                  fontLigatures: true,
                  minimap: { enabled: settings.minimap },
                  wordWrap: settings.wordWrap ? 'on' : 'off',
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                  folding: true,
                  multiCursorModifier: 'alt',
                  bracketPairColorization: { enabled: true },
                  inlineSuggest: { enabled: settings.autocompleteEnabled },
                  padding: { top: 12 },
                }}
              />
            </div>

            {markdownPreviewOpen && activeTab.language === 'markdown' && (
              <div className="w-1/2 overflow-y-auto border-l border-[var(--color-border-hairline)] bg-[var(--color-surface)] p-6">
                <div className="prose prose-invert max-w-none space-y-2 text-sm text-[var(--color-ink-secondary)]">
                  {renderSimpleMarkdown(activeTab.content ?? '').map((line, i) => {
                    if (line.startsWith('# '))
                      return (
                        <h1 key={i} className="font-[var(--font-display)] text-xl font-semibold text-[var(--color-ink-primary)]">
                          {line.slice(2)}
                        </h1>
                      );
                    if (line.startsWith('## '))
                      return (
                        <h2 key={i} className="mt-4 font-[var(--font-display)] text-base font-semibold text-[var(--color-ink-primary)]">
                          {line.slice(3)}
                        </h2>
                      );
                    if (line.startsWith('- '))
                      return (
                        <div key={i} className="flex gap-2 pl-2">
                          <span>•</span>
                          <span>{line.slice(2)}</span>
                        </div>
                      );
                    if (!line.trim()) return <div key={i} className="h-2" />;
                    return <p key={i}>{line}</p>;
                  })}
                </div>
              </div>
            )}

            {splitEditorOpen && secondaryTab && secondaryTab.kind === 'file' && secondaryTab.id !== activeTab.id && (
              <div className="w-1/2 border-l border-[var(--color-border-hairline)]">
                <Editor
                  height="100%"
                  path={`split:${secondaryTab.path}`}
                  language={secondaryTab.language ?? 'plaintext'}
                  value={secondaryTab.content ?? ''}
                  theme={editorTheme}
                  onChange={(val) => updateTabContent(secondaryTab.id, val ?? '')}
                  options={{
                    fontSize: settings.fontSize,
                    fontFamily: 'JetBrains Mono, ui-monospace, monospace',
                    minimap: { enabled: false },
                    scrollBeyondLastLine: false,
                    automaticLayout: true,
                    padding: { top: 12 },
                  }}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Tab context menu */}
      {tabMenu && (
        <div
          style={{ left: Math.min(tabMenu.x, window.innerWidth - 180), top: Math.min(tabMenu.y, window.innerHeight - 160) }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 w-44 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-elevated)] p-1 text-xs shadow-xl"
        >
          <button
            type="button"
            onClick={() => {
              closeTab(tabMenu.tabId);
              setTabMenu(null);
            }}
            className="block w-full rounded px-2.5 py-1.5 text-left text-[var(--color-ink-primary)] hover:bg-[var(--color-hover)]"
          >
            Close Tab
          </button>
          <button
            type="button"
            onClick={() => {
              closeOtherTabs(tabMenu.tabId);
              setTabMenu(null);
            }}
            className="block w-full rounded px-2.5 py-1.5 text-left text-[var(--color-ink-secondary)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
          >
            Close Others
          </button>
          <button
            type="button"
            onClick={() => {
              closeAllTabs();
              setTabMenu(null);
            }}
            className="block w-full rounded px-2.5 py-1.5 text-left text-[var(--color-ink-secondary)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
          >
            Close All Tabs
          </button>
          {tabMenu.path && (
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(tabMenu.path!);
                notify(`Copied "${tabMenu.path}"`, 'info');
                setTabMenu(null);
              }}
              className="block w-full rounded px-2.5 py-1.5 text-left text-[var(--color-ink-secondary)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
            >
              Copy Relative Path
            </button>
          )}
        </div>
      )}
    </main>
  );
}
