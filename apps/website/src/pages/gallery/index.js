import React from 'react';
import { loadSite } from '../../utils/load-site';
import WallPage from '../../components/gallery/WallPage';
import { appRouter } from '@vamy/db/trpc';

const serverTrpc = appRouter.createCaller({ userId: null });

export default function Page(props) {
    return <WallPage {...props} />;
}

export async function getStaticProps() {
    const site = await loadSite();
    // No try: if the DB is down, ISR keeps serving the last good page (a build fails loudly).
    const { pieces, filters, collection, category } = await serverTrpc.gallery.wall({});
    return { props: { site: JSON.parse(JSON.stringify(site)), pieces, filters, collection, category }, revalidate: 3600 };
}
