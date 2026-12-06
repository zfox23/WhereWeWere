import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Loader2, ArrowLeft, ExternalLink, Plus, ListPlus, X,
  Pencil, Check, RefreshCw, ChevronDown,
} from 'lucide-react';
import { media } from '../api';
import AddToListModal from '../AddToListModal';
import MediaCheckinCard, { type CheckinPatch } from '../MediaCheckinCard';
import type { MediaCheckIn, MediaItem } from '../types';
import type { MediaSubtype } from '../../../../client/src/types';
import Stars from '../../../../client/src/components/Stars';
import ScorePicker from '../../../../client/src/components/ScorePicker';
import { MarkdownNote } from '../../../../client/src/components/checkin-card/MarkdownNote';
import {
  MEDIA_SUBTYPES, providerNameForItem, dateInTimezone, formatTimePlayed,
} from '../../utils/media';
import { slugify } from '../../../../client/src/utils/slugify';
import { usePageTitle } from '../../../../client/src/utils/pageTitle';

interface MediaDetailProps {
  subtype: MediaSubtype;
}

/** Draft state for editing the media item's own metadata (header edit mode). */
interface ItemEditDraft {
  title: string;
  author: string;
  release_year: string;
  image_url: string;
  external_url: string;
  platform: string;
  page_count: string;
  series_name: string;
  series_position: string;
  series_count: string;
  external_id: string;
  /** Item-level user metadata (all types). */
  rating: number;
  notes: string;
  /** Games only: cumulative time played. */
  time_hours: string;
  time_minutes: string;
  status: string;
  /** Games only: provider-sourced metadata (IGDB; directly editable). */
  overview: string;
  content_rating: string;
  players: string;
  coop: string;
  genres: string;
  developers: string;
  publishers: string;
}

/** Fields a provider can refresh via sync (all keys of MediaItem). */
type SyncableField =
  | 'title' | 'author' | 'release_year' | 'image_url' | 'platform'
  | 'external_id' | 'external_url'
  | 'overview' | 'content_rating' | 'players' | 'coop'
  | 'genres' | 'developers' | 'publishers'
  | 'page_count' | 'series_name' | 'series_position' | 'series_count';

interface MetadataDiff {
  field: SyncableField;
  current: string | number | string[] | null;
  proposed: string | number | string[];
}

const METADATA_FIELD_LABELS: Record<SyncableField, string> = {
  title: 'Title',
  author: 'Author',
  release_year: 'Release year',
  image_url: 'Image URL',
  platform: 'Platform',
  external_id: 'External ID',
  external_url: 'External URL',
  overview: 'Overview',
  content_rating: 'Content rating',
  players: 'Players',
  coop: 'Co-op',
  genres: 'Genres',
  developers: 'Developers',
  publishers: 'Publishers',
  page_count: 'Page count',
  series_name: 'Series',
  series_position: 'Series position',
  series_count: 'Series count',
};

/** Render a diff value (scalar or name array) as display text. */
function diffValueText(value: string | number | string[] | null): string {
  if (value == null) return '—';
  if (Array.isArray(value)) return value.length > 0 ? value.join(', ') : '—';
  return String(value);
}

export default function MediaDetail({ subtype }: MediaDetailProps) {
  const config = MEDIA_SUBTYPES[subtype];
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [item, setItem] = useState<MediaItem | null>(null);
  const [checkins, setCheckins] = useState<MediaCheckIn[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [highlightedCheckinId, setHighlightedCheckinId] = useState<string | null>(null);
  const location = useLocation();

  // Provider label for this item: games are always labeled IGDB (the single
  // game metadata provider); other types use the subtype's primary API.
  const providerName = providerNameForItem(subtype, item?.external_source, config.apiName);

  // The back button restores the page the user came from. Library cards pass
  // the library's current filter URL as `mediaFrom` in navigation state, so
  // returning there deep-links back to the previously-set filters. Without
  // it (e.g. arriving from the check-in form, a timeline link, or a shared
  // URL), fall back to the media check-in search screen.
  const handleBack = () => {
    const from = (location.state as { mediaFrom?: string } | null)?.mediaFrom;
    if (from && from.startsWith('/')) {
      navigate(from);
    } else {
      navigate(config.searchPath);
    }
  };

  const [showListModal, setShowListModal] = useState(false);
  // Header "More details" section (provider metadata and links); starts collapsed.
  const [showMoreDetails, setShowMoreDetails] = useState(false);

  // Header metadata edit mode.
  const [editingItem, setEditingItem] = useState(false);
  const [itemDraft, setItemDraft] = useState<ItemEditDraft | null>(null);
  const [savingItem, setSavingItem] = useState(false);
  const [itemEditError, setItemEditError] = useState<string | null>(null);

  // Provider sync (only meaningful in edit mode, for items with an external_id).
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncDiff, setSyncDiff] = useState<MetadataDiff[] | null>(null);
  const [acceptingField, setAcceptingField] = useState<SyncableField | null>(null);
  const [acceptingAll, setAcceptingAll] = useState(false);

  usePageTitle(`${config.label}: ${item?.title || ''}`);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    (async () => {
      try {
        const [itemData, checkinData] = await Promise.all([
          media.getItem(id),
          media.listCheckins(id),
        ]);
        if (cancelled) return;
        setItem(itemData);
        setCheckins(checkinData);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [id]);

  // Deep-link support: #checkin-<id> in the URL scrolls to and highlights the
  // matching check-in row (used by the MediaCard timestamp links on the timeline).
  useEffect(() => {
    const match = window.location.hash.match(/^#checkin-(.+)$/);
    if (!match || loading || checkins.length === 0) return;
    const checkinId = match[1];
    if (!checkins.some((c) => c.id === checkinId)) return;
    const el = document.getElementById(`checkin-${checkinId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    setHighlightedCheckinId(checkinId);
    const timer = setTimeout(() => setHighlightedCheckinId(null), 4000);
    return () => clearTimeout(timer);
  }, [checkins, loading, location.hash]);

  const openListModal = () => setShowListModal(true);

  /** Persist a partial check-in change, then refresh the header aggregates. */
  const updateCheckin = async (checkinId: string, patch: CheckinPatch) => {
    const updated = await media.updateCheckin(checkinId, patch);
    setCheckins((prev) => prev.map((c) => (c.id === checkinId ? { ...c, ...updated } : c)));
    if (item) setItem(await media.getItem(item.id));
  };

  const deleteCheckin = async (checkinId: string) => {
    await media.deleteCheckin(checkinId);
    setCheckins((prev) => prev.filter((c) => c.id !== checkinId));
    if (item) setItem(await media.getItem(item.id));
  };

  const handleAddToTimeline = () => {
    if (!item) return;
    if (subtype === 'tv_show') {
      navigate(`/media-check-in/tv/${item.id}/${slugify(item.title)}`);
    } else {
      navigate(`${config.searchPath}/${item.id}/${slugify(item.title)}`);
    }
  };

  // --- Header metadata editing -------------------------------------------------

  const startItemEdit = () => {
    if (!item) return;
    setItemEditError(null);
    setSyncError(null);
    setSyncDiff(null);
    setItemDraft({
      title: item.title || '',
      author: item.author || '',
      release_year: item.release_year != null ? String(item.release_year) : '',
      image_url: item.image_url || '',
      external_url: item.external_url || '',
      platform: item.platform || '',
      page_count: item.page_count != null ? String(item.page_count) : '',
      series_name: item.series_name || '',
      series_position: item.series_position != null ? String(item.series_position) : '',
      series_count: item.series_count != null ? String(item.series_count) : '',
      external_id: item.external_id || '',
      rating: item.rating ?? 0,
      notes: item.notes || '',
      time_hours: item.time_played_minutes != null ? String(Math.floor(item.time_played_minutes / 60)) : '',
      time_minutes: item.time_played_minutes != null ? String(item.time_played_minutes % 60) : '',
      status: item.status || '',
      overview: item.overview || '',
      content_rating: item.content_rating || '',
      players: item.players != null ? String(item.players) : '',
      coop: item.coop || '',
      genres: (item.genres || []).join(', '),
      developers: (item.developers || []).join(', '),
      publishers: (item.publishers || []).join(', '),
    });
    setEditingItem(true);
  };

  const cancelItemEdit = () => {
    setEditingItem(false);
    setItemDraft(null);
    setItemEditError(null);
    setSyncError(null);
    setSyncDiff(null);
  };

  const patchItemDraft = (patch: Partial<ItemEditDraft>) =>
    setItemDraft((d) => (d ? { ...d, ...patch } : d));

  /** Persist a subset of the current item draft (or explicit fields). */
  const saveItemFields = async (explicit?: Partial<ItemEditDraft>): Promise<boolean> => {
    if (!item || !itemDraft) return false;
    const d = explicit ? { ...itemDraft, ...explicit } : itemDraft;
    const payload: Record<string, unknown> = {};
    const put = (key: string, value: string, numeric = false) => {
      payload[key] = numeric ? (value.trim() === '' ? null : parseInt(value, 10) || null)
        : (value.trim() === '' ? null : value.trim());
    };
    payload.title = d.title.trim();
    put('author', d.author);
    put('release_year', d.release_year, true);
    put('image_url', d.image_url);
    put('external_url', d.external_url);
    if (subtype === 'game') put('platform', d.platform);
    if (subtype === 'book') {
      put('page_count', d.page_count, true);
      put('series_name', d.series_name);
      put('series_position', d.series_position, true);
      put('series_count', d.series_count, true);
    }
    // Only send external_id when it differs from the saved value (setting it
    // derives external_source on the server; clearing is not supported here).
    if (subtype !== 'board_game' && d.external_id.trim() !== (item.external_id || '')) {
      payload.external_id = d.external_id.trim() || null;
    }
    // Item-level user metadata (independent of check-ins).
    payload.rating = d.rating > 0 ? d.rating : null;
    payload.notes = d.notes.trim() || null;
    if (subtype === 'game') {
      const h = parseInt(d.time_hours, 10);
      const m = parseInt(d.time_minutes, 10);
      const total = (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
      payload.time_played_minutes = total > 0 ? total : null;
      payload.status = d.status || null;
      // Provider-sourced game metadata (comma-separated lists → string arrays; empty → null).
      payload.overview = d.overview.trim() || null;
      payload.content_rating = d.content_rating.trim() || null;
      const players = d.players.trim() === '' ? null : parseInt(d.players, 10);
      payload.players = players != null && Number.isInteger(players) && players > 0 ? players : null;
      payload.coop = d.coop.trim() || null;
      const toArr = (s: string) =>
        s.split(',').map((v) => v.trim()).filter((v) => v !== '');
      const nameArr = (s: string) => {
        const a = toArr(s);
        return a.length > 0 ? a : null;
      };
      payload.genres = nameArr(d.genres);
      payload.developers = nameArr(d.developers);
      payload.publishers = nameArr(d.publishers);
    }
    try {
      setSavingItem(true);
      // PUT returns the full item with aggregates (same shape as GET).
      const updated = await media.updateItem(item.id, payload);
      setItem(updated);
      setItemDraft({ ...d, external_id: updated.external_id || '' });
      return true;
    } catch (err) {
      setItemEditError(err instanceof Error ? err.message : 'Failed to save changes');
      return false;
    } finally {
      setSavingItem(false);
    }
  };

  const saveItemEdit = async () => {
    if (!itemDraft) return;
    if (!itemDraft.title.trim()) {
      setItemEditError('Title is required.');
      return;
    }
    const ok = await saveItemFields();
    if (ok) cancelItemEdit();
  };

  // --- Provider sync -----------------------------------------------------------

  const buildSyncDiff = (
    base: { author?: string | null; release_year?: number | null; image_url?: string | null; platform?: string | null;
      external_id?: string | null; external_url?: string | null;
      overview?: string | null; content_rating?: string | null; players?: number | null; coop?: string | null;
      genres?: string[] | null; developers?: string[] | null; publishers?: string[] | null;
      page_count?: number | null; series_name?: string | null; series_position?: number | null; series_count?: number | null },
    metadata: Record<string, string | number | string[] | null>
  ): MetadataDiff[] => {
    const diffs: MetadataDiff[] = [];
    const push = (field: SyncableField, current: string | number | string[] | null | undefined, proposed: string | number | string[] | null | undefined) => {
      if (proposed == null || proposed === '' || (Array.isArray(proposed) && proposed.length === 0)) return;
      const cur = current == null || current === '' || (Array.isArray(current) && current.length === 0) ? null : current;
      if (String(cur ?? '') === String(proposed)) return;
      if (Array.isArray(cur) && Array.isArray(proposed) && cur.join(',') === proposed.join(',')) return;
      diffs.push({ field, current: cur, proposed: proposed as string | number | string[] });
    };
    // Title diff is computed against the (possibly already-edited) draft.
    if (itemDraft && metadata.title != null && String(metadata.title) !== itemDraft.title.trim()) {
      diffs.push({ field: 'title', current: itemDraft.title.trim(), proposed: String(metadata.title) });
    }
    push('author', base.author, metadata.author);
    push('release_year', base.release_year, metadata.release_year);
    push('image_url', base.image_url, metadata.image_url);
    push('platform', base.platform, metadata.platform);
    push('external_id', base.external_id, metadata.external_id);
    push('external_url', base.external_url, metadata.external_url);
    push('overview', base.overview, metadata.overview);
    push('content_rating', base.content_rating, metadata.content_rating);
    push('players', base.players, metadata.players);
    push('coop', base.coop, metadata.coop);
    push('genres', base.genres, metadata.genres);
    push('developers', base.developers, metadata.developers);
    push('publishers', base.publishers, metadata.publishers);
    push('page_count', base.page_count, metadata.page_count);
    push('series_name', base.series_name, metadata.series_name);
    push('series_position', base.series_position, metadata.series_position);
    push('series_count', base.series_count, metadata.series_count);
    return diffs;
  };

  const handleSyncMetadata = async () => {
    if (!item || !itemDraft || !config.apiName) return;
    // Sync resolves against the form's CURRENT title / external id (sent to
    // the server), so there is no need to save first. Games are exempt from
    // the id requirement: a local-only game is re-keyed by the server via
    // title search.
    const draftExternalId = itemDraft.external_id.trim();
    if (!draftExternalId && !item.external_id && subtype !== 'game') {
      setSyncError('Enter the external ID above, then sync.');
      return;
    }
    setSyncing(true);
    setSyncError(null);
    setSyncDiff(null);
    try {
      // Re-read the item so the diff compares provider values against fresh
      // server state.
      const [freshItem, res] = await Promise.all([
        media.getItem(item.id),
        media.syncItem(item.id, { title: itemDraft.title.trim(), external_id: draftExternalId }),
      ]);
      setItem(freshItem);
      const diffs = buildSyncDiff(freshItem, res.metadata);
      if (diffs.length === 0) {
        setSyncError(`Metadata from ${res.provider} is already up to date.`);
      } else {
        setSyncDiff(diffs);
      }
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Sync failed');
    } finally {
      setSyncing(false);
    }
  };

  const acceptDiffField = async (field: SyncableField) => {
    if (!item || !syncDiff) return;
    const row = syncDiff.find((d) => d.field === field);
    if (!row) return;
    setAcceptingField(field);
    setSyncError(null);
    try {
      const payload: Record<string, unknown> = { [field]: row.proposed };
      const updated = await media.updateItem(item.id, payload);
      setItem(updated);
      // Mirror into the edit draft for fields the draft actually holds so the
      // open edit form doesn't go stale. Arrays (genres/developers/publishers)
      // are stored comma-separated in the draft.
      if (itemDraft && field in itemDraft) {
        const draftKey = field as keyof ItemEditDraft;
        const proposed = row.proposed;
        const value = proposed == null
          ? ''
          : Array.isArray(proposed) ? proposed.join(', ') : String(proposed);
        setItemDraft((d) => (d ? { ...d, [draftKey]: value } : d));
      }
      const remaining = syncDiff.filter((d) => d.field !== field);
      setSyncDiff(remaining.length > 0 ? remaining : null);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Failed to apply change');
    } finally {
      setAcceptingField(null);
    }
  };

  const rejectDiffField = (field: SyncableField) => {
    setSyncDiff((prev) => {
      if (!prev) return prev;
      const remaining = prev.filter((d) => d.field !== field);
      return remaining.length > 0 ? remaining : null;
    });
  };

  const acceptAllDiff = async () => {
    if (!item || !syncDiff || syncDiff.length === 0) return;
    setAcceptingAll(true);
    setSyncError(null);
    try {
      const payload: Record<string, unknown> = {};
      for (const row of syncDiff) payload[row.field] = row.proposed;
      const updated = await media.updateItem(item.id, payload);
      setItem(updated);
      setSyncDiff(null);
      cancelItemEdit();
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Failed to apply changes');
    } finally {
      setAcceptingAll(false);
    }
  };

  /** Home URL with a single-day filter applied (opens in a new tab). */
  const homeDateUrl = (checkin: MediaCheckIn): string => {
    const date = dateInTimezone(checkin.checked_in_at, checkin.checkin_timezone);
    const url = new URL('/', window.location.origin);
    url.searchParams.set('from', date);
    url.searchParams.set('to', date);
    return `${url.pathname}${url.search}`;
  };

  const hasMoreDetails = item != null && (
    !!item.external_url || item.steam_appid != null || (subtype === 'game' && !!(
      item.overview || item.content_rating || item.players != null || item.coop || item.platform
      || item.genres?.length || item.developers?.length || item.publishers?.length
    ))
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="animate-spin text-primary-600" size={32} />
      </div>
    );
  }

  if (error || !item) {
    return (
      <div className="space-y-4">
        <button
          onClick={handleBack}
          className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700"
        >
          <ArrowLeft size={15} /> Back
        </button>
        <div className="text-red-600 dark:text-red-400">{error || 'Failed to load media item'}</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <button
        onClick={handleBack}
        className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
      >
        <ArrowLeft size={15} /> {config.plural}
      </button>

      {/* Header */}
      <div className={`relative bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-5 flex gap-5 ${editingItem ? '' : 'flex-wrap'}`}>
        {!editingItem && (
          <button
            onClick={startItemEdit}
            className="absolute top-3.5 right-3.5 p-2 rounded-lg text-gray-400 hover:text-primary-500 hover:bg-primary-50 dark:text-gray-500 dark:hover:text-primary-400 dark:hover:bg-primary-900/20"
            title="Edit metadata"
          >
            <Pencil size={15} />
          </button>
        )}
        {editingItem && itemDraft ? (
          <>
            {itemDraft.image_url.trim() ? (
              <img src={itemDraft.image_url.trim()} alt={itemDraft.title} className="w-24 h-32 object-cover rounded-xl shadow-md shrink-0" />
            ) : (
              <div className="w-24 h-32 rounded-xl bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-4xl shrink-0">
                {config.icon}
              </div>
            )}
            <div className="min-w-0 flex flex-col gap-2.5 pr-8">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="block sm:col-span-2">
                  <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Title</span>
                  <input
                    type="text"
                    value={itemDraft.title}
                    onChange={(e) => patchItemDraft({ title: e.target.value })}
                    className="input text-sm mt-0.5"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Author</span>
                  <input
                    type="text"
                    value={itemDraft.author}
                    onChange={(e) => patchItemDraft({ author: e.target.value })}
                    placeholder="—"
                    className="input text-sm mt-0.5"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Release year</span>
                  <input
                    type="number"
                    min={0}
                    value={itemDraft.release_year}
                    onChange={(e) => patchItemDraft({ release_year: e.target.value })}
                    placeholder="e.g. 2019"
                    inputMode="numeric"
                    className="input text-sm mt-0.5"
                  />
                </label>
                {subtype === 'game' && (
                  <label className="block sm:col-span-2">
                    <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Platform</span>
                    <input
                      type="text"
                      value={itemDraft.platform}
                      onChange={(e) => patchItemDraft({ platform: e.target.value })}
                      placeholder="e.g. PlayStation 5"
                      className="input text-sm mt-0.5"
                    />
                  </label>
                )}
                {subtype === 'book' && (
                  <>
                    <label className="block">
                      <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Page count</span>
                      <input
                        type="number"
                        min={0}
                        value={itemDraft.page_count}
                        onChange={(e) => patchItemDraft({ page_count: e.target.value })}
                        placeholder="—"
                        inputMode="numeric"
                        className="input text-sm mt-0.5"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Series</span>
                      <input
                        type="text"
                        value={itemDraft.series_name}
                        onChange={(e) => patchItemDraft({ series_name: e.target.value })}
                        placeholder="—"
                        className="input text-sm mt-0.5"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Series position</span>
                      <input
                        type="number"
                        min={0}
                        value={itemDraft.series_position}
                        onChange={(e) => patchItemDraft({ series_position: e.target.value })}
                        placeholder="—"
                        inputMode="numeric"
                        className="input text-sm mt-0.5"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Books in series</span>
                      <input
                        type="number"
                        min={0}
                        value={itemDraft.series_count}
                        onChange={(e) => patchItemDraft({ series_count: e.target.value })}
                        placeholder="—"
                        inputMode="numeric"
                        className="input text-sm mt-0.5"
                      />
                    </label>
                  </>
                )}
                <label className="block sm:col-span-2">
                  <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Image URL</span>
                  <input
                    type="text"
                    value={itemDraft.image_url}
                    onChange={(e) => patchItemDraft({ image_url: e.target.value })}
                    placeholder="https://…"
                    className="input text-sm mt-0.5 font-mono text-xs"
                  />
                </label>
                <label className="block sm:col-span-2">
                  <span className="text-xs font-medium text-gray-500 dark:text-gray-400">External URL</span>
                  <input
                    type="text"
                    value={itemDraft.external_url}
                    onChange={(e) => patchItemDraft({ external_url: e.target.value })}
                    placeholder="https://…"
                    className="input text-sm mt-0.5 font-mono text-xs"
                  />
                </label>
                {subtype === 'game' && (
                  <div className="sm:col-span-2 border-t border-gray-200 dark:border-gray-700 pt-2.5 mt-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400 mb-2">
                      About the game <span className="normal-case font-normal">(from {providerName}, editable)</span>
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <label className="block sm:col-span-2">
                        <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Overview</span>
                        <textarea
                          value={itemDraft.overview}
                          onChange={(e) => patchItemDraft({ overview: e.target.value })}
                          rows={3}
                          placeholder="Synopsis…"
                          className="input text-sm mt-0.5 resize-y"
                        />
                      </label>
                      <label className="block">
                        <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Content rating</span>
                        <input
                          type="text"
                          value={itemDraft.content_rating}
                          onChange={(e) => patchItemDraft({ content_rating: e.target.value })}
                          placeholder="e.g. E10+ - Everyone 10+"
                          className="input text-sm mt-0.5"
                        />
                      </label>
                      <div className="grid grid-cols-2 gap-2.5">
                        <label className="block">
                          <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Players</span>
                          <input
                            type="number"
                            min={1}
                            value={itemDraft.players}
                            onChange={(e) => patchItemDraft({ players: e.target.value })}
                            placeholder="—"
                            inputMode="numeric"
                            className="input text-sm mt-0.5"
                          />
                        </label>
                        <label className="block">
                          <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Co-op</span>
                          <select
                            value={itemDraft.coop}
                            onChange={(e) => patchItemDraft({ coop: e.target.value })}
                            className="input text-sm mt-0.5"
                          >
                            <option value="">—</option>
                            <option value="Yes">Yes</option>
                            <option value="No">No</option>
                          </select>
                        </label>
                      </div>
                      <label className="block">
                        <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Genres <span className="font-normal">(comma-separated)</span></span>
                        <input
                          type="text"
                          value={itemDraft.genres}
                          onChange={(e) => patchItemDraft({ genres: e.target.value })}
                          placeholder="e.g. Action, Platform"
                          className="input text-sm mt-0.5"
                        />
                      </label>
                      <label className="block">
                        <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Developers <span className="font-normal">(comma-separated)</span></span>
                        <input
                          type="text"
                          value={itemDraft.developers}
                          onChange={(e) => patchItemDraft({ developers: e.target.value })}
                          placeholder="e.g. Sega"
                          className="input text-sm mt-0.5"
                        />
                      </label>
                      <label className="block sm:col-span-2">
                        <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Publishers <span className="font-normal">(comma-separated)</span></span>
                        <input
                          type="text"
                          value={itemDraft.publishers}
                          onChange={(e) => patchItemDraft({ publishers: e.target.value })}
                          placeholder="e.g. Sega"
                          className="input text-sm mt-0.5"
                        />
                      </label>
                    </div>
                  </div>
                )}
                <div className="sm:col-span-2 border-t border-gray-200 dark:border-gray-700 pt-2.5 mt-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400 mb-2">
                    Your details {subtype === 'game' ? '(the game itself, not a check-in)' : '(independent of check-ins)'}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="block sm:col-span-2">
                      <span className="text-xs font-medium text-gray-500 dark:text-gray-400">My rating</span>
                      <ScorePicker value={itemDraft.rating} onChange={(v: number) => patchItemDraft({ rating: v })} />
                    </label>
                    {subtype === 'game' && (
                      <>
                        <label className="block">
                          <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Status</span>
                          <select
                            value={itemDraft.status}
                            onChange={(e) => patchItemDraft({ status: e.target.value })}
                            className="input text-sm mt-0.5"
                          >
                            <option value="">—</option>
                            <option value="completed">Completed</option>
                            <option value="in_progress">In progress</option>
                            <option value="started">Started</option>
                            <option value="dropped">Dropped</option>
                          </select>
                        </label>
                        <label className="block">
                          <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Total time played</span>
                          <div className="flex items-center gap-2 w-fit mt-0.5">
                            <input
                              type="number"
                              min="0"
                              max="10000"
                              value={itemDraft.time_hours}
                              onChange={(e) => patchItemDraft({ time_hours: e.target.value })}
                              placeholder="0"
                              inputMode="numeric"
                              className="input text-sm w-20"
                            />
                            <span className="text-xs text-gray-500">h</span>
                            <input
                              type="number"
                              min="0"
                              max="59"
                              value={itemDraft.time_minutes}
                              onChange={(e) => patchItemDraft({ time_minutes: e.target.value })}
                              placeholder="0"
                              inputMode="numeric"
                              className="input text-sm w-20"
                            />
                            <span className="text-xs text-gray-500">m</span>
                          </div>
                        </label>
                      </>
                    )}
                    <label className="block sm:col-span-2">
                      <span className="text-xs font-medium text-gray-500 dark:text-gray-400">My notes (Markdown)</span>
                      <textarea
                        value={itemDraft.notes}
                        onChange={(e) => patchItemDraft({ notes: e.target.value })}
                        rows={3}
                        placeholder="Your notes about this item…"
                        className="input text-sm mt-0.5 resize-y"
                      />
                    </label>
                  </div>
                </div>
                {subtype !== 'board_game' && (
                  <label className="block sm:col-span-2">
                    <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                      {providerName} ID
                      <span className="font-normal text-gray-400">
                        {' — '}
                        {subtype === 'game'
                          ? 'optional — sync finds the game by title when this is empty'
                          : `set this to enable syncing metadata from ${providerName}`}
                      </span>
                    </span>
                    <input
                      type="text"
                      value={itemDraft.external_id}
                      onChange={(e) => patchItemDraft({ external_id: e.target.value })}
                      placeholder={item.external_id ? item.external_id : `e.g. ${providerName} ID`}
                      className="input text-sm mt-0.5 font-mono text-xs"
                    />
                  </label>
                )}
              </div>
              {itemEditError && <p className="text-xs text-red-500 dark:text-red-400">{itemEditError}</p>}
              <div className="flex items-center gap-2 pt-1 flex-wrap">
                <button
                  onClick={saveItemEdit}
                  disabled={savingItem}
                  className="btn-primary text-sm"
                >
                  {savingItem ? <Loader2 size={15} className="mr-1.5 animate-spin" /> : <Check size={15} className="mr-1.5" />}
                  Save
                </button>
                <button onClick={cancelItemEdit} className="btn-secondary text-sm">
                  <X size={15} className="mr-1.5" />
                  Cancel
                </button>
                {config.apiName && (
                  <button
                    onClick={handleSyncMetadata}
                    disabled={syncing || savingItem}
                    className="btn-secondary text-sm"
                    title="Fetch the latest metadata from the provider and review the changes"
                  >
                    {syncing ? <Loader2 size={15} className="mr-1.5 animate-spin" /> : <RefreshCw size={15} className="mr-1.5" />}
                    Sync metadata from {providerName}
                  </button>
                )}
              </div>
              {syncError && <p className="text-xs text-amber-600 dark:text-amber-400">{syncError}</p>}
            </div>
          </>
        ) : (
          <>
            {item.image_url ? (
              <img src={item.image_url} alt={item.title} className="w-24 h-32 object-cover rounded-xl shadow-md shrink-0" />
            ) : (
              <div className="w-24 h-32 rounded-xl bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-4xl shrink-0">
                {config.icon}
              </div>
            )}
            <div className="flex-1 min-w-0 flex flex-col">
              <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100 leading-tight">{item.title}</h1>
              {item.author && <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">{item.author}</p>}
              {subtype === 'book' && item.series_name && (
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  {item.series_position != null && <span>#{item.series_position}{item.series_count != null ? ` of ${item.series_count}` : ''} in </span>}
                  <span className="italic">{item.series_name}</span>
                </p>
              )}
              <div className="flex items-center gap-4 mt-1.5 flex-wrap">
                {item.release_year && <span className="text-sm text-gray-500">{item.release_year}</span>}
                {subtype === 'book' && item.page_count != null && (
                  <span className="text-sm text-gray-500">{item.page_count} pages</span>
                )}
                {subtype === 'game' && item.time_played_minutes != null && (
                  <span className="text-sm text-gray-500">
                    {formatTimePlayed(item.time_played_minutes)} played
                  </span>
                )}
                {subtype === 'game' && item.status != null && (
                  <span className="text-sm text-gray-500 capitalize">{item.status.replace('_', ' ')}</span>
                )}
                {item.my_rating != null && item.my_rating > 0 && (
                  <span className="flex items-center gap-1.5">
                    <Stars value={item.my_rating} />
                  </span>
                )}
                {item.last_checkin_at && (
                  <span className="text-xs text-gray-400">
                    Last check-in: {new Date(item.last_checkin_at).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}
                  </span>
                )}
              </div>
              {item.notes && (
                <div className="mt-2 rounded-lg bg-gray-50 dark:bg-gray-800/60 px-3 py-2 text-sm text-gray-600 dark:text-gray-300">
                  <MarkdownNote note={item.notes} />
                </div>
              )}
              <div className="flex items-center gap-3 mt-auto pt-4">
                <button onClick={openListModal} className="btn-secondary text-sm">
                  <ListPlus size={15} className="mr-1.5" />
                  Add to List
                </button>
                {hasMoreDetails && (
                  <button
                    onClick={() => setShowMoreDetails((v) => !v)}
                    aria-expanded={showMoreDetails}
                    className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-primary-600 dark:text-gray-400 dark:hover:text-primary-400"
                  >
                    {showMoreDetails ? 'Less' : 'More details'}
                    <ChevronDown size={14} className={`transition-transform ${showMoreDetails ? 'rotate-180' : ''}`} />
                  </button>
                )}
              </div>
            </div>
            {showMoreDetails && (
              <div className="basis-full min-w-0 space-y-3">
                {/* Game metadata from the provider (display-only; edited via provider sync) */}
                {subtype === 'game' && (item.overview || item.content_rating || item.players != null || item.coop || item.platform || item.genres?.length || item.developers?.length || item.publishers?.length) && (
                  <div className="space-y-2">
                    {item.genres && item.genres.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {item.genres.map((g) => (
                          <span key={g} className="px-2 py-0.5 rounded-full bg-primary-50 dark:bg-primary-900/20 text-primary-700 dark:text-primary-300 text-xs font-medium">
                            {g}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="flex items-center gap-3 flex-wrap text-sm text-gray-500 dark:text-gray-400">
                      {item.content_rating && (
                        <span className="px-2 py-0.5 rounded-md bg-gray-100 dark:bg-gray-800 text-xs font-semibold text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700">
                          {item.content_rating}
                        </span>
                      )}
                      {item.players != null && (
                        <span>{item.players} player{item.players > 1 ? 's' : ''}</span>
                      )}
                      {item.coop && item.coop.toLowerCase() !== 'no' && (
                        <span>Co-op</span>
                      )}
                      {item.platform && <span>{item.platform}</span>}
                    </div>
                    {(item.developers?.length || item.publishers?.length) && (
                      <div className="text-xs text-gray-500 dark:text-gray-400 space-y-0.5">
                        {item.developers && item.developers.length > 0 && (
                          <p>Developed by {item.developers.join(', ')}</p>
                        )}
                        {item.publishers && item.publishers.length > 0 && (
                          <p>Published by {item.publishers.join(', ')}</p>
                        )}
                      </div>
                    )}
                    {item.overview && (
                      <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">{item.overview}</p>
                    )}
                  </div>
                )}
                {(item.external_url || item.steam_appid != null) && (
                  <div className="flex items-center gap-4 flex-wrap">
                    {item.external_url && (
                      <a
                        href={item.external_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-primary-600 hover:underline"
                      >
                        View on {providerName || 'web'} <ExternalLink size={11} />
                      </a>
                    )}
                    {item.steam_appid != null && (
                      <a
                        href={`https://store.steampowered.com/app/${item.steam_appid}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-primary-600 hover:underline"
                      >
                        View on Steam <ExternalLink size={11} />
                      </a>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Metadata sync diff (shown in edit mode after a provider sync) */}
      {editingItem && syncDiff && syncDiff.length > 0 && (
        <div className="bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-primary-200 dark:border-primary-800/40 shadow-sm shadow-black/3 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300">
              Proposed changes from {providerName}
            </h2>
            <button
              onClick={acceptAllDiff}
              disabled={acceptingAll}
              className="btn-primary text-xs whitespace-nowrap"
            >
              {acceptingAll ? <Loader2 size={13} className="mr-1.5 animate-spin" /> : <Check size={13} className="mr-1.5" />}
              Accept all
            </button>
          </div>
          <ul className="divide-y divide-gray-50 dark:divide-gray-800/50">
            {syncDiff.map((row) => (
              <li key={row.field} className="px-4 py-2.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-gray-500 dark:text-gray-400">{METADATA_FIELD_LABELS[row.field]}</div>
                  <div className="text-sm text-gray-700 dark:text-gray-300 break-words">
                    <span className="text-gray-400 line-through">{diffValueText(row.current)}</span>
                    <span className="mx-1.5 text-gray-300 dark:text-gray-600">→</span>
                    <span className="font-medium">{diffValueText(row.proposed)}</span>
                  </div>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    onClick={() => rejectDiffField(row.field)}
                    disabled={acceptingAll || acceptingField !== null}
                    className="p-1.5 text-gray-300 hover:text-gray-500 dark:text-gray-600 dark:hover:text-gray-300 disabled:opacity-40"
                    title="Reject this change"
                  >
                    <X size={14} />
                  </button>
                  <button
                    onClick={() => acceptDiffField(row.field)}
                    disabled={acceptingAll || acceptingField !== null}
                    className="p-1.5 text-gray-300 hover:text-green-500 dark:text-gray-600 dark:hover:text-green-400 disabled:opacity-40"
                    title="Accept this change"
                  >
                    {acceptingField === row.field
                      ? <Loader2 size={14} className="animate-spin" />
                      : <Check size={14} />}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Check-ins */}
      <div className="bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300">
            Check-ins ({checkins.length})
          </h2>
          <button
            onClick={handleAddToTimeline}
            className="btn-secondary text-xs px-2 py-1"
            title="Add to timeline"
          >
            <Plus size={12} className="mr-1" />
            New
          </button>
        </div>
        {checkins.length === 0 ? (
          <div className="px-4 py-8 text-center text-sm text-gray-400">
            No check-ins yet. Use “New” to record one.
          </div>
        ) : (
          <ul className="divide-y divide-gray-100 dark:divide-gray-800/60">
            {checkins.map((c) => (
              <MediaCheckinCard
                key={c.id}
                checkin={c}
                subtype={subtype}
                highlighted={highlightedCheckinId === c.id}
                homeUrl={homeDateUrl(c)}
                onUpdate={(patch) => updateCheckin(c.id, patch)}
                onDelete={() => deleteCheckin(c.id)}
              />
            ))}
          </ul>
        )}
      </div>

      {showListModal && id && <AddToListModal itemId={id} onClose={() => setShowListModal(false)} />}
    </div>
  );
}
