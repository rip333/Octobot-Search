import EncounterBuilder from '@/components/encounter/EncounterBuilder';
import Footer from '@/components/footer/Footer';
import Header from '@/components/header/Header';
import PageMeta from '@/components/page-meta/PageMeta';
import ToolNav from '@/components/tool-nav/ToolNav';
import sharedStyles from '@/styles/Shared.module.css';

const EncounterPage: React.FC = () => (
  <div>
    <PageMeta title="Encounter builder" description="Pick a Marvel Champions villain and modular sets, then share or play the encounter from one link." />
    <div className={sharedStyles.masthead}>
      <Header miniLogo={true} />
      <ToolNav />
    </div>
    <main className={sharedStyles.page}><EncounterBuilder /></main>
    <Footer />
  </div>
);

export default EncounterPage;
