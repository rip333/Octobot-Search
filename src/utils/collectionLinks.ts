import { isValidBrowseType } from '@/api/routeParams';
import { Card } from '@/models/Card';
import { CARD_CLASSIFICATIONS } from '@/utils/cardVocabulary';
import type { CatalogLists } from '@/utils/catalogStore';

export interface CollectionLink {
  /** Absent when the site has no collection for this value; show it as text. */
  href?: string;
  kind: 'Classification' | 'Type' | 'Set' | 'Pack';
  label: string;
  /** Aspect color, for classifications only. */
  color?: string;
}

/**
 * The collections a card belongs to, as existing browse routes.
 *
 * Cards carry set and pack IDs but not their names. Those come from `lists`;
 * until it has them, the labels say what the link opens. A classification or type without a route keeps its label.
 */
export const collectionLinks = (
  card: Card,
  printing?: Card['Printings'][number],
  { sets, packs }: Pick<CatalogLists, 'sets' | 'packs'> = { sets: [], packs: [] },
): CollectionLink[] => {
  const type = card.Type.toLowerCase();
  const links: CollectionLink[] = [
    {
      href: isValidBrowseType('cl', card.Classification) ? `/cards/cl/${card.Classification}` : undefined,
      kind: 'Classification',
      label: card.Classification,
      color: CARD_CLASSIFICATIONS.find(({ name }) => name === card.Classification)?.color,
    },
    {
      href: isValidBrowseType('type', type) ? `/cards/type/${type}` : undefined,
      kind: 'Type',
      label: card.Type,
    },
  ];

  if (isValidBrowseType('si', printing?.SetId)) {
    const name = sets.find(({ Id }) => Id === printing?.SetId)?.Name;
    links.push({ href: `/cards/si/${printing?.SetId}`, kind: 'Set', label: name ?? 'Rest of this set' });
  }
  if (isValidBrowseType('pi', printing?.PackId)) {
    const name = packs.find(({ Id }) => Id === printing?.PackId)?.Name;
    links.push({ href: `/cards/pi/${printing?.PackId}`, kind: 'Pack', label: name ?? 'Rest of this pack' });
  }
  return links;
};
