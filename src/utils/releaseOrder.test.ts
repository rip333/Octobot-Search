import { describe, expect, it } from 'vitest';
import { compareRelease } from './releaseOrder';

const IDS = ['01002', '65001', '00001', '01001B', '10003', '01001A', '09040'];
const sorted = (ids: string[], first: 'oldest' | 'newest') => [...ids].sort((a, b) => compareRelease(a, b, first));

describe('compareRelease', () => {
  it('puts the oldest product first and an unnumbered promo last', () => {
    expect(sorted(IDS, 'oldest')).toEqual(['01001A', '01001B', '01002', '09040', '10003', '65001', '00001']);
  });

  it('reverses the products but not the cards inside them', () => {
    expect(sorted(IDS, 'newest')).toEqual(['65001', '10003', '09040', '01001A', '01001B', '01002', '00001']);
  });

  it('keeps community cards in their own number order either way', () => {
    const community = ['202802', '202801b', '202801a'];
    expect(sorted(community, 'oldest')).toEqual(['202801a', '202801b', '202802']);
    expect(sorted(community, 'newest')).toEqual(['202801a', '202801b', '202802']);
  });
});
