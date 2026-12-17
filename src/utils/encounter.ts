import type { CardSet } from '@/models/CardSet';
import type { EncounterSets } from '@/play/encounterLink';
import { compareCardSets } from './cardCollections';

export interface Encounter {
  /** Villains and scenarios, in the order they were picked. Fear No Evil plays an underling with a scenario. */
  villains: CardSet[];
  /** Sets the villains always use. They follow the villains and are never chosen by hand. */
  required: CardSet[];
  /** Chosen modular sets, including Standard and Expert, in the order they were picked. */
  modulars: CardSet[];
}

export const isVillainSet = ({ Type }: CardSet): boolean => Type === 'Villain Set';
export const isModularSet = ({ Type }: CardSet): boolean => Type === 'Modular Set';
/** Cerebro files Standard and Expert sets as modular, but every scenario counts them apart. */
export const isDifficultySet = (set: CardSet): boolean => isModularSet(set) && /^(Standard|Expert)\b/.test(set.Name);

const byIds = (sets: CardSet[], ids: string[] = []): CardSet[] =>
  ids.flatMap(id => sets.find(set => set.Id === id) ?? []);

/** The sets any of the villains names, each once. */
const namedBy = (sets: CardSet[], villains: CardSet[], list: 'Requires' | 'Recommends'): CardSet[] =>
  byIds(sets, Array.from(new Set(villains.flatMap(villain => villain[list] ?? []))));

const toggled = (chosen: CardSet[], picked: CardSet): CardSet[] =>
  (chosen.includes(picked) ? chosen.filter(set => set !== picked) : [...chosen, picked]);

/** Puts an encounter together. A modular set a villain requires is not also a choice. */
const assemble = (sets: CardSet[], villains: CardSet[], modulars: CardSet[]): Encounter => {
  const required = namedBy(sets, villains, 'Requires');
  return { villains, required, modulars: modulars.filter(set => !required.includes(set)) };
};

/** The encounter an address names. Required sets come from the villains, not from the address. */
export const encounterFromIds = (sets: CardSet[], ids: string[]): Encounter => {
  const chosen = byIds(sets, ids);
  return assemble(sets, chosen.filter(isVillainSet), chosen.filter(isModularSet));
};

export const toggleVillain = (sets: CardSet[], { villains, modulars }: Encounter, picked: CardSet): Encounter =>
  assemble(sets, toggled(villains, picked), modulars);

export const toggleModular = (sets: CardSet[], { villains, modulars }: Encounter, picked: CardSet): Encounter =>
  assemble(sets, villains, toggled(modulars, picked));

export const recommendedSets = (sets: CardSet[], { villains, required }: Encounter): CardSet[] =>
  namedBy(sets, villains, 'Recommends').filter(set => !required.includes(set));

/** How many modular sets the villains call for together; 0 when none says. */
export const modularCount = ({ villains }: Encounter): number => villains.reduce((sum, { Modulars }) => sum + (Modulars ?? 0), 0);

export const addRecommended = (sets: CardSet[], encounter: Encounter): Encounter =>
  assemble(sets, encounter.villains, Array.from(new Set([...encounter.modulars, ...recommendedSets(sets, encounter)])));

export const setsOfEncounter = ({ villains, required, modulars }: Encounter): EncounterSets => ({
  sets: [...villains, ...modulars].map(({ Id }) => Id),
  aside: required.map(({ Id }) => Id),
});

/** Names the sets a villain requires when another villain set has the same name, as both Unus sets do. */
export const villainLabel = (sets: CardSet[], villain: CardSet): string => {
  const shared = sets.filter(set => isVillainSet(set) && set.Name === villain.Name).length > 1;
  const required = byIds(sets, villain.Requires).map(({ Name }) => Name).join(', ');
  return shared && required ? `${villain.Name} (${required})` : villain.Name;
};

/** Villains, modular sets with the recommended ones first, then Standard and Expert. */
export const encounterGroups = (sets: CardSet[], recommended: CardSet[]) => {
  const sorted = [...sets].sort(compareCardSets);
  const modular = sorted.filter(set => isModularSet(set) && !isDifficultySet(set));
  return {
    villains: sorted.filter(isVillainSet),
    modulars: [...modular.filter(set => recommended.includes(set)), ...modular.filter(set => !recommended.includes(set))],
    difficulty: sorted.filter(isDifficultySet),
  };
};
