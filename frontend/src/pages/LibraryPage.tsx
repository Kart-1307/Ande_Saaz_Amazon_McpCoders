import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpDown,
  BookOpen,
  Edit3,
  Globe2,
  Mic,
  Search,
  Sparkles,
  Trash2,
  UploadCloud,
  User,
  X,
} from 'lucide-react';
import { deleteRecipe, listRecipes, updateRecipe } from '../api/client';
import { DishCoverVisual, getRecipeVisual } from '../components/CategoryVisual';
import { AmbientKitchenBackdrop, TiltCard } from '../components/MotionPrimitives';
import { RecipeStatusBadge } from '../components/RecipeStatusBadge';
import { RecipeCardSkeletonGrid } from '../components/SkeletonCards';
import {
  RECIPE_CATEGORIES,
  type LanguageMode,
  type RecipeCategory,
  type RecipeSummary,
} from '../types/recipe';

export function LibraryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCategory = searchParams.get('category') || 'ALL';

  const [recipes, setRecipes] = useState<RecipeSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>(initialCategory);
  const [languageFilter, setLanguageFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'title'>('newest');

  const [editingItem, setEditingItem] = useState<RecipeSummary | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSpeaker, setEditSpeaker] = useState('');
  const [editCategory, setEditCategory] = useState<RecipeCategory>('Other Family Classics');
  const [editLanguage, setEditLanguage] = useState<LanguageMode>('en-IN');
  const [savingEdit, setSavingEdit] = useState(false);

  const fetchCollection = useCallback(() => {
    setLoading(true);
    listRecipes({ sort: sortBy, limit: 100 })
      .then((items) => {
        setRecipes(items);
        setError(null);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load recipe collection.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [sortBy]);

  useEffect(() => {
    fetchCollection();
  }, [fetchCollection]);

  const handleCategoryChange = (cat: string) => {
    setCategoryFilter(cat);
    if (cat === 'ALL') {
      searchParams.delete('category');
    } else {
      searchParams.set('category', cat);
    }
    setSearchParams(searchParams, { replace: true });
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return recipes.filter((r) => {
      if (categoryFilter !== 'ALL' && r.category !== categoryFilter) return false;
      if (languageFilter !== 'ALL' && r.languageMode !== languageFilter) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.speakerName.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        (r.summary ?? '').toLowerCase().includes(q)
      );
    });
  }, [recipes, searchQuery, categoryFilter, languageFilter]);

  const openQuickEdit = (item: RecipeSummary) => {
    setEditingItem(item);
    setEditTitle(item.title);
    setEditSpeaker(item.speakerName);
    setEditCategory(item.category || 'Other Family Classics');
    setEditLanguage(item.languageMode || 'en-IN');
  };

  const saveQuickEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !editTitle.trim() || !editSpeaker.trim()) return;
    try {
      setSavingEdit(true);
      await updateRecipe(editingItem.recipeId, {
        title: editTitle.trim(),
        speakerName: editSpeaker.trim(),
        category: editCategory,
        languageMode: editLanguage,
      });
      setEditingItem(null);
      fetchCollection();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update recipe.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (item: RecipeSummary) => {
    if (!window.confirm(`Delete "${item.title}" and its audio recording permanently?`)) {
      return;
    }
    try {
      await deleteRecipe(item.recipeId);
      setRecipes((prev) => prev.filter((r) => r.recipeId !== item.recipeId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete recipe.');
    }
  };

  return (
    <div className="relative mx-auto max-w-[1240px] px-5 py-8 pb-24 lg:px-8">
      <AmbientKitchenBackdrop variant="warm" />

      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-wrap items-end justify-between gap-4"
      >
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-terracotta">
            <Sparkles className="h-3.5 w-3.5" />
            Preserved Family Cookbook
          </span>
          <h1 className="mt-1 font-serif text-3xl font-bold text-tamarind sm:text-4xl">
            My Recipe Collection
          </h1>
          <p className="mt-1 text-sm text-tamarind-muted">
            Search, filter by category or language, edit details, and listen to original family voices.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <motion.div whileHover={{ y: -2, scale: 1.02 }} whileTap={{ scale: 0.97 }}>
            <Link
              to="/upload"
              className="inline-flex items-center gap-2 rounded-full border border-clay bg-white px-5 py-3 text-xs font-bold text-tamarind transition hover:border-terracotta/40"
            >
              <UploadCloud className="h-4 w-4 text-cardamom" />
              Upload Audio
            </Link>
          </motion.div>
          <motion.div whileHover={{ y: -2, scale: 1.02 }} whileTap={{ scale: 0.97 }}>
            <Link
              to="/record"
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-terracotta to-terracotta-dark px-5 py-3 text-xs font-bold text-white shadow-md shadow-terracotta/20"
            >
              <Mic className="h-4 w-4" />
              Record a Recipe
            </Link>
          </motion.div>
        </div>
      </motion.div>

      {/* Search, Language & Sort Controls */}
      <motion.div
        data-tour="collection-controls"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.05 }}
        className="mt-6 space-y-4 rounded-[26px] border border-clay/90 bg-[#FFFDF8]/90 p-4 shadow-warm backdrop-blur"
      >
        <div className="grid gap-3 md:grid-cols-12">
          <div className="flex items-center gap-3 rounded-2xl border border-clay bg-white px-4 py-3 md:col-span-6">
            <Search className="h-4 w-4 text-tamarind-muted" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by dish name, elder (Paati, Nani), or ingredient..."
              className="w-full bg-transparent text-sm text-tamarind placeholder:text-tamarind-muted/65 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-tamarind-muted hover:text-terracotta"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 rounded-2xl border border-clay bg-white px-3.5 py-2.5 md:col-span-3">
            <Globe2 className="h-4 w-4 shrink-0 text-cardamom" />
            <select
              aria-label="Filter by language"
              value={languageFilter}
              onChange={(e) => setLanguageFilter(e.target.value)}
              className="w-full bg-transparent text-sm font-semibold text-tamarind focus:outline-none"
            >
              <option value="ALL">All Languages</option>
              <option value="en-IN">Indian English (en-IN)</option>
              <option value="ta-IN">Tamil (ta-IN)</option>
              <option value="hi-IN">Hindi (hi-IN)</option>
              <option value="auto">Auto Multi-Language</option>
            </select>
          </div>

          <div className="flex items-center gap-2 rounded-2xl border border-clay bg-white px-3.5 py-2.5 md:col-span-3">
            <ArrowUpDown className="h-4 w-4 shrink-0 text-terracotta" />
            <select
              aria-label="Sort recipes"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'newest' | 'oldest' | 'title')}
              className="w-full bg-transparent text-sm font-semibold text-tamarind focus:outline-none"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="title">Title (A–Z)</option>
            </select>
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {['ALL', ...RECIPE_CATEGORIES].map((cat) => {
            const active = categoryFilter === cat;
            return (
              <motion.button
                key={cat}
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => handleCategoryChange(cat)}
                className={`relative rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  active
                    ? 'text-white'
                    : 'border border-clay bg-white text-tamarind-muted hover:text-tamarind'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="collection-category-pill"
                    transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                    className="absolute inset-0 rounded-full bg-tamarind"
                  />
                )}
                <span className="relative z-10">{cat === 'ALL' ? 'All Categories' : cat}</span>
              </motion.button>
            );
          })}
        </div>
      </motion.div>

      {/* Results with Smooth Rearrangement Animations */}
      <div className="mt-7" data-tour="collection-grid">
        {loading && <RecipeCardSkeletonGrid count={6} />}

        {error && (
          <div className="rounded-2xl border border-terracotta/40 bg-terracotta/10 p-4 text-sm text-terracotta-dark">
            {error}
          </div>
        )}

        {!loading && !error && filtered.length === 0 && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="rounded-[30px] border border-clay bg-[#FFFDF8] p-12 text-center shadow-warm"
          >
            <BookOpen className="mx-auto h-11 w-11 text-terracotta/70" />
            <h2 className="mt-3 font-serif text-2xl font-semibold text-tamarind">
              {recipes.length === 0 ? 'No family recipes preserved yet' : 'No matching recipes found'}
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-tamarind-muted">
              {recipes.length === 0
                ? 'Start by recording a grandparent or uploading an existing voice note to build your family collection.'
                : 'Try clearing your search, category, or language filter.'}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {recipes.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    handleCategoryChange('ALL');
                    setLanguageFilter('ALL');
                  }}
                  className="rounded-full border border-clay bg-white px-5 py-2.5 text-sm font-bold text-tamarind hover:bg-parchment"
                >
                  Clear Filters
                </button>
              )}
              <Link
                to="/record"
                className="inline-flex items-center gap-2 rounded-full bg-terracotta px-6 py-2.5 text-sm font-bold text-white hover:bg-terracotta-dark"
              >
                <Mic className="h-4 w-4" />
                Record a Recipe
              </Link>
            </div>
          </motion.div>
        )}

        {!loading && !error && filtered.length > 0 && (
          <motion.div layout className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            <AnimatePresence mode="popLayout">
              {filtered.map((item, idx) => {
                const meta = getRecipeVisual(
                  item.category,
                  [item.title, item.dishName, item.summary].filter(Boolean).join(' '),
                  undefined,
                  item.imageUrl
                );
                const isProcessing =
                  item.status !== 'READY' &&
                  item.status !== 'FAILED' &&
                  item.status !== 'AWAITING_UPLOAD';
                const targetRoute = isProcessing
                  ? `/processing/${encodeURIComponent(item.recipeId)}`
                  : `/recipes/${encodeURIComponent(item.recipeId)}`;

                return (
                  <motion.div
                    layout
                    key={item.recipeId}
                    initial={{ opacity: 0, y: 18, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.92 }}
                    transition={{
                      layout: { type: 'spring', stiffness: 320, damping: 28 },
                      duration: 0.28,
                      delay: Math.min(idx * 0.035, 0.25),
                    }}
                  >
                    <TiltCard
                      tiltMax={5}
                      liftY={-6}
                      float
                      floatDelay={(idx % 4) * 0.35}
                      className="group flex h-full flex-col overflow-hidden rounded-[26px] border border-clay bg-[#FFFDF8] shadow-warm transition-shadow hover:border-terracotta/50 hover:shadow-xl"
                    >
                      <Link to={targetRoute} className="relative block h-44 overflow-hidden sm:h-48">
                        <DishCoverVisual
                          src={meta.image}
                          alt={item.title || item.category}
                          category={item.category}
                          accent={meta.accent}
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-tamarind/65 to-transparent" />
                        <div className="absolute bottom-2.5 left-3.5 right-3.5 flex items-center justify-between gap-2">
                          <span className="rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-bold text-tamarind shadow-sm">
                            {item.category}
                          </span>
                          <span className="rounded-full bg-tamarind/85 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                            {item.languageMode}
                          </span>
                        </div>
                      </Link>

                      <div className="flex flex-1 flex-col justify-between p-5">
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <RecipeStatusBadge status={item.status} />
                            <span className="text-[11px] font-medium text-tamarind-muted">
                              {new Date(item.createdAt).toLocaleDateString(undefined, {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              })}
                            </span>
                          </div>

                          <Link to={targetRoute}>
                            <h2 className="mt-3 font-serif text-xl font-bold text-tamarind transition-colors group-hover:text-terracotta">
                              {item.title}
                            </h2>
                          </Link>

                          <div className="mt-1 flex items-center gap-1.5 text-xs font-medium text-tamarind-muted">
                            <User className="h-3.5 w-3.5 text-terracotta" />
                            <span>{item.speakerName}</span>
                          </div>

                          {item.summary && (
                            <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-tamarind-muted">
                              {item.summary}
                            </p>
                          )}
                        </div>

                        <div className="mt-4 flex items-center justify-between border-t border-clay pt-3.5">
                          <div className="flex items-center gap-1.5">
                            <motion.button
                              whileTap={{ scale: 0.94 }}
                              type="button"
                              onClick={() => openQuickEdit(item)}
                              className="inline-flex items-center gap-1 rounded-full border border-clay px-2.5 py-1 text-[11px] font-bold text-tamarind hover:bg-parchment"
                              aria-label={`Edit ${item.title}`}
                            >
                              <Edit3 className="h-3 w-3 text-terracotta" />
                              Edit
                            </motion.button>
                            <motion.button
                              whileTap={{ scale: 0.94 }}
                              type="button"
                              onClick={() => handleDelete(item)}
                              className="inline-flex items-center gap-1 rounded-full border border-clay px-2.5 py-1 text-[11px] font-bold text-terracotta hover:bg-terracotta/10"
                              aria-label={`Delete ${item.title}`}
                            >
                              <Trash2 className="h-3 w-3" />
                            </motion.button>
                          </div>

                          <Link
                            to={targetRoute}
                            className="inline-flex items-center gap-1 text-xs font-bold text-terracotta hover:underline"
                          >
                            Open <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                          </Link>
                        </div>
                      </div>
                    </TiltCard>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </motion.div>
        )}
      </div>

      {/* Quick Edit Modal */}
      <AnimatePresence>
        {editingItem && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-tamarind/55 p-4 backdrop-blur-sm"
          >
            <motion.form
              initial={{ scale: 0.94, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 8 }}
              transition={{ type: 'spring', stiffness: 320, damping: 26 }}
              onSubmit={saveQuickEdit}
              className="w-full max-w-md space-y-4 rounded-[28px] border border-clay bg-[#FFFDF8] p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-clay pb-3">
                <h2 className="font-serif text-xl font-bold text-tamarind">Quick Edit Recipe</h2>
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="rounded-full p-1 text-tamarind-muted hover:bg-parchment"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-tamarind-muted">
                  Recipe Title
                </label>
                <input
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-xl border border-clay bg-white px-3.5 py-2.5 text-sm outline-none focus:border-terracotta"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-tamarind-muted">
                  Speaker Name
                </label>
                <input
                  required
                  value={editSpeaker}
                  onChange={(e) => setEditSpeaker(e.target.value)}
                  className="w-full rounded-xl border border-clay bg-white px-3.5 py-2.5 text-sm outline-none focus:border-terracotta"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-tamarind-muted">
                    Category
                  </label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as RecipeCategory)}
                    className="w-full rounded-xl border border-clay bg-white px-3 py-2.5 text-xs font-semibold outline-none focus:border-terracotta"
                  >
                    {RECIPE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-tamarind-muted">
                    Language
                  </label>
                  <select
                    value={editLanguage}
                    onChange={(e) => setEditLanguage(e.target.value as LanguageMode)}
                    className="w-full rounded-xl border border-clay bg-white px-3 py-2.5 text-xs font-semibold outline-none focus:border-terracotta"
                  >
                    <option value="en-IN">en-IN</option>
                    <option value="ta-IN">ta-IN</option>
                    <option value="hi-IN">hi-IN</option>
                    <option value="auto">auto</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="rounded-full border border-clay px-4 py-2 text-xs font-bold text-tamarind"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="rounded-full bg-terracotta px-5 py-2 text-xs font-bold text-white hover:bg-terracotta-dark disabled:opacity-50"
                >
                  {savingEdit ? 'Saving...' : 'Save'}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
