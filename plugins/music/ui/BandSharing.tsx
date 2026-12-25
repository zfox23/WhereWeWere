/**
 * Settings › Sharing: Band Class's own switch and who it lets in. Inviting,
 * answering invites and the open link are on the toy's People page.
 */

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { PeopleView } from 'band-class/core';
import { ArrowRight, School } from 'lucide-react';
import { request } from '../../../client/src/api/client';

const names = (list: string[]) => new Intl.ListFormat('en-US').format(list);

export default function BandSharing() {
  const [view, setView] = useState<PeopleView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    request<PeopleView>('/music/band/people').then(setView, (e) => setError((e as Error).message));
  }, []);
  const turn = async (on: boolean) => {
    setBusy(true);
    setError(null);
    try {
      setView(await request<PeopleView>('/music/band/people/sharing', { method: 'PUT', body: JSON.stringify({ on }) }));
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };
  const guests = view?.given.filter((i) => i.status === 'accepted').map((i) => i.person.name) ?? [];
  const waiting = view?.received.filter((i) => i.status === 'pending').length ?? 0;
  return (
    <section className="bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-6 space-y-4">
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
        <School size={20} /> Band Class
      </h2>
      <p className="text-sm text-gray-500 dark:text-gray-400">
        Separate from the shares above. The people you invite can visit your classroom: your students, their rooms,
        songs and stories (which are written from your notes, places, moods and calendar), and your margin notes only if you open them in Band Class › Settings › Set up your class.
        Switching this off closes it to everyone at once. It doesn’t affect Band Camps you’ve joined, or a link you’ve made.
      </p>
      {view && (
        <label className="flex items-center gap-3 text-sm text-gray-800 dark:text-gray-200">
          <input type="checkbox" className="h-4 w-4 accent-[#ea580c]" checked={view.sharing} disabled={busy} onChange={(e) => void turn(e.target.checked)} />
          Let the people I’ve invited into my classroom
        </label>
      )}
      {view && (
        <p className="text-sm text-gray-500 dark:text-gray-400">
          {guests.length ? `${names(guests)} ${view.sharing ? 'can visit' : 'could visit if you switched this on'}.` : 'Nobody has accepted an invite yet.'}
          {view.link ? ' A link shows some of your students to anyone who has it.' : ''}
          {waiting ? ` ${waiting === 1 ? 'An invite is' : `${waiting} invites are`} waiting for your answer.` : ''}
        </p>
      )}
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      <Link to="/toys/band/people" target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-sm text-primary-600 dark:text-primary-400 hover:underline">
        Invites and the link <ArrowRight size={14} />
      </Link>
    </section>
  );
}
