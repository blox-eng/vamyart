import { describe, expect, it } from 'vitest';
import nextConfig from './next.config.js';

describe('redirects', () => {
    it('sends the retired Photography collection address to the Photographs wall', async () => {
        expect(await nextConfig.redirects!()).toContainEqual({
            source: '/gallery/collections/photography/',
            destination: '/photographs/',
            permanent: true,
        });
    });
});
