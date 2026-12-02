import * as React from 'react';
import type { PublicPalette } from '@vamy/palette';

// The photograph's palette as one flat band per tone, in palette order, under the print.
export function ToneStrip({ palette }: { palette: PublicPalette }) {
    return (
        <div className="tone-strip" aria-hidden="true">
            <span className="tone-strip-label">Tones</span>
            <span className="tone-strip-bands">
                {palette.swatches.map((s, i) => (
                    <i key={i} style={{ background: s.hex }} />
                ))}
            </span>
        </div>
    );
}
