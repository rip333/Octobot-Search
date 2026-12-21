// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NO_FILTER } from './poolFilter';
import { MAX_PRESETS, PRESETS_KEY, deletePreset, loadPresets, parsePresets, savePreset, storePresets } from './presets';

const allies = { ...NO_FILTER, search: 't:ally', sort: 'cost' as const };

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

  it('refuses one more than it can keep, never dropping an old one, but still updates by name', () => {
    const full = Array.from({ length: MAX_PRESETS }, (_, index) => ({ name: `Filter ${index}`, filter: allies }));
    expect(savePreset(full, 'One more', allies)).toEqual({ presets: full, replaced: false, full: true });
    const updated = savePreset(full, 'filter 0', NO_FILTER);
    expect(updated.replaced).toBe(true);
    expect(updated.presets).toHaveLength(MAX_PRESETS);
    expect(updated.presets[0].filter).toEqual(NO_FILTER);
  });

  it('drops invalid stored presets and survives unreadable storage', () => {
    expect(parsePresets([{ name: 'ok', filter: allies }, { name: '', filter: allies }, { name: 'bad', filter: { sort: 'x' } }, 'junk', { name: 'OK', filter: allies }]))
      .toEqual([{ name: 'ok', filter: allies }]);
    window.localStorage.setItem(PRESETS_KEY, '{not json');
    expect(loadPresets()).toEqual([]);
  });

  it('reports a browser that refuses writes', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
    expect(storePresets(savePreset([], 'x', allies).presets)).toBe(false);
  });
});
