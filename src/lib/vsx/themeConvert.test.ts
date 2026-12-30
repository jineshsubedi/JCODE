import test from 'node:test';
import assert from 'node:assert/strict';
import { toMonacoTheme } from './themeConvert';

const rule = (t: ReturnType<typeof toMonacoTheme>, token: string) => t.rules.find((r) => r.token === token);

test('uiTheme picks the Monaco base and inherits unspecified colors', () => {
  assert.equal(toMonacoTheme({}, 'vs').base, 'vs');
  assert.equal(toMonacoTheme({}, 'vs-dark').base, 'vs-dark');
  assert.equal(toMonacoTheme({}, 'hc-black').base, 'hc-black');
  assert.equal(toMonacoTheme({}, 'hc-light').base, 'hc-light');
  assert.equal(toMonacoTheme({}, 'vs').inherit, true);
});

test('token rules accept one scope, comma lists and arrays; foreground loses its #', () => {
  const t = toMonacoTheme({
    tokenColors: [
      { scope: 'comment', settings: { foreground: '#6A9955', fontStyle: 'italic' } },
      { scope: 'string, constant.character', settings: { foreground: '#CE9178' } },
      { scope: ['keyword.control', 'storage.modifier'], settings: { foreground: '#C586C0', fontStyle: 'bold' } },
    ],
  }, 'vs-dark');
  assert.deepEqual(rule(t, 'comment'), { token: 'comment', foreground: '6A9955', fontStyle: 'italic' });
  assert.equal(rule(t, 'string')!.foreground, 'CE9178');
  assert.equal(rule(t, 'constant.character')!.foreground, 'CE9178');
  assert.equal(rule(t, 'keyword.control')!.fontStyle, 'bold');
  assert.equal(rule(t, 'storage.modifier')!.foreground, 'C586C0');
});

test('an entry without scope sets the editor defaults, unless colors already define them', () => {
  const t = toMonacoTheme({ tokenColors: [{ settings: { foreground: '#d4d4d4', background: '#1e1e1e' } }] }, 'vs-dark');
  assert.equal(t.colors['editor.foreground'], '#d4d4d4');
  assert.equal(t.colors['editor.background'], '#1e1e1e');
  const t2 = toMonacoTheme({ colors: { 'editor.background': '#000000' }, tokenColors: [{ settings: { background: '#1e1e1e' } }] }, 'vs-dark');
  assert.equal(t2.colors['editor.background'], '#000000');
});

test('descendant selectors use their last part; scopes using unsupported syntax are skipped', () => {
  const t = toMonacoTheme({ tokenColors: [
    { scope: 'source.css meta.selector', settings: { foreground: '#111111' } },
    { scope: 'a | b', settings: { foreground: '#222222' } },
    { scope: 'text.html -comment', settings: { foreground: '#333333' } },
  ] }, 'vs');
  assert.equal(rule(t, 'meta.selector')!.foreground, '111111');
  assert.equal(t.rules.some((r) => r.foreground === '222222' || r.foreground === '333333'), false);
});

test('common TextMate scopes also color the matching Monaco (Monarch) token names', () => {
  const t = toMonacoTheme({ tokenColors: [
    { scope: 'constant.numeric', settings: { foreground: '#b5cea8' } },
    { scope: 'entity.name.type', settings: { foreground: '#4ec9b0' } },
    { scope: 'entity.name.tag', settings: { foreground: '#569cd6' } },
    { scope: 'storage.type', settings: { foreground: '#569cd6' } },
  ] }, 'vs-dark');
  assert.equal(rule(t, 'number')!.foreground, 'b5cea8');
  assert.equal(rule(t, 'type')!.foreground, '4ec9b0');
  assert.equal(rule(t, 'tag')!.foreground, '569cd6');
  assert.equal(rule(t, 'keyword')!.foreground, '569cd6');
});

test('editor colors pass through only when they are valid hex colors', () => {
  const t = toMonacoTheme({ colors: { 'editor.background': '#1e1e1e', 'editor.foreground': '#FFF', 'x.alpha': '#11223344', 'bad': 'red', 'worse': 5, 'short4': '#1234' } as Record<string, unknown> }, 'vs-dark');
  assert.deepEqual(Object.keys(t.colors).sort(), ['editor.background', 'editor.foreground', 'short4', 'x.alpha']);
});

test('garbage input yields an empty but valid theme', () => {
  const t = toMonacoTheme({ tokenColors: 'x.tmTheme', colors: null } as never, 'vs');
  assert.deepEqual(t.rules, []);
  assert.deepEqual(t.colors, {});
});
