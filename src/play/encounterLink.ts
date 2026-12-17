import { isValidBrowseType } from '@/api/routeParams';
import type { RouteQuery } from '@/utils/filterQuery';

/** Keeps the address, and the single Cerebro query behind it, a safe length. */
export const MAX_ENCOUNTER_SETS = 40;

export interface EncounterSets {
  /** Villains first, then modular sets: dealt as each villain, its schemes, and one encounter deck. */
  sets: string[];
  /** Sets the villains require. Scenarios use them differently, so each keeps its own piles. */
  aside: string[];
}

/** The page address for an encounter. It opens the builder, and the play area imports it. */
export const encounterLink = ({ sets, aside }: EncounterSets): string => {
  // Set IDs are UUIDs, so nothing here needs escaping.
  const query = [
    ...(sets.length > 0 ? [`sets=${sets.join(',')}`] : []),
    ...(aside.length > 0 ? [`aside=${aside.join(',')}`] : []),
  ].join('&');
  return query ? `/encounter?${query}` : '/encounter';
};

const readIds = (value: RouteQuery[string]): string[] =>
  Array.from(new Set((typeof value === 'string' ? value : '').toLowerCase().split(',').filter(Boolean)));

/** The sets an address names, or `null` when it names none, too many, or anything that is not a set ID. */
export const readEncounter = (query: RouteQuery): EncounterSets | null => {
  const aside = readIds(query.aside);
  const sets = readIds(query.sets).filter(id => !aside.includes(id));
  const ids = [...sets, ...aside];
  return sets.length > 0 && ids.length <= MAX_ENCOUNTER_SETS && ids.every(id => isValidBrowseType('si', id))
    ? { sets, aside } : null;
};
