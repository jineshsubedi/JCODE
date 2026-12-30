export interface SnippetItem {
  /** What the user types (one of the snippet's prefixes). */
  label: string;
  name: string;
  /** Snippet text in the same syntax Monaco understands (tabstops, placeholders, variables). */
  body: string;
  description?: string;
}

export function toSnippetItems(json: unknown): SnippetItem[] {
  if (typeof json !== 'object' || json === null || Array.isArray(json)) return [];
  const items: SnippetItem[] = [];
  for (const [name, def] of Object.entries(json as Record<string, unknown>)) {
    if (typeof def !== 'object' || def === null) continue;
    const { prefix, body, description } = def as Record<string, unknown>;
    const prefixes = (Array.isArray(prefix) ? prefix : [prefix]).filter((p): p is string => typeof p === 'string' && p.length > 0);
    const text = Array.isArray(body) ? body.filter((l): l is string => typeof l === 'string').join('\n') : typeof body === 'string' ? body : null;
    if (!prefixes.length || text === null) continue;
    for (const label of prefixes) items.push({ label, name, body: text, description: typeof description === 'string' ? description : undefined });
  }
  return items;
}
