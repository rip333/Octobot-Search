import React from 'react';
import Link from 'next/link';
import sharedStyles from '@/styles/Shared.module.css';
import type { CollectionPlace } from '@/utils/collectionPlace';
import styles from './CollectionNav.module.css';

/** Links to a collection's neighbors, then its name. */
const CollectionNav: React.FC<{ place: CollectionPlace }> = ({ place: { title, position, total, previous, next } }) => (
  <div className={styles.place}>
    <nav aria-label="Nearby collections" className={styles.step}>
      {previous && (
        <Link href={previous.href} prefetch={false} className={sharedStyles.pill}>
          <span aria-hidden="true">‹&nbsp;</span>Previous: {previous.name}
        </Link>
      )}
      {total > 1 && <span className={styles.position}>{position} of {total}</span>}
      {next && (
        <Link href={next.href} prefetch={false} className={sharedStyles.pill}>
          Next: {next.name}<span aria-hidden="true">&nbsp;›</span>
        </Link>
      )}
    </nav>
    <h1 className={sharedStyles.collectionTitle}>{title}</h1>
  </div>
);

export default CollectionNav;
