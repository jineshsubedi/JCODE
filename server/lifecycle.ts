export interface IpcLike {
  send?: (message: unknown) => unknown;
}

/** Tells the launching process (Electron main) which port the backend actually bound. */
export function reportReady(port: number, proc: IpcLike = process): void {
  proc.send?.({ type: 'ready', port });
}

/** Exits when the launcher's IPC channel closes, so a crashed or killed parent never leaves us orphaned. */
export function exitWhenParentGone(
  proc: NodeJS.Process = process,
  exit: (code: number) => void = (c) => process.exit(c)
): void {
  proc.on('disconnect', () => exit(0));
}
