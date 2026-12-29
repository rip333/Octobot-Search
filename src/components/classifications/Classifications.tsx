import React from 'react';
import sharedStyles from "../../styles/Shared.module.css";
import PillGroup from '../pill-group/PillGroup';
import { browseGroupId } from '@/utils/cardCollections';
import Link from 'next/link'; // Import Link
import { CARD_CLASSIFICATIONS } from '@/utils/cardVocabulary';

const Classifications: React.FC = () => {
    return (
        <PillGroup id={browseGroupId('Classifications')} title="Classifications" count={CARD_CLASSIFICATIONS.length}>
            {CARD_CLASSIFICATIONS.map(cl => (
                <li key={cl.name}>
                    <Link
                        href={`/cards/cl/${cl.name}`}
                        prefetch={false}
                        className={sharedStyles.aspectPill}
                        style={{ '--aspect': cl.color } as React.CSSProperties}
                    >
                        {cl.name}
                    </Link>
                </li>
            ))}
        </PillGroup>
    );
};

export default Classifications;