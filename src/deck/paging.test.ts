import { describe, expect, it } from 'vitest';
import { clampPage, pageOf, paginate, rangeText } from './paging';

describe('pages that fit the space', () => {
  it('fills each page without going over', () => {
    expect(paginate([40, 40, 40, 40, 40], 100)).toEqual([[0, 2], [2, 4], [4, 5]]);
    expect(paginate([32, 44, 44, 32, 44], 120)).toEqual([[0, 3], [3, 5]]);
  });

  it('keeps an item taller than the space on a page of its own', () => {
    expect(paginate([40, 300, 40], 100)).toEqual([[0, 1], [1, 2], [2, 3]]);
  });

  it('shows everything before the space is measured', () => {
    expect(paginate([40, 40, 40], 0)).toEqual([[0, 3]]);
    expect(paginate([40, 40, 40], Number.NaN)).toEqual([[0, 3]]);
  });

  it('has one empty page for an empty list', () => {
    expect(paginate([], 400)).toEqual([[0, 0]]);
    expect(rangeText([0, 0], 0)).toBe('None');
  });

  it('finds the page of an item and keeps page numbers in range', () => {
    const pages = paginate([40, 40, 40, 40, 40], 100);
    expect(pageOf(pages, 0)).toBe(0);
    expect(pageOf(pages, 3)).toBe(1);
    expect(pageOf(pages, 4)).toBe(2);
    expect(pageOf(pages, 99)).toBe(2);
    expect(clampPage(pages, 7)).toBe(2);
    expect(clampPage(pages, -1)).toBe(0);
  });

  it('names the range shown', () => {
    expect(rangeText([20, 40], 344)).toBe('21–40 of 344');
  });
});
