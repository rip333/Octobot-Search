import { describe, expect, it } from 'vitest';
import { ASPECTS, BASIC, CatalogCard, catalogCard, heroById } from '@/utils/cardCatalog';
import {
  SET_MARKS, aspectColor, costFace, costName, identityImage, printedCost, resourceName, resourceTokens, setMarkFor,
} from './cardCues';

const card = (id: string): CatalogCard => catalogCard(id) as CatalogCard;

describe('printed card cues', () => {
  it('colors all six player aspects, including the catalog spelling of Pool', () => {
    const colors = [...ASPECTS, BASIC].map(aspectColor);
    expect(colors.every(color => /^#[0-9a-f]{6}$/.test(color ?? ''))).toBe(true);
    expect(new Set(colors).size).toBe(6);
    expect(aspectColor("'Pool")).toBe(aspectColor('Pool'));
    expect(aspectColor('Nonsense')).toBeNull();
  });

  it('tells a zero cost, a printed X and no cost apart', () => {
    expect(printedCost(0)).toEqual({ kind: 'fixed', value: 0 });
    expect(printedCost(-1)).toEqual({ kind: 'variable' });
    expect(printedCost(null)).toEqual({ kind: 'none' });
    expect([costFace(0), costFace(-1), costFace(null)]).toEqual(['0', 'X', '']);
    expect([costName(3), costName(-1), costName(null)]).toEqual(['Cost 3', 'Cost X', 'No cost']);
  });

  it('reads catalog X costs, zero costs and resources without a cost', () => {
    expect(costFace(card('58018').cost)).toBe('X');
    expect(costFace(card('01069').cost)).toBe('0');
    expect(costFace(card('01088').cost)).toBe('');
  });

  it('repeats resource icons in printed order', () => {
    expect(resourceTokens('pme')).toBe('{p}{m}{e}');
    expect(resourceTokens('eee')).toBe('{e}{e}{e}');
    expect(resourceTokens('')).toBe('');
    expect(resourceName('ww')).toBe('Resources: Wild, Wild');
    expect(resourceName('')).toBe('No resources');
    expect(resourceTokens(card('40043').resources)).toBe('{p}{m}{e}');
  });

  it('finds the hero side art for an identity', () => {
    expect(identityImage(heroById('spider_man')!)).toBe('01001A');
  });

  it('shows set marks only for verified sets', () => {
    const kit = card('01002');
    expect(setMarkFor(kit)).toBeNull();
    expect(setMarkFor(card('01050'))).toBeNull();
    const marks = { spider_man: { label: 'Spider-Man', color: null } };
    expect(setMarkFor(kit, marks)).toEqual({ label: 'Spider-Man', color: null });
    expect(setMarkFor({ ...kit, set: 'toString' }, marks)).toBeNull();
    expect(Object.keys(SET_MARKS)).toEqual([]);
  });

  it('treats a reprint as its original', () => {
    expect(card('03012').id).toBe('01066');
  });
});
