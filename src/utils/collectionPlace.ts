import type { BrowseFilter } from '@/api/routeParams';
import type { CardSet } from '@/models/CardSet';
import { browseGroupId, compareCardPacks, compareCardSets } from './cardCollections';
import { CARD_CLASSIFICATIONS, CARD_TYPES } from './cardVocabulary';
import type { CatalogLists } from './catalogStore';

export interface CollectionNeighbor {
  href: string;
  name: string;
}

export interface CollectionPlace {
  /** The collection's own name, or what kind of list it is while its name is unknown. */
  title: string;
  /** The homepage group it belongs to, when known. */
  group: { label: string; href: string } | null;
  /** One-based position among `total` collections in that group. */
  position: number;
  total: number;
  previous?: CollectionNeighbor;
  next?: CollectionNeighbor;
}

const unknownPlace = (title: string): CollectionPlace => ({ title, group: null, position: 0, total: 0 });

const placeAt = (
  items: CollectionNeighbor[],
  index: number,
  groupLabel: string,
  title = items[index].name,
  groupHref = `/#${browseGroupId(groupLabel)}`,
): CollectionPlace => ({
  title,
  // "Hero Set" names one set; the way back leads to all of them.
  group: { label: groupLabel.replace(/ Set$/, ' Sets'), href: groupHref },
  position: index + 1,
  total: items.length,
  previous: items[index - 1],
  next: items[index + 1],
});

const capitalize = (text: string) => text.replace(/\b\w/g, character => character.toUpperCase());

const placeOfSet = <T extends CardSet>(
  sets: T[],
  isCurrent: (set: T) => boolean,
  hrefOf: (set: T) => string,
  unknownTitle: string,
  groupHref?: string,
): CollectionPlace => {
  const found = sets.find(isCurrent);
  if (!found) return unknownPlace(unknownTitle);

  const group = sets.filter(set => set.Type === found.Type).sort(compareCardSets);
  return placeAt(
    group.map(set => ({ href: hrefOf(set), name: set.Name })),
    group.indexOf(found),
    found.Type,
    found.Name,
    groupHref,
  );
};

/** Where a `/cards/[filter]/[type]` page sits among the homepage's groups. */
export const placeOfCollection = (
  filter: BrowseFilter,
  type: string,
  { sets, packs, unofficialSets }: CatalogLists,
): CollectionPlace => {
  switch (filter) {
    case 'cl': {
      const items = CARD_CLASSIFICATIONS.map(({ name }) => ({ href: `/cards/cl/${name}`, name }));
      const index = items.findIndex(({ name }) => name === type);
      return index < 0 ? unknownPlace(`${type} cards`) : placeAt(items, index, 'Classifications', `${type} cards`);
    }
    case 'type': {
      const items = CARD_TYPES.map(name => ({ href: `/cards/type/${name}`, name: capitalize(name) }));
      const index = CARD_TYPES.findIndex(name => name === type);
      const title = `${capitalize(type)} cards`;
      return index < 0 ? unknownPlace(title) : placeAt(items, index, 'Types', title);
    }
    case 'pi': {
      const ordered = [...packs].sort(compareCardPacks);
      const index = ordered.findIndex(({ Id }) => Id === type);
      if (index < 0) return unknownPlace('Cards in this pack');
      return placeAt(ordered.map(({ Id, Name }) => ({ href: `/cards/pi/${Id}`, name: Name })), index, 'Packs');
    }
    case 'si':
      return placeOfSet(sets, set => set.Id === type, set => `/cards/si/${set.Id}`, 'Cards in this set');
    case 'usi':
    case 'ms':
      return placeOfSet(
        unofficialSets,
        set => set.Source === filter && set.Id === type,
        set => `/cards/${set.Source}/${set.Id}`,
        'Cards in this community set',
        '/?origin=unofficial',
      );
  }
};
