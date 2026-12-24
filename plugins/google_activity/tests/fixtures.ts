/**
 * Synthetic Google Takeout "My Activity › Flights" data for tests: Google
 * Flights links (a protobuf `tfs` param, encoded here) and the HTML that
 * Takeout wraps them in. Nothing here comes from a real export.
 */

function varint(n: number): number[] {
  const out: number[] = [];
  while (n >= 0x80) {
    out.push((n & 0x7f) | 0x80);
    n = Math.floor(n / 128);
  }
  out.push(n);
  return out;
}
const key = (n: number, wire: number) => varint(n * 8 + wire);
const vField = (n: number, v: number) => [...key(n, 0), ...varint(v)];
function bField(n: number, bytes: number[] | string): number[] {
  const b = typeof bytes === 'string' ? [...Buffer.from(bytes, 'utf8')] : bytes;
  return [...key(n, 2), ...varint(b.length), ...b];
}

export interface LegSpec {
  date: string;
  /** An IATA code, or a /m/ id for a city. */
  from: string;
  to: string;
  segments?: { from: string; to: string; date: string; airline: string; number: string }[];
}

const placeMsg = (id: string) => [...vField(1, id.startsWith('/') ? 2 : 1), ...bField(2, id)];

/** A Google Flights link with these legs. */
export function flightUrl(legs: LegSpec[], opts: { passengers?: number; cabin?: number; currency?: string } = {}): string {
  const bytes: number[] = [...vField(1, 28), ...vField(2, legs.length === 2 ? 1 : legs.length === 1 ? 2 : 3)];
  for (const leg of legs) {
    const msg: number[] = [...bField(2, leg.date)];
    for (const s of leg.segments ?? []) {
      msg.push(...bField(4, [...bField(1, s.from), ...bField(2, s.date), ...bField(3, s.to), ...bField(5, s.airline), ...bField(6, s.number)]));
    }
    msg.push(...bField(13, placeMsg(leg.from)), ...bField(14, placeMsg(leg.to)));
    bytes.push(...bField(3, msg));
  }
  for (let i = 0; i < (opts.passengers ?? 1); i++) bytes.push(...vField(8, 1));
  bytes.push(...vField(9, opts.cabin ?? 1));
  if (opts.currency) bytes.push(...bField(10, opts.currency));
  const tfs = Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `https://www.google.com/travel/flights?tfs=${tfs}`;
}

export interface EntrySpec {
  /** e.g. "Searched for flights from SFO to LIS on Jun 10, 2020 returning Jun 18, 2020" */
  title: string;
  url?: string | null;
  /** As Takeout writes it: "Mar 2, 2026, 11:17:26 AM EST". */
  time: string;
  product?: string;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A My Activity .html file holding these entries (newest first, as Takeout writes them). */
export function activityHtml(entries: EntrySpec[]): string {
  const cells = entries.map((e) => {
    const product = e.product ?? 'Flights';
    const [verb, ...rest] = e.title.split(' for ');
    // Searches link the part after "for"; viewed flights link the whole title.
    const linked = !e.url
      ? esc(e.title)
      : rest.length
        ? `${esc(verb)} for <a href="${esc(e.url)}">${esc(rest.join(' for '))}</a>`
        : `<a href="${esc(e.url)}">${esc(e.title)}</a>`;
    return (
      `<div class="outer-cell mdl-cell mdl-cell--12-col mdl-shadow--2dp"><div class="mdl-grid">` +
      `<div class="header-cell mdl-cell mdl-cell--12-col"><p class="mdl-typography--title">${esc(product)}<br></p></div>` +
      `<div class="content-cell mdl-cell mdl-cell--6-col mdl-typography--body-1">${linked}<br>${esc(e.time)}<br></div>` +
      `<div class="content-cell mdl-cell mdl-cell--6-col mdl-typography--body-1 mdl-typography--text-right"></div>` +
      `<div class="content-cell mdl-cell mdl-cell--12-col mdl-typography--caption"><b>Products:</b><br>&emsp;${esc(product)}<br></div>` +
      `</div></div>`
    );
  });
  return `<html><head><meta charset="UTF-8"><title>My Activity</title></head><body><div class="mdl-grid">${cells.join('')}</div></body></html>`;
}

/** A small export: a round trip searched twice, a one-way, a multi-city, a viewed flight. */
export function sampleEntries(): EntrySpec[] {
  return [
    {
      title: 'Viewed flight on United',
      url: flightUrl([{ date: '2027-03-01', from: 'SFO', to: 'JFK', segments: [{ from: 'SFO', to: 'JFK', date: '2027-03-01', airline: 'UA', number: '1234' }] }]),
      time: 'Jan 10, 2027, 9:05:00 PM EST',
    },
    {
      title: 'Searched for multi-city flights from SFO to LIS and 2 other destinations from Jun 10, 2020 to Jun 18, 2020',
      url: flightUrl([
        { date: '2020-06-10', from: 'SFO', to: 'LIS' },
        { date: '2020-06-13', from: 'LIS', to: 'MAD' },
        { date: '2020-06-18', from: 'MAD', to: 'SFO' },
      ]),
      time: 'Mar 3, 2020, 11:45:10 PM EST',
    },
    {
      title: 'Searched for flights from San Francisco to LIS on Jun 10, 2020 returning Jun 18, 2020',
      url: flightUrl([
        { date: '2020-06-10', from: '/m/0d6lp', to: 'LIS' },
        { date: '2020-06-18', from: 'LIS', to: '/m/0d6lp' },
      ]),
      time: 'Aug 14, 2019, 11:32:19 PM EST',
    },
    {
      title: 'Searched for flights from San Francisco to LIS on Jun 10, 2020 returning Jun 18, 2020',
      url: flightUrl([
        { date: '2020-06-10', from: '/m/0d6lp', to: 'LIS' },
        { date: '2020-06-18', from: 'LIS', to: '/m/0d6lp' },
      ]),
      time: 'Aug 14, 2019, 10:02:00 PM EST',
    },
    {
      title: 'Searched for flights from BOS to SFO on Feb 2, 2020',
      url: flightUrl([{ date: '2020-02-02', from: 'BOS', to: 'SFO' }]),
      time: 'Jan 5, 2020, 8:00:00 AM EST',
    },
  ];
}

/** Google Search activity as Takeout's JSON has it (newest first), all invented. */
export function searchJson(): Record<string, unknown>[] {
  const base = { header: 'Search', products: ['Search'], activityControls: ['Search Services History'] };
  const search = (q: string, time: string, extra: object = {}) => ({
    ...base, title: `Searched for ${q}`, titleUrl: `https://www.google.com/search?q=${encodeURIComponent(q)}`, time, ...extra,
  });
  return [
    search('lighthouse cafe', '2026-03-02T15:00:05.900Z', {
      locationInfos: [{
        name: 'At this general area',
        url: 'https://www.google.com/maps/@?api=1&map_action=map&center=10.500000,-20.250000&zoom=12',
        source: 'From your places (Home)',
      }],
    }),
    { ...base, title: 'Viewed Lighthouse Cafe', titleUrl: 'https://local.google.com/place?use=srp&id=1', time: '2026-03-02T15:00:05.900Z' },
    search('lighthouse', '2026-03-02T15:00:01.100Z'),
    { ...base, title: 'Used Search', time: '2025-06-01T00:00:00.000Z' },
    search('quotes " and { braces ] \\', '2025-05-01T12:00:00.000Z'),
    {
      ...base, title: 'Visited Lighthouse - Encyclopedia',
      titleUrl: 'https://www.google.com/url?q=https://example.org/wiki/Lighthouse%3Fa%3D1&usg=AOv', time: '2012-01-01T02:00:00.000Z',
    },
    {
      ...base, title: 'Visited http://ads.example.com/buy', titleUrl: 'http://ads.example.com/buy', time: '2011-08-09T10:20:30.400Z',
      details: [{ name: 'From Google Ads' }],
    },
  ];
}
