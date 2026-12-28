import '../globals.css';
import '../marathon.css';
import { useEffect } from 'react';
import type { AppProps } from 'next/app';
import { Analytics } from '@vercel/analytics/react';
import { SpeedInsights } from "@vercel/speed-insights/next";

import localFont from 'next/font/local';
import { reloadSlowNavigation } from '@/utils/slowNavigation';

/**
 * Manrope is checked in rather than pulled from Google Fonts at build time, so
 * a build never depends on fonts.googleapis.com being reachable.
 */
const manrope = localFont({
    src: '../fonts/Manrope-Variable.woff2',
    weight: '200 800',
    style: 'normal',
    display: 'swap',
    variable: '--font-manrope',
    fallback: ['system-ui', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'],
});

/** For the Villain style, which is the default. */
const dmMono = localFont({
    src: [
        { path: '../fonts/DMMono-Latin-400.woff2', weight: '400' },
        { path: '../fonts/DMMono-Latin-500.woff2', weight: '500' },
    ],
    display: 'swap',
    variable: '--font-dm-mono',
    fallback: ['ui-monospace', 'Consolas', 'monospace'],
    // Both are wider than Manrope: drawn smaller, they fit the same labels.
    declarations: [{ prop: 'size-adjust', value: '92%' }],
    adjustFontFallback: false,
});

const unbounded = localFont({
    src: '../fonts/Unbounded-Latin-Variable.woff2',
    weight: '200 900',
    display: 'swap',
    variable: '--font-unbounded',
    fallback: ['system-ui', 'sans-serif'],
    declarations: [{ prop: 'size-adjust', value: '80%' }],
    adjustFontFallback: false,
});

function MyApp({ Component, pageProps, router }: AppProps) {
    useEffect(() => reloadSlowNavigation(router.events), [router.events]);

    return (
        <div className={`${manrope.variable} ${dmMono.variable} ${unbounded.variable} ${manrope.className}`}>
            <Component {...pageProps} />
            <Analytics />
            <SpeedInsights />
        </div>
    );
}

export default MyApp;
