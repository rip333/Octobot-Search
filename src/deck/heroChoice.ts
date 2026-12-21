import { HEROES, Hero } from '@/utils/cardCatalog';
import { normalizeSearchText } from '@/utils/searchText';
import { identityImage } from './cardCues';

/** Printed card images are 710 by 1030 pixels. */
export const PRINTED = { width: 710, height: 1030 } as const;
/** The square portrait comes from the upper half of the hero side: 515 by 515. */
export const PORTRAIT_SIDE = PRINTED.height / 2;
/** How far the square can move sideways and stay on the card. */
const BAND = PRINTED.width - PORTRAIT_SIDE;

/**
 * Per identity, where the square starts, in printed pixels from the card's left
 * edge (0 to 195). Only entries someone checked against the printed art belong
 * here; every other hero uses the centered square.
 */
export const HERO_FOCUS: Readonly<Record<string, number>> = {};

export interface Portrait {
  image: string | null;
  /** The square's left edge on the printed card; its top is always 0. */
  x: number;
}

/** The hero side's square portrait. Never stretched: only placed and clipped. */
export const portraitOf = (hero: Hero, focus: Readonly<Record<string, number>> = HERO_FOCUS): Portrait => ({
  image: identityImage(hero),
  x: Math.max(0, Math.min(BAND, focus[hero.id] ?? BAND / 2)),
});

/** Placement of the full printed image inside a square box, in percent of the box. */
export const portraitPlacement = ({ x }: Portrait): { width: string; left: string; top: string } => ({
  width: `${((PRINTED.width / PORTRAIT_SIDE) * 100).toFixed(3)}%`,
  left: `${((-x / PORTRAIT_SIDE) * 100).toFixed(3)}%`,
  top: '0%',
});

/** The printed hero name and alter ego, apart. */
export const heroNames = (hero: Hero): { name: string; alterEgo: string | null } => {
  const identity = hero.setAside.find(card => card.type === 'Hero');
  const alterEgo = identity?.backName ?? hero.setAside.find(card => card.type === 'Alter-Ego')?.name ?? null;
  const name = identity?.name ?? hero.label;
  return { name, alterEgo: alterEgo && alterEgo !== name ? alterEgo : null };
};

const SEARCH = new Map(HEROES.map(hero => {
  const { name, alterEgo } = heroNames(hero);
  return [hero.id, normalizeSearchText(`${name} ${alterEgo ?? ''} ${hero.label}`)];
}));

/** Heroes whose name or alter ego holds every word typed, in the usual order. */
export const findHeroes = (query: string, heroes: readonly Hero[] = HEROES): Hero[] => {
  const words = normalizeSearchText(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...heroes];
  return heroes.filter(hero => {
    const text = SEARCH.get(hero.id) ?? normalizeSearchText(hero.label);
    return words.every(word => text.includes(word));
  });
};
