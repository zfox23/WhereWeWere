import { lazy, Suspense } from 'react';
import { Routes, Route, matchPath, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ThemeProvider } from './contexts/ThemeContext';
import { AuthProvider } from './contexts/AuthContext';
import { AuthGate } from './components/AuthGate';
import Layout from './components/Layout';
import Home from './pages/Home';
import { allClientPlugins, allToys, getClientPlugin } from './plugins/registry';
import DataToys from './pages/toys/DataToys';
import { ToyContext } from './toyExport/ToyContext';
import { ToyGate } from './toyNeeds/ToyGate';
import { AutoCheckInForm } from './plugins/autoForm';
import PluginCheckInDetail from './pages/PluginCheckInDetail';
import { CheckinListening } from './components/CheckinListening';
import VenueDetail from '../../plugins/location/ui/VenueDetail';
import Profile from './pages/Profile';
import Settings from './pages/Settings';
import Data from './pages/Data';
import DaySummaryPage from './pages/DaySummary';
import SharedCheckinDetail from './pages/SharedCheckinDetail';
// Media plugin pages. The search-first check-in flow is multi-step with
// per-subtype routes, so they are registered here directly from the plugin
// (the framework's plugin route table covers the bare /media-check-in
// landing via checkInPath).
import MediaSearch from '../../plugins/media/ui/pages/MediaSearch';
import MediaCheckInForm from '../../plugins/media/ui/pages/MediaCheckInForm';
import TvEpisodePicker from '../../plugins/media/ui/pages/TvEpisodePicker';
import TvEpisodeCheckInForm from '../../plugins/media/ui/pages/TvEpisodeCheckInForm';
import MediaDetail from '../../plugins/media/ui/pages/MediaDetail';
import AlbumPage from '../../plugins/music/ui/pages/AlbumPage';
import PlayPage from '../../plugins/music/ui/pages/PlayPage';
import SongPage from '../../plugins/music/ui/pages/SongPage';
import ArtistPage from '../../plugins/music/ui/pages/ArtistPage';
import GenrePage from '../../plugins/music/ui/pages/GenrePage';

// three.js is large: the 3D timeline loads in its own chunk on first visit.
const Timeline3D = lazy(() => import('./pages/timeline3d/Timeline3D'));

/** Check-in page for a specific plugin (create + edit via ?edit=<id>). */
function PluginCheckInPage({ pluginId }: { pluginId: string }) {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const searchParams = new URLSearchParams(window.location.search);
  const editId = searchParams.get('edit') ?? id ?? null;
  const plugin = getClientPlugin(pluginId);
  if (!plugin) return <div className="py-16 text-center text-sm text-gray-500">Unknown check-in type.</div>;

  if (plugin.client.checkInForm) {
    return (
      <plugin.client.checkInForm
        editId={editId}
        dateParam={searchParams.get('date')}
        onCreated={() => navigate('/')}
        onUpdated={() => {}}
      />
    );
  }

  return (
    <AutoCheckInForm
      plugin={{ id: plugin.id, fields: plugin.fields, strings: plugin.strings }}
      editId={editId}
      dateParam={searchParams.get('date')}
      onCreated={() => {}}
      onUpdated={() => {}}
    />
  );
}

/**
 * Detail page for a specific plugin: custom detailPage or the generic one,
 * with what was playing just before the check-in underneath.
 */
function PluginDetailPage({ pluginId }: { pluginId: string }) {
  const { id } = useParams<{ id: string }>();
  const plugin = getClientPlugin(pluginId);
  if (!plugin) return <div className="py-16 text-center text-sm text-gray-500">Unknown check-in type.</div>;
  return (
    <>
      {plugin.client.detailPage ? <plugin.client.detailPage id={id ?? ''} /> : <PluginCheckInDetail />}
      {pluginId !== 'music' && plugin.timeline !== false && <CheckinListening checkinId={id ?? ''} />}
    </>
  );
}

/** Routes contributed by check-in plugins. */
const pluginRouteElements = allClientPlugins().flatMap((plugin) => {
  const elements: React.ReactElement[] = [];
  if (!plugin.client.noCheckIn) {
    elements.push(
      <Route key={`form-${plugin.id}`} path={plugin.client.checkInPath} element={<PluginCheckInPage pluginId={plugin.id} />} />,
    );
  }
  const detailPath = plugin.client.detailPath;
  if (detailPath) {
    elements.push(
      <Route key={`detail-${plugin.id}`} path={detailPath} element={<PluginDetailPage pluginId={plugin.id} />} />,
    );
  } else {
    elements.push(
      <Route key={`detail-${plugin.id}`} path={`/checkins/${plugin.id}/:id`} element={<PluginDetailPage pluginId={plugin.id} />} />,
    );
  }
  return elements;
});

/** Toys' pages for anyone (`publicPage`): no sign-in, and no app around them. */
const publicPages = allToys().flatMap((toy) => (toy.publicPage ? [toy.publicPage] : []));

export default function App() {
  const { pathname } = useLocation();
  if (publicPages.some((p) => matchPath(`${p.path}/*`, pathname))) {
    return (
      <Routes>
        {publicPages.map((p) => (
          <Route key={p.path} path={`${p.path}/*`} element={<p.page />} />
        ))}
      </Routes>
    );
  }
  return (
    <ThemeProvider>
    <AuthProvider>
    <AuthGate>
    <Layout>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route
          path="/timeline-3d"
          element={
            <Suspense fallback={<div className="py-16 text-center text-sm text-gray-500">Loading the 3D timeline…</div>}>
              <Timeline3D />
            </Suspense>
          }
        />

        {/* Media check-in flow (the bare /media-check-in landing comes from
            the plugin route table via checkInPath) */}
        <Route path="/media-check-in/movie" element={<MediaSearch subtype="movie" />} />
        <Route path="/media-check-in/movie/:id/:slug" element={<MediaCheckInForm subtype="movie" />} />
        <Route path="/media-check-in/tv-episode" element={<MediaSearch subtype="tv_show" />} />
        <Route path="/media-check-in/tv/:id/:slug" element={<TvEpisodePicker />} />
        <Route path="/media-check-in/tv/:id/:slug/:season/:episode" element={<TvEpisodeCheckInForm />} />
        <Route path="/media-check-in/game" element={<MediaSearch subtype="game" />} />
        <Route path="/media-check-in/game/:id/:slug" element={<MediaCheckInForm subtype="game" />} />
        <Route path="/media-check-in/book" element={<MediaSearch subtype="book" />} />
        <Route path="/media-check-in/book/:id/:slug" element={<MediaCheckInForm subtype="book" />} />
        <Route path="/media-check-in/board-game" element={<MediaSearch subtype="board_game" />} />
        <Route path="/media-check-in/board-game/:id/:slug" element={<MediaCheckInForm subtype="board_game" />} />

        {/* Media detail pages */}
        <Route path="/media/movie/:id/:slug" element={<MediaDetail subtype="movie" />} />
        <Route path="/media/tv/:id/:slug" element={<MediaDetail subtype="tv_show" />} />
        <Route path="/media/game/:id/:slug" element={<MediaDetail subtype="game" />} />
        <Route path="/media/book/:id/:slug" element={<MediaDetail subtype="book" />} />
        <Route path="/media/board-game/:id/:slug" element={<MediaDetail subtype="board_game" />} />
        <Route path="/music/album" element={<AlbumPage />} />
        <Route path="/music/plays/:id" element={<PlayPage />} />
        <Route path="/music/song" element={<SongPage />} />
        <Route path="/music/artist" element={<ArtistPage />} />
        <Route path="/music/genre" element={<GenrePage />} />
        <Route path="/venues/:id" element={<VenueDetail />} />
        <Route path="/summary/:date" element={<DaySummaryPage />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/toys" element={<DataToys />} />
        {allToys().map((toy) => (
          // `/*`: a toy may have pages of its own under its path (e.g. /toys/band/<student>).
          <Route
            key={`toy-${toy.id}`}
            path={`${toy.path}/*`}
            element={
              <ToyContext.Provider value={toy}>
                <ToyGate toy={toy}>
                  <toy.page />
                </ToyGate>
              </ToyContext.Provider>
            }
          />
        ))}
        <Route path="/settings" element={<Settings />} />
        <Route path="/data" element={<Data />} />
        <Route path="/shared/:ownerId/:type/:id" element={<SharedCheckinDetail />} />

        {/* Check-in plugin routes (skip paths registered explicitly above) */}
        {pluginRouteElements}
      </Routes>
    </Layout>
    </AuthGate>
    </AuthProvider>
    </ThemeProvider>
  );
}
