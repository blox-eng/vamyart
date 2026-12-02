import React from 'react';
import Head from 'next/head';
import { allContent } from '../utils/local-content';
import { loadSite } from '../utils/load-site';
import { getComponent } from '../components/components-registry';
import { resolveStaticProps } from '../utils/static-props-resolvers';
import { resolveStaticPaths } from '../utils/static-paths-resolvers';
import { seoGenerateTitle, seoGenerateMetaTags, seoGenerateMetaDescription, seoGenerateCanonicalUrl, resolveSiteUrl, ogImageUrl } from '../utils/seo-utils';
import { buildHeroPreload } from '../utils/netlify-image';
import { buildWebsiteJsonLd, buildPersonJsonLd, buildStoreJsonLd, siteSameAs } from '../utils/structured-data';
import JsonLd from '../components/atoms/JsonLd';
import WallPage from '../components/gallery/WallPage';
import { appRouter } from '@vamy/db/trpc';
import { aspectOf } from '@vamy/db/gallery';
import { LANDING_WIDTHS, landingImageSizes } from '../utils/slider-loop';

// Server-side tRPC caller for homepage DB injection (active banner + landing pieces).
const serverTrpc = appRouter.createCaller({ userId: null });


function Page(props) {
    if (props.wall) return <WallPage site={props.site} {...props.wall} />;
    const { page, site } = props;
    const { modelName } = page.__metadata;
    if (!modelName) {
        throw new Error(`page has no type, page '${props.path}'`);
    }
    const PageLayout = getComponent(modelName);
    if (!PageLayout) {
        throw new Error(`no page layout matching the page model: ${modelName}`);
    }
    const title = seoGenerateTitle(page, site);
    const metaTags = seoGenerateMetaTags(page, site);
    const metaDescription = seoGenerateMetaDescription(page, site);
    const canonicalUrl = seoGenerateCanonicalUrl(page, site);
    const heroPreload = page.heroPreload ? buildHeroPreload(page.heroPreload.url, { sizes: page.heroPreload.sizes, widths: page.heroPreload.widths }) : null;
    const isHome = page.__metadata?.urlPath === '/';
    const base = resolveSiteUrl(site);
    return (
        <>
            <Head>
                <title>{title}</title>
                {canonicalUrl && <link rel="canonical" href={canonicalUrl} />}
                {metaDescription && <meta name="description" content={metaDescription} />}
                {metaTags.map((metaTag) => {
                    if (metaTag.format === 'property') {
                        // OpenGraph meta tags (og:*) should be have the format <meta property="og:…" content="…">
                        return <meta key={metaTag.property} property={metaTag.property} content={metaTag.content} />;
                    }
                    return <meta key={metaTag.property} name={metaTag.property} content={metaTag.content} />;
                })}
                <meta name="viewport" content="width=device-width, initial-scale=1" />
                {heroPreload && (
                    <link
                        rel="preload"
                        as="image"
                        href={heroPreload.href}
                        imageSrcSet={heroPreload.imageSrcSet}
                        imageSizes={heroPreload.imageSizes}
                        fetchPriority="high"
                    />
                )}
                {site.favicon && <link rel="icon" href={site.favicon} />}
                {isHome && base && (
                    <>
                        <JsonLd data={buildWebsiteJsonLd(base)} />
                        <JsonLd data={buildPersonJsonLd(base, siteSameAs(site))} />
                        <JsonLd data={buildStoreJsonLd(base)} />
                    </>
                )}
            </Head>
            <PageLayout page={page} site={site} />
        </>
    );
}

export async function getStaticPaths() {
    const data = allContent();
    const paths = resolveStaticPaths(data);
    // Exclude paths handled by dedicated page files
    const filtered = paths.filter(
        (p) => p !== "/get-a-piece" && p !== "/gallery" && !p.startsWith("/gallery/")
    );
    // If this throws at build, let it: an empty list would silently drop every wall.
    const { walls, collections } = await serverTrpc.gallery.paths();
    const wallPaths = walls.filter((w) => w !== '/gallery/');
    const collectionPaths = collections
        .filter((c) => c.categorySlug !== 'gallery')
        .map((c) => `/${c.categorySlug}/collections/${c.collectionSlug}/`);
    return { paths: [...filtered, ...wallPaths, ...collectionPaths], fallback: 'blocking' };
}

// The content page always wins; only a path with no content page may be a category wall.
async function resolveWall(slug, site) {
    const [category, segment, collectionSlug, ...rest] = slug;
    const isWall = slug.length === 1 || (slug.length === 3 && segment === 'collections');
    if (!isWall || rest.length || category === 'gallery') return null;
    try {
        const wall = await serverTrpc.gallery.wall({ categorySlug: category, collectionSlug });
        return { site: JSON.parse(JSON.stringify(site)), wall };
    } catch (err) {
        if (err?.code === 'NOT_FOUND') return null;
        throw err;
    }
}

export async function getStaticProps({ params }) {
    const data = allContent();
    data.props.site = await loadSite();
    const urlPath = '/' + (params.slug || []).join('/');
    const props = await resolveStaticProps(urlPath, data);
    if (!props) {
        const wall = await resolveWall(params.slug || [], data.props.site);
        if (!wall) return { notFound: true, revalidate: 3600 };
        return { props: wall, revalidate: 3600 };
    }

    // Homepage: inject the active banner and the landing slider's pieces server-side.
    if (urlPath === '/') {
        try {
            const banner = await serverTrpc.banners.getActive({ slug: '' });
            if (banner) {
                props.site.activeBanner = banner;
            }
        } catch {
            // No banner — component handles null gracefully
        }

        const page = props.page;
        const sections = page.sections ?? [];
        const landing = sections.find((s) => s?.elementId === 'landing');
        // No try: if the DB is down, ISR keeps serving the last good page (a build fails loudly).
        const pieces = await serverTrpc.gallery.landing();
        if (landing) landing.pieces = pieces;
        page.hideFooter = true;
        page.slimHeader = true;
        // The slider renders the page's only h1 ("Maeve Vamy"); drop the layout's sr-only "Home".
        page.title = null;

        const firstImage = pieces.find((p) => p.image)?.image;
        if (firstImage) {
            page.heroPreload = { url: firstImage.url, sizes: landingImageSizes(aspectOf(firstImage)), widths: LANDING_WIDTHS };
            page.seo = { ...page.seo, socialImage: ogImageUrl(firstImage.url, resolveSiteUrl(props.site)) };
        }
    }

    return { props, revalidate: 3600 };
}

export default Page;
