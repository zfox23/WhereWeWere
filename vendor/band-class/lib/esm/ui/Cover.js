import { jsx as _jsx } from "react/jsx-runtime";
/** Band Class — an album's cover: its own when there is one, and until it has come (or if it never does) a default one (core/covers.ts). */
import { useState } from 'react';
import { defaultCover } from '../core/covers';
import { albumArtUrl } from './media';
export function Cover({ artId, album, song, size = 'thumb', className }) {
    const [missing, setMissing] = useState(null);
    const stand = defaultCover(album, song);
    const own = artId && missing !== artId ? albumArtUrl(artId, size) : null;
    return (_jsx("img", { src: own ?? stand, alt: "", className: `${className} object-cover`, style: { imageRendering: 'auto', ...(own ? { background: `center / cover url("${stand}")` } : {}) }, onError: () => own && setMissing(artId) }));
}
