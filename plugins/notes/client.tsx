/**
 * Notes check-in type — client half.
 *
 * Custom storage: the plugin's own `/notes` API backs every UI here. Notes
 * are markdown with colored tags; Settings > Notes manages tags; Data › Import
 * › Notes takes text, audio and LinkedIn files; Profile > Notes holds the
 * stats, the similarity analysis and the Note Library; the embedding,
 * transcription and diarization servers live under Data › Connections.
 */

import type {
  CheckinTypeClientPlugin,
  CheckinCardProps,
  CheckInFormProps,
  PluginFilterSectionProps,
  PluginProfileTabProps,
  PluginReflectionCardProps,
} from 'wwp-shared';
import { AudioLines, NotebookPen, Users, Waypoints } from 'lucide-react';
import { manifest } from './manifest';
import NoteCheckIn from './ui/NoteCheckIn';
import NoteDetail from './ui/NoteDetail';
import { NoteCard } from './ui/NoteCard';
import { NoteFilter } from './ui/NoteFilter';
import { NoteReflectionCard } from './ui/NoteReflectionCard';
import { NotesTab } from './ui/NotesTab';
import { NotesSettings } from './ui/NotesSettings';
import { EmbeddingSettings } from './ui/EmbeddingSettings';
import { TranscriptionSettings } from './ui/TranscriptionSettings';
import { DiarizationSettings } from './ui/DiarizationSettings';
import { NotesImportSection } from './ui/NotesImportSection';
import { AudioImportSection } from './ui/AudioImportSection';
import { LinkedInImportSection } from './ui/LinkedInImportSection';
import { AUDIO_FILE_ACCEPT, audioMimeForName } from './audioTypes';
import { plugins as pluginApi } from '../../client/src/plugins/api';
import { llm as llmApi } from '../../client/src/api/client';

const CARD = 'bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-6';

// Statuses asked for together share one settings request.
let settingsRequest: Promise<Record<string, unknown>> | null = null;
async function urlStatus(key: string): Promise<'connected' | 'off'> {
  if (!settingsRequest) {
    settingsRequest = pluginApi.settings.get('notes');
    settingsRequest.finally(() => { settingsRequest = null; }).catch(() => {});
  }
  const value = (await settingsRequest)[key];
  return typeof value === 'string' && value.trim() ? 'connected' : 'off';
}
import './ui/audio/syncTask';
import { baseName } from '../../client/src/plugins/fileSample';

export const client: CheckinTypeClientPlugin = {
  icon: NotebookPen,
  iconColor: 'text-amber-500',
  hotkey: 'n',
  fabOrder: 40,
  checkInPath: '/note-check-in',
  detailPath: '/notes/:id',

  checkInForm: (props: CheckInFormProps) => <NoteCheckIn {...props} />,
  detailPage: () => <NoteDetail />,
  timelineCard: (props: CheckinCardProps) => <NoteCard {...props} />,
  filterSection: (props: PluginFilterSectionProps) => <NoteFilter {...props} />,
  reflectionCard: (props: PluginReflectionCardProps) => <NoteReflectionCard {...props} />,
  profileTab: (_props: PluginProfileTabProps) => <NotesTab />,

  settings: NotesSettings,
  connections: [
    {
      id: 'embeddings',
      title: 'Note embeddings',
      icon: Waypoints,
      keywords: ['Embedding model', 'Similarity Web', 'Note similarity', 'AI'],
      component: () => <div className={CARD}><EmbeddingSettings /></div>,
      status: async () => {
        if ((await urlStatus('embedding_llm_config_id')) === 'off') return urlStatus('embedding_api_url');
        // Off when that configuration has been removed.
        const [settings, { configs }] = await Promise.all([pluginApi.settings.get('notes'), llmApi.configs()]);
        return configs.some((c) => c.id === settings.embedding_llm_config_id) ? 'connected' : 'off';
      },
    },
    {
      id: 'transcription',
      title: 'Transcription',
      icon: AudioLines,
      keywords: ['Whisper', 'Voice notes', 'Speech to text', 'AI'],
      component: () => <div className={CARD}><TranscriptionSettings /></div>,
      status: () => urlStatus('transcription_api_url'),
    },
    {
      id: 'diarization',
      title: 'Speaker identification',
      icon: Users,
      keywords: ['Diarization', 'Speakers', 'Voice notes', 'AI'],
      component: () => <div className={CARD}><DiarizationSettings /></div>,
      status: () => urlStatus('diarization_api_url'),
    },
  ],
  importers: [
    {
      id: 'text',
      title: 'Text files',
      keywords: ['Markdown', 'md', 'txt', 'Journal'],
      component: NotesImportSection,
      accept: '.md,.markdown,.txt,text/markdown,text/plain',
      formats: 'Markdown or plain-text files (.md, .markdown, .txt), one note each, e.g. a journal folder.',
      detect: (f) => /^(md|markdown|txt)$/.test(f.extension) && !f.binary,
      multiple: true,
    },
    {
      id: 'audio',
      title: 'Audio files',
      keywords: ['Voice memos', 'Recordings', 'm4a', 'mp3', 'wav', 'Transcription'],
      component: AudioImportSection,
      accept: AUDIO_FILE_ACCEPT,
      formats: 'Recordings (mp3, m4a, aac, wav, flac, ogg/opus, webm), one note each, transcribed when Transcription is connected.',
      detect: (f) => audioMimeForName(f.name, f.type) !== null,
      multiple: true,
    },
    {
      id: 'linkedin',
      title: 'LinkedIn data export',
      keywords: ['LinkedIn', 'Posts', 'Comments', 'zip'],
      component: LinkedInImportSection,
      accept: '.zip,application/zip',
      formats: 'Your LinkedIn data export .zip (Settings & Privacy › Data privacy › Get a copy of your data): posts, articles and recommendations.',
      detect: (f) => f.extension === 'zip'
        && !!f.entries?.some((e) => /^(Profile|Connections|Shares|Registration|Positions|Invitations|Reactions)\.csv$/i.test(baseName(e))),
    },
  ],
};

export { manifest };
