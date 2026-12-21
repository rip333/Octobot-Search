/** Browser storage can be blocked or full; callers then simply start empty. */
export const readStored = (key: string): unknown => {
  try {
    return JSON.parse(window.localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
};

/** What a read found, so a caller can refuse to overwrite data it could not read. */
export type StoredRead =
  | { status: 'missing' }
  | { status: 'found'; value: unknown }
  | { status: 'unreadable' }
  | { status: 'blocked' };

export const readStoredResult = (key: string): StoredRead => {
  let text: string | null;
  try {
    text = window.localStorage.getItem(key);
  } catch {
    return { status: 'blocked' };
  }
  if (text === null) return { status: 'missing' };
  try {
    return { status: 'found', value: JSON.parse(text) };
  } catch {
    return { status: 'unreadable' };
  }
};

/** Returns false when the browser refused to store it. */
export const writeStored = (key: string, value: unknown): boolean => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
};
