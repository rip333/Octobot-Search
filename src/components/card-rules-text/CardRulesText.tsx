import React from 'react';
import { tokenizeCardRules } from '@/utils/cardRules';
import styles from './CardRulesText.module.css';

/** Cerebro icon letters that the font draws under another letter: per player and amplify. */
const FONT_LETTERS: Record<string, string> = { i: 'v', y: 'f' };

/** Renders card text as plain text, with `{x}` tokens in the game's icon font. */
const CardRulesText: React.FC<{ text: string }> = ({ text }) => (
  <>
    {tokenizeCardRules(text).map((token, index) => token.type === 'icon'
      ? <span key={index} className={styles.championsIcon}>{FONT_LETTERS[token.value] ?? token.value}</span>
      : <React.Fragment key={index}>{token.value}</React.Fragment>)}
  </>
);

export default CardRulesText;
