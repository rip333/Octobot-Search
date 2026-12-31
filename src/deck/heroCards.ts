import { CatalogCard, Hero } from '@/utils/cardCatalog';
import { IDENTITY_TYPES } from '@/utils/cardVocabulary';

export interface HeroSection { label: string; cards: CatalogCard[] }

/** The printed faces of an identity: its back is a face of its own, because a player reads both. */
const faces = (card: CatalogCard): CatalogCard[] => (card.back && IDENTITY_TYPES.has(card.type)
  ? [card, { ...card, id: card.back === card.id ? card.image : card.back, name: card.backName ?? card.name, type: card.backType ?? card.type, image: card.back, back: null }]
  : [card]);

/** Everything a hero brings to the table, in the order a player looks for it. Empty sections are left out. */
export const heroSections = (hero: Hero): HeroSection[] => [
  { label: 'Identity', cards: hero.setAside.flatMap(faces) },
  { label: 'Hero kit', cards: hero.kit },
  { label: 'Extra deck', cards: hero.extraDeck },
  { label: 'Nemesis set', cards: hero.nemesis },
  { label: 'Obligation', cards: hero.obligations },
].filter(({ cards }) => cards.length > 0);
