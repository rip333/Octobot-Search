/**
 * The subset of a Cerebro set the browse UI actually consumes.
 *
 * Deliberately narrow: this shape is serialized into page data, so unused
 * upstream fields would be paid for on every homepage request.
 */
export interface CardSet {
    Id: string;
    Name: string;
    Type: string;
    /** Set IDs a villain's scenario always uses. Absent when there are none. */
    Requires?: string[];
    /** Modular set IDs the scenario suggests. Absent when there are none. */
    Recommends?: string[];
    /** How many modular sets the scenario asks for. Absent when upstream does not say. */
    Modulars?: number;
}

/** Which browse route a community set is reachable through. */
export type CardSetSource = 'ms' | 'usi';

/** A community set already resolved to its browse route, ready to render. */
export interface UnofficialCardSet extends CardSet {
    Source: CardSetSource;
}
