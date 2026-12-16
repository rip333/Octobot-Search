import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import Footer from '@/components/footer/Footer';
import Header from '@/components/header/Header';
import Loading from '@/components/loading/Loading';
import PageMeta from '@/components/page-meta/PageMeta';
import ToolNav from '@/components/tool-nav/ToolNav';
import sharedStyles from '@/styles/Shared.module.css';

/** Carries the card catalog, so it loads with this page only, in the browser only. */
const PlayArea = dynamic(() => import('@/components/play/PlayArea'), { ssr: false, loading: () => <Loading /> });

const PlayPage: React.FC = () => {
  const router = useRouter();
  const { isReady, query: { add } } = router;
  /** `undefined` until the address is known, then the page to add, or null. */
  const [link, setLink] = useState<string | null | undefined>(undefined);

  if (isReady && link === undefined) setLink(typeof add === 'string' ? add : null);

  // Once read, the request leaves the address, so a refresh does not add the cards again.
  useEffect(() => {
    if (link && add !== undefined) void router.replace('/play', undefined, { shallow: true, scroll: false });
  }, [link, add, router]);

  return (
    <div>
      <PageMeta title="Play area" description="A table in your browser for playing Marvel Champions solo, with up to five hands." />
      <div className={sharedStyles.masthead}>
        <Header miniLogo={true} />
        <ToolNav />
      </div>
      <main>{link === undefined ? <Loading /> : <PlayArea initialLink={link} />}</main>
      <Footer />
    </div>
  );
};

export default PlayPage;
