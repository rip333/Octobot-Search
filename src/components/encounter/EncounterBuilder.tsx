import React, { useState } from 'react';
import { useRouter } from 'next/router';
import { Check, X } from '@phosphor-icons/react';
import browseStyles from '@/components/browse/Browse.module.css';
import Loading from '@/components/loading/Loading';
import PillGroup from '@/components/pill-group/PillGroup';
import type { CardSet } from '@/models/CardSet';
import { MAX_ENCOUNTER_SETS, encounterLink, readEncounter } from '@/play/encounterLink';
import { useCatalog } from '@/utils/catalogStore';
import {
  Encounter,
  addRecommended,
  encounterFromIds,
  encounterGroups,
  isDifficultySet,
  isVillainSet,
  modularCount,
  recommendedSets,
  setsOfEncounter,
  toggleModular,
  toggleVillain,
  villainLabel,
} from '@/utils/encounter';
import { nameMatcher } from '@/utils/nameMatcher';
import styles from './EncounterBuilder.module.css';

interface SetPillProps {
  label: string;
  selected: boolean;
  /** A short reason beside the name: "Required" or "Recommended". */
  note?: string;
  locked?: boolean;
  onToggle: () => void;
}

const SetPill: React.FC<SetPillProps> = ({ label, selected, note, locked = false, onToggle }) => (
  <li>
    <button
      type="button"
      className={styles.pill}
      aria-pressed={selected}
      aria-disabled={locked || undefined}
      onClick={locked ? undefined : onToggle}
    >
      {selected && <Check size={14} weight="bold" aria-hidden="true" />}
      <span>{label}</span>
      {note && <span className={styles.note}>{note}</span>}
    </button>
  </li>
);

/** Picks any villains and modular sets. The address holds the choice, so this keeps no copy of it. */
const EncounterBuilder: React.FC = () => {
  const router = useRouter();
  const { sets, status } = useCatalog();
  const [findText, setFindText] = useState('');
  const [copied, setCopied] = useState<{ link: string; worked: boolean } | null>(null);
  const [overLimit, setOverLimit] = useState(false);

  if (!router.isReady || status === 'loading') return <Loading />;
  // A homepage built during an outage supplies an empty list.
  if (!sets.some(isVillainSet)) {
    return <p role="alert" className={browseStyles.unavailable}>Card sets could not be loaded right now. Please try again later.</p>;
  }

  const encounter = encounterFromIds(sets, readEncounter(router.query)?.sets ?? []);
  const { villains: picked, required, modulars } = encounter;
  const recommended = recommendedSets(sets, encounter);
  const link = encounterLink(setsOfEncounter(encounter));
  const needed = modularCount(encounter);
  const counted = modulars.filter(set => !isDifficultySet(set)).length;

  const change = (next: Encounter) => {
    const ids = setsOfEncounter(next);
    const tooMany = ids.sets.length + ids.aside.length > MAX_ENCOUNTER_SETS;
    setOverLimit(tooMany);
    if (!tooMany) void router.replace(encounterLink(ids), undefined, { shallow: true, scroll: false });
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${link}`);
      setCopied({ link, worked: true });
    } catch {
      setCopied({ link, worked: false });
    }
  };

  const matches = nameMatcher(findText);
  const all = encounterGroups(sets, recommended);
  const villains = all.villains.filter(set => matches(villainLabel(sets, set)));
  const modularSets = all.modulars.filter(({ Name }) => matches(Name));
  const difficulty = all.difficulty.filter(({ Name }) => matches(Name));
  const matchCount = villains.length + modularSets.length + difficulty.length;

  const modularPill = (set: CardSet) => {
    const locked = required.includes(set);
    return (
      <SetPill
        key={set.Id}
        label={set.Name}
        selected={locked || modulars.includes(set)}
        locked={locked}
        note={locked ? 'Required' : recommended.includes(set) ? 'Recommended' : undefined}
        onToggle={() => change(toggleModular(sets, encounter, set))}
      />
    );
  };

  return (
    <>
      <h1 className={styles.title}>Encounter builder</h1>

      <section aria-label="Your encounter" className={styles.summary}>
        <div className={styles.chosen}>
          {picked.length > 0
            ? <h2>{picked.map(set => villainLabel(sets, set)).join(' + ')}</h2>
            : <h2 className={styles.empty}>Pick a villain</h2>}
          <p>
            {needed > 0
              ? `${counted} of ${needed} modular ${needed === 1 ? 'set' : 'sets'}`
              : `${counted} modular ${counted === 1 ? 'set' : 'sets'}`}
          </p>
          {recommended.some(set => !modulars.includes(set)) && (
            <button type="button" onClick={() => change(addRecommended(sets, encounter))}>Use recommended</button>
          )}
        </div>

        {required.length > 0 && (
          <p className={styles.required}>Always included, in separate piles: {required.map(({ Name }) => Name).join(', ')}</p>
        )}
        {(picked.length > 0 || modulars.length > 0) && (
          <ul className={styles.picked} aria-label="Chosen sets">
            {[
              ...picked.map(set => ({ set, label: villainLabel(sets, set), toggle: toggleVillain })),
              ...modulars.map(set => ({ set, label: set.Name, toggle: toggleModular })),
            ].map(({ set, label, toggle }) => (
              <li key={set.Id}>
                <button type="button" aria-label={`Remove ${label}`} onClick={() => change(toggle(sets, encounter, set))}>
                  {label} <X size={12} weight="bold" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.primary}
            disabled={picked.length === 0}
            onClick={() => void router.push(`/play?add=${encodeURIComponent(link)}`)}
          >
            Play this encounter
          </button>
          <button type="button" disabled={picked.length === 0} onClick={copy}>Copy link</button>
          {(picked.length > 0 || modulars.length > 0) && (
            <button type="button" onClick={() => change({ villains: [], required: [], modulars: [] })}>Clear</button>
          )}
          <p role="status">
            {overLimit
              ? `A link holds at most ${MAX_ENCOUNTER_SETS} sets. Remove one first.`
              : copied?.link === link && (copied.worked
                ? 'Copied. Paste it into Add cards in the play area.'
                : 'Your browser blocked copying. Copy this page’s address instead.')}
          </p>
        </div>
      </section>

      <div className={browseStyles.find}>
        <label htmlFor="find-set">Find a set</label>
        <input
          id="find-set"
          type="search"
          autoComplete="off"
          maxLength={60}
          value={findText}
          onChange={event => setFindText(event.target.value)}
        />
        <p role="status">
          {findText.trim() !== '' && (matchCount === 0 ? 'Nothing matches' : `${matchCount} ${matchCount === 1 ? 'match' : 'matches'}`)}
        </p>
      </div>

      <div className={styles.groups}>
        <PillGroup id="encounter-villain" title="Villains and scenarios" count={villains.length}>
          {villains.map(set => (
            <SetPill
              key={set.Id}
              label={villainLabel(sets, set)}
              selected={picked.includes(set)}
              onToggle={() => change(toggleVillain(sets, encounter, set))}
            />
          ))}
        </PillGroup>
        <PillGroup id="encounter-modular" title="Modular sets" count={modularSets.length}>{modularSets.map(modularPill)}</PillGroup>
        <PillGroup id="encounter-difficulty" title="Standard and Expert" count={difficulty.length}>{difficulty.map(modularPill)}</PillGroup>
      </div>
    </>
  );
};

export default EncounterBuilder;
