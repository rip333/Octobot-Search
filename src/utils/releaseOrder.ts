const CARD_ID_PATTERN = /^(\d+)([A-Za-z]?)$/;

/** Printed order within a product: by number, then side letter. */
export const compareCardIds = (a: string, b: string): number => {
  const matchA = a.match(CARD_ID_PATTERN);
  const matchB = b.match(CARD_ID_PATTERN);
  if (!matchA || !matchB) return a.localeCompare(b);

  const numericDifference = Number.parseInt(matchA[1], 10) - Number.parseInt(matchB[1], 10);
  return numericDifference !== 0 ? numericDifference : matchA[2].localeCompare(matchB[2]);
};

/**
 * An official ID opens with its product's number, and products are numbered in
 * release order: 01 is the Core Set. Number 00 is a promo with no place in that
 * order, and community IDs have another form, so both give `null`.
 */
const productOf = (id: string): number | null => {
  const match = id.match(/^(\d{2})\d{3}[A-Za-z]?$/);
  return match && match[1] !== '00' ? Number(match[1]) : null;
};

/**
 * Products in the order asked for, the cards of each in printed order. Cards
 * without a release number come last either way, as their packs do on the homepage.
 */
export const compareRelease = (a: string, b: string, first: 'oldest' | 'newest'): number => {
  const [productA, productB] = [productOf(a), productOf(b)];
  if (productA !== productB) {
    if (productA === null) return 1;
    if (productB === null) return -1;
    return first === 'oldest' ? productA - productB : productB - productA;
  }
  return compareCardIds(a, b);
};
