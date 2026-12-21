import { describe, expect, it } from 'vitest';
import { CatalogCard, catalogCard } from '@/utils/cardCatalog';
import { UNTAGGED, analyze, groupEntries, groupKeys } from './analysis';

const card = (id: string) => catalogCard(id) as CatalogCard;
const fake = (patch: Partial<CatalogCard>): CatalogCard => ({ ...card('01087'), ...patch });

describe('deck grouping', () => {
  it('puts a double-resource card in one resource group and a two-trait card in both trait groups', () => {
    expect(groupKeys(fake({ resources: 'ee' }), 'resource')).toEqual(['Energy']);
    expect(groupKeys(fake({ resources: 'pme' }), 'resource')).toEqual(['Physical', 'Mental', 'Energy']);
    expect(groupKeys(fake({ traits: ['Attack', 'Skill'] }), 'trait')).toEqual(['Attack', 'Skill']);
    expect(groupKeys(fake({}), 'tag', {})).toEqual([UNTAGGED]);
    expect(groupKeys(fake({}), 'cost')).toEqual(['2']);
    expect(groupKeys(fake({ cost: -1 }), 'cost')).toEqual(['X']);
    expect(groupKeys(fake({ cost: null }), 'cost')).toEqual(['No cost']);
  });

  it('repeats rows across groups without changing the total', () => {
    const entries = [{ card: fake({ id: 'A', traits: ['Attack', 'Skill'] }), copies: 2 }, { card: fake({ id: 'B', traits: [] }), copies: 1 }];
    const groups = groupEntries(entries, 'trait');
    expect(groups.map(({ key, copies }) => [key, copies])).toEqual([['Attack', 2], ['Skill', 2], ['No traits', 1]]);
    expect(analyze(entries).copies).toBe(3);
  });

  it('orders cost groups by printed cost, with X and no cost last', () => {
    const entries = [null, -1, 7, 0].map((cost, index) => ({ card: fake({ id: String(index), cost }), copies: 1 }));
    expect(groupEntries(entries, 'cost').map(({ key }) => key)).toEqual(['0', '5+', 'X', 'No cost']);
  });

  it('groups by tag, with untagged cards last', () => {
    const entries = [{ card: fake({ id: 'A' }), copies: 1 }, { card: fake({ id: 'B' }), copies: 1 }];
    expect(groupEntries(entries, 'tag', { A: ['ramp', 'core'] }).map(({ key }) => key)).toEqual(['core', 'ramp', UNTAGGED]);
  });
});

describe('deck analysis', () => {
  it('is empty for no cards', () => {
    const empty = analyze([]);
    expect(empty.copies).toBe(0);
    expect(empty.averageCost).toEqual({ total: 0, denominator: 0, average: null });
  });

  it('keeps unknown costs out of the average', () => {
    const result = analyze([
      { card: fake({ id: 'A', cost: null }), copies: 2 },
      { card: fake({ id: 'B', cost: -1 }), copies: 1 },
    ]);
    expect(result.averageCost.average).toBeNull();
    expect([result.noCost, result.variableCost]).toEqual([2, 1]);
  });

  it('weights by copies and counts every printed icon, matching a hand count', () => {
    const result = analyze([
      { card: fake({ id: 'A', cost: 2, resources: 'ee', type: 'Event', aspect: 'Justice', traits: ['Attack'] }), copies: 3 },
      { card: fake({ id: 'B', cost: 0, resources: 'p', type: 'Ally', aspect: 'Basic', traits: ['Attack', 'Avenger'] }), copies: 1 },
      { card: fake({ id: 'C', cost: null, resources: 'w', type: 'Resource', aspect: 'Basic', traits: [] }), copies: 1 },
    ]);
    expect(result.copies).toBe(5);
    expect(result.averageCost).toEqual({ total: 6, denominator: 4, average: 1.5 });
    expect(Object.fromEntries(result.byResource.map(({ key, count }) => [key, count]))).toEqual({ Physical: 1, Mental: 0, Energy: 6, Wild: 1 });
    expect(Object.fromEntries(result.byCost.map(({ key, count }) => [key, count]))).toMatchObject({ 0: 1, 2: 3, 'No cost': 1, X: 0 });
    expect(result.byTrait.slice(0, 2)).toEqual([{ key: 'Attack', count: 4 }, { key: 'Avenger', count: 1 }]);
    expect(result.byType.map(({ key }) => key)).toEqual(['Ally', 'Event', 'Resource']);
    expect(result.byAspect).toEqual([{ key: 'Basic', count: 2 }, { key: 'Justice', count: 3 }]);
  });
});
