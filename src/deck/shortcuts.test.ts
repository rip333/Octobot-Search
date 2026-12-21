import { describe, expect, it } from 'vitest';
import { KeyLike, moveSelection, shortcutFor } from './shortcuts';

const target = (tagName: string, isContentEditable = false) => ({ tagName, isContentEditable }) as unknown as EventTarget;
const press = (key: string, extra: Partial<KeyLike> = {}): KeyLike => ({
  key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false, isComposing: false, target: target('BODY'), ...extra,
});

describe('deckbuilder shortcuts', () => {
  it('maps the documented keys', () => {
    expect(shortcutFor(press('/'))).toEqual({ kind: 'focus-search' });
    expect(shortcutFor(press('ArrowDown'))).toEqual({ kind: 'move', by: 1 });
    expect(shortcutFor(press('ArrowUp'))).toEqual({ kind: 'move', by: -1 });
    expect(['0', '1', '2', '3'].map(key => shortcutFor(press(key)))).toEqual([0, 1, 2, 3].map(copies => ({ kind: 'set', copies })));
    expect(shortcutFor(press('4'))).toBeNull();
    expect(shortcutFor(press('+'))).toEqual({ kind: 'adjust', by: 1 });
    expect(shortcutFor(press('-'))).toEqual({ kind: 'adjust', by: -1 });
    expect(shortcutFor(press(' '))).toEqual({ kind: 'preview' });
    expect(shortcutFor(press('PageDown'))).toEqual({ kind: 'page', by: 1 });
    expect(shortcutFor(press('PageUp'))).toEqual({ kind: 'page', by: -1 });
    expect(shortcutFor(press('Escape'))).toEqual({ kind: 'dismiss' });
    expect(shortcutFor(press('m'))).toBeNull();
    expect(shortcutFor(press('z', { ctrlKey: true }))).toEqual({ kind: 'undo' });
    expect(shortcutFor(press('Z', { ctrlKey: true, shiftKey: true }))).toEqual({ kind: 'redo' });
    expect(shortcutFor(press('z', { metaKey: true }))).toEqual({ kind: 'undo' });
    expect(shortcutFor(press('y', { ctrlKey: true }))).toEqual({ kind: 'redo' });
  });

  it('leaves text fields, composition and other modifiers to the browser', () => {
    for (const tag of ['INPUT', 'TEXTAREA', 'SELECT']) {
      expect(shortcutFor(press('z', { ctrlKey: true, target: target(tag) }))).toBeNull();
      expect(shortcutFor(press('1', { target: target(tag) }))).toBeNull();
    }
    expect(shortcutFor(press('1', { target: target('DIV', true) }))).toBeNull();
    expect(shortcutFor(press('1', { isComposing: true }))).toBeNull();
    expect(shortcutFor(press('1', { altKey: true }))).toBeNull();
    expect(shortcutFor(press('1', { ctrlKey: true }))).toBeNull();
    expect(shortcutFor(press('c', { ctrlKey: true }))).toBeNull();
  });

  it('lets Space press a focused button instead of showing the picture', () => {
    expect(shortcutFor(press(' ', { target: target('BUTTON') }))).toBeNull();
  });

  it('ignores key repeat where it would repeat an edit', () => {
    expect(shortcutFor(press('2', { repeat: true }))).toBeNull();
    expect(shortcutFor(press(' ', { repeat: true }))).toBeNull();
    expect(shortcutFor(press('z', { ctrlKey: true, repeat: true }))).toBeNull();
    expect(shortcutFor(press('ArrowDown', { repeat: true }))).toEqual({ kind: 'move', by: 1 });
  });
});

describe('moving the selection', () => {
  const ids = ['a', 'b', 'c'];
  it('stops at either end', () => {
    expect(moveSelection(ids, 'c', 1)).toBe('c');
    expect(moveSelection(ids, 'a', -1)).toBe('a');
    expect(moveSelection(ids, 'a', 1)).toBe('b');
  });

  it('starts again when the selection is filtered out', () => {
    expect(moveSelection(ids, 'gone', 1)).toBe('a');
    expect(moveSelection(ids, null, -1)).toBe('c');
    expect(moveSelection([], 'a', 1)).toBeNull();
  });
});
