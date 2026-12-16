import React from 'react';
import sharedStyles from "../../styles/Shared.module.css";
import PillGroup from '../pill-group/PillGroup';
import Link from 'next/link';
import { UnofficialCardSet } from "../../models/CardSet";
import { browseGroupId, cardSetTypes, compareCardSets } from '@/utils/cardCollections';

interface UnofficialCardSetsProps {
    /** Already resolved to a browse route by `/api/browse/unofficial`. */
    sets: UnofficialCardSet[];
}

const UnofficialCardSets: React.FC<UnofficialCardSetsProps> = ({ sets }) => {
    const sortedSets = [...sets].sort(compareCardSets);

    return (
        <>
            {/*
              Creator Drive Libraries are intentionally disabled. The public
              page and API must remain unavailable until the authorization,
              validation, pagination, caching, and rate-limit work documented
              in pages/creators/[id].tsx is complete.
            */}
            {cardSetTypes(sortedSets).map(type => {
                const typeSets = sortedSets.filter(set => set.Type === type);
                return (
                    <PillGroup key={type} id={browseGroupId(type)} title={type} count={typeSets.length}>
                        {typeSets.map(set => (
                            <li key={`${set.Source}-${set.Id}`}>
                                <Link href={`/cards/${set.Source}/${set.Id}`} prefetch={false} className={sharedStyles.pill}>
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

export default UnofficialCardSets;
