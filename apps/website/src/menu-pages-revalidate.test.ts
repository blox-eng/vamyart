import { describe, expect, it, vi } from 'vitest';

vi.mock('./utils/load-site', () => ({ loadSite: async () => ({ menu: [] }) }));

// These pages show the studio's header menu. Without a revalidate, /404 keeps the
// old menu until the next deploy, and a failed on-demand refresh never catches up.
describe.each(['404', 'about', 'get-a-piece'])('the %s page', (name) => {
    it('refreshes its header menu within the hour', async () => {
        const { getStaticProps } = await import(`./pages/${name}.tsx`);
        expect(await getStaticProps()).toMatchObject({ revalidate: 3600 });
    });
});
