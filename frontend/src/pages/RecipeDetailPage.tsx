import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Check,
  Clock,
  Download,
  Edit3,
  Eye,
  FileText,
  Flame,
  Info,
  Languages,
  Lightbulb,
  Maximize2,
  Plus,
  Printer,
  Save,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  deleteRecipe,
  getRecipe,
  regenerateRecipeImage,
  updateRecipe,
} from '../api/client';
import { getRecipeVisual } from '../components/CategoryVisual';
import { CookModeModal } from '../components/CookModeModal';
import { AmbientKitchenBackdrop } from '../components/MotionPrimitives';
import { ProvenancePanel } from '../components/ProvenancePanel';
import { RecipeStatusBadge } from '../components/RecipeStatusBadge';
import { VoicePreservationPlayer } from '../components/VoicePreservationPlayer';
import { downloadRecipeCardPdf } from '../lib/recipeCardPdf';
import {
  RECIPE_CATEGORIES,
  type Ingredient,
  type LanguageMode,
  type RecipeCategory,
  type RecipeRecord,
  type RecipeStep,
} from '../types/recipe';

function highlightTranscript(transcript: string, term: string | null) {
  if (!term || term.trim().length < 2) {
    return <span>&ldquo;{transcript}&rdquo;</span>;
  }
  const escaped = term.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = transcript.split(regex);
  return (
    <span>
      &ldquo;
      {parts.map((part, idx) =>
        regex.test(part) ? (
          <mark
            key={idx}
            className="rounded bg-turmeric/45 px-1 font-semibold text-tamarind"
          >
            {part}
          </mark>
        ) : (
          <Fragment key={idx}>{part}</Fragment>
        )
      )}
      &rdquo;
    </span>
  );
}

export function RecipeDetailPage() {
  const { recipeId } = useParams<{ recipeId: string }>();
  const navigate = useNavigate();
  const isTourPreview = recipeId === 'tour-preview';

  const [record, setRecord] = useState<RecipeRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [archiveTab, setArchiveTab] = useState<'transcript' | 'audit' | 'glossary'>('transcript');
  const [activeHighlight, setActiveHighlight] = useState<string | null>(null);
  const [sharedCopied, setSharedCopied] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [cookModeOpen, setCookModeOpen] = useState(false);
  const [showBeginnerGuide, setShowBeginnerGuide] = useState(true);
  const autoBackfillAttemptedRef = useRef<Set<string>>(new Set());

  // Edit mode state
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSpeaker, setEditSpeaker] = useState('');
  const [editCategory, setEditCategory] = useState<RecipeCategory>('Other Family Classics');
  const [editLanguage, setEditLanguage] = useState<LanguageMode>('en-IN');
  const [editSummary, setEditSummary] = useState('');
  const [editTranscript, setEditTranscript] = useState('');
  const [editIngredients, setEditIngredients] = useState<Ingredient[]>([]);
  const [editSteps, setEditSteps] = useState<RecipeStep[]>([]);
  const [editTips, setEditTips] = useState<string[]>([]);
  const [editMissing, setEditMissing] = useState<string[]>([]);

  const loadRecipe = useCallback(() => {
    if (!recipeId) return;
    if (isTourPreview) {
      setRecord({
        recipeId: 'tour-preview',
        familyId: 'tour',
        status: 'READY',
        title: "Paati's Brass Filter Coffee (Tour Sample)",
        speakerName: 'Paati (Grandmother)',
        category: 'Beverages & Filter Coffee',
        languageMode: 'ta-IN',
        audioS3Key: 'tour-preview',
        audioMimeType: 'audio/webm',
        audioPlaybackUrl: null,
        isDemoTranscription: true,
        transcriptionNotice: 'Demo – Not Actually Transcribed',
        rawTranscript:
          'Put konjam coffee powder in the brass filter and press gently. Pour boiling hot water and keep it closed until thick decoction drips down. Mix with frothy boiled milk and sugar as needed.',
        structuredRecipe: {
          dishName: "Paati's Brass Filter Coffee (Tour Sample)",
          summary:
            'Sample walkthrough recipe demonstrating how Andaaz Se preserves qualitative measurements verbatim.',
          ingredients: [
            { name: 'Filter coffee powder', spokenQuantity: 'konjam', beginnerEstimate: '~2 tbsp', isVague: true, provenance: 'explicit' },
            { name: 'Boiling hot water', spokenQuantity: 'not specified', beginnerEstimate: '~½ cup (120 ml)', isVague: true, provenance: 'explicit' },
            { name: 'Boiled milk', spokenQuantity: 'not specified', beginnerEstimate: '~¾ cup warm milk', isVague: true, provenance: 'explicit' },
            { name: 'Sugar', spokenQuantity: 'as needed', beginnerEstimate: '~1½ tsp to start', isVague: true, provenance: 'explicit' },
          ],
          steps: [
            {
              stepNumber: 1,
              instruction: 'Add konjam coffee powder to the brass filter and press gently with the plunger.',
              sensoryCues: ['Touch: gentle press, not packed tight'],
              explicitTiming: null,
              provenance: 'explicit',
            },
            {
              stepNumber: 2,
              instruction: 'Pour boiling hot water on top and cover until the thick first decoction drips down.',
              sensoryCues: ['Visual: thick dark decoction collects below'],
              explicitTiming: null,
              provenance: 'explicit',
            },
          ],
          cookingTips: ['Use only the first thick decoction for the richest aroma.'],
          culturalExpressions: [
            { phrase: 'konjam', meaning: 'Tamil expression meaning "a little / a modest amount".' },
          ],
          aiOrganizedNotes: ['Tour preview sample — record or upload a recipe to archive your own audio.'],
          missingInformation: [
            'Exact ratio of coffee to chicory was not stated.',
            'Proportion of decoction to boiled milk was not specified.',
          ],
        },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      setLoading(false);
      setError(null);
      return;
    }
    setLoading(true);
    getRecipe(recipeId)
      .then((data) => {
        setRecord(data);
        setError(null);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to load recipe.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [recipeId, isTourPreview]);

  useEffect(() => {
    loadRecipe();
  }, [loadRecipe]);

  const startEditing = () => {
    if (!record) return;
    const s = record.structuredRecipe;
    setEditTitle(record.title || s?.dishName || '');
    setEditSpeaker(record.speakerName || '');
    setEditCategory(record.category || 'Other Family Classics');
    setEditLanguage(record.languageMode || 'en-IN');
    setEditSummary(s?.summary || '');
    setEditTranscript(record.rawTranscript || '');
    setEditIngredients(s?.ingredients ? s.ingredients.map((i) => ({ ...i })) : []);
    setEditSteps(s?.steps ? s.steps.map((st) => ({ ...st, sensoryCues: [...st.sensoryCues] })) : []);
    setEditTips(s?.cookingTips ? [...s.cookingTips] : []);
    setEditMissing(s?.missingInformation ? [...s.missingInformation] : []);
    setEditError(null);
    setEditing(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipeId || !record) return;
    if (!editTitle.trim() || !editSpeaker.trim()) {
      setEditError('Recipe title and speaker name are required.');
      return;
    }

    try {
      setSaving(true);
      setEditError(null);
      const existingStructured = record.structuredRecipe;
      const updated = await updateRecipe(recipeId, {
        title: editTitle.trim(),
        speakerName: editSpeaker.trim(),
        category: editCategory,
        languageMode: editLanguage,
        rawTranscript: editTranscript,
        structuredRecipe: {
          dishName: editTitle.trim(),
          summary: editSummary.trim(),
          ingredients: editIngredients.filter((i) => i.name.trim()),
          steps: editSteps
            .filter((s) => s.instruction.trim())
            .map((s, idx) => ({ ...s, stepNumber: idx + 1 })),
          cookingTips: editTips.map((t) => t.trim()).filter(Boolean),
          culturalExpressions: existingStructured?.culturalExpressions || [],
          bilingualGlosses: existingStructured?.bilingualGlosses || [],
          aiOrganizedNotes: existingStructured?.aiOrganizedNotes || [],
          missingInformation: editMissing.map((m) => m.trim()).filter(Boolean),
          suggestedCategory: existingStructured?.suggestedCategory ?? null,
          servings: existingStructured?.servings ?? null,
          prepTime: existingStructured?.prepTime ?? null,
          cookTime: existingStructured?.cookTime ?? null,
          imagePrompt: existingStructured?.imagePrompt ?? null,
        },
      });
      setRecord(updated);
      setEditing(false);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to save changes.');
    } finally {
      setSaving(false);
    }
  };

  const copyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setSharedCopied(true);
      window.setTimeout(() => setSharedCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleDelete = async () => {
    if (!recipeId || !window.confirm('Delete this recipe and its private audio file permanently?')) {
      return;
    }
    try {
      setDeleting(true);
      await deleteRecipe(recipeId);
      navigate('/library', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete recipe.');
      setDeleting(false);
    }
  };

  useEffect(() => {
    if (
      !record ||
      isTourPreview ||
      record.status !== 'READY' ||
      record.isDemoTranscription ||
      record.imageUrl ||
      !record.structuredRecipe ||
      autoBackfillAttemptedRef.current.has(record.recipeId)
    ) {
      return;
    }

    autoBackfillAttemptedRef.current.add(record.recipeId);
    void regenerateRecipeImage(record.recipeId)
      .then((res) => {
        setRecord((prev) =>
          prev && prev.recipeId === record.recipeId
            ? { ...prev, imageS3Key: res.imageS3Key, imageUrl: res.imageUrl }
            : prev
        );
      })
      .catch(() => {
        // Silently keep dish-aware fallback visual when offline
      });
  }, [record, isTourPreview]);

  const structured = record?.structuredRecipe ?? null;

  const groupedIngredients = useMemo(() => {
    const ings = structured?.ingredients ?? [];
    const groups: Array<{ group: string; items: Ingredient[] }> = [];
    for (const ing of ings) {
      const label = ing.group?.trim() || 'Ingredients';
      const existing = groups.find((g) => g.group.toLowerCase() === label.toLowerCase());
      if (existing) {
        existing.items.push(ing);
      } else {
        groups.push({ group: label, items: [ing] });
      }
    }
    return groups;
  }, [structured]);

  const mergedGlossary = useMemo(() => {
    const entries: Array<{ phrase: string; meaning: string; tag: string }> = [];
    const seen = new Set<string>();
    for (const g of structured?.bilingualGlosses ?? []) {
      const key = g.originalPhrase.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      entries.push({
        phrase: g.originalPhrase.trim(),
        meaning: g.englishMeaning.trim(),
        tag: g.language || record?.languageMode || 'Regional',
      });
    }
    for (const c of structured?.culturalExpressions ?? []) {
      const key = c.phrase.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      entries.push({
        phrase: c.phrase.trim(),
        meaning: c.meaning.trim(),
        tag: 'Idiom',
      });
    }
    return entries;
  }, [structured, record?.languageMode]);

  const groundingPct = useMemo(() => {
    if (!structured) return 100;
    const explicitIngs = structured.ingredients.filter((i) => i.provenance === 'explicit').length;
    const missing = structured.missingInformation.length;
    const total = Math.max(1, explicitIngs + structured.steps.length + missing);
    return Math.round(((explicitIngs + structured.steps.length) / total) * 100);
  }, [structured]);

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-5 px-5 py-10">
        <div className="h-44 animate-pulse rounded-[28px] bg-parchment-deep" />
        <div className="h-64 animate-pulse rounded-[28px] bg-[#FFFDF8]" />
      </div>
    );
  }

  if (error || !record) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-14 text-center">
        <p className="text-sm text-terracotta-dark">{error || 'Recipe not found.'}</p>
        <Link
          to="/library"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-terracotta hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to My Recipe Collection
        </Link>
      </div>
    );
  }

  const dishTitle = record.title || structured?.dishName || 'Untitled Family Recipe';
  const catMeta = getRecipeVisual(
    record.category,
    dishTitle,
    structured?.ingredients,
    record.imageUrl
  );

  return (
    <div className="relative mx-auto max-w-5xl space-y-5 px-4 py-6 pb-24 lg:px-8">
      <AmbientKitchenBackdrop variant="warm" />
      {/* Top Action Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/library"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-tamarind-muted hover:text-terracotta"
        >
          <ArrowLeft className="h-4 w-4" />
          My Recipe Collection
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {!editing && (
            <button
              type="button"
              onClick={startEditing}
              className="inline-flex items-center gap-1.5 rounded-full border border-clay bg-white px-4 py-2 text-xs font-bold text-tamarind hover:border-terracotta/40"
            >
              <Edit3 className="h-3.5 w-3.5 text-terracotta" />
              Edit Recipe
            </button>
          )}

          {structured && structured.steps.length > 0 && !editing && (
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={() => setCookModeOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-terracotta to-terracotta-dark px-4 py-2 text-xs font-bold text-white shadow-md shadow-terracotta/25"
            >
              <Flame className="h-3.5 w-3.5" />
              Cook Mode
            </motion.button>
          )}

          <button
            type="button"
            disabled={downloadingPdf || !record}
            onClick={async () => {
              if (!record) return;
              try {
                setDownloadingPdf(true);
                setDownloadError(null);
                await downloadRecipeCardPdf({
                  record,
                  dishTitle,
                  imageUrl: catMeta.image,
                  showBeginnerGuide,
                  groundingPct,
                });
              } catch (err) {
                setDownloadError(
                  err instanceof Error ? err.message : 'Unable to export PDF recipe card.'
                );
              } finally {
                setDownloadingPdf(false);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-terracotta/35 bg-white px-3.5 py-2 text-xs font-bold text-terracotta-dark transition hover:bg-terracotta/10 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {downloadingPdf ? 'Preparing PDF...' : 'Download Card'}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-full border border-clay bg-white px-3.5 py-2 text-xs font-bold text-tamarind hover:bg-parchment-deep"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Card
          </button>

          <button
            type="button"
            onClick={copyShareUrl}
            className="inline-flex items-center gap-1.5 rounded-full border border-clay bg-white px-3.5 py-2 text-xs font-bold text-tamarind hover:bg-parchment-deep"
          >
            {sharedCopied ? (
              <>
                <Check className="h-3.5 w-3.5 text-cardamom" />
                Copied
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5" />
                Share
              </>
            )}
          </button>

          <button
            type="button"
            disabled={deleting}
            onClick={handleDelete}
            className="inline-flex items-center gap-1.5 rounded-full border border-terracotta/30 bg-white px-3.5 py-2 text-xs font-bold text-terracotta hover:bg-terracotta/10 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {deleting ? 'Deleting...' : 'Delete'}
          </button>
        </div>
      </div>

      {downloadError && (
        <div className="no-print rounded-2xl border border-terracotta/30 bg-terracotta/10 px-4 py-2.5 text-xs font-semibold text-terracotta-dark">
          {downloadError}
        </div>
      )}

      {/* Provenance & Pipeline Notice */}
      {record.isDemoTranscription ? (
        <div className="no-print flex items-start gap-3 rounded-2xl border border-turmeric/50 bg-turmeric-soft/80 px-4 py-3 text-xs leading-relaxed text-tamarind">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-terracotta" />
          <div>
            <strong className="uppercase tracking-wide text-terracotta-dark">
              {record.transcriptionNotice || 'Demo – Not Actually Transcribed'}
            </strong>{' '}
            · Audio preserved privately; transcript &amp; recipe generated in Demo simulation mode.
          </div>
        </div>
      ) : (
        <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-cardamom/30 bg-cardamom-soft/65 px-4 py-2.5 text-xs text-tamarind">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-cardamom" />
            <span>
              <strong>{record.transcriptionNotice || 'Live Speech Transcription'}</strong> · Original audio archived privately in{' '}
              <code>{record.storageBackend || 'aws-s3'}</code>
            </span>
          </div>
        </div>
      )}

      {/* Edit Mode Form */}
      {editing ? (
        <form
          onSubmit={handleSaveEdit}
          className="space-y-6 rounded-[28px] border border-terracotta/40 bg-[#FFFDF8] p-6 shadow-warm sm:p-8"
        >
          <div className="flex items-center justify-between border-b border-clay pb-4">
            <h2 className="font-serif text-2xl font-bold text-tamarind">Edit Family Recipe</h2>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded-full p-2 text-tamarind-muted hover:bg-parchment"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {editError && (
            <div className="flex items-center gap-2 rounded-xl border border-terracotta/40 bg-terracotta/10 p-3 text-xs font-semibold text-terracotta-dark">
              <AlertCircle className="h-4 w-4" />
              {editError}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-tamarind-muted">
                Recipe Title
              </label>
              <input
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
                value={editSpeaker}
                onChange={(e) => setEditSpeaker(e.target.value)}
                className="w-full rounded-xl border border-clay bg-white px-3.5 py-2.5 text-sm outline-none focus:border-terracotta"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-tamarind-muted">
                Category
              </label>
              <select
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value as RecipeCategory)}
                className="w-full rounded-xl border border-clay bg-white px-3.5 py-2.5 text-sm outline-none focus:border-terracotta"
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
                className="w-full rounded-xl border border-clay bg-white px-3.5 py-2.5 text-sm outline-none focus:border-terracotta"
              >
                <option value="en-IN">en-IN</option>
                <option value="ta-IN">ta-IN</option>
                <option value="hi-IN">hi-IN</option>
                <option value="auto">auto</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-tamarind-muted">
              Summary
            </label>
            <textarea
              rows={2}
              value={editSummary}
              onChange={(e) => setEditSummary(e.target.value)}
              className="w-full rounded-xl border border-clay bg-white px-3.5 py-2.5 text-sm outline-none focus:border-terracotta"
            />
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="text-xs font-bold uppercase text-tamarind-muted">
                Ingredients &amp; Preserved Measurements
              </label>
              <button
                type="button"
                onClick={() =>
                  setEditIngredients((prev) => [
                    ...prev,
                    { name: '', spokenQuantity: 'konjam', beginnerEstimate: '', isVague: true, provenance: 'explicit' },
                  ])
                }
                className="inline-flex items-center gap-1 text-xs font-bold text-terracotta"
              >
                <Plus className="h-3.5 w-3.5" /> Add Ingredient
              </button>
            </div>
            <div className="space-y-2">
              {editIngredients.map((ing, idx) => (
                <div key={idx} className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto_auto]">
                  <input
                    placeholder="Ingredient name"
                    value={ing.name}
                    onChange={(e) => {
                      const next = [...editIngredients];
                      next[idx] = { ...ing, name: e.target.value };
                      setEditIngredients(next);
                    }}
                    className="rounded-xl border border-clay bg-white px-3 py-2 text-sm"
                  />
                  <input
                    placeholder="Spoken quantity (e.g. konjam, not specified)"
                    value={ing.spokenQuantity}
                    onChange={(e) => {
                      const next = [...editIngredients];
                      next[idx] = { ...ing, spokenQuantity: e.target.value };
                      setEditIngredients(next);
                    }}
                    className="rounded-xl border border-clay bg-white px-3 py-2 text-sm"
                  />
                  <input
                    placeholder="Beginner guide (e.g. ~1 tsp)"
                    value={ing.beginnerEstimate ?? ''}
                    onChange={(e) => {
                      const next = [...editIngredients];
                      next[idx] = { ...ing, beginnerEstimate: e.target.value || null };
                      setEditIngredients(next);
                    }}
                    className="rounded-xl border border-clay bg-white px-3 py-2 text-sm"
                  />
                  <label className="flex items-center gap-1.5 rounded-xl border border-clay bg-parchment px-3 text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={ing.isVague}
                      onChange={(e) => {
                        const next = [...editIngredients];
                        next[idx] = { ...ing, isVague: e.target.checked };
                        setEditIngredients(next);
                      }}
                    />
                    Andaaz
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setEditIngredients((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="rounded-xl px-2 text-terracotta hover:bg-terracotta/10"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="text-xs font-bold uppercase text-tamarind-muted">
                Preparation Steps
              </label>
              <button
                type="button"
                onClick={() =>
                  setEditSteps((prev) => [
                    ...prev,
                    {
                      stepNumber: prev.length + 1,
                      instruction: '',
                      sensoryCues: [],
                      explicitTiming: null,
                      provenance: 'explicit',
                    },
                  ])
                }
                className="inline-flex items-center gap-1 text-xs font-bold text-terracotta"
              >
                <Plus className="h-3.5 w-3.5" /> Add Step
              </button>
            </div>
            <div className="space-y-2">
              {editSteps.map((st, idx) => (
                <div key={idx} className="flex gap-2">
                  <span className="mt-2.5 text-xs font-bold text-tamarind-muted">
                    {idx + 1}.
                  </span>
                  <textarea
                    rows={2}
                    value={st.instruction}
                    onChange={(e) => {
                      const next = [...editSteps];
                      next[idx] = { ...st, instruction: e.target.value };
                      setEditSteps(next);
                    }}
                    className="flex-1 rounded-xl border border-clay bg-white px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setEditSteps((prev) => prev.filter((_, i) => i !== idx))}
                    className="rounded-xl px-2 text-terracotta hover:bg-terracotta/10"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-tamarind-muted">
              Transcript
            </label>
            <textarea
              rows={3}
              value={editTranscript}
              onChange={(e) => setEditTranscript(e.target.value)}
              className="w-full rounded-xl border border-clay bg-white px-3.5 py-2.5 text-sm outline-none focus:border-terracotta"
            />
          </div>

          <div className="flex justify-end gap-3 border-t border-clay pt-4">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded-full border border-clay px-5 py-2.5 text-xs font-bold text-tamarind"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-full bg-terracotta px-6 py-2.5 text-xs font-bold text-white hover:bg-terracotta-dark disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      ) : (
        <>
          {/* Editorial Cookbook Masthead (Sharp Dark Ink Title + Large Unobstructed Dish Photo) */}
          <motion.header
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="print-compact-card print-avoid-break overflow-hidden rounded-[26px] border border-clay bg-[#FFFDF8] p-5 shadow-warm sm:p-6"
          >
            <div className="print-masthead grid items-center gap-5 md:grid-cols-[1.15fr_1fr]">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <RecipeStatusBadge status={record.status} />
                  <span className="rounded-full border border-clay bg-parchment px-2.5 py-0.5 text-[11px] font-bold text-tamarind">
                    {record.category}
                  </span>
                  <span className="rounded-full bg-tamarind px-2.5 py-0.5 text-[11px] font-semibold text-white">
                    {record.languageMode}
                  </span>
                </div>

                <div>
                  <h1 className="font-serif text-3xl font-bold leading-tight text-tamarind sm:text-4xl">
                    {dishTitle}
                  </h1>
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-terracotta">
                    <User className="h-3.5 w-3.5" />
                    Preserved from {record.speakerName}&apos;s voice
                  </p>
                </div>

                {structured?.summary && (
                  <p className="text-sm leading-relaxed text-tamarind-muted">
                    {structured.summary}
                  </p>
                )}

                {structured && (
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-bold text-tamarind">
                    <span className="rounded-full border border-clay/80 bg-parchment px-3 py-1">
                      {structured.ingredients.length} Ingredients
                    </span>
                    <span className="rounded-full border border-clay/80 bg-parchment px-3 py-1">
                      {structured.steps.length} Steps
                    </span>
                    {structured.servings && (
                      <span className="rounded-full border border-clay/80 bg-parchment px-3 py-1">
                        Serves: {structured.servings}
                      </span>
                    )}
                    {structured.prepTime && (
                      <span className="rounded-full border border-clay/80 bg-parchment px-3 py-1">
                        Prep: {structured.prepTime}
                      </span>
                    )}
                    {structured.cookTime && (
                      <span className="rounded-full border border-clay/80 bg-parchment px-3 py-1">
                        Cook: {structured.cookTime}
                      </span>
                    )}
                    <span className="rounded-full border border-cardamom/30 bg-cardamom-soft px-3 py-1 text-cardamom">
                      {groundingPct}% Spoken Grounded
                    </span>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setPhotoModalOpen(true)}
                className="print-masthead-photo group relative aspect-[3/2] min-h-[220px] w-full overflow-hidden rounded-2xl border border-clay bg-parchment text-left sm:min-h-[260px]"
                aria-label={`View full ${dishTitle} photo`}
              >
                <img
                  src={catMeta.image}
                  alt={dishTitle}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <span className="no-print absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-tamarind/80 px-2.5 py-1 text-[10px] font-semibold text-white opacity-90 backdrop-blur transition group-hover:opacity-100">
                  <Maximize2 className="h-3 w-3" />
                  Zoom
                </span>
              </button>
            </div>
          </motion.header>

          {structured ? (
            <>
              {/* Cookbook Full-Width Flow: 2-Column Ingredients Block -> Full-Width Method -> Tips Callout */}
              <div className="space-y-5">
                {/* Compact 2-Column Ingredients Checklist */}
                <motion.section
                  data-tour="recipe-ingredients"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="print-compact-card rounded-[26px] border border-clay bg-[#FFFDF8] p-5 shadow-warm sm:p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-clay/70 pb-3">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-terracotta">
                        Ingredients ({structured.ingredients.length})
                      </span>
                      <h2 className="font-serif text-xl font-bold text-tamarind">
                        What You&apos;ll Need
                      </h2>
                    </div>

                    <div className="no-print inline-flex rounded-full border border-clay bg-parchment p-0.5 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setShowBeginnerGuide(true)}
                        className={`inline-flex items-center gap-1 rounded-full px-3 py-1 transition ${
                          showBeginnerGuide
                            ? 'bg-cardamom text-white shadow-sm'
                            : 'text-tamarind-muted hover:text-tamarind'
                        }`}
                      >
                        <Sparkles className="h-3 w-3" />
                        + Beginner Guide
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowBeginnerGuide(false)}
                        className={`rounded-full px-3 py-1 transition ${
                          !showBeginnerGuide
                            ? 'bg-tamarind text-white shadow-sm'
                            : 'text-tamarind-muted hover:text-tamarind'
                        }`}
                      >
                        Spoken Only
                      </button>
                    </div>
                  </div>

                  <div
                    className={`print-ingredients-grid mt-3.5 grid gap-x-8 gap-y-4 ${
                      groupedIngredients.length > 1 ? 'md:grid-cols-2' : ''
                    }`}
                  >
                    {groupedIngredients.map((grp) => (
                      <div key={grp.group} className="print-avoid-break">
                        {groupedIngredients.length > 1 && (
                          <h3 className="mb-1.5 border-b border-clay/40 pb-1 text-[11px] font-bold uppercase tracking-wider text-cardamom">
                            {grp.group}
                          </h3>
                        )}
                        <ul
                          className={`divide-y divide-clay/45 ${
                            groupedIngredients.length === 1
                              ? 'md:grid md:grid-cols-2 md:gap-x-8 md:divide-y-0'
                              : ''
                          }`}
                        >
                          {grp.items.map((ing, idx) => {
                            const hasEstimate = Boolean(showBeginnerGuide && ing.beginnerEstimate);
                            const spokenLabel =
                              ing.spokenQuantity && ing.spokenQuantity !== 'not specified'
                                ? ing.spokenQuantity
                                : null;

                            return (
                              <li
                                key={`${grp.group}-${ing.name}-${idx}`}
                                className={
                                  groupedIngredients.length === 1
                                    ? 'border-b border-clay/45'
                                    : ''
                                }
                              >
                                <button
                                  type="button"
                                  onMouseEnter={() => setActiveHighlight(ing.name)}
                                  onMouseLeave={() => setActiveHighlight(null)}
                                  onClick={() => {
                                    setArchiveTab('transcript');
                                    setActiveHighlight(ing.name);
                                  }}
                                  className="flex w-full items-baseline justify-between gap-3 py-2 text-left transition hover:bg-parchment/50"
                                >
                                  <span className="text-[13.5px] font-semibold text-tamarind">
                                    {ing.name}
                                  </span>

                                  <div className="shrink-0 text-right">
                                    {hasEstimate ? (
                                      <>
                                        <span className="block text-[13px] font-bold text-cardamom">
                                          {ing.beginnerEstimate}
                                        </span>
                                        <span className="block text-[10.5px] italic text-tamarind-muted">
                                          {spokenLabel ? `spoken: ${spokenLabel}` : 'spoken: unstated'}
                                        </span>
                                      </>
                                    ) : (
                                      <span
                                        className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                          ing.isVague
                                            ? 'bg-turmeric-soft italic text-terracotta-dark'
                                            : 'bg-cardamom-soft text-cardamom'
                                        }`}
                                      >
                                        {ing.spokenQuantity}
                                      </span>
                                    )}
                                  </div>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    ))}
                  </div>
                </motion.section>

                {/* Full-Width Preparation Steps */}
                <motion.section
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="print-compact-card rounded-[26px] border border-clay bg-[#FFFDF8] p-5 shadow-warm sm:p-6"
                >
                  <div className="border-b border-clay/70 pb-3">
                    <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-cardamom">
                      Step-by-Step Method
                    </span>
                    <h2 className="font-serif text-xl font-bold text-tamarind">
                      Preparation &amp; Cooking Instructions
                    </h2>
                  </div>

                  <ol className="mt-3 divide-y divide-clay/55">
                    {structured.steps.map((step) => (
                      <li
                        key={step.stepNumber}
                        className="print-avoid-break flex gap-3.5 py-3 first:pt-1 last:pb-1"
                      >
                        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-terracotta font-serif text-xs font-bold text-white">
                          {step.stepNumber}
                        </span>

                        <div className="flex-1 space-y-1">
                          <p className="text-[14.5px] leading-relaxed text-tamarind">
                            {step.instruction}
                          </p>

                          {(step.explicitTiming ||
                            (showBeginnerGuide && step.beginnerTimingHint) ||
                            step.sensoryCues.length > 0) && (
                            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-tamarind-muted">
                              {step.explicitTiming && (
                                <span className="inline-flex items-center gap-1 font-semibold text-tamarind">
                                  <Clock className="h-3 w-3 text-terracotta" />
                                  {step.explicitTiming}
                                </span>
                              )}
                              {showBeginnerGuide && !step.explicitTiming && step.beginnerTimingHint && (
                                <span className="inline-flex items-center gap-1 font-semibold text-terracotta-dark">
                                  <Clock className="h-3 w-3" />
                                  {step.beginnerTimingHint}
                                </span>
                              )}
                              {step.sensoryCues.map((cue, idx) => (
                                <span
                                  key={idx}
                                  className="inline-flex items-center gap-1 font-medium text-cardamom"
                                >
                                  <Eye className="h-3 w-3" />
                                  {cue}
                                </span>
                              ))}
                            </p>
                          )}
                        </div>
                      </li>
                    ))}
                  </ol>

                  {structured.cookingTips && structured.cookingTips.length > 0 && (
                    <div className="print-avoid-break mt-4 rounded-2xl border-l-4 border-turmeric bg-parchment/70 px-4 py-3">
                      <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-tamarind">
                        <Lightbulb className="h-3.5 w-3.5 text-turmeric" />
                        Chef&apos;s Tips &amp; Kitchen Wisdom
                      </div>
                      <ul className="mt-1.5 space-y-1">
                        {structured.cookingTips.map((tip, idx) => (
                          <li key={idx} className="text-[13px] leading-snug text-tamarind">
                            &bull; {tip}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {structured.aiOrganizedNotes && structured.aiOrganizedNotes.length > 0 && (
                    <div className="print-avoid-break mt-3 rounded-2xl border border-clay/80 bg-parchment/45 px-4 py-3">
                      <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cardamom">
                        <Info className="h-3.5 w-3.5 text-cardamom" />
                        Organized Kitchen Notes
                      </div>
                      <ul className="mt-1.5 space-y-1">
                        {structured.aiOrganizedNotes.map((note, idx) => (
                          <li key={idx} className="text-[13px] leading-snug text-tamarind-muted">
                            &bull; {note}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {mergedGlossary.length > 0 && (
                    <div className="print-avoid-break mt-3 flex flex-wrap items-center gap-2 rounded-2xl border border-clay/70 bg-white/70 px-4 py-2.5 text-xs">
                      <span className="inline-flex items-center gap-1 font-bold uppercase tracking-wider text-terracotta">
                        <Languages className="h-3.5 w-3.5" />
                        Terms:
                      </span>
                      {mergedGlossary.slice(0, 5).map((entry, idx) => (
                        <span
                          key={idx}
                          className="rounded-full border border-clay/80 bg-parchment px-2.5 py-0.5 text-tamarind"
                        >
                          <strong>{entry.phrase}</strong> &rarr; {entry.meaning}
                        </span>
                      ))}
                    </div>
                  )}
                </motion.section>
              </div>

              {/* Secondary Archival Drawer (Voice Transcript, Honesty Audit & Glossary — Hidden in Print) */}
              <section className="no-print overflow-hidden rounded-[26px] border border-clay bg-[#FFFDF8] shadow-warm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-clay bg-parchment/60 px-5 py-3.5">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-cardamom">
                      Archival Proof &amp; Voice Details (Excluded From Print Card)
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setArchiveTab('transcript')}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                        archiveTab === 'transcript'
                          ? 'bg-tamarind text-white'
                          : 'bg-white text-tamarind-muted hover:text-tamarind'
                      }`}
                    >
                      <FileText className="h-3.5 w-3.5" />
                      Original Transcript
                    </button>
                    <button
                      type="button"
                      onClick={() => setArchiveTab('audit')}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                        archiveTab === 'audit'
                          ? 'bg-tamarind text-white'
                          : 'bg-white text-tamarind-muted hover:text-tamarind'
                      }`}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Honesty Audit ({structured.missingInformation.length})
                    </button>
                    {mergedGlossary.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setArchiveTab('glossary')}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                          archiveTab === 'glossary'
                            ? 'bg-tamarind text-white'
                            : 'bg-white text-tamarind-muted hover:text-tamarind'
                        }`}
                      >
                        <Languages className="h-3.5 w-3.5" />
                        Phrases &amp; Glossary ({mergedGlossary.length})
                      </button>
                    )}
                  </div>
                </div>

                {archiveTab === 'transcript' && (
                  <div className="p-5 sm:p-6">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <BookOpen className="h-4 w-4 text-terracotta" />
                        <span className="text-xs font-bold text-tamarind">
                          {record.isDemoTranscription
                            ? 'Demo demonstration transcript'
                            : 'Verbatim spoken transcript from archived voice recording'}
                        </span>
                      </div>
                      {activeHighlight && (
                        <button
                          type="button"
                          onClick={() => setActiveHighlight(null)}
                          className="text-xs font-semibold text-terracotta hover:underline"
                        >
                          Clear highlight (&ldquo;{activeHighlight}&rdquo;)
                        </button>
                      )}
                    </div>
                    {record.rawTranscript ? (
                      <p className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-2xl border border-clay/80 bg-parchment/45 p-4 font-serif text-sm leading-relaxed text-tamarind">
                        {highlightTranscript(record.rawTranscript, activeHighlight)}
                      </p>
                    ) : (
                      <p className="text-xs text-tamarind-muted">No transcript stored yet.</p>
                    )}
                  </div>
                )}

                {archiveTab === 'audit' && (
                  <div className="p-4 sm:p-5">
                    <ProvenancePanel
                      recipe={structured}
                      recipeId={record.recipeId}
                      languageMode={record.languageMode}
                      speakerName={record.speakerName}
                      onClarificationMerged={loadRecipe}
                    />
                  </div>
                )}

                {archiveTab === 'glossary' && mergedGlossary.length > 0 && (
                  <div className="grid gap-3 p-5 sm:grid-cols-2 sm:p-6">
                    {mergedGlossary.map((entry, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onMouseEnter={() => setActiveHighlight(entry.phrase)}
                        onMouseLeave={() => setActiveHighlight(null)}
                        onClick={() => {
                          setArchiveTab('transcript');
                          setActiveHighlight(entry.phrase);
                        }}
                        className="rounded-2xl border border-clay bg-parchment/60 p-3.5 text-left transition hover:border-turmeric"
                      >
                        <div className="text-[10px] font-bold uppercase tracking-wider text-cardamom">
                          {entry.tag}
                        </div>
                        <div className="mt-0.5 font-serif text-base font-semibold text-tamarind">
                          &ldquo;{entry.phrase}&rdquo;
                        </div>
                        <p className="mt-1 text-xs text-tamarind-muted">&rarr; {entry.meaning}</p>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            </>
          ) : (
            <div className="rounded-2xl border border-clay bg-white p-6 text-sm text-tamarind-muted">
              This recipe is currently in status <strong>{record.status}</strong>.{' '}
              {record.status !== 'FAILED' && (
                <Link
                  to={`/processing/${encodeURIComponent(record.recipeId)}`}
                  className="font-bold text-terracotta hover:underline"
                >
                  View processing pipeline &rarr;
                </Link>
              )}
            </div>
          )}
        </>
      )}

      {/* Sticky Original Voice Player */}
      <VoicePreservationPlayer
        audioUrl={record.audioPlaybackUrl}
        speakerName={record.speakerName}
      />

      {/* Full-Screen Hands-Free Cook Mode */}
      {structured && (
        <CookModeModal
          open={cookModeOpen}
          onClose={() => setCookModeOpen(false)}
          dishName={dishTitle}
          speakerName={record.speakerName}
          steps={structured.steps}
        />
      )}

      {/* Dish Photo Lightbox */}
      {photoModalOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-tamarind/80 p-4 backdrop-blur-sm"
          onClick={() => setPhotoModalOpen(false)}
        >
          <div
            className="relative max-h-[88vh] max-w-3xl overflow-hidden rounded-3xl border border-clay bg-[#FFFDF8] p-2 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPhotoModalOpen(false)}
              className="absolute right-4 top-4 rounded-full bg-tamarind/80 p-2 text-white hover:bg-tamarind"
              aria-label="Close dish photo"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={catMeta.image}
              alt={dishTitle}
              className="max-h-[78vh] w-full rounded-2xl object-contain"
            />
            <div className="px-3 py-2 text-center font-serif text-sm font-bold text-tamarind">
              {dishTitle}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
