export function pushSample<T>(history: T[], sample: T, max = 60): T[] {
  const next = [...history, sample];
  return next.length > max ? next.slice(next.length - max) : next;
}
