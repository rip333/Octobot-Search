/** Aspect colors follow the printed cards, softened to at least 3:1 against the page. */
export const CARD_CLASSIFICATIONS = [
  { name: 'Aggression', color: '#f0686b' },
  { name: 'Justice', color: '#e8c94a' },
  { name: 'Leadership', color: '#5aa5ee' },
  { name: 'Protection', color: '#55b978' },
  { name: 'Pool', color: '#f09ac4' },
  { name: 'Basic', color: '#9fb0c0' },
  { name: 'Hero', color: '#f1f6fb' },
  { name: 'Encounter', color: '#b08ae0' },
] as const;

export const CARD_TYPES = [
  'ally',
  'alter-ego',
  'attachment',
  'environment',
  'event',
  'hero',
  'main scheme',
  'minion',
  'obligation',
  'resource',
  'side scheme',
  'support',
  'treachery',
  'upgrade',
  'villain',
] as const;

export const isCardClassification = (value: string): boolean =>
  CARD_CLASSIFICATIONS.some(classification => classification.name === value);

export const isCardType = (value: string): boolean =>
  (CARD_TYPES as readonly string[]).includes(value);

/** Printed type names, spelled as Cerebro and the card catalog spell them. */
export const IDENTITY_TYPES: ReadonlySet<string> = new Set(['Hero', 'Alter-Ego']);
export const VILLAIN_TYPES: ReadonlySet<string> = new Set(['Villain', 'Leader']);
export const MAIN_SCHEME = 'Main Scheme';
