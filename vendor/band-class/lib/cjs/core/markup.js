"use strict";
/**
 * Band Class — the little markup in a story: *italic*, **bold**,
 * [[Nova|seat-6]] (another member, by id), [[words||a note about them]],
 * paragraphs, and "- " lists. Kept as text, so it can be typed, searched and
 * given to an LLM; read into pieces here, so nothing in it is ever HTML.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.plainText = void 0;
exports.inline = inline;
exports.blocks = blocks;
exports.linkNames = linkNames;
const TOKEN = /\[\[([^[\]|]{1,200})\|([a-z0-9-]{1,40})\]\]|\[\[([^[\]|]{1,200})\|\|([^[\]|]{1,400})\]\]|\*\*(?=\S)([\s\S]{0,2000}?\S)\*\*(?!\*)|\*(?=[^\s*])((?:[^*]{0,2000}?[^\s*])?)\*(?!\*)/g;
function inline(text) {
    const out = [];
    let at = 0;
    const plain = (s) => s && out.push({ kind: 'text', text: s });
    for (const m of text.matchAll(TOKEN)) {
        plain(text.slice(at, m.index));
        at = m.index + m[0].length;
        if (m[1])
            out.push({ kind: 'member', text: m[1], id: m[2] });
        else if (m[3])
            out.push({ kind: 'tip', text: m[3], tip: m[4] });
        else if (m[5])
            out.push({ kind: 'b', children: inline(m[5]) });
        else if (m[6])
            out.push({ kind: 'i', children: inline(m[6]) });
        else
            plain(m[0]);
    }
    plain(text.slice(at));
    return out;
}
function blocks(text) {
    const out = [];
    for (const part of text.split(/\n{2,}/)) {
        let para = [];
        let list = [];
        const flush = () => {
            if (para.length)
                out.push({ kind: 'p', children: inline(para.join('\n')) });
            if (list.length)
                out.push({ kind: 'ul', items: list.map(inline) });
            para = [];
            list = [];
        };
        for (const line of part.split('\n')) {
            const item = line.startsWith('- ');
            if (item ? para.length : list.length)
                flush();
            if (item)
                list.push(line.slice(2));
            else if (line.trim())
                para.push(line);
        }
        flush();
    }
    return out;
}
const words = (xs) => xs.map((x) => ('children' in x ? words(x.children) : x.text)).join('');
/** The words alone, for an LLM or a label. */
const plainText = (text) => blocks(text)
    .map((b) => (b.kind === 'p' ? words(b.children) : b.items.map((i) => `- ${words(i)}`).join('\n')))
    .join('\n\n');
exports.plainText = plainText;
/**
 * Other members' names in a text that doesn't link them, linked: whole names,
 * then first names nobody shares. Each once, so a page isn't all underlines.
 */
function linkNames(text, others) {
    if (/\[\[/.test(text))
        return text;
    const firsts = new Map();
    const first = (n) => n.trim().split(/\s+/)[0];
    for (const o of others)
        firsts.set(first(o.name), (firsts.get(first(o.name)) ?? 0) + 1);
    const names = others.flatMap((o) => {
        const f = first(o.name);
        return [o.name.trim(), ...(f.length >= 3 && f !== 'The' && firsts.get(f) === 1 ? [f] : [])].filter(Boolean).map((n) => ({ n, id: o.id }));
    });
    if (!names.length)
        return text;
    names.sort((a, b) => b.n.length - a.n.length);
    const byName = new Map(names.map((x) => [x.n, x.id]));
    const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${names.map((x) => x.n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}\\p{N}])`, 'gu');
    const done = new Set();
    return text.replace(re, (hit) => {
        const id = byName.get(hit);
        if (done.has(id) || /[|[\]]/.test(hit))
            return hit;
        done.add(id);
        return `[[${hit}|${id}]]`;
    });
}
