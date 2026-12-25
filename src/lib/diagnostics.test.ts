import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeFileDiagnostics } from './diagnostics';
import { canAutoExecuteTool, AGENT_TOOL_REGISTRY } from './agentTools';

test('flags invalid JSON syntax', () => {
  const issues = analyzeFileDiagnostics('package.json', '{ "broken": true, }');
  assert.equal(issues.length, 1);
  assert.equal(issues[0].severity, 'error');
});

test('flags unbalanced curly braces in TypeScript', () => {
  const issues = analyzeFileDiagnostics('src/app.ts', 'export function demo() {\n  return 1;\n');
  assert.ok(issues.some((i) => i.severity === 'error' && i.message.includes('curly braces')));
});

test('never auto-executes destructive write or delete tools', () => {
  assert.equal(AGENT_TOOL_REGISTRY.length, 13);
  assert.equal(canAutoExecuteTool('read_file', true), true);
  assert.equal(canAutoExecuteTool('write_file', false), false);
  assert.equal(canAutoExecuteTool('delete_file', false), false);
  assert.equal(canAutoExecuteTool('execute_terminal', true), false);
});
