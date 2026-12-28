import { useCallback, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import Footer from '@/components/footer/Footer';
import Header from '@/components/header/Header';
import Loading from '@/components/loading/Loading';
import PageMeta from '@/components/page-meta/PageMeta';
import ToolNav from '@/components/tool-nav/ToolNav';
import sharedStyles from '@/styles/Shared.module.css';
import type { RouteQuery } from '@/utils/filterQuery';

/** The card catalog is large, so it loads with this page only, in the browser only. */
const Deckbuilder = dynamic(() => import('@/components/deckbuilder/Deckbuilder'), { ssr: false, loading: () => <Loading /> });

const DeckbuilderPage: React.FC = () => {
  const { isReady, query, replace } = useRouter();
  /** `undefined` until the address is known. */
  const [link, setLink] = useState<RouteQuery | undefined>(undefined);
  if (isReady && link === undefined) setLink(query);

  // Once settled, the deck leaves the address, so a refresh shows the saved deck and not the link again.
  const clearAddress = useCallback(() => void replace('/deckbuilder', undefined, { shallow: true, scroll: false }), [replace]);

  return (
    <div className={sharedStyles.fitted}>
      <PageMeta title="Deckbuilder" description="Build a Marvel Champions deck and copy it as text for the Marvel Champions simulator." />
      <div className={sharedStyles.masthead}>
        <Header miniLogo={true} />
        <ToolNav />
      </div>
      <main>{link ? <Deckbuilder link={link} onLinkSettled={clearAddress} /> : <Loading />}</main>
      <Footer />
    </div>
  );
};

export default DeckbuilderPage;
