import { describe, expect, it } from 'vitest';
import {
  archiveNoteBody,
  articleItem,
  cleanLinkedInText,
  exportDateFromFilename,
  parseLinkedInDate,
  planLinkedInImport,
  recommendationItems,
  shareItems,
} from '../services/linkedin';
import { attachmentDisposition, cleanFilename, cleanMime } from '../services/noteFiles';

const iso = (ms: number | null) => (ms == null ? null : new Date(ms).toISOString());

// Shares.csv as LinkedIn writes it: every line of a post wrapped in its own quotes.
const SHARES = [
  'Date,ShareLink,ShareCommentary,SharedUrl,MediaUrl,Visibility',
  '2026-09-17 16:21:48,https://www.linkedin.com/feed/update/urn%3Ali%3Ashare%3A1,"How do we bid for attention? ""',
  '""""',
  '""I wrote about it here: https://lnkd.in/x""',
  '""Line two of the same paragraph""',
  '""""',
  '""Advice welcome! 💜","https://example.com/post","https://media.example/doc.pdf",MEMBER_NETWORK',
  '2011-06-17 01:54:06,https://www.linkedin.com/feed/update/urn%3Ali%3Ashare%3A2,"Just joined LinkedIn! So far, I like it. :)","","",MEMBER_NETWORK',
  '2026-10-01 10:00:00,https://www.linkedin.com/feed/update/urn%3Ali%3Ashare%3A3,"","https://example.com/reposted","",MEMBER_NETWORK',
].join('\n');

const ARTICLE = `<html><head><title>Communication</title></head><body>
    <img src="https://media.licdn.com/mediaC5612" alt="Cover" title="" />
      <h1><a href="https://www.linkedin.com/pulse/communication-me">Communication</a></h1>
    <p class="created">Created on 2021-02-04 19:25</p>
  <p class="published">Published on 2021-02-04 19:37</p>
  <div><p>First <strong>point</strong>.</p><p>Second.</p></div>
</body></html>`;

const DRAFT = `<html><head><title>Men</title></head><body>
      <h1>Men</h1>
    <p class="created">Created on 2022-05-25 15:01</p>
  <p class="published">Published on ---</p>
  <div></div>
</body></html>`;

describe('parseLinkedInDate (UTC)', () => {
  it.each([
    ['2026-11-10 00:14:02', '2026-11-10T00:14:02.000Z'],
    ['2026/09/18 05:12:42 UTC', '2026-09-18T05:12:42.000Z'],
    ['2018-08-06 23:54 UTC', '2018-08-06T23:54:00.000Z'],
    ['8/25/26, 12:57 PM', '2026-08-25T12:57:00.000Z'],
    ['07/20/22, 12:13 AM', '2022-07-20T00:13:00.000Z'],
    ['05/09/2022', '2022-05-09T00:00:00.000Z'],
    ['Tue Oct 20 13:15:05 GMT 2026', '2026-10-20T13:15:05.000Z'],
    ['May 6, 2025 at 2:24 PM (GMT)', '2025-05-06T14:24:00.000Z'],
  ])('%s', (raw, expected) => {
    expect(iso(parseLinkedInDate(raw))).toBe(expected);
  });

  it('rejects nonsense and impossible dates', () => {
    expect(parseLinkedInDate('stripped for privacy')).toBeNull();
    expect(parseLinkedInDate('2026-02-30 10:00:00')).toBeNull();
    expect(parseLinkedInDate('---')).toBeNull();
    expect(parseLinkedInDate('')).toBeNull();
  });

  it('reads the export date from the file name (MM-DD-YYYY)', () => {
    expect(exportDateFromFilename('Complete_LinkedInDataExport_12-08-2026.zip')).toBe('2026-12-08');
    expect(exportDateFromFilename('export.zip')).toBeNull();
  });
});

describe('cleanLinkedInText', () => {
  it('removes the per-line quoting and keeps paragraphs and line breaks', () => {
    expect(cleanLinkedInText('First para "\n""\n"Line a"\n"Line b"\n""\n"Last')).toBe('First para\n\nLine a  \nLine b\n\nLast');
  });

  it('leaves single-line text and real quotes alone', () => {
    expect(cleanLinkedInText('He said "hi" to me')).toBe('He said "hi" to me');
    expect(cleanLinkedInText('"Quoted"\nnot wrapped')).toBe('"Quoted"  \nnot wrapped');
  });
});

describe('shareItems', () => {
  it('makes a "Shared on LinkedIn" note per post with its links, skipping reposts without text', () => {
    const { items, skipped } = shareItems(SHARES);
    expect(skipped).toBe(1);
    expect(items).toHaveLength(2);
    const [first, second] = items;
    expect(first.title).toBe('Shared on LinkedIn');
    expect(iso(first.at)).toBe('2026-09-17T16:21:48.000Z');
    expect(first.body).toBe([
      'How do we bid for attention?',
      'I wrote about it here: https://lnkd.in/x  \nLine two of the same paragraph',
      'Advice welcome! 💜',
      '---',
      '- [Original post on LinkedIn](https://www.linkedin.com/feed/update/urn%3Ali%3Ashare%3A1)\n'
        + '- Shared link: <https://example.com/post>\n'
        + '- Shared media: <https://media.example/doc.pdf>',
    ].join('\n\n'));
    expect(first.source_ref).toBe('linkedin:share:https://www.linkedin.com/feed/update/urn%3Ali%3Ashare%3A1');
    expect(second.body).toMatch(/^Just joined LinkedIn! So far, I like it\. :\)\n\n---\n\n- \[Original post/);
  });
});

describe('recommendationItems', () => {
  const csv = [
    'First Name,Last Name,Company,Job Title,Text,Creation Date,Status',
    'Robin,Wilson,Acme,Engineer,"Great to work with ""',
    '""""',
    '""Highly recommended.",07/20/22 10:13 AM,VISIBLE',
    'stripped for privacy',
  ].join('\n');

  it('titles by direction and names who wrote it or who it is for', () => {
    const received = recommendationItems(csv, 'recommendation_received');
    expect(received).toHaveLength(1);
    expect(received[0].title).toBe('Recommendation Received');
    expect(received[0].body).toBe('**From:** Robin Wilson — Engineer at Acme\n\nGreat to work with\n\nHighly recommended.');
    expect(iso(received[0].at)).toBe('2022-07-20T10:13:00.000Z');

    const given = recommendationItems(csv, 'recommendation_given');
    expect(given[0].title).toBe('Recommendation Given');
    expect(given[0].body.startsWith('**For:** Robin Wilson')).toBe(true);
    expect(given[0].source_ref).not.toBe(received[0].source_ref);
  });
});

describe('articleItem', () => {
  it('uses the title, publish time, cover and content, and links back', () => {
    const item = articleItem('Articles/Articles/communication-me.html', ARTICLE);
    expect(item.title).toBe('Communication');
    expect(iso(item.at)).toBe('2021-02-04T19:37:00.000Z');
    expect(item.draft).toBe(false);
    expect(item.source_file).toBe('Articles/Articles/communication-me.html');
    expect(item.body).toBe(
      '![Cover](https://media.licdn.com/mediaC5612)\n\nFirst **point**.\n\nSecond.\n\n---\n\n'
      + '- [Original article on LinkedIn](https://www.linkedin.com/pulse/communication-me)',
    );
    expect(item.source_ref).toBe('linkedin:article:https://www.linkedin.com/pulse/communication-me');
  });

  it('dates an unpublished draft by when it was created', () => {
    const item = articleItem('Articles/Articles/2022-05-25 15:01:17.0-Men.html', DRAFT);
    expect(item.draft).toBe(true);
    expect(item.title).toBe('Men');
    expect(iso(item.at)).toBe('2022-05-25T15:01:00.000Z');
    expect(item.body).toBe('- Unpublished draft');
    expect(item.source_ref).toBe('linkedin:article-file:2022-05-25 15:01:17.0-Men.html');
  });
});

describe('planLinkedInImport', () => {
  const files = {
    shares: SHARES,
    recommendationsReceived: null,
    recommendationsGiven: null,
    articles: [{ path: 'Articles/Articles/b.html', html: ARTICLE }, { path: 'Articles/Articles/a.html', html: DRAFT }],
  };

  it('orders items stably, zones them, and unticks what was already imported', () => {
    const plan = planLinkedInImport({
      files,
      anchors: [{ at: Date.parse('2015-01-01T00:00:00Z'), timezone: 'Europe/Berlin' }],
      fallbackTimezone: 'America/Chicago',
      existingRefs: new Set(['linkedin:share:https://www.linkedin.com/feed/update/urn%3Ali%3Ashare%3A2']),
    });
    expect(plan.skipped_reposts).toBe(1);
    expect(plan.rows.map((r) => [r.index, r.kind, r.title])).toEqual([
      [0, 'share', 'Shared on LinkedIn'],
      [1, 'share', 'Shared on LinkedIn'],
      [2, 'article', 'Men'],
      [3, 'article', 'Communication'],
    ]);
    const [recent, old] = plan.rows;
    expect(recent).toMatchObject({ timezone: 'Europe/Berlin', tz_source: 'history', local_date: '2026-09-17', duplicate: null, selected_default: true });
    // Before the first check-in: the fallback zone (01:54 UTC is the previous evening in Chicago).
    expect(old).toMatchObject({ timezone: 'America/Chicago', tz_source: 'fallback', local_date: '2011-06-16', duplicate: 'imported', selected_default: false });
    expect(plan.rows[3].excerpt).toBe('First **point**.');
  });

  it('marks repeats within one export and undated rows', () => {
    const plan = planLinkedInImport({
      files: { ...files, shares: `${SHARES}\nnot a date,https://www.linkedin.com/feed/update/urn%3Ali%3Ashare%3A1,"Again","","",X`, articles: [] },
      anchors: [],
      fallbackTimezone: 'UTC',
      existingRefs: new Set(),
    });
    const last = plan.rows[plan.rows.length - 1];
    expect(last).toMatchObject({ error: 'No valid date', duplicate: 'batch', selected_default: false });
  });
});

describe('archiveNoteBody', () => {
  it('says what the file is and what came of it', () => {
    const body = archiveNoteBody({
      filename: 'Complete_LinkedInDataExport_12-08-2026.zip',
      bytes: 480 * 1024,
      fileCount: 56,
      exportDate: '2026-12-08',
      imported: { share: 12, article: 1, recommendation_received: 0, recommendation_given: 2 },
      skippedReposts: 3,
      leftOut: 1,
    });
    expect(body).toContain('`Complete_LinkedInDataExport_12-08-2026.zip` (480 KB, 56 files, exported 2026-12-08)');
    expect(body).toContain('- 12 posts\n- 1 article\n- 2 recommendations given');
    expect(body).not.toContain('received');
    expect(body).toContain('Not imported: 3 reposts with no text of their own; 1 item left unticked or already imported.');
  });

  it('works for an archive-only import', () => {
    const body = archiveNoteBody({
      filename: 'x.zip', bytes: 10, fileCount: 1, exportDate: null,
      imported: { share: 0, article: 0, recommendation_received: 0, recommendation_given: 0 }, skippedReposts: 0, leftOut: 0,
    });
    expect(body).toContain('Nothing from it was imported as notes.');
    expect(body).not.toContain('Not imported');
  });
});

describe('note file helpers', () => {
  it('cleans names and types', () => {
    expect(cleanFilename('../../etc/passwd')).toBe('passwd');
    expect(cleanFilename('C:\\Users\\me\\report.pdf')).toBe('report.pdf');
    expect(cleanFilename('a\u0000b.txt')).toBe('ab.txt');
    expect(cleanFilename('')).toBe('file');
    expect(cleanFilename(`${'x'.repeat(300)}.zip`)).toMatch(/^x+\.zip$/);
    expect(cleanFilename(`${'x'.repeat(300)}.zip`)).toHaveLength(255);
    expect(cleanMime('Application/ZIP; charset=binary')).toBe('application/zip');
    expect(cleanMime('text/html<script>')).toBe('application/octet-stream');
    expect(cleanMime(undefined)).toBe('application/octet-stream');
  });

  it('builds a download disposition with an ASCII fallback and the UTF-8 name', () => {
    expect(attachmentDisposition('Résumé "final".pdf'))
      .toBe(`attachment; filename="R_sum_ _final_.pdf"; filename*=UTF-8''R%C3%A9sum%C3%A9%20%22final%22.pdf`);
  });
});
