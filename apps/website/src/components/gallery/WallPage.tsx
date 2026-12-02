import * as React from 'react';
import type { GalleryPiece } from '@vamy/db';
import DefaultBaseLayout from '../layouts/DefaultBaseLayout';
import PageHead from '../atoms/PageHead';
import GalleryWall from './GalleryWall';
import { ogImageUrl, resolveSiteUrl } from '../../utils/seo-utils';
import { buildBreadcrumbJsonLd, buildCollectionJsonLd, wallItemListPieces } from '../../utils/structured-data';

type Category = {
    slug: string;
    kind: 'painting' | 'photograph';
    heading: string;
    seoTitle: string | null;
    seoDescription: string | null;
    wallPath: string;
};
type Collection = {
    slug: string;
    title: string;
    description: string | null;
    seoTitle: string | null;
    seoDescription: string | null;
    coverUrl: string | null;
};
type Props = {
    site: any;
    pieces: GalleryPiece[];
    filters: { slug: string; title: string }[];
    collection: Collection | null;
    category: Category;
};

export default function WallPage({ site, pieces, filters, collection, category }: Props) {
    const base = resolveSiteUrl(site);
    const wallDescription = category.seoDescription ?? `${category.heading} by Maeve Vamy`;
    const path = collection ? `${category.wallPath}collections/${collection.slug}/` : category.wallPath;
    const name = collection ? collection.title : category.seoTitle ?? category.heading;
    const description = collection
        ? collection.seoDescription ||
          collection.description ||
          `${collection.title} by Maeve Vamy: ${pieces.length} piece${pieces.length === 1 ? '' : 's'}`
        : wallDescription;
    const ogSource = collection?.coverUrl ?? pieces.find((p) => p.image)?.image?.url ?? null;
    const crumbs = [{ name: category.heading, path: category.wallPath }];
    if (collection) crumbs.push({ name: collection.title, path });
    const jsonLd = [
        buildCollectionJsonLd({ base, name, description, url: `${base}${path}`, pieces: wallItemListPieces(base, pieces) as any }),
        buildBreadcrumbJsonLd(base, crumbs),
    ];
    return (
        <DefaultBaseLayout page={{ __metadata: { id: collection ? `collection-${collection.slug}` : category.slug } }} site={site}>
            <PageHead
                title={collection ? collection.seoTitle ?? collection.title : name}
                description={description}
                canonicalPath={path}
                ogImage={ogSource ? ogImageUrl(ogSource, base) : null}
                jsonLd={jsonLd}
                site={site}
            />
            <GalleryWall pieces={pieces} filters={filters} activeSlug={collection?.slug ?? null} category={category} />
        </DefaultBaseLayout>
    );
}
