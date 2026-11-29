import * as React from 'react';
import type { GalleryPiece } from '@vamy/db';
import { aspectOf } from '@vamy/db/gallery';
import { SoldDot, soldLabel } from './SoldDot';
import { DEFAULT_WIDTHS, netlifyImage, netlifyImageSrcSet } from '../../utils/netlify-image';

const SIZES = '(min-width: 1100px) 25vw, (min-width: 640px) 33vw, 100vw';

export function editionCaption(piece: Pick<GalleryPiece, 'year' | 'editionSize'>): string {
    const edition = piece.editionSize != null ? `edition of ${piece.editionSize}` : 'open edition';
    return piece.year != null ? `${piece.year} · ${edition}` : edition;
}

export default function PhotoWall({ pieces }: { pieces: GalleryPiece[] }) {
    return (
        <div className="photo-grid">
            {pieces.map((piece) => (
                <PhotoFrame key={piece.slug} piece={piece} />
            ))}
        </div>
    );
}

function PhotoFrame({ piece }: { piece: GalleryPiece }) {
    const image = piece.image!;
    const srcSet = netlifyImageSrcSet(image.url, DEFAULT_WIDTHS);
    return (
        <a href={`/gallery/${piece.slug}/`} className="photo-frame">
            <span className="photo-mat">
                <img
                    src={netlifyImage(image.url, { width: DEFAULT_WIDTHS[DEFAULT_WIDTHS.length - 1] })}
                    srcSet={srcSet || undefined}
                    sizes={srcSet ? SIZES : undefined}
                    alt={image.alt}
                    width={image.width ?? undefined}
                    height={image.height ?? undefined}
                    loading="lazy"
                    decoding="async"
                    style={{ aspectRatio: aspectOf(image), objectFit: image.width != null && image.height != null ? undefined : 'contain' }}
                />
            </span>
            <span className="photo-caption">
                <i>{piece.title}</i>
                <span>
                    {editionCaption(piece)}
                    {piece.sold && (
                        <span className="photo-sold">
                            <SoldDot soldAt={piece.soldAt} className="sold-dot--photo" />
                            {soldLabel(piece.soldAt)}
                        </span>
                    )}
                </span>
            </span>
        </a>
    );
}
