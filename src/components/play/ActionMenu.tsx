import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ACCELERATION, Action, CARD_HEIGHT, COUNTER_TYPES, FIRST_PLAYER, Form, HEALTH, Owner, STATUS_CARDS, Stack, Table, canChangeForm, findPile, formOf, openCounterSpot, startingValue, topCard,
  visibleSide,
} from '@/play/table';
import styles from './PlayArea.module.css';

export type MenuTarget =
  | { kind: 'stacks'; ids: string[]; x: number; y: number }
  | { kind: 'hand'; cardId: string; x: number; y: number };

export const ownerLabel = (owner: Owner): string => (owner === 'encounter' ? 'Encounter' : `Hand ${owner + 1}`);

const SPREAD_LIMIT = 30;

interface ActionMenuProps {
  table: Table;
  target: MenuTarget;
  onAction: (action: Action) => void;
  onEnlarge: (cardId: string) => void;
  /** Opens the card list for a stack: its top cards, or all of them. */
  onLook: (stackId: string, count: number | 'all') => void;
  onClose: () => void;
  seed: () => number;
}

const topFirst = (stack: Stack) => [...stack.cards].reverse().map(card => card.id);

const ActionMenu: React.FC<ActionMenuProps> = ({ table, target, onAction, onEnlarge, onLook, onClose, seed }) => {
  const menu = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(1);
  const [label, setLabel] = useState('');
  const [health, setHealth] = useState(String(startingValue(HEALTH)));

  // Keep the menu on screen, then move focus into it and back again on close.
  useLayoutEffect(() => {
    const element = menu.current;
    if (!element) return;
    const { width, height } = element.getBoundingClientRect();
    element.style.left = `${Math.max(8, Math.min(target.x, window.innerWidth - width - 8))}px`;
    element.style.top = `${Math.max(8, Math.min(target.y, window.innerHeight - height - 8))}px`;
  }, [target]);
  useEffect(() => {
    const previous = document.activeElement;
    menu.current?.querySelector('button')?.focus({ preventScroll: true });
    return () => { if (previous instanceof HTMLElement) previous.focus({ preventScroll: true }); };
  }, []);

  const act = (action: Action) => { onAction(action); onClose(); };
  const button = (text: string, action: Action | (() => void)) => (
    <button key={text} type="button" onClick={() => (typeof action === 'function' ? (onClose(), action()) : act(action))}>{text}</button>
  );
  const deckButtons = (cardIds: string[], owner: Owner, ignore?: string) => {
    const deck = findPile(table, owner, 'deck');
    if (!deck || deck.id === ignore) return null;
    return (
      <>
        {button('Top of deck', { type: 'moveCards', cardIds, to: { kind: 'stack', stackId: deck.id, place: 'top' } })}
        {button('Bottom of deck', { type: 'moveCards', cardIds, to: { kind: 'stack', stackId: deck.id, place: 'bottom' } })}
      </>
    );
  };
  const handButtons = (cardIds: string[], except?: number) => table.hands.map((_, hand) => (hand === except ? null
    : button(table.hands.length === 1 ? 'To hand' : `To hand ${hand + 1}`, { type: 'moveCards', cardIds, to: { kind: 'hand', hand } })));

  const handMenu = (cardId: string) => {
    const hand = table.hands.findIndex(cards => cards.some(card => card.id === cardId));
    if (hand < 0) return null;
    const index = table.hands[hand].findIndex(card => card.id === cardId);
    const card = table.hands[hand][index];
    const move = (to: number): Action => ({ type: 'moveCards', cardIds: [cardId], to: { kind: 'hand', hand, index: to } });
    const play = (faceUp: boolean): Action => ({ type: 'moveCards', cardIds: [cardId], to: { kind: 'table', x: 0, y: CARD_HEIGHT * 2.4, faceUp } });
    return (
      <>
        {button('Play', play(true))}
        {button('Play face down', play(false))}
        {button('Enlarge', () => onEnlarge(cardId))}
        {button('Discard', { type: 'moveCards', cardIds: [cardId], to: { kind: 'discard' } })}
        {button('Trash', { type: 'moveCards', cardIds: [cardId], to: { kind: 'trash' } })}
        {deckButtons([cardId], card.owner)}
        {index > 0 && button('Move left', move(index - 1))}
        {index < table.hands[hand].length - 1 && button('Move right', move(index + 1))}
        {handButtons([cardId], hand)}
      </>
    );
  };

  const stackMenu = (ids: string[]) => {
    const stacks = table.stacks.filter(stack => ids.includes(stack.id));
    if (stacks.length === 0) return null;
    const cardIds = stacks.flatMap(topFirst);
    const single = stacks.length === 1 ? stacks[0] : null;
    const pile = single && single.cards.length > 1 ? single : null;
    const counter = (name: string, value: number | null): Action => ({
      type: 'addCounter', label: name, value, stackId: stacks[0].id, ...openCounterSpot(table, stacks[0].x, stacks[0].y),
    });
    const formButtons = (stack: Stack) => {
      const face = table.faces[topCard(stack).code];
      return (['back', 'front', 'open'] as Form[]).map(form => {
        const side = face[form];
        return side && form !== formOf(topCard(stack)) && button(
          `Show ${side.name}${form === 'open' ? ', opened' : ''}`, { type: 'showForm', stackId: stack.id, form });
      });
    };
    const take = (amount: number) => pile ? topFirst(pile).slice(0, amount) : [];

    return (
      <>
        {button('Flip', { type: 'flip', stackIds: ids })}
        {single && canChangeForm(table, single) && formButtons(single)}
        {button('Turn right', { type: 'rotate', stackIds: ids, by: 90 })}
        {button('Turn left', { type: 'rotate', stackIds: ids, by: -90 })}
        {single && visibleSide(table, topCard(single)) && button('Enlarge', () => onEnlarge(topCard(single).id))}
        {!single && button('Stack together', { type: 'gather', stackIds: ids })}

        {pile && (
          <fieldset>
            <legend>Pile of {pile.cards.length}</legend>
            {button('Shuffle', { type: 'shuffle', stackId: pile.id, seed: seed() })}
            {button('Search', () => onLook(pile.id, 'all'))}
            {button('Take top card off', { type: 'takeTop', stackId: pile.id })}
            {pile.cards.length <= SPREAD_LIMIT && button('Spread out', { type: 'spread', stackId: pile.id })}
            {pile.role?.kind === 'discard' && button('Shuffle into deck', { type: 'reshuffle', owner: pile.role.owner, seed: seed() })}
            <label>
              Top cards
              <input
                type="number" min={1} max={pile.cards.length} value={count}
                onChange={event => setCount(Math.max(1, Math.min(pile.cards.length, Number(event.target.value) || 1)))}
              />
            </label>
            {button('Draw them', { type: 'moveCards', cardIds: take(count), to: { kind: 'hand', hand: table.activeHand } })}
            {button('Look at them', () => onLook(pile.id, count))}
            {button('Discard them', { type: 'moveCards', cardIds: take(count), to: { kind: 'discard' } })}
          </fieldset>
        )}

        <fieldset>
          <legend>Move</legend>
          {!pile && button('Discard', { type: 'moveCards', cardIds, to: { kind: 'discard' } })}
          {!pile && handButtons(cardIds)}
          {single && deckButtons(cardIds, topCard(single).owner, single.id)}
          <label>
            Belongs to
            <select
              value={String(topCard(stacks[0]).owner)}
              onChange={event => act({
                type: 'setOwner', stackIds: ids, owner: event.target.value === 'encounter' ? 'encounter' : Number(event.target.value),
              })}
            >
              {[...table.hands.keys(), 'encounter' as const].map(owner => <option key={owner} value={owner}>{ownerLabel(owner)}</option>)}
            </select>
          </label>
          {button('Trash', { type: 'moveCards', cardIds, to: { kind: 'trash' } })}
        </fieldset>

        {single && (
          <fieldset>
            <legend>Counters</legend>
            {[...COUNTER_TYPES, ACCELERATION, FIRST_PLAYER, ...STATUS_CARDS].map(name => button(name, counter(name, startingValue(name))))}
            <label>
              Health
              <input type="number" min={0} max={999} value={health} onChange={event => setHealth(event.target.value)} />
            </label>
            {button('Add health', counter(HEALTH, Math.max(0, Math.min(999, Math.trunc(Number(health)) || 0))))}
            <label>
              All purpose, named
              <input value={label} maxLength={20} onChange={event => setLabel(event.target.value)} />
            </label>
            {label.trim() && button('Add counter', counter(label.trim(), 1))}
          </fieldset>
        )}
      </>
    );
  };

  return (
    <>
      <div className={styles.menuBackdrop} onPointerDown={onClose} onContextMenu={event => { event.preventDefault(); onClose(); }} />
      <div
        ref={menu}
        className={styles.menu}
        role="dialog"
        aria-label="Card actions"
        onKeyDown={event => {
          event.stopPropagation();
          if (event.key === 'Escape') onClose();
        }}
      >
        {target.kind === 'hand' ? handMenu(target.cardId) : stackMenu(target.ids)}
        {button('Close', () => undefined)}
      </div>
    </>
  );
};

export default ActionMenu;
