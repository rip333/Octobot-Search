// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_DECK } from './deck';
import { NO_FILTER, filterPool } from './poolFilter';
import { PRESETS_KEY, deletePreset, loadPresets, parsePresets, savePreset, storePresets } from './presets';

const allies = { ...NO_FILTER, search: 't:ally', scope: 'all' as const, sort: 'cost' as const };

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('filter presets', () => {
  it('saves, recalls after reload and deletes', () => {
    const { presets } = savePreset([], 'Cheap allies', allies);
    expect(storePresets(presets)).toBe(true);
    expect(loadPresets()).toEqual([{ name: 'Cheap allies', filter: allies }]);
    expect(deletePreset(loadPresets(), 'Cheap allies')).toEqual([]);
  });

  it('updates a preset with the same name instead of duplicating it', () => {
    const first = savePreset([], 'Allies', allies).presets;
    const second = savePreset(first, ' allies ', { ...allies, sort: 'name' });
    expect(second.replaced).toBe(true);
    expect(second.presets).toEqual([{ name: 'allies', filter: { ...allies, sort: 'name' } }]);
    expect(savePreset(first, '   ', allies).presets).toBe(first);
  });

  it('drops invalid stored presets and survives unreadable storage', () => {
    expect(parsePresets([{ name: 'ok', filter: allies }, { name: '', filter: allies }, { name: 'bad', filter: { scope: 'x' } }, 'junk', { name: 'OK', filter: allies }]))
      .toEqual([{ name: 'ok', filter: allies }]);
    window.localStorage.setItem(PRESETS_KEY, '{not json');
    expect(loadPresets()).toEqual([]);
  });

  it('reports a browser that refuses writes', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
    expect(storePresets(savePreset([], 'x', allies).presets)).toBe(false);
  });

  it('recomputes against the current hero, even to an empty list', () => {
    const preset = { ...NO_FILTER, aspects: ['Aggression'] };
    expect(filterPool({ ...EMPTY_DECK, aspects: ['Justice'] }, preset)).toEqual([]);
    expect(filterPool({ ...EMPTY_DECK, aspects: ['Aggression'] }, preset).length).toBeGreaterThan(0);
  });
});
