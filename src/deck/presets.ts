import { readStored, writeStored } from '@/utils/browserStorage';
import { PoolFilter, parseFilter } from './poolFilter';

/** A named search, chips and sort. Never holds deck contents or a hero. */
export interface FilterPreset { name: string; filter: PoolFilter }

export const PRESETS_KEY = 'octobot-deck-filters';
export const MAX_PRESET_NAME = 40;
export const MAX_PRESETS = 50;

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
export const cleanPresetName = (name: string): string => name.replace(/\s+/g, ' ').trim().slice(0, MAX_PRESET_NAME);

/** Reads stored presets, dropping any this version cannot use. */
export const parsePresets = (value: unknown): FilterPreset[] => {
  if (!Array.isArray(value)) return [];
  const presets: FilterPreset[] = [];
  for (const item of value) {
    if (typeof item !== 'object' || item === null) continue;
    const { name, filter } = item as Record<string, unknown>;
    const clean = typeof name === 'string' ? cleanPresetName(name) : '';
    const parsed = parseFilter(filter);
    if (clean && parsed && !presets.some(preset => sameName(preset.name, clean))) presets.push({ name: clean, filter: parsed });
  }
  return presets.slice(0, MAX_PRESETS);
};

/** A name already in use is updated in place rather than duplicated. `full` when there is no room for a new one. */
export const savePreset = (presets: FilterPreset[], name: string, filter: PoolFilter): { presets: FilterPreset[]; replaced: boolean; full?: boolean } => {
  const clean = cleanPresetName(name);
  if (!clean) return { presets, replaced: false };
  const at = presets.findIndex(preset => sameName(preset.name, clean));
  if (at >= 0) return { presets: presets.map((preset, index) => (index === at ? { name: clean, filter } : preset)), replaced: true };
  if (presets.length >= MAX_PRESETS) return { presets, replaced: false, full: true };
  return { presets: [...presets, { name: clean, filter }], replaced: false };
};

export const deletePreset = (presets: FilterPreset[], name: string): FilterPreset[] =>
  presets.filter(preset => preset.name !== name);

export const loadPresets = (): FilterPreset[] => parsePresets(readStored(PRESETS_KEY));
export const storePresets = (presets: FilterPreset[]): boolean => writeStored(PRESETS_KEY, presets);
