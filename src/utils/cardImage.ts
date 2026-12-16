import { canonicalImageSource, R2_IMAGE_ROOT } from '@/api/cardImageSource';
import { Card } from '@/models/Card';

/** Schemes are printed landscape. This depends only on card data, never on viewport width. */
export const isLandscapeType = (type: string): boolean => type.includes('Scheme');

const STAGE_SIDE = /^[0-9]*([A-D])$/;
const ID_ENDS_IN_LETTER = /[a-z]$/i;

const imageId = (card: Card, id: string): string => {
  if (card.Type !== 'Main Scheme' || ID_ENDS_IN_LETTER.test(id)) return id;

  const side = card.Stage?.match(STAGE_SIDE)?.[1];
  return side ? `${id}${side}` : id;
};

const imageUrl = (card: Card, artificialId: string | undefined, showBack: boolean): string => {
  if (showBack && card.BackImageUrl) return card.BackImageUrl;
  if (card.ImageUrl) return card.ImageUrl;

  const id = imageId(card, artificialId || card.Id);
  return `${R2_IMAGE_ROOT}${card.Official ? 'official' : 'unofficial'}/${id}.jpg`;
};

/** The address a browser may load this card's art from, or `null` when there is none. */
export const cardImageSource = (card: Card, artificialId?: string, showBack = false): string | null =>
  canonicalImageSource(imageUrl(card, artificialId, showBack));

/** The same for a catalog image ID, which already carries its side letter. */
export const officialImageSource = (id: string): string | null =>
  canonicalImageSource(`${R2_IMAGE_ROOT}official/${id}.jpg`);
