import test from 'node:test';
import assert from 'node:assert/strict';
import { planTsModel, canStartTsSession } from './tsMute';

test('the first TS/JS model with the language server installed mutes the built-in service before it sets up', () => {
  assert.equal(planTsModel({ muted: false, setupUnmuted: false, serverReady: true }), 'mute');
});

test('the first TS/JS model without a language server lets the built-in service set up as usual', () => {
  assert.equal(planTsModel({ muted: false, setupUnmuted: false, serverReady: false }), 'setup-unmuted');
});

test('later models change nothing once the decision is made', () => {
  assert.equal(planTsModel({ muted: true, setupUnmuted: false, serverReady: true }), 'noop');
  assert.equal(planTsModel({ muted: false, setupUnmuted: true, serverReady: true }), 'noop');
});

test('the TS server only starts when the built-in service is muted; otherwise a reload is needed', () => {
  assert.deepEqual(canStartTsSession({ muted: true, setupUnmuted: false }), { start: true, needsReload: false });
  assert.deepEqual(canStartTsSession({ muted: false, setupUnmuted: true }), { start: false, needsReload: true });
  assert.deepEqual(canStartTsSession({ muted: false, setupUnmuted: false }), { start: true, needsReload: false }, 'no TS model yet: the first one will mute');
});
