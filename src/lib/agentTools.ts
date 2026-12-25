export interface AgentToolSpec {
  name: string;
  category: 'read' | 'write' | 'terminal' | 'git';
  requiresApproval: boolean;
  description: string;
}

export const AGENT_TOOL_REGISTRY: AgentToolSpec[] = [
  { name: 'read_file', category: 'read', requiresApproval: false, description: 'Read a file inside the active workspace.' },
  { name: 'list_directory', category: 'read', requiresApproval: false, description: 'Inspect folders and files in the workspace.' },
  { name: 'search_files', category: 'read', requiresApproval: false, description: 'Search text or regex patterns across source files.' },
  { name: 'inspect_project', category: 'read', requiresApproval: false, description: 'Read project configs, dependencies, and directory shape.' },
  { name: 'write_file', category: 'write', requiresApproval: true, description: 'Create a new file after showing a diff preview.' },
  { name: 'edit_file', category: 'write', requiresApproval: true, description: 'Modify an existing file via explicit diff approval.' },
  { name: 'delete_file', category: 'write', requiresApproval: true, description: 'Delete a workspace file after confirmation.' },
  { name: 'execute_terminal', category: 'terminal', requiresApproval: true, description: 'Run a single allowlisted command inside the workspace.' },
  { name: 'install_dependency', category: 'terminal', requiresApproval: true, description: 'Install an npm package after explicit approval.' },
  { name: 'run_tests', category: 'terminal', requiresApproval: true, description: 'Run the project test suite and capture failures.' },
  { name: 'git_status', category: 'git', requiresApproval: false, description: 'Check branch and modified files.' },
  { name: 'git_diff', category: 'git', requiresApproval: false, description: 'Inspect unstaged workspace diffs.' },
  { name: 'git_commit', category: 'git', requiresApproval: true, description: 'Commit staged changes with a user-approved message.' },
];

export function canAutoExecuteTool(toolName: string, requireCommandApproval: boolean): boolean {
  const spec = AGENT_TOOL_REGISTRY.find((t) => t.name === toolName);
  if (!spec) return false;
  if (!spec.requiresApproval) return true;
  if (spec.category === 'terminal' && !requireCommandApproval) return true;
  return false;
}
