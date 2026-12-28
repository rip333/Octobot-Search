import React, { useMemo, useState } from 'react';
import { Deck } from '@/deck/deck';
import { deckLink } from '@/deck/deckLink';
import { formatDeckText } from '@/deck/deckText';
import { formatMarvelCdbText } from '@/deck/marvelCdbText';
import sharedStyles from '@/styles/Shared.module.css';
import styles from './Deckbuilder.module.css';

const SIMULATOR_URL = 'https://play.marvelsimulator.com/decks';
const MARVELCDB_URL = 'https://marvelcdb.com/deck/import';

interface CopyTargetProps {
  /** The copy button, and the heading over the text it copies. */
  button: string;
  heading: string;
  text: string;
  link?: { href: string; label: string };
  next: string;
  children?: React.ReactNode;
}

const CopyTarget: React.FC<CopyTargetProps> = ({ button, heading, text, link, next, children }) => {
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
        <button type="button" className={styles.primary} onClick={copy} disabled={!text}>{button}</button>
        {link && <a href={link.href} target="_blank" rel="noopener noreferrer">{link.label}</a>}
      </div>
      <p role="status">
        {status?.worked && `Copied. ${next}`}
        {status && !status.worked && 'Your browser blocked copying. Select the text below and copy it.'}
      </p>
      {children}
      {text && (
        <details>
          <summary>{heading}</summary>
          <textarea readOnly value={text} rows={8} aria-label={heading} onFocus={event => event.target.select()} />
        </details>
      )}
    </div>
  );
};

const ExportPanel: React.FC<{ deck: Deck; heroLabel: string | null }> = ({ deck, heroLabel }) => {
  const simulator = useMemo(() => formatDeckText(deck), [deck]);
  const marvelCdb = useMemo(() => formatMarvelCdbText(deck), [deck]);
  const path = deckLink(deck);

  return (
    <section className={styles.export} aria-labelledby="export-heading">
      <h2 id="export-heading" className={sharedStyles.visuallyHidden}>Export</h2>
      <CopyTarget
        button="Copy deck link"
        heading="Deck link"
        text={path.includes('?') ? `${window.location.origin}${path}` : ''}
        next="Anyone with the link can open this deck. It also works in Play and in the Tabletop Simulator importer."
      />
      <CopyTarget
        button="Copy for MarvelCDB"
        heading="Text for MarvelCDB"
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
        button="Copy for the simulator"
        heading="Text for the simulator"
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
    </section>
  );
};

export default ExportPanel;
