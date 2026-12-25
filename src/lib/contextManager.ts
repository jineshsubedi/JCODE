export interface ContextCandidate {
  path: string;
  content: string;
  isActive: boolean;
  isOpenTab: boolean;
  isSelectedCode?: boolean;
}

export interface ContextSelectionResult {
  included: Array<{
    path: string;
    tokens: number;
    reason: string;
  }>;
  excluded: Array<{
    path: string;
    tokens: number;
  }>;
  totalTokens: number;
  budgetTokens: number;
  utilizationPct: number;
}

export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

/**
 * Ranks and selects relevant workspace files to fit inside a model context budget
 * rather than blindly sending the entire repository.
 */
export function selectRelevantContext(
  candidates: ContextCandidate[],
  prompt: string,
  budgetTokens: number
): ContextSelectionResult {
  const safeBudget = Math.max(256, budgetTokens);
  const terms = prompt
    .toLowerCase()
    .split(/[^a-z0-9_.-]+/)
    .filter((t) => t.length >= 3);

  const scored = candidates.map((c) => {
    let score = 0;
    const reasons: string[] = [];
    if (c.isSelectedCode) {
      score += 1000;
      reasons.push('selection');
    }
    if (c.isActive) {
      score += 500;
      reasons.push('active file');
    }
    if (c.isOpenTab) {
      score += 180;
      reasons.push('open tab');
    }
    const lowerPath = c.path.toLowerCase();
    const lowerContent = c.content.toLowerCase();
    let termHits = 0;
    for (const term of terms) {
      if (lowerPath.includes(term)) {
        score += 140;
        termHits += 1;
      } else if (lowerContent.includes(term)) {
        score += 55;
        termHits += 1;
      }
    }
    if (termHits > 0) reasons.push(`matches query (${termHits})`);
    if (c.path.endsWith('package.json') || c.path.endsWith('tsconfig.json')) {
      score += 90;
      reasons.push('project config');
    }
    return {
      candidate: c,
      tokens: estimateTokens(c.content),
      score,
      reason: reasons.length > 0 ? reasons.join(', ') : 'related',
    };
  });

  scored.sort((a, b) => b.score - a.score || a.tokens - b.tokens);

  const included: ContextSelectionResult['included'] = [];
  const excluded: ContextSelectionResult['excluded'] = [];
  let used = 0;

  for (const item of scored) {
    if (item.score === 0 && (terms.length > 0 || included.length >= 1)) {
      excluded.push({ path: item.candidate.path, tokens: item.tokens });
      continue;
    }
    if (used + item.tokens <= safeBudget) {
      included.push({ path: item.candidate.path, tokens: item.tokens, reason: item.reason });
      used += item.tokens;
    } else {
      excluded.push({ path: item.candidate.path, tokens: item.tokens });
    }
  }

  return {
    included,
    excluded,
    totalTokens: used,
    budgetTokens: safeBudget,
    utilizationPct: Math.min(100, Math.round((used / safeBudget) * 100)),
  };
}
