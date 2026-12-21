import { ReactNode, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { User, Settings, CircleUser, LogOut, ChevronDown, Sparkles, Database } from 'lucide-react';
import { accountLabel, useAuth } from '../contexts/AuthContext';
import { startBackgroundTasks } from '../plugins/backgroundTasks';
import { AppBackdrop } from './AppBackdrop';

/** Signed-in user's name with a menu holding Profile, Data, Settings and Sign out.
 *  Home is the WhereWeWere wordmark at the top left. */
function UserMenu() {
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { pathname, search } = useLocation();

  // Close on navigation and on clicks outside the menu.
  useEffect(() => setOpen(false), [pathname, search]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!user) return null;
  const name = accountLabel(user);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-1.5 max-w-[12rem] px-2.5 py-2 rounded-xl text-sm font-medium text-gray-600 dark:text-gray-400 hover:bg-gray-100/60 dark:hover:bg-gray-800/60 hover:text-gray-900 dark:hover:text-gray-200 transition-all"
      >
        <CircleUser size={18} className="shrink-0" />
        <span className="truncate">{name}</span>
        <ChevronDown size={14} className="shrink-0" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-1 w-56 rounded-xl border border-white/40 dark:border-gray-700/60 bg-white/95 dark:bg-gray-900/95 backdrop-blur-sm shadow-lg shadow-black/10 py-1 z-70"
        >
          <div className="px-3 py-2 text-xs text-gray-500 dark:text-gray-400 border-b border-gray-100 dark:border-gray-800">
            Signed in as <span className="font-medium text-gray-700 dark:text-gray-200">{user.username}</span>
          </div>
          <Link
            role="menuitem"
            to="/profile"
            className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100/70 dark:hover:bg-gray-800/70"
          >
            <User size={15} />
            Profile
          </Link>
          <Link
            role="menuitem"
            to="/data"
            className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100/70 dark:hover:bg-gray-800/70"
          >
            <Database size={15} />
            Data
          </Link>
          <Link
            role="menuitem"
            to="/settings"
            className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100/70 dark:hover:bg-gray-800/70"
          >
            <Settings size={15} />
            Settings
          </Link>
          <button
            type="button"
            role="menuitem"
            onClick={() => void signOut()}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100/70 dark:hover:bg-gray-800/70"
          >
            <LogOut size={15} />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export default function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const userId = user?.id;
  // The 3D timeline fills the viewport below the header: no page-enter
  // transform (it would pin the fixed canvas to the wrapper).
  // Data Toys' own pages too: each fills the window below the header.
  const immersive = pathname === '/timeline-3d' || pathname.startsWith('/toys/');
  // A new page starts fresh, but a toy's own pages (/toys/band/<student>) are
  // one page to it: it keeps its data and its sound playing between them.
  const pageKey = pathname.startsWith('/toys/') ? pathname.split('/').slice(0, 3).join('/') : pathname;

  // Plugin background work for the signed-in account (e.g. uploading audio
  // recordings that were saved on this device but not yet sent).
  useEffect(() => (userId ? startBackgroundTasks(userId) : undefined), [userId]);

  return (
    <div className="app-shell min-h-screen flex flex-col">
      <AppBackdrop />
      {/* Top nav — glass header */}
      <header className="sticky top-0 z-60 bg-white/70 dark:bg-gray-900/70 border-b backdrop-blur-sm border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="font-display text-2xl tracking-wide text-[#ea580c]">
            WhereWeWere
          </Link>
          <div className="flex items-center gap-1">
            {user && (
              <Link
                to="/toys"
                aria-label="Data Toys"
                className={`flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-sm font-medium transition-all ${
                  pathname === '/toys' || pathname.startsWith('/toys/')
                    ? 'text-gray-900 dark:text-gray-100 bg-gray-100/60 dark:bg-gray-800/60'
                    : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100/60 dark:hover:bg-gray-800/60 hover:text-gray-900 dark:hover:text-gray-200'
                }`}
              >
                <Sparkles size={17} className="shrink-0" />
                <span className="hidden sm:inline">Data Toys</span>
              </Link>
            )}
            <UserMenu />
          </div>
        </div>
      </header>

      {/* Main */}
      <main className="max-w-5xl mx-auto px-2 md:px-4 py-6 flex-1 w-full">
        <div key={pageKey} className={immersive ? undefined : 'page-enter'}>
          {children}
        </div>
      </main>
    </div>
  );
}
