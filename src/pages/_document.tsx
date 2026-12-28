import { Head, Html, Main, NextScript } from 'next/document';
import { PAGE_COLOR, RESTORE_STYLE_SCRIPT, VILLAIN } from '@/utils/siteStyle';

/**
 * Global document markup. Page-specific metadata lives in `PageMeta`; only
 * things that must be identical on every route belong here.
 */
export default function Document() {
  return (
    <Html lang="en" data-style={VILLAIN}>
      <Head>
        <meta charSet="utf-8" />
        <meta name="theme-color" content={PAGE_COLOR.villain} />
        {/* Runs before the page is drawn, so a saved choice of Hero never shows late. */}
        <script dangerouslySetInnerHTML={{ __html: RESTORE_STYLE_SCRIPT }} />
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
