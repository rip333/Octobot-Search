import { Hero } from '@/utils/cardCatalog';

/** The printed hero name and alter ego, apart. */
export const heroNames = (hero: Hero): { name: string; alterEgo: string | null } => {
  const identity = hero.setAside.find(card => card.type === 'Hero');
  const alterEgo = identity?.backName ?? hero.setAside.find(card => card.type === 'Alter-Ego')?.name ?? null;
  const name = identity?.name ?? hero.label;
  return { name, alterEgo: alterEgo && alterEgo !== name ? alterEgo : null };
};
