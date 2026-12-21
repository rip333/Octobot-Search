import dynamic from 'next/dynamic';
import Footer from '@/components/footer/Footer';
import Header from '@/components/header/Header';
import Loading from '@/components/loading/Loading';
import PageMeta from '@/components/page-meta/PageMeta';
import ToolNav from '@/components/tool-nav/ToolNav';
import sharedStyles from '@/styles/Shared.module.css';

/** The card catalog is large, so it loads with this page only, in the browser only. */
const Deckbuilder = dynamic(() => import('@/components/deckbuilder/Deckbuilder'), { ssr: false, loading: () => <Loading /> });

const DeckbuilderPage: React.FC = () => (
  <div className={sharedStyles.fitted}>
    <PageMeta title="Deckbuilder" description="Build a Marvel Champions deck and copy it as text for the Marvel Champions simulator." />
    <div className={sharedStyles.masthead}>
      <Header miniLogo={true} />
      <ToolNav />
    </div>
    <main><Deckbuilder /></main>
    <Footer />
  </div>
);

export default DeckbuilderPage;
