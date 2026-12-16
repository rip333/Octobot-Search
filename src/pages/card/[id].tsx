import React, { useEffect } from 'react';
import { GetStaticPaths, GetStaticProps } from 'next';
import { ParsedUrlQuery } from 'querystring';
import { Card } from "@/models/Card";
import Header from "@/components/header/Header";
import CardDisplay from "@/components/card-display/CardDisplay";
import Footer from "@/components/footer/Footer";
import PageMeta from '@/components/page-meta/PageMeta';
import SearchBar from '@/components/search-bar/SearchBar';
import sharedStyles from '@/styles/Shared.module.css';
import { rememberCard } from '@/utils/recentCards';

import { fetchCerebroCards } from '@/api/cerebro';
import { OFFICIAL_ONLY, all, predicate, serializeCerebroQuery } from '@/api/cerebroQuery';
import { isCerebroCardId } from '@/api/routeParams';
import { timeStaticProps } from '@/api/staticPropsTiming';
import {
  CONTENT_REVALIDATE_SECONDS,
  NOT_FOUND_REVALIDATE_SECONDS,
  UpstreamUnavailableError,
} from '@/api/revalidate';

interface PageProps {
  card: Card;
}

interface Params extends ParsedUrlQuery {
  id: string;
}

const cardDescription = (card: Card): string => {
  const heading = card.Subname ? `${card.Name} - ${card.Subname}` : card.Name;
  return `${heading}. ${card.Classification} ${card.Type}.`.trim();
};

const Page: React.FC<PageProps> = ({ card }) => {
  useEffect(() => rememberCard(card), [card]);

  return (
    <div>
      <PageMeta
        title={card.Subname ? `${card.Name} - ${card.Subname}` : card.Name}
        description={cardDescription(card)}
      />
      <div className={sharedStyles.masthead}>
        <Header miniLogo={true} />
        <SearchBar />
      </div>
      <main className={sharedStyles.page}>
        <CardDisplay card={card} />
      </main>
      <Footer />
    </div>
  );
};

export const getStaticPaths: GetStaticPaths<Params> = async () => ({
  // Card pages are generated on demand; pre-rendering a fixed list would go
  // stale on every release without reducing cold-start work meaningfully.
  paths: [],
  fallback: 'blocking',
});

export const getStaticProps: GetStaticProps<PageProps, Params> = timeStaticProps<PageProps, Params>('/card/[id]', async ({ params }) => {
  const id = params?.id;

  // Reject malformed IDs before querying, so crawlers cannot mint cache entries.
  if (!isCerebroCardId(id)) {
    return { notFound: true, revalidate: NOT_FOUND_REVALIDATE_SECONDS };
  }

  const query = serializeCerebroQuery(all(predicate('id', id), OFFICIAL_ONLY));
  const result = await fetchCerebroCards(query);

  if (result.status === 'success') {
    return {
      props: { card: result.data[0] },
      revalidate: CONTENT_REVALIDATE_SECONDS,
    };
  }

  // Cerebro answered and has no such card. Expire soon so a newly published
  // card becomes reachable without a redeploy.
  if (result.status === 'empty') {
    return { notFound: true, revalidate: NOT_FOUND_REVALIDATE_SECONDS };
  }

  throw new UpstreamUnavailableError(result.reason);
});

export default Page;
