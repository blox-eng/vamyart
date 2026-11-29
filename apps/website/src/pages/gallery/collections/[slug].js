import React from 'react';
import { loadSite } from '../../../utils/load-site';
import WallPage from '../../../components/gallery/WallPage';
import { appRouter } from '@vamy/db/trpc';

const serverTrpc = appRouter.createCaller({ userId: null });

const REVALIDATE = 3600;

function Page(props) {
    return <WallPage {...props} />;
}

export async function getStaticPaths() {
    const { filters } = await serverTrpc.gallery.wall({});
    return { paths: filters.map((f) => ({ params: { slug: f.slug } })), fallback: 'blocking' };
}

export async function getStaticProps({ params }) {
    const site = await loadSite();
    try {
        const { pieces, filters, collection, category } = await serverTrpc.gallery.wall({ collectionSlug: params.slug });
        return { props: { site: JSON.parse(JSON.stringify(site)), pieces, filters, collection, category }, revalidate: REVALIDATE };
    } catch (err) {
        // Unknown or hidden collection: 404 now, but it may be published later.
        if (err?.code === 'NOT_FOUND') return { notFound: true, revalidate: REVALIDATE };
        // Anything else: ISR keeps serving the last good page.
        throw err;
    }
}

export default Page;
