import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BookOpen,
  ChevronDown,
  Compass,
  LayoutDashboard,
  LogOut,
  Mic,
  Settings,
  UploadCloud,
  UserRound,
} from 'lucide-react';
import { useAuth } from '../auth';
import { BrandMark } from './Navbar';
import { useWalkthrough } from './WalkthroughContext';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/library', label: 'My Collection', icon: BookOpen },
  { to: '/record', label: 'Record', icon: Mic },
  { to: '/upload', label: 'Upload', icon: UploadCloud },
];

export function InternalNavbar() {
  const { user, logout } = useAuth();
  const { startTour } = useWalkthrough();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onClickOutside);
    return () => window.removeEventListener('mousedown', onClickOutside);
  }, []);

  async function handleLogout() {
    setOpen(false);
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <>
      <header className="no-print sticky top-0 z-40 border-b border-clay/80 bg-[#FFFDF8]/90 backdrop-blur-xl">
        <div className="mx-auto flex h-20 max-w-[1240px] items-center justify-between gap-4 px-5 lg:px-8">
          <Link to="/dashboard" aria-label="Andaaz Se Dashboard" className="shrink-0">
            <BrandMark />
          </Link>

          <nav
            className="hidden items-center gap-1.5 rounded-full border border-clay/80 bg-parchment/75 p-1.5 md:flex"
            aria-label="Application navigation"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `relative flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-bold transition-colors ${
                      isActive
                        ? 'text-white'
                        : 'text-tamarind-muted hover:text-tamarind'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <motion.span
                          layoutId="internal-nav-pill"
                          transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                          className={`absolute inset-0 rounded-full ${
                            item.to === '/record'
                              ? 'bg-terracotta shadow-sm shadow-terracotta/30'
                              : 'bg-tamarind'
                          }`}
                        />
                      )}
                      <Icon className="relative z-10 h-4 w-4" />
                      <span className="relative z-10">{item.label}</span>
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>

          <div className="flex items-center gap-3">
            <Link
              to="/record"
              className="hidden items-center gap-1.5 rounded-full bg-terracotta px-4 py-2.5 text-xs font-bold text-white shadow-[0_10px_24px_-12px_rgba(200,90,50,0.85)] transition hover:-translate-y-0.5 hover:bg-terracotta-dark lg:inline-flex"
            >
              <Mic className="h-3.5 w-3.5" />
              New Voice Recipe
            </Link>

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setOpen((value) => !value)}
                className="flex items-center gap-2.5 rounded-full border border-clay bg-white px-2 py-1.5 pr-3 shadow-sm transition hover:border-terracotta/40"
                aria-expanded={open}
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-cardamom to-[#3B5744] text-sm font-bold text-white">
                  {user?.name?.charAt(0).toUpperCase() || 'A'}
                </span>
                <div className="hidden text-left sm:block">
                  <p className="max-w-28 truncate text-xs font-bold text-tamarind">
                    {user?.name}
                  </p>
                  <p className="max-w-28 truncate text-[10px] font-medium text-tamarind-muted">
                    {user?.familyName || 'Family Archive'}
                  </p>
                </div>
                <ChevronDown
                  className={`h-4 w-4 text-tamarind-muted transition-transform ${
                    open ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <AnimatePresence>
                {open && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.97 }}
                    transition={{ duration: 0.16 }}
                    className="absolute right-0 mt-2.5 w-64 overflow-hidden rounded-2xl border border-clay bg-[#FFFDF8] p-2 shadow-[0_22px_55px_-24px_rgba(45,30,23,0.42)]"
                  >
                    <div className="border-b border-clay px-3 py-3">
                      <p className="truncate text-sm font-bold text-tamarind">{user?.name}</p>
                      <p className="truncate text-xs text-tamarind-muted">{user?.email}</p>
                      {user?.familyName && (
                        <span className="mt-1.5 inline-block rounded-full bg-turmeric-soft px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-terracotta-dark">
                          {user.familyName}
                        </span>
                      )}
                    </div>

                    <div className="mt-1 space-y-0.5">
                      <Link
                        to="/dashboard"
                        onClick={() => setOpen(false)}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-tamarind hover:bg-parchment"
                      >
                        <LayoutDashboard className="h-4 w-4 text-cardamom" />
                        Dashboard
                      </Link>
                      <Link
                        to="/settings"
                        onClick={() => setOpen(false)}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-tamarind hover:bg-parchment"
                      >
                        <Settings className="h-4 w-4 text-terracotta" />
                        Profile &amp; Settings
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          startTour();
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-tamarind hover:bg-parchment"
                      >
                        <Compass className="h-4 w-4 text-turmeric" />
                        Take a Website Tour
                      </button>
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-terracotta hover:bg-terracotta/10"
                      >
                        <LogOut className="h-4 w-4" />
                        Log out
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile bottom floating navigation */}
      <nav
        className="no-print fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full border border-clay bg-[#FFFDF8]/95 p-1.5 shadow-[0_16px_40px_-16px_rgba(45,30,23,0.4)] backdrop-blur md:hidden"
        aria-label="Mobile application navigation"
      >
        {[
          ...NAV_ITEMS,
          { to: '/settings', label: 'Profile', icon: UserRound },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex items-center gap-1.5 rounded-full px-3 py-2 text-[11px] font-bold transition ${
                  isActive
                    ? item.to === '/record'
                      ? 'bg-terracotta text-white'
                      : 'bg-tamarind text-white'
                    : 'text-tamarind-muted'
                }`
              }
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden xs:inline">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </>
  );
}
