import React from 'react';
import type { StaticImageData } from 'next/image';
import { Counter, CounterKind, counterKind } from '@/play/table';
import confused from './status/confused.webp';
import stunned from './status/stunned.webp';
import tough from './status/tough.webp';
import acceleration from './tokens/acceleration.webp';
import allPurpose from './tokens/all-purpose.webp';
import damage from './tokens/damage.webp';
import { NUMERALS } from './tokens/numerals';
import threat from './tokens/threat.webp';
import styles from './PlayArea.module.css';

interface TokenArt {
  /** Absent for a token drawn here, as there is no printed one. */
  image?: StaticImageData;
  /** How the template prints its number, in hundredths of the token. */
  number: {
    centerY: number;
    /** Numeral height for one, two and three digits, and the widest the number may be. */
    heights: readonly [number, number, number];
    maxWidth: number;
    /** The outermost outline, where the template has one. */
    edge?: string;
    outline: string;
  };
}

const TOKENS: Record<Exclude<CounterKind, 'acceleration' | 'first' | 'status'>, TokenArt> = {
  damage: { image: damage, number: { centerY: 50, heights: [62, 50, 38], maxWidth: 74, edge: '#d32a25', outline: '#000000' } },
  threat: { image: threat, number: { centerY: 64, heights: [48, 38, 29], maxWidth: 56, outline: '#000000' } },
  health: { number: { centerY: 46, heights: [50, 42, 32], maxWidth: 66, outline: '#000000' } },
  general: { image: allPurpose, number: { centerY: 50, heights: [62, 50, 38], maxWidth: 74, edge: '#cdf3fb', outline: '#15174a' } },
};
const STATUS_ART: Record<string, StaticImageData> = { Stunned: stunned, Confused: confused, Tough: tough };
/** Between two numerals, in numeral units. The printed ones nearly touch. */
const GAP = -2;

const TokenNumber: React.FC<{ value: number; art: TokenArt['number'] }> = ({ value, art }) => {
  const digits = Array.from(String(value), digit => NUMERALS[Number(digit)]);
  const width = digits.reduce((sum, digit) => sum + digit.width + GAP, -GAP);
  const scale = Math.min(art.heights[Math.min(digits.length, 3) - 1] / 100, art.maxWidth / width);
  const shapes = digits.map(({ path }, index) => (
    <path key={index} d={path} transform={`translate(${digits.slice(0, index).reduce((sum, digit) => sum + digit.width + GAP, 0)} 0)`} />
  ));
  return (
    <g transform={`translate(${50 - (width * scale) / 2} ${art.centerY - 50 * scale}) scale(${scale})`} strokeLinejoin="round">
      {art.edge && <g transform="translate(2 3)" fill={art.edge} stroke={art.edge} strokeWidth={30}>{shapes}</g>}
      <g transform="translate(2 3)" fill={art.outline} stroke={art.outline} strokeWidth={24}>{shapes}</g>
      <g fill="#ffffff">{shapes}</g>
    </g>
  );
};

const HEART = 'M50 93C20 70 4 52 4 32C4 16 16 6 29 6C38 6 46 11 50 19C54 11 62 6 71 6C84 6 96 16 96 32C96 52 80 70 50 93Z';

const Heart: React.FC = () => (
  <>
    <path d={HEART} fill="#000000" />
    <path d={HEART} fill="#2f9e4f" transform="translate(50 48) scale(0.84) translate(-50 -48)" />
  </>
);

/** A gold "1ST" in the round shape of the other tokens. */
const FirstPlayer: React.FC = () => (
  <>
    <circle cx="50" cy="50" r="49" fill="#000000" />
    <circle cx="50" cy="50" r="41" fill="#f5b81f" />
    {/* Shapes, not text, which would count as part of a button's name. */}
    <path
      d="M19 43L27 37V64M54 41C51 36 37 35 37 43C37 52 54 48 54 57C54 66 39 65 36 59M60 38H82M71 38V64"
      fill="none" stroke="#14202e" strokeWidth="7.5" strokeLinejoin="round"
    />
  </>
);

/** A counter drawn as the real thing, with its live number if it has one. Its name belongs to the parent. */
const CounterToken: React.FC<Pick<Counter, 'label' | 'value'>> = ({ label, value }) => {
  const kind = counterKind({ label, value });
  if (kind === 'status' || kind === 'acceleration') {
    const art = kind === 'status' ? STATUS_ART[label] : acceleration;
    // eslint-disable-next-line @next/next/no-img-element -- small fixed art inside a transformed layer.
    return <img className={styles.token} data-token={kind} src={art.src} alt="" draggable={false} />;
  }
  if (kind === 'first') {
    return <svg className={styles.token} data-token={kind} viewBox="0 0 100 100" aria-hidden="true"><FirstPlayer /></svg>;
  }
  const { image, number } = TOKENS[kind];
  return (
    <svg className={styles.token} data-token={kind} viewBox="0 0 100 100" aria-hidden="true">
      {image ? <image href={image.src} width="100" height="100" /> : <Heart />}
      {value !== null && <TokenNumber value={value} art={number} />}
    </svg>
  );
};

export default CounterToken;
