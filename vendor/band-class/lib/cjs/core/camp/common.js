"use strict";
/**
 * Band Camp — what two characters have in common: the music both played, and
 * whether it was at the same time in their people's lives.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.commonGround = commonGround;
exports.whenLine = whenLine;
exports.firstLine = firstLine;
const monthNo = (d) => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7)) - 1;
function commonGround(a, b, music) {
    // A junior has no era to compare.
    if (!a.from || !b.from)
        return { ...music, overlap: 0, apart: -1, earlier: null };
    const start = Math.max(monthNo(a.from), monthNo(b.from));
    const end = Math.min(monthNo(a.to), monthNo(b.to));
    const overlap = Math.max(0, end - start + 1);
    return { ...music, overlap, apart: overlap ? 0 : start - end - 1, earlier: overlap ? null : monthNo(a.to) < monthNo(b.from) ? 'a' : 'b' };
}
const years = (months) => {
    if (months < 1)
        return 'back to back';
    if (months < 12)
        return `${months} month${months === 1 ? '' : 's'} apart`;
    const y = Math.round(months / 12);
    return `${y} year${y === 1 ? '' : 's'} apart`;
};
/** When the two eras were, in a few words. */
function whenLine(c) {
    if (c.overlap)
        return `The same time in both lives, for ${c.overlap} month${c.overlap === 1 ? '' : 's'}`;
    if (c.apart < 0)
        return 'One of them is too small to have an era';
    return `Different times: ${years(c.apart)}`;
}
/** Who got to it first, when it wasn't at about the same time. `names`: a's and b's people. */
function firstLine(s, names) {
    const d = monthNo(s.b_first) - monthNo(s.a_first);
    if (Math.abs(d) <= 1)
        return 'at the same time';
    const m = Math.abs(d);
    const by = m < 12 ? `${m} months` : `${Math.round(m / 12)} year${Math.round(m / 12) === 1 ? '' : 's'}`;
    return `${d > 0 ? names.a : names.b} first, by ${by}`;
}
