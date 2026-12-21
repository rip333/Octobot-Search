/** Deckbuilder keyboard shortcuts, decided apart from the DOM so they can be tested alone. */
export type Shortcut =
  | { kind: 'focus-search' }
  | { kind: 'move'; by: 1 | -1 }
  | { kind: 'set'; copies: number }
  | { kind: 'adjust'; by: 1 | -1 }
  | { kind: 'preview' }
  | { kind: 'page'; by: 1 | -1 }
  | { kind: 'dismiss' }
  | { kind: 'undo' }
  | { kind: 'redo' };

export interface KeyLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  repeat: boolean;
  isComposing: boolean;
  target: EventTarget | null;
}

const EDITABLE = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
/** Space already presses these; taking it over would break them. */
const PRESSABLE = new Set(['BUTTON', 'A', 'SUMMARY']);

const tagOf = (target: EventTarget | null): string =>
  (target && 'tagName' in target ? String((target as Element).tagName).toUpperCase() : '');

export const isEditable = (target: EventTarget | null): boolean =>
  EDITABLE.has(tagOf(target)) || Boolean(target && (target as HTMLElement).isContentEditable);

export const SHORTCUT_LEGEND: ReadonlyArray<[string, string]> = [
  ['/', 'Search'],
  ['↑ ↓', 'Move through the list'],
  ['PgUp PgDn', 'Previous or next page'],
  ['0–3', 'Set copies'],
  ['+ −', 'Add or remove one'],
  ['Space', 'Show or hide the picture'],
  ['Esc', 'Hide the picture, close'],
  ['Ctrl+Z', 'Undo'],
  ['Ctrl+Shift+Z', 'Redo'],
];

/**
 * The shortcut a key press means, or `null` to leave it to the browser: in
 * text fields, while an input method is composing, and with other modifiers.
 * With `inEmptyField`, a field holding no text does not keep the key.
 */
export const shortcutFor = (event: KeyLike, inEmptyField = false): Shortcut | null => {
  if (event.isComposing || event.altKey) return null;
  if (isEditable(event.target) && !(inEmptyField && (event.target as HTMLInputElement).value === '')) return null;
  const key = event.key;
  const command = event.ctrlKey || event.metaKey;

  if (command) {
    if (key.toLowerCase() === 'z' && !event.repeat) return { kind: event.shiftKey ? 'redo' : 'undo' };
    if (key.toLowerCase() === 'y' && !event.shiftKey && !event.repeat) return { kind: 'redo' };
    return null;
  }

  switch (key) {
    case '/': return { kind: 'focus-search' };
    case 'ArrowDown': return { kind: 'move', by: 1 };
    case 'ArrowUp': return { kind: 'move', by: -1 };
    case 'PageDown': return { kind: 'page', by: 1 };
    case 'PageUp': return { kind: 'page', by: -1 };
    case '+': case '=': return { kind: 'adjust', by: 1 };
    case '-': case '_': return { kind: 'adjust', by: -1 };
    case 'Escape': return { kind: 'dismiss' };
    case ' ': return event.repeat || PRESSABLE.has(tagOf(event.target)) ? null : { kind: 'preview' };
    case '0': case '1': case '2': case '3': return event.repeat || event.shiftKey ? null : { kind: 'set', copies: Number(key) };
    default: return null;
  }
};

/** The next row to select, staying inside the list. A selection the list no longer shows starts again at the top. */
export const moveSelection = (ids: readonly string[], selected: string | null, by: 1 | -1): string | null => {
  if (ids.length === 0) return null;
  const at = selected === null ? -1 : ids.indexOf(selected);
  if (at === -1) return by === 1 ? ids[0] : ids[ids.length - 1];
  return ids[Math.max(0, Math.min(ids.length - 1, at + by))];
};
