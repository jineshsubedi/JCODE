/**
 * Monaco's built-in TypeScript service reads its feature switches once, when it first sets up (on the first
 * TS/JS model) — changing them later has no effect. So whether the language server replaces it has to be
 * decided at that moment; these two pure helpers hold that decision.
 */
export interface TsState {
  /** Built-in features were switched off before the service set up. */
  muted: boolean;
  /** The service already set up with its features on (a TS/JS model existed before we knew about the server). */
  setupUnmuted: boolean;
}

export function planTsModel(s: TsState & { serverReady: boolean }): 'mute' | 'setup-unmuted' | 'noop' {
  if (s.muted || s.setupUnmuted) return 'noop';
  return s.serverReady ? 'mute' : 'setup-unmuted';
}

export function canStartTsSession(s: TsState): { start: boolean; needsReload: boolean } {
  return s.setupUnmuted ? { start: false, needsReload: true } : { start: true, needsReload: false };
}
