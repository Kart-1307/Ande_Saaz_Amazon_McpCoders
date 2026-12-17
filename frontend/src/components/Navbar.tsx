import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BookOpen, Mic, Sparkles } from 'lucide-react';
import { checkApiHealth, getActiveFamilyId, isApiConfigured } from '../api/client';

export function Navbar() {
  const location = useLocation();
  const configured = isApiConfigured();
  const familyId = getActiveFamilyId();
  const [healthy, setHealthy] = useState<boolean | null>(configured ? null : false);

  useEffect(() => {
    if (!configured) {
      setHealthy(false);
      return;
    }
    let active = true;
    checkApiHealth()
      .then((res) => {
        if (active) setHealthy(Boolean(res.ok));
      })
      .catch(() => {
        if (active) setHealthy(false);
      });
    return () => {
      active = false;
    };
  }, [configured]);

  const navItems = [
    { path: '/library', label: 'Family Recipes', shortLabel: 'Library', icon: BookOpen },
    { path: '/record', label: 'Record Recipe', shortLabel: 'Record', icon: Mic },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-clay/70 bg-parchment/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
        <Link to="/" className="group flex items-center gap-3">
          <motion.span
            whileHover={{ rotate: 12, scale: 1.06 }}
            transition={{ type: 'spring', stiffness: 320, damping: 18 }}
            className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-terracotta to-terracotta-dark text-white shadow-md shadow-terracotta/20"
          >
            <Sparkles className="h-5 w-5" />
          </motion.span>
          <div>
            <span className="font-serif text-xl font-bold tracking-tight text-tamarind transition-colors group-hover:text-terracotta">
              Andaaz Se
            </span>
            <span className="ml-2 hidden text-xs font-medium text-tamarind-muted sm:inline-block">
              Voice &amp; AI Culinary Vault
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-1.5 sm:gap-2.5">
          <span
            title={
              configured
                ? healthy
                  ? 'Connected to live AWS HTTP API'
                  : 'Checking or unreachable AWS HTTP API'
                : 'VITE_API_BASE_URL not configured'
            }
            className="hidden items-center gap-2 rounded-full border border-clay/80 bg-white/75 px-3 py-1.5 text-xs font-medium text-tamarind-muted shadow-sm md:inline-flex"
          >
            <span className="relative flex h-2 w-2">
              {healthy === true && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cardamom opacity-75" />
              )}
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${
                  healthy === true
                    ? 'bg-cardamom'
                    : healthy === null
                    ? 'bg-turmeric animate-pulse'
                    : 'bg-terracotta'
                }`}
              />
            </span>
            {healthy === true
              ? 'AWS Live'
              : healthy === null
              ? 'Connecting'
              : 'API Unconfigured'}{' '}
            · <strong className="font-semibold text-tamarind">{familyId}</strong>
          </span>

          {navItems.map((item) => {
            const active = location.pathname === item.path;
            const Icon = item.icon;
            return (
              <Link
                key={item.path}
                to={item.path}
                className={`relative inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                  active ? 'text-white' : 'text-tamarind hover:text-terracotta'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="nav-active-pill"
                    transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                    className="absolute inset-0 rounded-full bg-gradient-to-r from-terracotta to-terracotta-dark shadow-sm"
                  />
                )}
                <Icon className="relative z-10 h-4 w-4" />
                <span className="relative z-10 hidden sm:inline">{item.label}</span>
                <span className="relative z-10 sm:hidden">{item.shortLabel}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
