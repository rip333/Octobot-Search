import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import CardSets from "@/components/card-sets/CardSets";
import CardPacks from "@/components/card-packs/CardPacks";
import UnofficialCardSets from "@/components/card-sets/UnofficialCardSets";
import Classifications from "@/components/classifications/Classifications";
import CardTypes from '@/components/card-types/CardTypes';
import Loading from '@/components/loading/Loading';
import { CardSet, UnofficialCardSet } from "@/models/CardSet";
import { CardPack } from "@/models/CardPack";
import type { UnofficialBrowseResponse } from '@/pages/api/browse/unofficial';
import { browseGroupId, cardSetTypes, compareCardSets } from '@/utils/cardCollections';
import { CARD_CLASSIFICATIONS, CARD_TYPES } from '@/utils/cardVocabulary';
import { rememberUnofficialSets } from '@/utils/catalogStore';
import { nameMatcher } from '@/utils/nameMatcher';
import styles from './Browse.module.css';

import { CheckCircle, Warning } from "@phosphor-icons/react";

interface BrowseProps {
    isUnofficial: boolean;
    sets: CardSet[];
    packs: CardPack[];
    setsUnavailable: boolean;
    packsUnavailable: boolean;
}

interface UnofficialState {
    /** `idle` doubles as "request in flight": the fetch is started by the effect below. */
    status: 'idle' | 'ready' | 'error';
    sets: UnofficialCardSet[];
    partial: boolean;
}

const IDLE_UNOFFICIAL: UnofficialState = { status: 'idle', sets: [], partial: false };

const UnavailableNotice: React.FC<{ label: string }> = ({ label }) => (
    <p role="status" className={styles.unavailable}>
        {label} could not be loaded right now. The rest of this page is unaffected.
    </p>
);

/** Links down the page to each pill group, so packs are as close as heroes. */
const JumpLinks: React.FC<{ groups: string[] }> = ({ groups }) => (
    <nav aria-label="Jump to group" className={styles.jump}>
        <ul>
            {groups.map(group => (
                <li key={group}>
                    {/* "Hero Set" the heading, "Hero Sets" the link: one set against all of them. */}
                    <a href={`#${browseGroupId(group)}`}>{group.replace(/ Set$/, ' Sets')}</a>
                </li>
            ))}
        </ul>
    </nav>
);

const Browse: React.FC<BrowseProps> = ({
    isUnofficial,
    sets,
    packs,
    setsUnavailable,
    packsUnavailable,
}) => {
    const router = useRouter();
    const origin = isUnofficial ? 'unofficial' : 'official';

    const [unofficial, setUnofficial] = useState<UnofficialState>(IDLE_UNOFFICIAL);
    const [retryCount, setRetryCount] = useState(0);
    const [findText, setFindText] = useState('');
    const hasRequested = useRef(false);

    // Community sets are only fetched once the unofficial view is actually opened.
    useEffect(() => {
        if (!isUnofficial || hasRequested.current) return;

        hasRequested.current = true;
        const abortController = new AbortController();

        fetch('/api/browse/unofficial', { signal: abortController.signal })
            .then(response => {
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                return response.json() as Promise<UnofficialBrowseResponse>;
            })
            .then(data => {
                setUnofficial({ status: 'ready', sets: data.sets, partial: data.partial });
                rememberUnofficialSets(data.sets);
            })
            .catch((error: unknown) => {
                // A toggle back to official aborts the request; allow a later retry.
                if (error instanceof Error && error.name === 'AbortError') {
                    hasRequested.current = false;
                    return;
                }
                setUnofficial({ status: 'error', sets: [], partial: false });
            });

        return () => abortController.abort();
    }, [isUnofficial, retryCount]);

    const retryUnofficial = useCallback(() => {
        hasRequested.current = false;
        setUnofficial(IDLE_UNOFFICIAL);
        setRetryCount(count => count + 1);
    }, []);

    const handleOriginChange = (newOrigin: string) => {
        const { query } = router;
        if (newOrigin === 'official') {
            const { origin: _origin, ...rest } = query;
            router.push({ pathname: router.pathname, query: rest }, undefined, { shallow: true });
        } else {
            router.push({ pathname: router.pathname, query: { ...query, origin: newOrigin } }, undefined, { shallow: true });
        }
    };

    const matches = nameMatcher(findText);
    const shownSets = sets.filter(({ Name }) => matches(Name));
    const shownPacks = packs.filter(({ Name }) => matches(Name));
    const shownUnofficial = unofficial.sets.filter(({ Name }) => matches(Name));
    const classificationCount = CARD_CLASSIFICATIONS.filter(({ name }) => matches(name)).length;
    const typeCount = CARD_TYPES.filter(matches).length;

    const isLoadingUnofficial = isUnofficial && unofficial.status !== 'ready';
    const matchCount = isUnofficial
        ? shownUnofficial.length
        : shownSets.length + shownPacks.length + classificationCount + typeCount;
    const groups = isUnofficial
        ? cardSetTypes([...shownUnofficial].sort(compareCardSets))
        : [
            ...cardSetTypes([...shownSets].sort(compareCardSets)),
            ...(shownPacks.length > 0 ? ['Packs'] : []),
            ...(classificationCount > 0 ? ['Classifications'] : []),
            ...(typeCount > 0 ? ['Types'] : []),
        ];

    return (
        <div className={styles.browse}>
            <div className={styles.heading}>
                <h1>Browse cards</h1>
                <div className={styles.sourceToggle} role="group" aria-label="Card source">
                    <button
                        type="button"
                        aria-pressed={origin === 'official'}
                        onClick={() => handleOriginChange('official')}
                    >
                        <CheckCircle size={18} weight="fill" aria-hidden="true" /> Official
                    </button>
                    <button
                        type="button"
                        aria-pressed={origin === 'unofficial'}
                        onClick={() => handleOriginChange('unofficial')}
                    >
                        <Warning size={18} weight="fill" aria-hidden="true" /> Unofficial
                    </button>
                </div>
            </div>
            <div className={styles.find}>
                <label htmlFor="find-collection">Find a set or pack</label>
                <input
                    id="find-collection"
                    type="search"
                    autoComplete="off"
                    maxLength={60}
                    value={findText}
                    onChange={event => setFindText(event.target.value)}
                />
                <p role="status">
                    {findText.trim() !== '' && !isLoadingUnofficial
                        && (matchCount === 0 ? 'Nothing matches' : `${matchCount} ${matchCount === 1 ? 'match' : 'matches'}`)}
                </p>
            </div>
            {groups.length > 0 && <JumpLinks groups={groups} />}

            {isUnofficial ? (
                <>
                    {unofficial.status === 'idle' && <Loading />}
                    {unofficial.status === 'ready' && (
                        <>
                            {unofficial.partial && <UnavailableNotice label="Some community sources" />}
                            <UnofficialCardSets sets={shownUnofficial} />
                        </>
                    )}
                    {unofficial.status === 'error' && (
                        <div role="alert" className={styles.unavailable}>
                            <p>Community card sets are temporarily unavailable.</p>
                            <button type="button" onClick={retryUnofficial}>Try again</button>
                        </div>
                    )}
                </>
            ) : (
                <>
                    {setsUnavailable ? <UnavailableNotice label="Card sets" /> : <CardSets cardSets={shownSets} />}
                    {packsUnavailable ? <UnavailableNotice label="Card packs" /> : <CardPacks cardPacks={shownPacks} />}
                    <Classifications matches={matches} />
                    <CardTypes matches={matches} />
                </>
            )}
        </div>
    );
};

export default Browse;
