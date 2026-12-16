import React from 'react';
import { tokenizeCardRules } from '@/utils/cardRules';
import styles from './CardRulesText.module.css';

/** Renders card text as plain text, with `{x}` tokens in the game's icon font. */
const CardRulesText: React.FC<{ text: string }> = ({ text }) => (
  <>
    {tokenizeCardRules(text).map((token, index) => token.type === 'icon'
      ? <span key={index} className={styles.championsIcon}>{token.value}</span>
      : <React.Fragment key={index}>{token.value}</React.Fragment>)}
  </>
);

export default CardRulesText;
