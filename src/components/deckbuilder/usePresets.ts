import { useState } from 'react';
import { PoolFilter } from '@/deck/poolFilter';
import { FilterPreset, MAX_PRESETS, cleanPresetName, deletePreset, loadPresets, savePreset, storePresets } from '@/deck/presets';
import type { PresetProps } from './CardPool';

const REFUSED = 'This browser refused to save filters.';

/** The saved filters of this browser, and what last happened to them. */
export const usePresets = (filter: PoolFilter, onFilter: (filter: PoolFilter) => void): PresetProps => {
  const [presets, setPresets] = useState<FilterPreset[]>(loadPresets);
  const [status, setStatus] = useState('');

  return {
    presets,
    status,
    onSave: name => {
      const { presets: next, replaced, full } = savePreset(presets, name, filter);
      if (full) {
        setStatus(`Not saved: ${MAX_PRESETS} saved filters is the most. Delete one first.`);
        return false;
      }
      setPresets(next);
      const label = cleanPresetName(name);
      setStatus(!storePresets(next) ? REFUSED : replaced ? `Updated "${label}".` : `Saved "${label}".`);
      return true;
    },
    onApply: preset => {
      onFilter(preset.filter);
      setStatus(`Using "${preset.name}".`);
    },
    onDelete: name => {
      const next = deletePreset(presets, name);
      setPresets(next);
      setStatus(storePresets(next) ? `Deleted "${name}".` : REFUSED);
    },
  };
};
