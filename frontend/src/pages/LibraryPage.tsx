import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, BookOpen, Mic, Search, Sparkles, User } from 'lucide-react';
import {
  getActiveFamilyId,
  listRecipes,
  setActiveFamilyId,
} from '../api/client';
import { RecipeStatusBadge } from '../components/RecipeStatusBadge';
import type { RecipeSummary } from '../types/recipe';

export function LibraryPage() {
  const [familyId, setFamilyId] = useState<string>(getActiveFamilyId());
  const [familyInput, setFamilyInput] = useState<string>(getActiveFamilyId());
  const [recipes, setRecipes] = useState<RecipeSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [speakerFilter, setSpeakerFilter] = useState<string>('ALL');

  const fetchLibrary = useCallback((targetFamilyId: string) => {
    setLoading(true);
    listRecipes(targetFamilyId, 25)
      .then((items) => {
        setRecipes(items);
        setSpeakerFilter('ALL');
        setError(null);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load recipes.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    fetchLibrary(familyId);
  }, [familyId, fetchLibrary]);

  const handleSwitchFamily = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = familyInput.trim();
    if (!trimmed) return;
    setActiveFamilyId(trimmed);
    setFamilyId(trimmed);
  };

  const speakers = useMemo(() => {
    const unique = Array.from(new Set(recipes.map((r) => r.speakerName).filter(Boolean)));
    return ['ALL', ...unique];
  }, [recipes]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return recipes.filter((r) => {
      if (speakerFilter !== 'ALL' && r.speakerName !== speakerFilter) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.speakerName.toLowerCase().includes(q) ||
        (r.summary ?? '').toLowerCase().includes(q)
      );
    });
  }, [recipes, searchQuery, speakerFilter]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-wrap items-end justify-between gap-4"
      >
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-terracotta">
            <Sparkles className="h-3.5 w-3.5" />
            FAMILY#{familyId}
          </span>
          <h1 className="mt-1 font-serif text-3xl font-bold text-tamarind sm:text-4xl">
            Family Heritage Vault
          </h1>
          <p className="mt-1 text-sm text-tamarind-muted">
            Sorted newest-first from Amazon DynamoDB with original S3 audio playback.
          </p>
        </div>

        <Link
          to="/record"
          className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-terracotta to-terracotta-dark px-6 py-3 text-sm font-semibold text-white shadow-md shadow-terracotta/20 transition hover:-translate-y-0.5"
        >
          <Mic className="h-4 w-4" />
          Add New Voice Recipe
        </Link>
      </motion.div>

      {/* Search & Workspace Switcher */}
      <div className="mt-6 grid gap-3 sm:grid-cols-12">
        <div className="flex items-center gap-3 rounded-2xl border border-clay bg-white/90 px-4 py-3 shadow-sm sm:col-span-7">
          <Search className="h-4 w-4 text-tamarind-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by dish name, elder (Paati, Nani, Amma), or keyword..."
            className="w-full bg-transparent text-sm text-tamarind placeholder:text-tamarind-muted/70 focus:outline-none"
          />
        </div>

        <form
          onSubmit={handleSwitchFamily}
          className="flex items-center gap-2 rounded-2xl border border-clay bg-white/90 px-3 py-2 shadow-sm sm:col-span-5"
        >
          <input
            type="text"
            value={familyInput}
            onChange={(e) => setFamilyInput(e.target.value)}
            placeholder="Family workspace ID"
            aria-label="Family workspace ID"
            className="min-w-0 flex-1 bg-transparent px-2 text-sm text-tamarind focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-xl bg-parchment-deep px-3 py-1.5 text-xs font-semibold text-tamarind hover:bg-clay/60"
          >
            Switch Family
          </button>
        </form>
      </div>

      {/* Animated Speaker Filter Pills */}
      {speakers.length > 1 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {speakers.map((spk) => {
            const active = speakerFilter === spk;
            return (
              <button
                key={spk}
                type="button"
                onClick={() => setSpeakerFilter(spk)}
                className={`relative rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                  active ? 'text-white' : 'border border-clay bg-white/80 text-tamarind-muted hover:text-tamarind'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="library-speaker-pill"
                    transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                    className="absolute inset-0 rounded-full bg-tamarind"
                  />
                )}
                <span className="relative z-10">{spk === 'ALL' ? 'All Elders' : spk}</span>
              </button>
            );
          })}
        </div>
      )}

      {loading && (
        <div className="py-16 text-center text-sm text-tamarind-muted">
          Loading family recipe archive from DynamoDB...
        </div>
      )}

      {error && (
        <div className="mt-6 rounded-2xl border border-terracotta/40 bg-terracotta/10 p-4 text-sm text-terracotta-dark">
          {error}
        </div>
      )}

      {!loading && !error && filtered.length === 0 && (
        <div className="mt-10 rounded-3xl border border-clay bg-white p-10 text-center shadow-warm">
          <BookOpen className="mx-auto h-10 w-10 text-terracotta/70" />
          <h2 className="mt-3 font-serif text-2xl font-semibold text-tamarind">
            {recipes.length === 0 ? 'No family recipes yet' : 'No matching recipes'}
          </h2>
          <p className="mt-1 text-sm text-tamarind-muted">
            {recipes.length === 0
              ? 'Record your first family dish to preserve their voice and kitchen intuition in S3 & DynamoDB.'
              : 'Try clearing your search or speaker filter.'}
          </p>
          <Link
            to="/record"
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-terracotta px-5 py-2.5 text-sm font-semibold text-white hover:bg-terracotta-dark"
          >
            <Mic className="h-4 w-4" />
            Record a Recipe
          </Link>
        </div>
      )}

      {!loading && !error && filtered.length > 0 && (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item, idx) => {
            const targetRoute =
              item.status === 'TRANSCRIBING' || item.status === 'EXTRACTING'
                ? `/processing/${encodeURIComponent(item.recipeId)}`
                : `/recipes/${encodeURIComponent(item.recipeId)}`;

            return (
              <motion.div
                key={item.recipeId}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: idx * 0.04 }}
                whileHover={{ y: -4 }}
              >
                <Link
                  to={targetRoute}
                  className="group flex h-full flex-col justify-between rounded-3xl border border-clay bg-white/95 p-6 shadow-warm transition hover:border-terracotta/60 hover:shadow-xl"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <RecipeStatusBadge status={item.status} />
                      <span className="rounded-full bg-parchment px-2.5 py-0.5 text-[11px] font-semibold text-tamarind-muted">
                        {item.languageMode}
                      </span>
                    </div>

                    <h2 className="mt-4 font-serif text-2xl font-bold text-tamarind transition-colors group-hover:text-terracotta">
                      {item.title}
                    </h2>

                    <div className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-tamarind-muted">
                      <User className="h-3.5 w-3.5 text-terracotta" />
                      <span>{item.speakerName}</span>
                    </div>

                    {item.summary && (
                      <p className="mt-3 line-clamp-2 text-sm text-tamarind-muted">
                        {item.summary}
                      </p>
                    )}
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-clay pt-4 text-xs font-semibold text-terracotta">
                    <span>
                      {item.ingredientCount ?? 0} ingredients · {item.stepCount ?? 0} steps
                    </span>
                    <span className="inline-flex items-center gap-1 transition-transform group-hover:translate-x-1">
                      Open <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </Link>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
