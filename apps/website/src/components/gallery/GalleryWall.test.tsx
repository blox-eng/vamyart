import { describe, expect, it } from 'vitest';
import * as React from 'react';
import { renderToString } from 'react-dom/server';
import type { GalleryPiece } from '@vamy/db';
import GalleryWall from './GalleryWall';

const pieces: GalleryPiece[] = [
    { slug: 'silence', title: 'Silence', year: null, editionSize: null, sold: false, soldAt: null, excerpt: null, medium: 'Oil', image: { url: 'https://cdn.test/a.jpg', width: 1600, height: 2000, alt: 'Silence, Oil, by Maeve Vamy' } },
    { slug: 'tide', title: 'Tide', year: null, editionSize: null, sold: true, soldAt: '2026-03-14T10:00:00.000Z', excerpt: null, medium: null, image: { url: 'https://cdn.test/b.jpg', width: null, height: null, alt: 'Tide, by Maeve Vamy' } },
    { slug: 'unseen', title: 'Unseen', year: null, editionSize: null, sold: false, soldAt: null, excerpt: null, medium: null, image: null },
];
const filters = [
    { slug: 'seascapes', title: 'Seascapes' },
    { slug: 'studies', title: 'Studies' },
];

// next/link applies trailingSlash only inside a Next build, so filter hrefs are matched without it here.
const currentHref = (html: string) => html.match(/<a aria-current="page" href="([^"]*)"/)?.[1]?.replace(/\/?$/, '/');

const paintings = { kind: 'painting' as const, heading: 'on the wall', wallPath: '/gallery/' };
const photographs = { kind: 'photograph' as const, heading: 'photographs', wallPath: '/photographs/' };
const prints: GalleryPiece[] = [
    { ...pieces[0], slug: 'fog-study', title: 'Fog Study', year: 2025, editionSize: 10 },
    { ...pieces[0], slug: 'dune', title: 'Dune', year: 2024, editionSize: null },
    { ...pieces[0], slug: 'harbour', title: 'Harbour', year: null, editionSize: 5 },
    { ...pieces[0], slug: 'salt', title: 'Salt', year: null, editionSize: null },
];

const render = (props: Partial<React.ComponentProps<typeof GalleryWall>> = {}) =>
    renderToString(<GalleryWall pieces={pieces} filters={filters} activeSlug={null} category={paintings} {...props} />);
const renderPhotos = (props: Partial<React.ComponentProps<typeof GalleryWall>> = {}) =>
    render({ pieces: prints, category: photographs, ...props });

describe('GalleryWall server render', () => {
    it('renders one h1 and three column variants', () => {
        const html = render();
        expect(html.match(/<h1/g)).toHaveLength(1);
        expect(html).toContain('>on the wall</h1>');
        for (const v of ['wall--c2', 'wall--c3', 'wall--c4']) expect(html).toContain(v);
    });

    it('renders each piece with an image once per variant as a labelled lazy tile, skipping image-less pieces', () => {
        const html = render();
        expect(html.match(/<a href="\/gallery\/silence\/" aria-label="Silence"/g)).toHaveLength(3);
        expect(html.match(/<a href="\/gallery\/tide\/" aria-label="Tide"/g)).toHaveLength(3);
        expect(html).not.toContain('/gallery/unseen/');
        const imgs = html.match(/<img [^>]*>/g) ?? [];
        expect(imgs).toHaveLength(6);
        for (const img of imgs) expect(img).toContain('loading="lazy"');
        expect(imgs[0]).toContain('width="1600"');
        expect(imgs[0]).toContain('aspect-ratio:0.8');
    });

    it('marks "all" as the current filter on the full wall', () => {
        const nav = render().match(/<nav aria-label="Collections"[^]*?<\/nav>/)?.[0] ?? '';
        expect(currentHref(nav)).toBe('/gallery/');
        expect(nav).toMatch(/href="\/gallery\/collections\/seascapes\/?"/);
        expect(nav.match(/aria-current/g)).toHaveLength(1);
    });

    it('titles a collection page with its name and marks its filter current', () => {
        const html = render({ activeSlug: 'studies' });
        expect(html).toContain('>Studies</h1>');
        expect(currentHref(html)).toBe('/gallery/collections/studies/');
        expect(html.match(/aria-current/g)).toHaveLength(1);
    });

    it('drops the filter row when there are no collections', () => {
        expect(render({ filters: [] })).not.toContain('<nav');
    });

    it('marks only sold pieces with a labelled red dot', () => {
        const html = render();
        const dots = html.match(/<span class="sold-dot sold-dot--wall"[^>]*>/g) ?? [];
        expect(dots).toHaveLength(3);
        expect(dots[0]).toContain('aria-label="Sold in March 2026"');
        expect(html.match(/<span class="wall-sold">Sold in March 2026<\/span>/g)).toHaveLength(3);
    });

    it('uses the category heading for the wall title', () => {
        expect(renderPhotos()).toContain('>photographs</h1>');
    });

    it('renders no captions on the painting wall', () => {
        expect(render()).not.toContain('wall-caption');
        expect(render()).toContain('wall-grid');
    });
});

describe('GalleryWall photograph wall', () => {
    it('hangs prints in one matted grid, not masonry columns', () => {
        const html = renderPhotos();
        expect(html).toContain('photo-grid');
        expect(html).not.toContain('wall-col');
        expect(html.match(/<a href="\/gallery\/fog-study\/"/g)).toHaveLength(1);
    });

    it('captions each print with the title in italic and its year and edition', () => {
        const html = renderPhotos();
        expect(html).toContain('<i>Fog Study</i>');
        expect(html).toContain('2025 · edition of 10');
        expect(html).toContain('2024 · open edition');
        expect(html).toContain('>edition of 5<');
        expect(html).toContain('>open edition<');
    });

    it('links filters to the photograph wall', () => {
        const nav = renderPhotos().match(/<nav aria-label="Collections"[^]*?<\/nav>/)?.[0] ?? '';
        expect(nav).toMatch(/href="\/photographs\/?"/);
        expect(nav).toMatch(/href="\/photographs\/collections\/seascapes\/?"/);
        expect(nav).not.toContain('/gallery/');
    });

    it('marks a sold print with the sold label and dot, and leaves unsold ones plain', () => {
        const sold = { ...prints[0], slug: 'sold-one', title: 'Sold One', sold: true, soldAt: '2026-03-14T10:00:00.000Z' };
        const html = renderPhotos({ pieces: [sold, prints[1]] });
        expect(html.match(/Sold in March 2026/g)).toHaveLength(2); // label text + dot aria-label
        expect(html.match(/class="sold-dot sold-dot--photo"/g)).toHaveLength(1);
        expect(renderPhotos({ pieces: [prints[1]] })).not.toContain('Sold');
    });
});
