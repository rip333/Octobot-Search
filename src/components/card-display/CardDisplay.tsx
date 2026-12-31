import { Card } from "@/models/Card";
import CardImage from "../card-image/CardImage";
import styles from './CardDisplay.module.css';
import React, { useState } from "react";
import Link from "next/link";
import sharedStyles from "../../styles/Shared.module.css";
import { useCatalog } from "@/utils/catalogStore";
import { collectionLinks } from "@/utils/collectionLinks";
import { traitSearch } from "@/utils/filterQuery";
import CardRulesText from "../card-rules-text/CardRulesText";

interface CardProps {
    card: Card;
}

const printingKeyOf = (printing: Card['Printings'][number], index: number) =>
    `${printing.ArtificialId}:${printing.PackId}:${printing.PackNumber}:${index}`;

const Fact: React.FC<React.PropsWithChildren<{ name: string }>> = ({ name, children }) => (
    <div><dt>{name}</dt><dd>{children}</dd></div>
);

const CardDisplay: React.FC<CardProps> = ({ card }) => {
    const [activePrintingKey, setActivePrintingKey] = useState<string | null>(null);
    const catalog = useCatalog();

    const uniquePrintings = card.Printings.filter(printing => printing.UniqueArt);
    const usablePrintings = uniquePrintings.length > 0 ? uniquePrintings : card.Printings;

    // A key that is no longer in the list (the card changed) falls back to the
    // first printing, so the active index can never go out of range.
    const activePrintingIndex = activePrintingKey
        ? usablePrintings.findIndex((printing, index) => printingKeyOf(printing, index) === activePrintingKey)
        : 0;
    const selectedPrinting = usablePrintings[activePrintingIndex >= 0 ? activePrintingIndex : 0];
    const multiplePrintings = usablePrintings.length > 1;
    const flavor = selectedPrinting?.Flavor ?? "";
    const packNumber = selectedPrinting?.PackNumber ?? "";

    return (
        <div>
            {multiplePrintings && (
                <div className={styles.tabs}>
                    <p id="printings-label">Printings</p>
                    <div role="group" className={styles.tabList} aria-labelledby="printings-label">
                        {usablePrintings.map((printing, index) => {
                            const printingKey = printingKeyOf(printing, index);
                            const isActive = printing === selectedPrinting;
                            return (
                                <button
                                    key={printingKey}
                                    type="button"
                                    aria-pressed={isActive}
                                    className={isActive ? styles.activeTab : undefined}
                                    onClick={() => setActivePrintingKey(printingKey)}
                                >
                                    {printing.PackNumber || `#${index + 1}`}
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}
            <div className={styles.cardDisplay}>
                <div className={styles.leftContent}>
                    <CardImage card={card} artificialId={selectedPrinting?.ArtificialId ?? card.Id} priority />
                    {card.BackImageUrl && (
                        <CardImage card={card} artificialId={selectedPrinting?.ArtificialId ?? card.Id} showBack />
                    )}
                </div>
                <div className={styles.rightContent}>
                    <h1>
                        {card.Name}
                        {card.Subname && (
                            <>
                                <span className={sharedStyles.visuallyHidden}> - </span>
                                <span className={styles.subname}>{card.Subname}</span>
                            </>
                        )}
                    </h1>
                    {card.Rules && (
                        <>
                            <h2 className={sharedStyles.visuallyHidden}>Rules</h2>
                            <p className={styles.rules}><CardRulesText text={card.Rules} /></p>
                        </>
                    )}
                    {flavor !== "" && (
                        <p className={styles.flavor}><span className={sharedStyles.visuallyHidden}>Flavor: </span>{flavor}</p>
                    )}
                    <dl className={styles.facts}>
                        {collectionLinks(card, selectedPrinting, catalog).map(({ kind, href, label, color }) => (
                            <Fact key={kind} name={kind}>
                                {href ? (
                                    <Link
                                        href={href}
                                        prefetch={false}
                                        className={color ? sharedStyles.aspectPill : sharedStyles.pill}
                                        style={color ? { '--aspect': color } as React.CSSProperties : undefined}
                                    >
                                        {label}
                                    </Link>
                                ) : label}
                            </Fact>
                        ))}
                        {card.Traits && card.Traits.length > 0 && (
                            <Fact name="Traits">
                                {card.Traits.map((trait, index) => (
                                    <React.Fragment key={trait}>
                                        {index > 0 && ', '}
                                        {card.Official
                                            ? <Link href={traitSearch(trait)} prefetch={false} className={styles.trait}>{trait}</Link>
                                            : trait}
                                    </React.Fragment>
                                ))}
                            </Fact>
                        )}
                        {packNumber && <Fact name="Pack number">{packNumber}</Fact>}
                    </dl>
                    {card.Official && (
                        <Link href={{ pathname: '/play', query: { add: `/card/${card.Id}` } }} className={sharedStyles.pill}>Add to play area</Link>
                    )}
                </div>
            </div>
        </div>
    );
};

export default CardDisplay;
