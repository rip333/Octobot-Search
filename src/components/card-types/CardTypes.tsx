import React from 'react';
import sharedStyles from "../../styles/Shared.module.css";
import PillGroup from '../pill-group/PillGroup';
import { browseGroupId } from '@/utils/cardCollections';
import Link from 'next/link';
import { CARD_TYPES } from '@/utils/cardVocabulary';

const capitalize = (str: string) => {
    return str.replace(/\b\w/g, char => char.toUpperCase());
};

const CardTypes: React.FC<{ matches: (name: string) => boolean }> = ({ matches }) => {
    const card_types = CARD_TYPES.filter(matches);

    return (
        <PillGroup id={browseGroupId('Types')} title="Types" count={card_types.length}>
            {card_types.map(ct => (
                <li key={ct}>
                    <Link href={`/cards/type/${ct}`} prefetch={false} className={sharedStyles.pill}>
                        {capitalize(ct)}
                    </Link>
                </li>
            ))}
        </PillGroup>
    );
};

export default CardTypes;