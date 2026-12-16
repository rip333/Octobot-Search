import React, { useEffect, useRef, useState } from 'react';
import { DecklistLine, parseDecklist } from '@/deck/deckText';
import { CONFIRM_ABOVE, buildPiles, cardCount, cardsFromDecklist, parseImportLink } from '@/play/importCards';
import { ImportError, loadImport } from '@/play/loadImport';
import { ImportPayload } from '@/play/table';
import styles from './PlayArea.module.css';

interface AddCardsProps {
  /** A page address to add straight away, from an "Add to play area" link. */
  initialLink: string | null;
  onImport: (payload: ImportPayload) => void;
}

const AddCards: React.FC<AddCardsProps> = ({ initialLink, onImport }) => {
  const [text, setText] = useState(initialLink ?? '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ problem: boolean; text: string } | null>(null);
  /** Decklist lines waiting for the player to settle which card they mean. */
  const [lines, setLines] = useState<DecklistLine[] | null>(null);
  const [choices, setChoices] = useState<Record<number, string>>({});
  const request = useRef<AbortController | null>(null);
  const started = useRef(false);

  const finish = (payload: ImportPayload, note = '') => {
    const count = cardCount(payload);
    if (count === 0) {
      setMessage({ problem: true, text: 'No cards to add.' });
      return;
    }
    if (count > CONFIRM_ABOVE && !window.confirm(`Add ${count} cards to the table?`)) return;
    onImport(payload);
    setLines(null);
    setText('');
    setMessage({ problem: false, text: `Added ${count} ${count === 1 ? 'card' : 'cards'}.${note}` });
  };

  const addLines = (ready: DecklistLine[], chosen: Record<number, string>) => {
    const entries = ready.flatMap((line, index) => {
      const card = line.matches.length === 1 ? line.matches[0] : line.matches.find(({ id }) => id === chosen[index]);
      return card ? [{ card, copies: line.copies }] : [];
    });
    // The same card on two lines is one entry with both counts.
    const merged = new Map<string, (typeof entries)[number]>();
    for (const { card, copies } of entries) {
      merged.set(card.id, { card, copies: copies + (merged.get(card.id)?.copies ?? 0) });
    }
    const skipped = ready.length - entries.length;
    finish(buildPiles(cardsFromDecklist([...merged.values()])),
      skipped > 0 ? ` Skipped ${skipped} ${skipped === 1 ? 'line' : 'lines'}.` : '');
  };

  const add = async (source: string) => {
    request.current?.abort();
    setMessage(null);
    setLines(null);

    const link = parseImportLink(source);
    if (link === 'unknown') {
      setMessage({ problem: true, text: 'That is not an Octobot page with cards. Paste a card, set, pack, list or search page.' });
      return;
    }
    if (link === null) {
      const parsed = parseDecklist(source);
      if (parsed.length === 0) setMessage({ problem: true, text: 'Paste an Octobot page link or a decklist first.' });
      else if (parsed.every(({ matches }) => matches.length === 1)) addLines(parsed, {});
      else {
        setChoices({});
        setLines(parsed);
      }
      return;
    }

    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const payload = await loadImport(link, controller.signal);
      if (!controller.signal.aborted) finish(payload);
    } catch (error) {
      if (!controller.signal.aborted) {
        setMessage({ problem: true, text: error instanceof ImportError ? error.message : 'Those cards could not be loaded. Please try again.' });
      }
    } finally {
      if (request.current === controller) setBusy(false);
    }
  };

  // A shortcut link adds its cards once, on arrival.
  useEffect(() => {
    if (!initialLink || started.current) return;
    started.current = true;
    void Promise.resolve().then(() => add(initialLink));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per arrival, not whenever `add` is rebuilt.
  }, [initialLink]);

  const unsettled = lines?.flatMap((line, index) => (line.matches.length === 1 ? [] : [{ line, index }])) ?? [];

  return (
    <form
      className={styles.addCards}
      aria-label="Add cards"
      onSubmit={event => { event.preventDefault(); void add(text); }}
    >
      <label htmlFor="add-cards">Add cards</label>
      <textarea
        id="add-cards"
        rows={3}
        value={text}
        placeholder={'An Octobot page link, or a decklist:\n3x Drop Kick'}
        onChange={event => { setText(event.target.value); setLines(null); }}
        onKeyDown={event => {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) event.currentTarget.form?.requestSubmit();
        }}
      />
      <button type="submit" disabled={busy}>{busy ? 'Adding…' : 'Add'}</button>
      <p role={message?.problem ? 'alert' : 'status'} className={message?.problem ? styles.problem : undefined}>{message?.text}</p>

      {lines && (
        <div className={styles.choices}>
          <p>Choose a card for each of these lines:</p>
          {unsettled.map(({ line, index }) => (line.matches.length === 0
            ? <p key={index} className={styles.problem}>{line.name}: not found, so it will be skipped.</p>
            : (
              <label key={index}>
                {line.copies}x {line.name}
                <select value={choices[index] ?? ''} onChange={event => setChoices({ ...choices, [index]: event.target.value })}>
                  <option value="">Skip this line</option>
                  {line.matches.map(card => (
                    <option key={card.id} value={card.id}>
                      {card.name}{card.subname && ` (${card.subname})`}, {card.aspect} {card.type}, {card.id}
                    </option>
                  ))}
                </select>
              </label>
            )))}
          <button type="button" onClick={() => addLines(lines, choices)}>Add these cards</button>
        </div>
      )}
    </form>
  );
};

export default AddCards;
