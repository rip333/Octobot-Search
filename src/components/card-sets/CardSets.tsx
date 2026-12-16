import React from 'react';
import sharedStyles from "../../styles/Shared.module.css";
import PillGroup from '../pill-group/PillGroup';
import Link from 'next/link';
import { CardSet } from "../../models/CardSet";
import { browseGroupId, cardSetTypes, compareCardSets } from '@/utils/cardCollections';

interface CardSetsProps {
    cardSets: Array<CardSet>
}

const CardSets: React.FC<CardSetsProps> = ({ cardSets }) => {
    const sortedCardSets = [...cardSets].sort(compareCardSets);

    return (
        <>
            {cardSetTypes(sortedCardSets).map(type => {
                const typeSets = sortedCardSets.filter(set => set.Type === type);
                return (
                    <PillGroup key={type} id={browseGroupId(type)} title={type} count={typeSets.length}>
                        {typeSets.map(set => (
                            <li key={set.Id}>
                                <Link href={`/cards/si/${set.Id}`} prefetch={false} className={sharedStyles.pill}>
                                    {set.Name}
                                </Link>
                            </li>
                        ))}
                    </PillGroup>
                );
            })}
        </>
    );
};

export default CardSets;
