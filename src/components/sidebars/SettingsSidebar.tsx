import { useIdeStore } from '../../stores/useIdeStore';

export function SettingsSidebar() {
  const settings = useIdeStore((s) => s.settings);
  const updateSettings = useIdeStore((s) => s.updateSettings);
  const setOnboardingOpen = useIdeStore((s) => s.setOnboardingOpen);
  const openSpecialTab = useIdeStore((s) => s.openSpecialTab);

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-[var(--color-border-hairline)] px-3 py-2 text-xs font-semibold tracking-wide text-[var(--color-ink-secondary)]">
        Settings
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto p-3 text-xs">
        <section className="space-y-2.5">
          <h3 className="font-semibold text-[var(--color-ink-primary)]">Appearance</h3>
          <label className="flex items-center justify-between gap-2 text-[var(--color-ink-secondary)]">
            <span>Theme</span>
            <select
              aria-label="Theme"
              value={settings.theme}
              onChange={(e) => void updateSettings({ theme: e.target.value as 'dark' | 'light' })}
              className="rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-2 py-1 text-xs text-[var(--color-ink-primary)]"
            >
              <option value="dark">Midnight Dark</option>
              <option value="light">Crisp Light</option>
            </select>
          </label>
          <label className="flex items-center justify-between gap-2 text-[var(--color-ink-secondary)]">
            <span>Font size</span>
            <input
              type="number"
              min={11}
              max={20}
              aria-label="Editor font size"
              value={settings.fontSize}
              onChange={(e) => void updateSettings({ fontSize: Number(e.target.value) || 13 })}
              className="tabular-nums w-16 rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-2 py-1 text-right text-xs text-[var(--color-ink-primary)]"
            />
          </label>
          <label className="flex items-center justify-between text-[var(--color-ink-secondary)]">
            <span>Show minimap</span>
            <input
              type="checkbox"
              checked={settings.minimap}
              onChange={(e) => void updateSettings({ minimap: e.target.checked })}
              className="accent-[#5b8def]"
            />
          </label>
          <label className="flex items-center justify-between text-[var(--color-ink-secondary)]">
            <span>Word wrap</span>
            <input
              type="checkbox"
              checked={settings.wordWrap}
              onChange={(e) => void updateSettings({ wordWrap: e.target.checked })}
              className="accent-[#5b8def]"
            />
          </label>
        </section>

        <section className="space-y-2.5 border-t border-[var(--color-border-hairline)] pt-4">
          <h3 className="font-semibold text-[var(--color-ink-primary)]">Inline Autocomplete</h3>
          <label className="flex items-center justify-between text-[var(--color-ink-secondary)]">
            <span>Enable ghost text</span>
            <input
              type="checkbox"
              checked={settings.autocompleteEnabled}
              onChange={(e) => void updateSettings({ autocompleteEnabled: e.target.checked })}
              className="accent-[#5b8def]"
            />
          </label>
          <label className="block space-y-1 text-[var(--color-ink-secondary)]">
            <div className="flex justify-between">
              <span>Debounce</span>
              <span className="tabular-nums font-mono text-[var(--color-ink-muted)]">
                {settings.autocompleteDebounceMs} ms
              </span>
            </div>
            <input
              type="range"
              min={100}
              max={1000}
              step={40}
              value={settings.autocompleteDebounceMs}
              onChange={(e) => void updateSettings({ autocompleteDebounceMs: Number(e.target.value) })}
              className="w-full accent-[#5b8def]"
            />
          </label>
          <label className="block space-y-1 text-[var(--color-ink-secondary)]">
            <span>Completion model</span>
            <input
              type="text"
              value={settings.autocompleteModel}
              onChange={(e) => void updateSettings({ autocompleteModel: e.target.value })}
              className="w-full rounded border border-[var(--color-border-hairline)] bg-[var(--color-canvas)] px-2 py-1 font-mono text-[11px] text-[var(--color-ink-primary)]"
            />
          </label>
        </section>

        <section className="space-y-2.5 border-t border-[var(--color-border-hairline)] pt-4">
          <h3 className="font-semibold text-[var(--color-ink-primary)]">Privacy and Safety</h3>
          <label className="flex items-center justify-between text-[var(--color-ink-secondary)]">
            <span>Local-only mode</span>
            <input
              type="checkbox"
              checked={settings.localOnlyMode}
              onChange={(e) => void updateSettings({ localOnlyMode: e.target.checked })}
              className="accent-[#5b8def]"
            />
          </label>
          <label className="flex items-center justify-between text-[var(--color-ink-secondary)]">
            <span>Approve terminal commands</span>
            <input
              type="checkbox"
              checked={settings.requireCommandApproval}
              onChange={(e) => void updateSettings({ requireCommandApproval: e.target.checked })}
              className="accent-[#5b8def]"
            />
          </label>
          <div className="flex items-center justify-between text-[var(--color-ink-secondary)]">
            <span>Telemetry</span>
            <span className="font-medium text-[var(--color-nominal)]">Disabled</span>
          </div>
        </section>

        <section className="space-y-2 border-t border-[var(--color-border-hairline)] pt-4">
          <button
            type="button"
            onClick={() => openSpecialTab('runtime', 'Runtime Manager')}
            className="w-full rounded border border-[var(--color-border-hairline)] px-3 py-1.5 font-medium text-[var(--color-ink-primary)] hover:bg-[var(--color-hover)]"
          >
            Open Runtime Manager
          </button>
          <button
            type="button"
            onClick={() => setOnboardingOpen(true)}
            className="w-full rounded border border-[var(--color-border-hairline)] px-3 py-1.5 font-medium text-[var(--color-ink-secondary)] hover:bg-[var(--color-hover)] hover:text-[var(--color-ink-primary)]"
          >
            Launch Setup Wizard
          </button>
        </section>
      </div>
    </div>
  );
}
