import { describe, expect, it } from 'vitest';
import { makeCard } from '@/__tests__/support/makeCard';
import { parseBrowseRoute } from '@/api/routeParams';
import { collectionLinks } from './collectionLinks';

const UUID = '00000000-0000-4000-8000-000000000001';
const printing = {
  ArtificialId: '1', PackId: UUID, PackNumber: '1', SetId: UUID, SetNumber: '1', UniqueArt: true,
};

describe('collectionLinks', () => {
  it('only produces links the browse route accepts', () => {
    const links = collectionLinks(makeCard({ Id: '1', Classification: 'Encounter', Type: 'Side Scheme' }), printing);
    expect(links.map(({ href }) => href)).toEqual([
      '/cards/cl/Encounter', '/cards/type/side scheme', `/cards/si/${UUID}`, `/cards/pi/${UUID}`,
    ]);
    for (const { href } of links) {
      const [, , filter, type] = href!.split('/');
      expect(parseBrowseRoute(filter, type), href).not.toBeNull();
    }
  });

  it('keeps the label but no link for values without a collection', () => {
    const links = collectionLinks(makeCard({ Id: '1', Classification: 'Unheard Of', Type: 'Gizmo' }), { ...printing, SetId: '', PackId: '' });
    expect(links.map(({ href, label }) => [label, href])).toEqual([
      ['Classification: Unheard Of', undefined], ['Type: Gizmo', undefined],
    ]);
  });

  it('names the set and pack once the lists are known', () => {
    const lists = {
      sets: [{ Id: UUID, Name: 'Rhino', Type: 'Villain Set' }],
      packs: [{ Id: UUID, Name: 'Core Set', Number: '1' }],
    };
    const labels = collectionLinks(makeCard({ Id: '1' }), printing, lists).map(({ label }) => label);
    expect(labels.slice(-2)).toEqual(['Set: Rhino', 'Pack: Core Set']);
  });
});
