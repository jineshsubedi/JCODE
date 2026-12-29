import test from 'node:test';
import assert from 'node:assert/strict';
import { modelCapability } from './modelCapabilities.ts';

test('known tool-calling families are agent-capable, ignoring case and size tag', () => {
  assert.equal(modelCapability('qwen2.5-coder:7b'), 'agent-capable');
  assert.equal(modelCapability('Llama3.1:8b-instruct-q4_K_M'), 'agent-capable');
  assert.equal(modelCapability('mistral-nemo'), 'agent-capable');
  assert.equal(modelCapability('qwen3:4b'), 'agent-capable');
});

test('code-completion and older families are chat-only', () => {
  assert.equal(modelCapability('starcoder2:3b'), 'chat-only');
  assert.equal(modelCapability('codellama:13b'), 'chat-only');
  assert.equal(modelCapability('codegemma:7b'), 'chat-only');
  assert.equal(modelCapability('deepseek-coder:6.7b'), 'chat-only');
});

test('unknown, empty and namespaced names do not throw and default to chat-only', () => {
  assert.equal(modelCapability(''), 'chat-only');
  assert.equal(modelCapability('some-new-model:1b'), 'chat-only');
  assert.equal(modelCapability('hf.co/Qwen/Qwen2.5-Coder-7B-Instruct-GGUF:Q4_K_M'), 'agent-capable');
});

test('substring lookalikes are not matched (llama3.1 is, llama2 is not)', () => {
  assert.equal(modelCapability('llama2:7b'), 'chat-only');
  assert.equal(modelCapability('tinyllama'), 'chat-only');
});
