/**
 * Band Class wallpapers — an MP4 file round a video the browser has encoded
 * (H.264, which everything plays): one track, no sound, with what's needed to
 * start playing at the front. Pure.
 *
 * ISO/IEC 14496-12 and -15.
 */
const u16 = (...v) => v.flatMap((n) => [(n >>> 8) & 255, n & 255]);
const u32 = (...v) => v.flatMap((n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
const name = (s) => [...s].map((c) => c.charCodeAt(0));
const none = (n) => Array(n).fill(0);
function join(parts) {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of parts) {
        out.set(p, at);
        at += p.length;
    }
    return out;
}
function box(type, ...parts) {
    return join([u32(8 + parts.reduce((n, p) => n + p.length, 0)), name(type), ...parts]);
}
/** One with a version and flags. */
const full = (type, flags, ...parts) => box(type, u32(flags), ...parts);
/** Parts of a second for each frame, so that any number of them a second comes out even. */
const TICKS = 512;
/** Frames to a run of them in the file. */
const RUN = 60;
/** No turning, no skewing. */
const UPRIGHT = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
export function mp4({ w, h, fps, about, colour, samples }) {
    const n = samples.length;
    const long = n * TICKS;
    const scale = fps * TICKS;
    const runs = [];
    for (let i = 0; i < n; i += RUN)
        runs.push(samples.slice(i, i + RUN).reduce((sum, s) => sum + s.data.length, 0));
    // An encoder may decode some before those shown before them: then all are shown that much later, and the film starts from there.
    const late = Math.max(0, ...samples.map((s, i) => i - s.frame));
    const order = late > 0 || samples.some((s, i) => s.frame !== i);
    const head = (from) => {
        let at = from;
        const starts = runs.map((size) => (at += size) - size);
        const entry = box('avc1', none(6), u16(1), none(16), u16(w, h), u32(0x480000, 0x480000), none(4), u16(1), none(32), u16(24, 0xffff), box('avcC', about), ...(colour ? [box('colr', name('nclx'), u16(colour.primaries, colour.transfer, colour.matrix), [colour.full ? 128 : 0])] : []), box('pasp', u32(1, 1)));
        const table = box('stbl', full('stsd', 0, u32(1), entry), full('stts', 0, u32(1, n, TICKS)), ...(order ? [full('ctts', 0, u32(n), samples.flatMap((s, i) => u32(1, (s.frame - i + late) * TICKS)))] : []), full('stss', 0, u32(samples.filter((s) => s.key).length), samples.flatMap((s, i) => (s.key ? u32(i + 1) : []))), full('stsc', 0, ...(n > RUN && n % RUN ? [u32(2, 1, RUN, 1, runs.length, n % RUN, 1)] : [u32(1, 1, Math.min(n, RUN), 1)])), full('stsz', 0, u32(0, n), samples.flatMap((s) => u32(s.data.length))), full('stco', 0, u32(runs.length), u32(...starts)));
        const media = box('mdia', full('mdhd', 0, u32(0, 0, scale, long), u16(0x55c4, 0)), full('hdlr', 0, u32(0), name('vide'), none(12), name('Video\0')), box('minf', full('vmhd', 1, none(8)), box('dinf', full('dref', 0, u32(1), full('url ', 1))), table));
        return join([
            box('ftyp', name('isom'), u32(0x200), name('isomiso2avc1mp41')),
            box('moov', full('mvhd', 0, u32(0, 0, scale, long, 0x10000), u16(0x100, 0), none(8), UPRIGHT, none(24), u32(2)), box('trak', full('tkhd', 3, u32(0, 0, 1, 0, long), none(8), u16(0, 0, 0, 0), UPRIGHT, u32(w * 0x10000, h * 0x10000)), ...(late ? [box('edts', full('elst', 0, u32(1, long, late * TICKS), u16(1, 0)))] : []), media)),
        ]);
    };
    // (As long wherever the video is.)
    const size = head(0).length;
    return join([head(size + 8), u32(8 + runs.reduce((a, b) => a + b, 0)), name('mdat'), ...samples.map((s) => s.data)]);
}
