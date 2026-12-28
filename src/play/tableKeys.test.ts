import { describe, expect, it } from 'vitest';
import { isHeldKey, tableKey } from './tableKeys';

const press = (key: string, options: Partial<Parameters<typeof tableKey>[0]> = {}) =>
  tableKey({ key, code: '', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...options });

describe('tableKey', () => {
  it.each([
    ['f', { kind: 'flip' }], ['F', { kind: 'flip' }], ['q', { kind: 'turn', by: -90 }], ['e', { kind: 'turn', by: 90 }],
    ['r', { kind: 'shuffle' }], ['Delete', { kind: 'delete' }], ['Backspace', { kind: 'delete' }],
    ['ArrowLeft', { kind: 'nudge', dx: -20, dy: 0 }], ['ArrowDown', { kind: 'nudge', dx: 0, dy: 20 }],
    ['Enter', { kind: 'open' }], ['Escape', { kind: 'deselect' }], ['x', null], ['Tab', null],
  ])('reads %s', (key, expected) => expect(press(key)).toEqual(expected));

  it('undoes and redoes with Ctrl or Cmd, and leaves other browser shortcuts alone', () => {
    expect(press('z', { ctrlKey: true })).toEqual({ kind: 'undo' });
    expect(press('Z', { metaKey: true, shiftKey: true })).toEqual({ kind: 'redo' });
    expect(press('y', { ctrlKey: true })).toEqual({ kind: 'redo' });
    for (const key of ['f', 'r', 'e', 'Delete', 'ArrowLeft']) {
      expect(press(key, { ctrlKey: true }), key).toBeNull();
      expect(press(key, { altKey: true }), key).toBeNull();
    }
    expect(press('1', { ctrlKey: true, code: 'Digit1' })).toBeNull();
  });

  it('enlarges with Alt, which reports itself as held', () => {
    expect(press('Alt', { altKey: true })).toEqual({ kind: 'enlarge' });
  });

  it('tells typing a digit from drawing that many cards and from switching hands', () => {
    expect(press('3', { code: 'Digit3' })).toEqual({ kind: 'number', typed: '3', count: 3 });
    // Zero and the number pad can only be typed.
    expect(press('0', { code: 'Digit0' })).toEqual({ kind: 'number', typed: '0', count: null });
    expect(press('5', { code: 'Numpad5' })).toEqual({ kind: 'number', typed: '5', count: null });
    expect(press('#', { code: 'Digit3', shiftKey: true })).toEqual({ kind: 'switchHand', hand: 2 });
    // A French keyboard types "&" on the 1 key, and "1" with Shift.
    expect(press('&', { code: 'Digit1' })).toEqual({ kind: 'number', typed: null, count: 1 });
    expect(press('1', { code: 'Digit1', shiftKey: true })).toEqual({ kind: 'switchHand', hand: 0 });
  });

  it('lets only flip, turn and delete act on cards being dragged', () => {
    const held = ['f', 'q', 'e', 'Delete', 'Backspace', 'r', 'Enter', 'Escape', 'ArrowUp', 'x'].filter(key => isHeldKey(press(key)));
    expect(held).toEqual(['f', 'q', 'e', 'Delete', 'Backspace']);
    expect(isHeldKey(press('f', { ctrlKey: true }))).toBe(false);
  });
});
