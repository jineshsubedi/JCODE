export type ModelCapability = 'agent-capable' | 'chat-only';

/**
 * Heuristic: families whose Ollama builds are known to follow tool/structured instructions well enough
 * for Agent mode. Anything unknown is "chat-only" so the UI errs on the side of warning the user.
 */
const AGENT_FAMILIES =
  /(^|[/\-_.:])(llama-?3[.-]?[123]|qwen-?2[.-]?5|qwen-?3|mistral|mixtral|command-r|granite-?3|hermes|firefunction|smollm3)/;

export function modelCapability(nameOrTag: string): ModelCapability {
  const name = nameOrTag.trim().toLowerCase();
  if (!name) return 'chat-only';
  return AGENT_FAMILIES.test(name) ? 'agent-capable' : 'chat-only';
}

export const CAPABILITY_HINT =
  'Estimated from the model family. Agent-capable models usually follow multi-step file-edit instructions; chat-only models may not.';
