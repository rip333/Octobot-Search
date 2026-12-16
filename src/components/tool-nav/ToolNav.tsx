import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import styles from './ToolNav.module.css';

const TOOLS = [
  { href: '/', label: 'Search' },
  { href: '/deckbuilder', label: 'Deckbuilder' },
  { href: '/encounter', label: 'Encounter builder' },
  { href: '/play', label: 'Play area' },
] as const;

const ToolNav: React.FC = () => {
  const { pathname } = useRouter();
  return (
    <nav aria-label="Tools" className={styles.nav}>
      {TOOLS.map(({ href, label }) => (
        <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined}>{label}</Link>
      ))}
    </nav>
  );
};

export default ToolNav;
