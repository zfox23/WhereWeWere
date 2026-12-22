"use strict";
/**
 * Band Class — "the data that made it fit": the listening behind a student,
 * written up from their statistics in the same form as one written by hand.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.writeUp = writeUp;
const n = (v) => v.toLocaleString('en-US');
const some = (count, one) => `${n(count)} ${one}${count === 1 ? '' : 's'}`;
const hour = (h) => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`;
const day = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
/** Names come from tags: nothing in one is markup. */
const safe = (s) => s.replace(/[*[\]|]/g, ' ').replace(/\s+/g, ' ').trim();
const key = (s) => s.trim().toLowerCase();
function writeUp(s, before) {
    if (!s.plays)
        return { highlights: [], data: '' };
    const lines = [];
    const add = (lead, rest = '', card = false) => lines.push({ lead, rest, card });
    add([some(s.plays, 'play'), some(Math.round(s.hours), 'hour'), some(s.songs, 'song'), some(s.artists, 'artist')].join(' · '), `on ${some(s.days, 'day')}`, true);
    const album = s.top_albums[0];
    if (album && album.plays / s.plays >= 0.2)
        add('One album dominates:', `*${safe(album.title)}* by ${safe(album.artist)}, **${some(album.plays, 'play')}**`, true);
    else if (s.top_artists[0])
        add('Most played:', s.top_artists.slice(0, 4).map((a) => `${safe(a.name)} (${n(a.plays)})`).join(', '), true);
    const songs = s.top_songs.filter((t) => t.plays > 0).slice(0, 4);
    if (songs.length)
        add('On repeat:', songs.map((t) => `*${safe(t.title)}* (${n(t.plays)})`).join(', '), !s.new_artists.length);
    if (s.new_artists.length)
        add('First heard here:', s.new_artists.slice(0, 4).map((a) => safe(a.name)).join(', '), true);
    if (before?.top_artists.length) {
        const now = new Set(s.top_artists.map((a) => key(a.name)));
        const stayed = before.top_artists.filter((a) => now.has(key(a.name)));
        const left = before.top_artists.filter((a) => !now.has(key(a.name)));
        if (stayed.length)
            add('Carried over:', stayed.slice(0, 3).map((a) => safe(a.name)).join(', '));
        if (left.length)
            add('Left behind:', left.slice(0, 3).map((a) => safe(a.name)).join(', '));
    }
    if (s.genres.length)
        add('Sound:', s.genres.slice(0, 5).map((g) => safe(g.name)).join(', '));
    if (s.peak_hour !== null)
        add('Usual hour:', `around ${hour(s.peak_hour)}`);
    if (s.busiest_day)
        add('Longest day:', `${day(s.busiest_day.date)}, ${some(s.busiest_day.plays, 'play')}`);
    return {
        highlights: lines.filter((l) => l.card).slice(0, 3).map((l) => `${l.lead} ${l.rest}`.replace(/\*/g, '').trim()),
        data: lines.map((l) => `- **${l.lead}** ${l.rest}`.trim()).join('\n'),
    };
}
