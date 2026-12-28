/** The play table's keyboard, decided apart from the table so it can be tested alone. */
export type TableKey =
  | { kind: 'undo' }
  | { kind: 'redo' }
  | { kind: 'enlarge' }
  /** `typed` is the digit for a health tracker; `count` is how many cards the key draws. Some keys are only one of the two. */
  | { kind: 'number'; typed: string | null; count: number | null }
  | { kind: 'switchHand'; hand: number }
  | { kind: 'delete' }
  | { kind: 'flip' }
  | { kind: 'turn'; by: 90 | -90 }
  | { kind: 'shuffle' }
  | { kind: 'nudge'; dx: number; dy: number }
  | { kind: 'open' }
  | { kind: 'deselect' };

/** Keys that also act on cards while they are being dragged. */
export type HeldKey = Extract<TableKey, { kind: 'flip' | 'turn' | 'delete' }>;
export const isHeldKey = (key: TableKey | null): key is HeldKey =>
  key?.kind === 'flip' || key?.kind === 'turn' || key?.kind === 'delete';

type KeyLike = Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>;

/** How far an arrow key moves the chosen cards. */
const NUDGE = 20;

/** What a key press means on the table, or `null` when it means nothing there. */
export const tableKey = ({ key, code, ctrlKey, metaKey, altKey, shiftKey }: KeyLike): TableKey | null => {
  const letter = key.toLowerCase();
  if (ctrlKey || metaKey) {
    if (letter === 'z') return { kind: shiftKey ? 'redo' : 'undo' };
    return letter === 'y' ? { kind: 'redo' } : null;
  }
  // Pressing Alt itself also reports Alt as held.
  if (key === 'Alt') return { kind: 'enlarge' };
  if (altKey) return null;

  // By place on the keyboard, as some layouts need Shift to type a digit.
  const digit = /^Digit([1-9])$/.exec(code)?.[1];
  if (digit && shiftKey) return { kind: 'switchHand', hand: Number(digit) - 1 };
  const typed = !shiftKey && /^\d$/.test(key) ? key : null;
  if (typed || digit) return { kind: 'number', typed, count: digit ? Number(digit) : null };

  switch (letter) {
    case 'delete': case 'backspace': return { kind: 'delete' };
    case 'escape': return { kind: 'deselect' };
    case 'f': return { kind: 'flip' };
    case 'q': return { kind: 'turn', by: -90 };
    case 'e': return { kind: 'turn', by: 90 };
    case 'r': return { kind: 'shuffle' };
    case 'arrowleft': return { kind: 'nudge', dx: -NUDGE, dy: 0 };
    case 'arrowright': return { kind: 'nudge', dx: NUDGE, dy: 0 };
    case 'arrowup': return { kind: 'nudge', dx: 0, dy: -NUDGE };
    case 'arrowdown': return { kind: 'nudge', dx: 0, dy: NUDGE };
    case 'enter': return { kind: 'open' };
    default: return null;
  }
};
