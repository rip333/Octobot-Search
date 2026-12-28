import React from 'react';
import Link from 'next/link';
import sharedStyles from '@/styles/Shared.module.css';
import { forgetRecentCards, useRecentCards } from '@/utils/recentCards';
import styles from './RecentCards.module.css';

/** On no page for now. Rip is keeping it for a later feature, and cards opened are still remembered. */
const RecentCards: React.FC = () => {
  const cards = useRecentCards();
  if (cards.length === 0) return null;

  return (
    <section className={styles.recent} aria-labelledby="recent-cards">
      <div className={styles.heading}>
        <h2 id="recent-cards">Recently viewed</h2>
        <button type="button" onClick={forgetRecentCards}>Clear<span className={sharedStyles.visuallyHidden}> recently viewed cards</span></button>
      </div>
      <ul className={sharedStyles.buttonGrid}>
        {cards.map(({ id, name }) => (
          <li key={id}>
            <Link href={`/card/${id}`} prefetch={false} className={sharedStyles.pill}>{name}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
};

export default RecentCards;
