import { describe, expect, it, vi } from 'vitest';
import * as React from 'react';
import { renderToString } from 'react-dom/server';

vi.mock('../../../utils/base-layout', () => ({
    getBaseLayoutComponent: () => ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('../../blocks/ProductSelector', () => ({ ProductSelector: () => null }));
vi.mock('next/dynamic', () => ({ default: () => () => null }));
const { default: PostLayout } = await import('.');

const palette = {
    swatches: [
        { hex: '#1f2b7a', name: 'deep night blue', area: 0.6, recipe: null },
        { hex: '#c4963d', name: '', area: 0.4, recipe: null },
    ],
};

const base = {
    __metadata: { urlPath: '/gallery/fog-study' },
    title: 'Fog Study',
    markdown_content: '',
    year: 2024,
    dimensions: '30 × 40 cm',
    collections: [{ slug: 'mist', title: 'Mist' }],
    palette,
    sold: false,
    featuredImage: { url: 'https://example.com/fog.jpg', altText: 'Fog', width: 300, height: 400 },
    prevPost: null,
    nextPost: null,
};

const photograph = {
    ...base,
    printProcess: 'Pigment print',
    editionSize: 10,
    category: { kind: 'photograph', wallPath: '/photographs/', heading: 'through the lens' },
};
const painting = {
    ...base,
    medium: 'Oil on canvas',
    category: { kind: 'painting', wallPath: '/gallery/', heading: 'on the wall' },
};

const render = (page: object) => renderToString(<PostLayout page={page} site={{}} />);

describe('PostLayout, photograph', () => {
    const html = render(photograph);
    it('lists Year, Print, Size, Edition and Collection', () => {
        const labels = [...html.matchAll(/<dt[^>]*>([^<]*)<\/dt>/g)].map((m) => m[1]);
        expect(labels).toEqual(['Year', 'Print', 'Size', 'Edition', 'Collection']);
        expect(html).toContain('<dd>2024</dd>');
        expect(html).toContain('<dd>Pigment print</dd>');
        expect(html).toContain('<dd>30 × 40 cm</dd>');
        expect(html).toContain('<dd>edition of 10</dd>');
        expect(html).toContain('href="/photographs/collections/mist"');
    });
    it('shows a tone strip and no splashes, with the image in a mat', () => {
        expect(html).toContain('class="tone-strip"');
        expect(html).toContain('aria-hidden="true"');
        expect(html).toContain('Tones');
        expect(html).toContain('#1f2b7a');
        expect(html).not.toContain('paint-palette');
        expect(html).toContain('class="photo-mat"');
    });
    it('links back to its own wall', () => {
        expect(html).toContain('href="/photographs"');
        expect(html).toMatch(/<span aria-hidden="true">←<\/span> back to (<!-- -->)?through the lens/);
    });
    it('says open edition and leaves out empty rows', () => {
        const open = render({ ...photograph, editionSize: null, printProcess: null, year: null, collections: [] });
        const labels = [...open.matchAll(/<dt[^>]*>([^<]*)<\/dt>/g)].map((m) => m[1]);
        expect(labels).toEqual(['Size', 'Edition']);
        expect(open).toContain('<dd>open edition</dd>');
    });
});

describe('PostLayout, painting', () => {
    const html = render(painting);
    it('keeps medium, dimensions and splashes', () => {
        expect(html).toContain('<dd>Oil on canvas</dd>');
        expect(html).toContain('<dd>30 × 40 cm</dd>');
        expect(html).toContain('paint-palette');
        expect(html).not.toContain('tone-strip');
        expect(html).not.toContain('photo-mat');
        expect(html).not.toContain('edition');
    });
    it('keeps the back link it always had', () => {
        expect(html).toContain('<a class="inline-flex items-center gap-1 text-xs uppercase tracking-widest text-faint hover:text-muted transition-colors" href="/gallery"><span aria-hidden="true">←</span> Back to gallery</a>');
        expect(html).not.toContain('back to on the wall');
        expect(html).toContain('href="/gallery/collections/mist"');
    });
});
