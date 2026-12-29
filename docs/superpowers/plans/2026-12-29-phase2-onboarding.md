# Phase 2: Onboarding Profile and Extension Recommendations

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (Native execution, as chosen by the owner).

**Goal:** First run asks designation, interests, languages and theme, then recommends extensions from that profile and installs the ones the user ticks.

**Architecture:** A pure `recommendExtensions(profile)` maps answers to catalog ids. Installed-extension state moves from the Extensions sidebar's local state into a small persisted Zustand store so onboarding and the sidebar share it. The profile is saved in the existing settings (`userProfile`). Spec: `docs/superpowers/specs/2026-12-29-ai-code-editor-design.md` (Phase 2).

## Global Constraints
- Recommendations are suggestions: nothing is installed without the user's tick; all boxes are editable.
- Honest wording: "installing" an extension currently enables its catalog entry; tools needing a separate download are set up in later phases (LSP in Phase 5, Open VSX in Phase 6).
- Existing users (onboardingCompleted true) are not forced through the wizard again.
- No new network calls.

## Review Focus
1. User picks no language and no interests: still gets a short sensible default list, no empty or broken step.
2. Unknown or removed extension id in the mapping: caught by a test, never shown as a blank row.
3. Going Back and changing answers updates the recommendation list and unticks stale picks.
4. Skip or close mid-wizard: no partial profile saved, wizard does not reappear next launch.
5. Light theme chosen in the wizard applies immediately and persists.

### Task 1: Recommendation engine
Files: `src/lib/extensionRecommendations.ts`, `.test.ts`. Interface: `UserProfile = {designation: string; interests: string[]; languages: string[]}`; `recommendExtensions(p: UserProfile, max = 14): Array<{id: string; reason: string}>` (language matches first, then interests, then designation extras, then always-on `error-lens`, `gitlens-local`; deduped; capped). Exports `LANGUAGE_OPTIONS`, `INTEREST_OPTIONS`, `DESIGNATION_OPTIONS`.
- [ ] Tests: TS+Python gives `local-lsp` and `python-pyright`; empty profile returns only the defaults (length >= 2); duplicates removed; cap respected; every mapped id exists in `EXTENSIONS_CATALOG` (Review Focus 2).

### Task 2: Shared installed-extensions state
Files: `src/lib/installedExtensions.ts` (+test), `src/stores/useExtensionsStore.ts`; modify `ExtensionsSidebar.tsx`. Interface: `loadInstalled(storage: Pick<Storage,'getItem'>|null): Record<string, boolean>` (defaults from catalog merged with saved; corrupt JSON gives defaults); store `{installed, setInstalled(id, on), installMany(ids)}` persisting to the same `opencode.installedExtensions` key.
- [ ] Tests: corrupt JSON gives defaults; saved overrides defaults; unknown saved ids are kept harmlessly.

### Task 3: Profile in settings
Modify `src/types/ide.ts` (`userProfile?: UserProfile | null` on `IdeSettings`), `server/store.ts` default `userProfile: null`.

### Task 4: Wizard steps
Modify `OnboardingModal.tsx`: new steps "About you" (designation, interests), "Languages and look" (languages, dark/light), "Recommended extensions" (ticked list from the engine, Install selected). Profile saved when moving past "Languages and look" and on finish; Skip saves nothing but `onboardingCompleted`.
- [ ] `npm run lint`; tests pass.

### Task 5: Browser verification
- [ ] Playwright against dev server with a fresh data dir: complete the wizard choosing TypeScript and Python plus light theme; assert the recommendation step lists the TS and Python extensions, installing marks them installed in the Extensions sidebar, the page has the light theme, and after reload the wizard does not reappear and `store.json` holds the profile. Screenshot the wizard step.
