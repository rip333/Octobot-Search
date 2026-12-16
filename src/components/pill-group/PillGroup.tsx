import React from 'react';
import styles from '@/styles/Shared.module.css';

interface PillGroupProps {
    /** Jump-link target; see `browseGroupId`. */
    id: string;
    title: string;
    count: number;
    /** List items, each holding one pill link. */
    children: React.ReactNode;
}

/** A named, counted group of pill links. The one layout every browse list uses. Nothing to list, nothing shown. */
const PillGroup: React.FC<PillGroupProps> = ({ id, title, count, children }) => count > 0 && (
    <section id={id} className={styles.group}>
        <div className={styles.groupHead}>
            <h2>{title}</h2>
            <p className={styles.groupCount}>{count}</p>
        </div>
        <ul className={styles.buttonGrid}>{children}</ul>
    </section>
);

export default PillGroup;
