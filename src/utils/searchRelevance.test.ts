import { describe, expect, it } from 'vitest';
import { makeCard } from '@/__tests__/support/makeCard';
import { EMPTY_CARD_FILTERS, filterAndSortCards } from './cardFilters';
import { MAX_EXCERPT_CHARACTERS, createMatchExplainer } from './searchRelevance';

const BY_RELEVANCE = { ...EMPTY_CARD_FILTERS, sortBy: 'relevance' as const };

describe('relevance order', () => {
  const exact = makeCard({ Id: '900', Name: 'Web' });
  const prefix = makeCard({ Id: '800', Name: 'Web-Shooter' });
  const name = makeCard({ Id: '700', Name: 'Tangled Web' });
  const subname = makeCard({ Id: '600', Subname: 'Web Warrior' });
  const trait = makeCard({ Id: '500', Traits: ['Web-Warrior'] });
  const rules = makeCard({ Id: '400', Rules: 'Place 1 web counter here.' });

  it('ranks exact name, prefix, name, subname, trait, then rules text', () => {
    const shuffled = [rules, name, trait, exact, subname, prefix];
    expect(filterAndSortCards(shuffled, BY_RELEVANCE, 'web').map(card => card.Id))
      .toEqual(['900', '800', '700', '600', '500', '400']);
  });

  it.each([
    ['energy barrier', 'Energy Barrier'],
    ['SPIDER-MAN', 'Spider-Man'],
    ['spider man', 'Spider-Man'],
    ['shield', 'S.H.I.E.L.D.'],
  ])('puts the exact name first for %j despite case and punctuation', (search, Name) => {
    const cards = [makeCard({ Id: '1', Name: `${Name} Extra` }), makeCard({ Id: '2', Name })];
    expect(filterAndSortCards(cards, BY_RELEVANCE, search)[0].Name).toBe(Name);
  });

  it('prefers cards covering more terms within a tier, as partial matches need', () => {
    const cards = [
      makeCard({ Id: '1', Name: 'Iron Man' }),
      makeCard({ Id: '2', Name: 'Ant-Man', Rules: 'A spidr appears.' }),
    ];
    expect(filterAndSortCards(cards, BY_RELEVANCE, 'spidr man').map(card => card.Id)).toEqual(['2', '1']);
  });

  it('does not count a repeated term twice', () => {
    const cards = [makeCard({ Id: '2', Name: 'Big Man' }), makeCard({ Id: '1', Name: 'Old Man' })];
    expect(filterAndSortCards(cards, BY_RELEVANCE, 'man man').map(card => card.Id)).toEqual(['1', '2']);
  });

  it('breaks ties by numeric card ID and never mutates its input', () => {
    const cards = Object.freeze(['10', '9', '2b', '2a'].map(Id => makeCard({ Id, Name: 'Web' })));
    expect(filterAndSortCards(cards as never, BY_RELEVANCE, 'web').map(card => card.Id))
      .toEqual(['2a', '2b', '9', '10']);
    expect(cards.map(card => card.Id)).toEqual(['10', '9', '2b', '2a']);
  });

  it('survives cards with missing optional fields', () => {
    const bare = makeCard({ Id: '1', Rules: undefined, Subname: undefined as never, Traits: undefined as never });
    expect(filterAndSortCards([bare], BY_RELEVANCE, 'web')).toHaveLength(1);
    expect(createMatchExplainer('web')(bare)).toBeNull();
  });
});

describe('match explanations', () => {
  const explain = (search: string, overrides: Parameters<typeof makeCard>[0]) =>
    createMatchExplainer(search)(makeCard(overrides));

  it('needs no excerpt for a name match', () => {
    expect(explain('web', { Id: '1', Name: 'Web' })).toEqual({ label: 'Exact name' });
    expect(explain('web', { Id: '1', Name: 'Web-Shooter' })).toEqual({ label: 'Name match' });
  });

  it('shows the matching subname or only the matching traits', () => {
    expect(explain('parker', { Id: '1', Subname: 'Peter Parker' })).toEqual({ label: 'Subname', excerpt: 'Peter Parker' });
    expect(explain('shield', { Id: '1', Traits: ['Spy', 'S.H.I.E.L.D.'] })).toEqual({ label: 'Trait', excerpt: 'S.H.I.E.L.D.' });
  });

  it('centers a bounded rules excerpt on the first match and marks both cuts', () => {
    const filler = 'lorem ipsum dolor '.repeat(12);
    const excerpt = explain('stun', { Id: '1', Rules: `${filler}stun an enemy ${filler}` })?.excerpt ?? '';

    expect(excerpt).toContain('stun an enemy');
    expect(excerpt.startsWith('…') && excerpt.endsWith('…')).toBe(true);
    expect(excerpt.length).toBeLessThanOrEqual(MAX_EXCERPT_CHARACTERS + 2);
    expect(excerpt).not.toMatch(/^…(orem|psum|olor)/);
  });

  it('keeps short rules whole and leaves markup as literal text', () => {
    expect(explain('draw', { Id: '1', Rules: '<b>Draw</b>\n1 card {p}.' })?.excerpt).toBe('<b>Draw</b> 1 card {p}.');
  });
});
