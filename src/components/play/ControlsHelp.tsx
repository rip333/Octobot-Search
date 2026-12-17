import React from 'react';
import { NEWEST_PACK } from '@/utils/cardCatalog';
import styles from './PlayArea.module.css';

/** The play area's mouse, touch and keyboard controls. Keep it in step with `PlayArea`'s handlers. */
const ControlsHelp: React.FC = () => (
  <details className={styles.help}>
    <summary>Controls</summary>
    <ul>
      <li>Drag a card to move it. Drop it on the middle of another to stack them.</li>
      <li>Drag a pile to take its top card. Hold it for a second, then drag, to move the whole pile.</li>
      <li>Shift and drag the table to select several.</li>
      <li>Drag a counter onto a card or the table. A click adds it to the selected card.</li>
      <li>Click a counter to raise it. Right-click or long-press to lower it, or to remove one without a number. Drag it back here to remove it.</li>
      <li>Point at a health tracker and type a number to set it.</li>
      <li>There is one first player token, so adding it again moves it.</li>
      <li>A status card hangs below the card you drop it on. Click it, or hold Alt, to read it.</li>
      <li>Right-click or long-press a card, or press Enter, for every action.</li>
      <li>F flips, and goes through all three forms of a card that opens, such as Ant-Man. Q and E turn. All three work even while you hold a card or pile. Delete sends cards to the trash, and the Trash button gets them back. R shuffles. 1 to 9 draws that many from the pile you point at. Arrows move. Hold Alt to enlarge.</li>
      <li>Shift+1 to Shift+5 switches hands. Ctrl+Z undoes.</li>
    </ul>
    <p>Decklists know cards through {NEWEST_PACK}.</p>
  </details>
);

export default ControlsHelp;
