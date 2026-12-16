import type { CardSet } from '@/models/CardSet';
import type { EncounterSets } from '@/play/encounterLink';
import { compareCardSets } from './cardCollections';

export interface Encounter {
  villain: CardSet | null;
  /** Sets the villain always uses. They follow the villain and are never chosen by hand. */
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

/** Puts an encounter together. A modular set the villain requires is not also a choice. */
const assemble = (sets: CardSet[], villain: CardSet | null, modulars: CardSet[]): Encounter => {
  const required = byIds(sets, villain?.Requires);
  return { villain, required, modulars: modulars.filter(set => !required.includes(set)) };
};

/** The encounter an address names. Required sets come from the villain, not from the address. */
export const encounterFromIds = (sets: CardSet[], ids: string[]): Encounter => {
  const chosen = byIds(sets, ids);
  return assemble(sets, chosen.find(isVillainSet) ?? null, chosen.filter(isModularSet));
};

/** Picks this villain in place of any other, or clears it when it was already picked. */
export const toggleVillain = (sets: CardSet[], { villain, modulars }: Encounter, picked: CardSet): Encounter =>
  assemble(sets, villain === picked ? null : picked, modulars);

export const toggleModular = (sets: CardSet[], { villain, modulars }: Encounter, picked: CardSet): Encounter =>
  assemble(sets, villain, modulars.includes(picked) ? modulars.filter(set => set !== picked) : [...modulars, picked]);

export const recommendedSets = (sets: CardSet[], { villain }: Encounter): CardSet[] => byIds(sets, villain?.Recommends);

export const addRecommended = (sets: CardSet[], encounter: Encounter): Encounter =>
  assemble(sets, encounter.villain, Array.from(new Set([...encounter.modulars, ...recommendedSets(sets, encounter)])));

export const setsOfEncounter = ({ villain, required, modulars }: Encounter): EncounterSets => ({
  sets: [...(villain ? [villain] : []), ...modulars].map(({ Id }) => Id),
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
