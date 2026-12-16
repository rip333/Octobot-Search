/**
 * Text handling shared by query building, ranking, and match excerpts, so the
 * three can never disagree about what a search term is.
 */

/** Longest accepted search, in Unicode characters after trimming. */
export const MAX_SEARCH_CHARACTERS = 200;
/** Most terms one search may contain; a quoted phrase counts as one term. */
export const MAX_SEARCH_TOKENS = 12;

export const tokenizeSearchText = (searchText: string): string[] => {
  const tokens: string[] = [];
  const tokenPattern = /"([^"]+)"|(\S+)/g;
  let match: RegExpExecArray | null;

  while ((match = tokenPattern.exec(searchText)) !== null) {
    const token = (match[1] ?? match[2]).trim();
    if (token) tokens.push(token);
  }

  return tokens;
};

export type SearchTextCheck =
  | { status: 'valid'; text: string }
  | { status: 'blank' }
  | { status: 'too-long'; message: string };

/**
 * Decides whether a search may reach the upstream. Oversized input is refused
 * with an explanation rather than truncated, because dropping terms silently
 * would answer a different question from the one asked.
 */
export const checkSearchText = (searchText: string): SearchTextCheck => {
  const text = searchText.trim();
  const characters = Array.from(text).length;

  if (characters > MAX_SEARCH_CHARACTERS) {
    return {
      status: 'too-long',
      message: `That search is ${characters} characters long. Shorten it to ${MAX_SEARCH_CHARACTERS} or fewer.`,
    };
  }

  const tokens = tokenizeSearchText(text);
  // Quoted whitespace has no terms, and a query without terms matches every card.
  if (tokens.length === 0) return { status: 'blank' };

  if (tokens.length > MAX_SEARCH_TOKENS) {
    return {
      status: 'too-long',
      message: `That search has ${tokens.length} words. Use ${MAX_SEARCH_TOKENS} or fewer, or put a phrase in quotes.`,
    };
  }

  return { status: 'valid', text };
};

export interface NormalizedText {
  value: string;
  /** For each character of `value`, the index in the source it came from. */
  sourceIndexes: number[];
}

const COMBINING_MARK = /\p{M}/u;
const LETTER = /\p{L}/u;
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;

/** True for the dots in initialisms such as `S.H.I.E.L.D.`, which players type as `shield`. */
const isInitialismDot = (text: string, index: number): boolean => {
  if (text[index] !== '.' || index === 0 || !LETTER.test(text[index - 1])) return false;
  return index === 1 || !LETTER_OR_DIGIT.test(text[index - 2]);
};

/**
 * Lowercases, removes accents, joins initialisms, and collapses every other run
 * of punctuation or whitespace into one space.
 */
export const normalizeWithSource = (text: string): NormalizedText => {
  let value = '';
  const sourceIndexes: number[] = [];
  let pendingSpace = false;
  let index = 0;

  for (const character of text) {
    const sourceIndex = index;
    index += character.length;
    if (isInitialismDot(text, sourceIndex)) continue;

    for (const part of character.normalize('NFKD').toLowerCase()) {
      if (COMBINING_MARK.test(part)) continue;
      if (!LETTER_OR_DIGIT.test(part)) {
        pendingSpace = true;
        continue;
      }
      if (pendingSpace && value) {
        value += ' ';
        sourceIndexes.push(sourceIndex);
      }
      pendingSpace = false;
      value += part;
      for (let unit = 0; unit < part.length; unit += 1) sourceIndexes.push(sourceIndex);
    }
  }

  return { value, sourceIndexes };
};

export const normalizeSearchText = (text: string): string => normalizeWithSource(text).value;

/** Unique normalized terms; punctuation-only terms disappear. */
export const normalizedSearchTokens = (searchText: string): string[] =>
  Array.from(new Set(tokenizeSearchText(searchText).map(normalizeSearchText).filter(Boolean)));
