/**
 * Settings > Mood > Moods: the moods offered when checking in.
 *
 * Drag to reorder (the picker and filters follow this order). Each mood has a
 * name, a level (1–5, which drives colours and stats) and an icon per pack.
 * The five defaults can be renamed, re-iconed and hidden; custom moods can
 * also change level and be deleted, after choosing where their check-ins go.
 */

import { useMemo, useState } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import type { DragEndEvent } from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { AlertCircle, Eye, EyeOff, GripVertical, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react';
import { MoodIcon, MOOD_COLORS } from './MoodIcons';
import { MoodIconPicker, type MoodIcons } from './MoodIconPicker';
import { levelName, moodOptionsApi, optionFor, useMoodOptions, type MoodOption } from './moodOptions';
import type { MoodIconPack } from './moodIconLibrary';

type Draft = { name: string; level: number } & MoodIcons;

const LEVELS = [5, 4, 3, 2, 1];

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong';
}

export function MoodsManager({ pack }: { pack: MoodIconPack }) {
  const options = useMoodOptions();
  const loaded = !options.some((o) => o.id.startsWith('builtin-'));
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = useMemo(() => options.map((o) => o.id), [options]);

  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      return true;
    } catch (err) {
      setError(errorText(err));
      return false;
    }
  };

  const handleDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    if (from < 0 || to < 0) return;
    void run(() => moodOptionsApi.reorder(arrayMove(ids, from, to)));
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-500 dark:text-gray-400">
        Drag to reorder. Each mood sits on a level from 1 (awful) to 5 (excellent), which sets its
        colour and how it counts in stats.
      </p>

      {error && (
        <div className="flex items-center gap-2 text-sm text-red-600">
          <AlertCircle size={16} />
          {error}
        </div>
      )}

      {!loaded ? (
        <div className="flex justify-center py-6">
          <Loader2 className="animate-spin text-primary-600" size={20} />
        </div>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={ids} strategy={verticalListSortingStrategy}>
            <ul className="divide-y divide-gray-100 dark:divide-gray-800">
              {options.map((option) => (
                <MoodRow
                  key={option.id}
                  option={option}
                  pack={pack}
                  levelLabel={levelName(options, option.level)}
                  onEdit={() => { setDeleting(null); setEditing(editing === option.id ? null : option.id); }}
                  onToggleHidden={() => run(() => moodOptionsApi.update(option.id, { hidden: !option.hidden }))}
                  onDelete={() => { setEditing(null); setDeleting(deleting === option.id ? null : option.id); }}
                >
                  {editing === option.id && (
                    <MoodEditor
                      option={option}
                      pack={pack}
                      onCancel={() => setEditing(null)}
                      onSave={async (draft) => {
                        const ok = await run(() => moodOptionsApi.update(option.id, draft));
                        if (ok) setEditing(null);
                      }}
                    />
                  )}
                  {deleting === option.id && (
                    <DeletePanel
                      option={option}
                      options={options}
                      onCancel={() => setDeleting(null)}
                      onDelete={async (moveTo) => {
                        const ok = await run(() => moodOptionsApi.remove(option.id, moveTo));
                        if (ok) setDeleting(null);
                      }}
                    />
                  )}
                </MoodRow>
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}

      {editing === 'new' ? (
        <MoodEditor
          pack={pack}
          onCancel={() => setEditing(null)}
          onSave={async (draft) => {
            const ok = await run(() => moodOptionsApi.create(draft));
            if (ok) setEditing(null);
          }}
        />
      ) : (
        <button
          type="button"
          onClick={() => { setDeleting(null); setEditing('new'); }}
          disabled={!loaded}
          className="btn-secondary text-sm inline-flex items-center gap-1.5"
        >
          <Plus size={14} />
          Add mood
        </button>
      )}
    </div>
  );
}

function MoodRow({
  option,
  pack,
  levelLabel,
  onEdit,
  onToggleHidden,
  onDelete,
  children,
}: {
  option: MoodOption;
  pack: MoodIconPack;
  levelLabel: string;
  onEdit: () => void;
  onToggleHidden: () => void;
  onDelete: () => void;
  children?: React.ReactNode;
}) {
  const s = useSortable({ id: option.id });
  const isDefault = option.default_level != null;
  const iconButton =
    'p-1.5 rounded-lg text-gray-500 hover:text-gray-800 hover:bg-gray-100 dark:hover:text-gray-200 dark:hover:bg-gray-800';
  return (
    <li
      ref={s.setNodeRef}
      style={{ transform: CSS.Transform.toString(s.transform), transition: s.transition }}
      className={`py-2 ${s.isDragging ? 'relative z-10 opacity-70 bg-gray-50 dark:bg-gray-800/60' : ''}`}
    >
      <div className={`flex items-center gap-2 ${option.hidden ? 'opacity-50' : ''}`}>
        <button
          type="button"
          ref={s.setActivatorNodeRef}
          {...s.attributes}
          {...s.listeners}
          className="p-1 text-gray-400 cursor-grab active:cursor-grabbing touch-none"
          aria-label={`Drag to reorder ${option.name}`}
        >
          <GripVertical size={16} />
        </button>
        <span className="flex w-7 justify-center">
          <MoodIcon mood={option.level} option={option} pack={pack} size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <div className={`text-sm font-semibold truncate ${MOOD_COLORS[option.level]}`}>{option.name}</div>
          <div className="text-xs text-gray-500 dark:text-gray-400">
            Level {option.level}
            {isDefault ? ' · default' : ` · with ${levelLabel}`}
            {option.hidden ? ' · hidden' : ''}
            {typeof option.checkin_count === 'number' ? ` · ${option.checkin_count} check-in${option.checkin_count === 1 ? '' : 's'}` : ''}
          </div>
        </div>
        <button type="button" onClick={onToggleHidden} className={iconButton}
          aria-label={option.hidden ? `Show ${option.name}` : `Hide ${option.name}`}
          title={option.hidden ? 'Show in the picker' : 'Hide from the picker'}>
          {option.hidden ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
        <button type="button" onClick={onEdit} className={iconButton} aria-label={`Edit ${option.name}`} title="Edit">
          <Pencil size={16} />
        </button>
        {isDefault ? (
          // Keeps the row's buttons lined up with custom moods' rows.
          <span className="w-7" aria-hidden="true" />
        ) : (
          <button type="button" onClick={onDelete} className={`${iconButton} hover:text-red-600`}
            aria-label={`Delete ${option.name}`} title="Delete">
            <Trash2 size={16} />
          </button>
        )}
      </div>
      {children}
    </li>
  );
}

function MoodEditor({
  option,
  pack,
  onSave,
  onCancel,
}: {
  option?: MoodOption;
  pack: MoodIconPack;
  onSave: (draft: Draft) => Promise<void>;
  onCancel: () => void;
}) {
  const isDefault = option?.default_level != null;
  const [draft, setDraft] = useState<Draft>({
    name: option?.name ?? '',
    level: option?.level ?? 3,
    icon_emoji: option?.icon_emoji ?? null,
    icon_lucide: option?.icon_lucide ?? null,
    icon_nature: option?.icon_nature ?? null,
  });
  const [saving, setSaving] = useState(false);
  const options = useMoodOptions();

  return (
    <form
      className="mt-2 space-y-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-white/70 dark:bg-gray-800/50 p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!draft.name.trim()) return;
        setSaving(true);
        try {
          await onSave({ ...draft, name: draft.name.trim() });
        } finally {
          setSaving(false);
        }
      }}
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-200">
          {option ? `Edit ${option.name}` : 'New mood'}
        </h3>
        <button type="button" onClick={onCancel} className="p-1 text-gray-400 hover:text-gray-700" aria-label="Cancel">
          <X size={16} />
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block space-y-1">
          <span className="text-xs font-medium text-gray-600 dark:text-gray-400">Name</span>
          <input
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            maxLength={100}
            className="input"
            autoFocus
            required
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-medium text-gray-600 dark:text-gray-400">Level</span>
          <select
            value={draft.level}
            onChange={(e) => setDraft({ ...draft, level: Number(e.target.value) })}
            disabled={isDefault}
            className="input disabled:opacity-60"
            title={isDefault ? "A default mood's level can't change" : undefined}
          >
            {LEVELS.map((level) => (
              <option key={level} value={level}>
                {level} · {levelName(options, level)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {option && !isDefault && draft.level !== option.level && (option.checkin_count ?? 0) > 0 && (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          Its {option.checkin_count} check-in{option.checkin_count === 1 ? '' : 's'} will move to level {draft.level} too.
        </p>
      )}
      <div className="space-y-1">
        <span className="text-xs font-medium text-gray-600 dark:text-gray-400">Icons</span>
        <MoodIconPicker
          level={draft.level}
          icons={draft}
          initialPack={pack}
          onChange={(icons) => setDraft({ ...draft, ...icons })}
        />
      </div>
      <div className="flex gap-2">
        <button type="submit" className="btn-primary text-sm" disabled={saving || !draft.name.trim()}>
          {saving ? <Loader2 size={14} className="animate-spin mr-1.5" /> : null}
          {option ? 'Save' : 'Add mood'}
        </button>
        <button type="button" onClick={onCancel} className="btn-secondary text-sm">Cancel</button>
      </div>
    </form>
  );
}

function DeletePanel({
  option,
  options,
  onDelete,
  onCancel,
}: {
  option: MoodOption;
  options: MoodOption[];
  onDelete: (moveTo?: string) => Promise<void>;
  onCancel: () => void;
}) {
  const count = option.checkin_count ?? 0;
  const targets = options.filter((o) => o.id !== option.id);
  // The level's default is the natural home for its check-ins.
  const [moveTo, setMoveTo] = useState(optionFor(options, option.level).id);
  const [busy, setBusy] = useState(false);

  return (
    <div className="mt-2 space-y-2 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/60 dark:bg-red-900/10 p-3">
      {count > 0 ? (
        <label className="block space-y-1 text-sm text-gray-700 dark:text-gray-300">
          <span>
            Delete <strong>{option.name}</strong>? Its {count} check-in{count === 1 ? '' : 's'} will move to:
          </span>
          <select value={moveTo} onChange={(e) => setMoveTo(e.target.value)} className="input">
            {targets.map((o) => (
              <option key={o.id} value={o.id}>{o.name} (level {o.level})</option>
            ))}
          </select>
        </label>
      ) : (
        <p className="text-sm text-gray-700 dark:text-gray-300">
          Delete <strong>{option.name}</strong>? No check-ins use it.
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onDelete(count > 0 ? moveTo : undefined);
            } finally {
              setBusy(false);
            }
          }}
          className="btn-primary text-sm bg-red-600 hover:bg-red-700 border-red-600"
        >
          {busy ? <Loader2 size={14} className="animate-spin mr-1.5" /> : <Trash2 size={14} className="mr-1.5" />}
          Delete
        </button>
        <button type="button" onClick={onCancel} className="btn-secondary text-sm">Cancel</button>
      </div>
    </div>
  );
}
