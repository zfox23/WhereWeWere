/**
 * Google Activity — client half.
 *
 * What Google Takeout's My Activity export holds, imported in Data › Import ›
 * Google Activity (never created by hand): Google Flights searches, shown on
 * the timeline and drawn by the Flights Data Toy, and Google Search history,
 * which is kept privately and shown nowhere on the timeline.
 */

import type { CheckinTypeClientPlugin, CheckInDetailProps, FileSample } from 'wwp-shared';
import { Plane } from 'lucide-react';
import { manifest } from './manifest';
import EntryDetail from './ui/EntryDetail';
import { FlightSearchCard } from './ui/FlightSearchCard';
import { GoogleActivitySettings } from './ui/GoogleActivitySettings';
import { SearchImportSection } from './ui/SearchImportSection';
import { toys } from './toys';
import { hasEntry, trimmedText } from '../../client/src/plugins/fileSample';

/** A My Activity .html file whose entries (the ones in the sample) include this product's. */
const isActivityPage = (text: string, product: string) =>
  text.includes('outer-cell') && new RegExp(`<p[^>]*>\\s*${product}\\s*<`).test(text);

/** The same for a .json file. */
const isActivityJson = (f: FileSample, product: string) =>
  trimmedText(f).startsWith('[') && /"title"\s*:/.test(f.text)
  && (new RegExp(`"header"\\s*:\\s*"${product}"`).test(f.text) || new RegExp(`"products"\\s*:\\s*\\[[^\\]]*"${product}"`).test(f.text));

export const client: CheckinTypeClientPlugin = {
  icon: Plane,
  iconColor: 'text-blue-500',
  // Required by the contract; with noCheckIn no route is registered for it.
  checkInPath: '/google-activity',
  noCheckIn: true,
  detailPath: '/google-activity/:id',

  detailPage: (props: CheckInDetailProps) => <EntryDetail {...props} />,
  timelineCard: FlightSearchCard,
  timelineLabel: (item) => (typeof item.data?.summary === 'string' && item.data.summary ? item.data.summary : null),
  importers: [
    {
      id: 'flights',
      title: 'Google Flights activity',
      keywords: ['Google Takeout', 'My Activity', 'MyActivity.html', 'Flight searches', 'html', 'json', 'zip', 'tgz'],
      component: GoogleActivitySettings,
      accept: '.html,.htm,.json,.zip,.tgz,.gz,.tar,text/html,application/json,application/zip,application/gzip',
      formats: 'Google Takeout › My Activity › Flights: MyActivity.html or .json, or the Takeout .zip/.tgz that holds it.',
      detect: (f) => {
        if (f.entries) return /^(zip|tgz|gz|tar)$/.test(f.extension) && hasEntry(f, /(^|\/)Flights\/MyActivity\.(html?|json)$/i);
        if (/^html?$/.test(f.extension)) return isActivityPage(f.text, 'Flights');
        if (f.extension === 'json') {
          return isActivityJson(f, 'Flights');
        }
        return false;
      },
    },
    {
      id: 'search',
      title: 'Google Search history',
      keywords: ['Google Takeout', 'My Activity', 'MyActivity.json', 'Search history', 'Searches', 'html', 'json', 'zip', 'tgz'],
      component: SearchImportSection,
      accept: '.html,.htm,.json,.zip,.tgz,.gz,.tar,text/html,application/json,application/zip,application/gzip',
      formats: 'Google Takeout › My Activity › Search: MyActivity.json or .html, or the Takeout .zip/.tgz that holds it.',
      detect: (f) => {
        if (f.entries) return /^(zip|tgz|gz|tar)$/.test(f.extension) && hasEntry(f, /(^|\/)Search\/MyActivity\.(html?|json)$/i);
        if (/^html?$/.test(f.extension)) return isActivityPage(f.text, 'Search');
        return f.extension === 'json' && isActivityJson(f, 'Search');
      },
    },
  ],
  toys,
};

export { manifest };
