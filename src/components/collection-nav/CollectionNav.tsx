import React from 'react';
import Link from 'next/link';
import sharedStyles from '@/styles/Shared.module.css';
import type { CollectionPlace } from '@/utils/collectionPlace';
import styles from './CollectionNav.module.css';

/** Names a collection page, with links to its neighbors. */
const CollectionNav: React.FC<{ place: CollectionPlace }> = ({ place: { title, position, total, previous, next } }) => (
  <div className={styles.place}>
    <h1 className={sharedStyles.collectionTitle}>{title}</h1>
    <nav aria-label="Nearby collections" className={styles.step}>
      {previous && (
        <Link href={previous.href} prefetch={false} className={sharedStyles.pill}>
          <span aria-hidden="true">‹&nbsp;</span><span className={sharedStyles.visuallyHidden}>Previous: </span>{previous.name}
        </Link>
      )}
      {total > 1 && <span className={styles.position}>{position} of {total}</span>}
      {next && (
        <Link href={next.href} prefetch={false} className={sharedStyles.pill}>
          <span className={sharedStyles.visuallyHidden}>Next: </span>{next.name}<span aria-hidden="true">&nbsp;›</span>
        </Link>
      )}
    </nav>
  </div>
);

export default CollectionNav;
