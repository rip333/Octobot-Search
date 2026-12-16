import React from 'react';
import Link from 'next/link';
import styles from './NoResults.module.css';

const NoResults: React.FC = () => {
 
    return (
        <div className={styles.NoResults}>
          <p className={styles.title}>No results found</p>
          <p className={styles.hint}>
            Check the spelling or try fewer words, or <Link href="/">browse sets and packs</Link>.
          </p>
        </div>
    );
};

export default NoResults;
