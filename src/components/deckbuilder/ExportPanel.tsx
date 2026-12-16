import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Deck } from '@/deck/deck';
import { formatDeckText } from '@/deck/deckText';
import { formatMarvelCdbText } from '@/deck/marvelCdbText';
import styles from './Deckbuilder.module.css';

const SIMULATOR_URL = 'https://play.marvelsimulator.com/decks';
const MARVELCDB_URL = 'https://marvelcdb.com/deck/import';

interface CopyTargetProps {
  /** Finishes "Copy for" and "Text for". */
  name: string;
  text: string;
  link: { href: string; label: string };
  next: string;
  children?: React.ReactNode;
}

const CopyTarget: React.FC<CopyTargetProps> = ({ name, text, link, next, children }) => {
  const [copied, setCopied] = useState<{ text: string; worked: boolean } | null>(null);
  const status = copied?.text === text ? copied : null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied({ text, worked: true });
    } catch {
      setCopied({ text, worked: false });
    }
  };

  return (
    <div className={styles.target}>
      <div className={styles.row}>
        <button type="button" className={styles.primary} onClick={copy} disabled={!text}>Copy for {name}</button>
        <a href={link.href} target="_blank" rel="noopener noreferrer">{link.label}</a>
      </div>
      <p role="status">
        {status?.worked && `Copied. ${next}`}
        {status && !status.worked && 'Your browser blocked copying. Select the text below and copy it.'}
      </p>
      {children}
      {text && (
        <details>
          <summary>Text for {name}</summary>
          <textarea readOnly value={text} rows={8} aria-label={`Text for ${name}`} onFocus={event => event.target.select()} />
        </details>
      )}
    </div>
  );
};

const ExportPanel: React.FC<{ deck: Deck; heroLabel: string | null }> = ({ deck, heroLabel }) => {
  const simulator = useMemo(() => formatDeckText(deck), [deck]);
  const marvelCdb = useMemo(() => formatMarvelCdbText(deck), [deck]);

  return (
    <section aria-labelledby="export-heading" className={styles.export}>
      <h2 id="export-heading">Export</h2>
      <CopyTarget
        name="MarvelCDB"
        text={marvelCdb.text}
        link={{ href: MARVELCDB_URL, label: 'Open MarvelCDB import' }}
        next="Sign in to MarvelCDB, paste it on the import page, press Parse, then save the deck."
      >
        {!heroLabel && <p>Choose a hero first. MarvelCDB needs one.</p>}
        {marvelCdb.leftOut.length > 0 && (
          <div className={styles.notice}>
            <p>MarvelCDB&apos;s import mixes these up with another card of the same name, so they are left out. Add them there by hand:</p>
            <ul>
              {marvelCdb.leftOut.map(({ card, copies }) => (
                <li key={card.id}>{copies}x {card.name}{card.subname && ` (${card.subname})`}, card {card.id}</li>
              ))}
            </ul>
          </div>
        )}
      </CopyTarget>
      <CopyTarget
        name="the simulator"
        text={simulator.text}
        link={{ href: SIMULATOR_URL, label: 'Open the simulator' }}
        next={`Paste it into the simulator's import box${heroLabel ? `, then choose ${heroLabel}` : ''}.`}
      >
        {simulator.ambiguous.length > 0 && (
          <div className={styles.notice}>
            <p>Several cards share these names, so check them after importing:</p>
            <ul>
              {simulator.ambiguous.map(({ card }) => (
                <li key={card.id}>{card.name}{card.subname && ` (${card.subname})`}, {card.aspect} {card.type}</li>
              ))}
            </ul>
          </div>
        )}
      </CopyTarget>
      <p><Link href="/play?add=/deckbuilder">Play this deck here</Link></p>
    </section>
  );
};

export default ExportPanel;
