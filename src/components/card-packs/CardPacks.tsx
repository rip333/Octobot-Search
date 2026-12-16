import React from 'react';
import Link from 'next/link';
import sharedStyles from "../../styles/Shared.module.css";
import PillGroup from '../pill-group/PillGroup';
import { CardPack } from '@/models/CardPack';
import { browseGroupId, compareCardPacks } from '@/utils/cardCollections';

interface CardPacksProps {
    cardPacks: Array<CardPack>;
}

const CardPacks: React.FC<CardPacksProps> = ({ cardPacks }) => {
    const sortedCardPacks = [...cardPacks].sort(compareCardPacks);

    return (
        <PillGroup id={browseGroupId('Packs')} title="Packs" count={sortedCardPacks.length}>
            {sortedCardPacks.map(pack => (
                <li key={pack.Id}>
                    <Link href={`/cards/pi/${pack.Id}`} prefetch={false} className={sharedStyles.pill}>
                        {pack.Name}
                    </Link>
                </li>
            ))}
        </PillGroup>
    );
};

export default CardPacks;
