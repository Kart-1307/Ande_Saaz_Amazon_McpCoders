import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Edit3,
  Eye,
  Flame,
  Info,
  Languages,
  Lightbulb,
  Plus,
  Printer,
  Save,
  Share2,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { deleteRecipe, getRecipe, updateRecipe } from '../api/client';
import { getRecipeVisual } from '../components/CategoryVisual';
import { CookModeModal } from '../components/CookModeModal';
import { AmbientKitchenBackdrop } from '../components/MotionPrimitives';
import { ProvenancePanel } from '../components/ProvenancePanel';
import { RecipeStatusBadge } from '../components/RecipeStatusBadge';
import { VoicePreservationPlayer } from '../components/VoicePreservationPlayer';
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
  const [showTranscript, setShowTranscript] = useState(true);
  const [activeHighlight, setActiveHighlight] = useState<string | null>(null);
  const [sharedCopied, setSharedCopied] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [cookModeOpen, setCookModeOpen] = useState(false);
  const [showBeginnerGuide, setShowBeginnerGuide] = useState(true);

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

  const structured = record?.structuredRecipe ?? null;
  const bilingualList = useMemo(() => structured?.bilingualGlosses ?? [], [structured]);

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
  const catMeta = getRecipeVisual(record.category, dishTitle, structured?.ingredients);

  return (
    <div className="relative mx-auto max-w-4xl space-y-6 px-5 py-8 pb-24 lg:px-8">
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

      {/* Explicit Demo Notice Banner */}
      <div className="no-print flex items-start gap-3 rounded-2xl border border-turmeric/50 bg-turmeric-soft/80 p-4 text-xs leading-relaxed text-tamarind">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-terracotta" />
        <div>
          <strong className="uppercase tracking-wide text-terracotta-dark">
            {record.transcriptionNotice || 'Demo – Not Actually Transcribed'}
          </strong>{' '}
          · Your original audio recording is preserved privately below, while the transcript &amp; structured recipe shown here are generated from modular demo data (ready for Amazon Transcribe + Bedrock/Strands).
        </div>
      </div>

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
          {/* Recipe Header Card */}
          <motion.header
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="overflow-hidden rounded-[30px] border border-clay bg-[#FFFDF8] shadow-warm"
          >
            <div className="relative h-44 w-full overflow-hidden sm:h-52">
              <img
                src={catMeta.image}
                alt={record.category}
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-tamarind via-tamarind/35 to-transparent" />
              <div className="absolute bottom-5 left-6 right-6 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <RecipeStatusBadge status={record.status} />
                    <span className="rounded-full bg-white/90 px-3 py-0.5 text-[11px] font-bold text-tamarind">
                      {record.category}
                    </span>
                    <span className="rounded-full bg-tamarind/80 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                      {record.languageMode}
                    </span>
                  </div>
                  <h1 className="mt-2.5 font-serif text-3xl font-bold text-white sm:text-4xl">
                    {dishTitle}
                  </h1>
                </div>

                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3.5 py-1.5 text-xs font-bold text-tamarind backdrop-blur">
                  <User className="h-3.5 w-3.5 text-terracotta" />
                  Shared by {record.speakerName}
                </span>
              </div>
            </div>

            {structured?.summary && (
              <div className="p-6 sm:px-8">
                <p className="text-base leading-relaxed text-tamarind-muted">
                  {structured.summary}
                </p>
              </div>
            )}

            <div className="hidden print-only border-t border-clay p-4 text-xs text-tamarind-muted">
              Archived on Andaaz Se · Hear {record.speakerName}&apos;s original voice at{' '}
              <span className="font-mono">{window.location.href}</span>
            </div>
          </motion.header>

          {structured ? (
            <>
              {/* Ingredients & Measurements */}
              <motion.section
                data-tour="recipe-ingredients"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-[28px] border border-clay bg-[#FFFDF8] p-6 shadow-warm"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-terracotta">
                      Preserved Verbatim + Beginner Guide
                    </span>
                    <h2 className="mt-0.5 font-serif text-2xl font-bold text-tamarind">
                      Ingredients &amp; Andaaz Measurements
                    </h2>
                  </div>
                  <div className="no-print flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-full border border-clay bg-parchment p-0.5 text-[11px] font-bold">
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
                        Beginner Guide + Spoken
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
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {structured.ingredients.map((ing, idx) => (
                    <motion.button
                      key={`${ing.name}-${idx}`}
                      type="button"
                      whileHover={{ scale: 1.015 }}
                      onMouseEnter={() => setActiveHighlight(ing.name)}
                      onMouseLeave={() => setActiveHighlight(null)}
                      onClick={() => {
                        setShowTranscript(true);
                        setActiveHighlight(ing.name);
                      }}
                      className="flex items-start justify-between gap-3 rounded-2xl border border-clay bg-parchment/60 px-4 py-3.5 text-left transition hover:border-turmeric"
                    >
                      <div className="space-y-1">
                        <span className="block font-semibold text-tamarind">{ing.name}</span>
                        {showBeginnerGuide && ing.beginnerEstimate && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-cardamom/25 bg-cardamom-soft/75 px-2.5 py-0.5 text-[11px] font-semibold text-cardamom">
                            <Sparkles className="h-3 w-3" />
                            Beginner Guide: {ing.beginnerEstimate}
                          </span>
                        )}
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${
                          ing.isVague
                            ? 'border border-turmeric/50 bg-turmeric-soft italic text-terracotta-dark'
                            : 'border border-cardamom/30 bg-cardamom-soft text-cardamom'
                        }`}
                      >
                        {ing.spokenQuantity}
                      </span>
                    </motion.button>
                  ))}
                </div>
              </motion.section>

              {/* Preparation Steps */}
              <motion.section
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-[28px] border border-clay bg-[#FFFDF8] p-6 shadow-warm"
              >
                <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-cardamom">
                  Step-by-Step Method
                </span>
                <h2 className="mt-0.5 font-serif text-2xl font-bold text-tamarind">
                  Preparation Steps
                </h2>

                <ol className="mt-5 space-y-4">
                  {structured.steps.map((step) => (
                    <li
                      key={step.stepNumber}
                      className="flex gap-4 rounded-2xl border border-clay bg-parchment/45 p-4 transition hover:border-terracotta/40 sm:p-5"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-terracotta to-terracotta-dark font-serif text-sm font-bold text-white shadow-sm">
                        {step.stepNumber}
                      </span>

                      <div className="flex-1 space-y-2.5">
                        <p className="text-base leading-relaxed text-tamarind">
                          {step.instruction}
                        </p>

                        <div className="flex flex-wrap items-center gap-2">
                          {step.sensoryCues.map((cue, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center gap-1 rounded-full border border-cardamom/30 bg-cardamom-soft px-3 py-1 text-xs font-medium text-cardamom"
                            >
                              <Eye className="h-3 w-3" />
                              {cue}
                            </span>
                          ))}

                          {step.explicitTiming && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-clay bg-white px-3 py-1 text-xs font-medium text-tamarind-muted">
                              <Clock className="h-3 w-3 text-terracotta" />
                              {step.explicitTiming}
                            </span>
                          )}

                          {showBeginnerGuide && !step.explicitTiming && step.beginnerTimingHint && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-turmeric/40 bg-turmeric-soft/75 px-3 py-1 text-xs font-medium text-terracotta-dark">
                              <Sparkles className="h-3 w-3" />
                              Guide timing: {step.beginnerTimingHint}
                            </span>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              </motion.section>

              {/* Cooking Tips */}
              {structured.cookingTips && structured.cookingTips.length > 0 && (
                <section className="rounded-[28px] border border-clay bg-[#FFFDF8] p-6 shadow-warm">
                  <div className="flex items-center gap-2">
                    <Lightbulb className="h-5 w-5 text-turmeric" />
                    <h2 className="font-serif text-xl font-bold text-tamarind">
                      Cooking Tips &amp; Kitchen Wisdom
                    </h2>
                  </div>
                  <ul className="mt-4 space-y-2.5">
                    {structured.cookingTips.map((tip, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-3 rounded-2xl border border-clay/80 bg-parchment/60 p-3.5 text-sm text-tamarind"
                      >
                        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-turmeric" />
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Bilingual Glosses */}
              {bilingualList.length > 0 && (
                <section className="rounded-[28px] border border-clay bg-[#FFFDF8] p-6 shadow-warm">
                  <div className="flex items-center gap-2">
                    <Languages className="h-5 w-5 text-cardamom" />
                    <h2 className="font-serif text-xl font-bold text-tamarind">
                      Regional Expressions &amp; Translation
                    </h2>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {bilingualList.map((item, idx) => (
                      <div
                        key={idx}
                        className="rounded-2xl border border-clay bg-parchment/70 p-4"
                      >
                        <div className="text-xs font-bold uppercase tracking-wide text-cardamom">
                          {item.language || record.languageMode}
                        </div>
                        <div className="mt-1 font-serif text-base font-semibold text-tamarind">
                          {item.originalPhrase}
                        </div>
                        <div className="mt-1 text-sm text-tamarind-muted">
                          &rarr; {item.englishMeaning}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Cultural Expressions */}
              {structured.culturalExpressions.length > 0 && (
                <section className="rounded-[28px] border border-clay bg-[#FFFDF8] p-6 shadow-warm">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-5 w-5 text-turmeric" />
                    <h2 className="font-serif text-xl font-bold text-tamarind">
                      Traditional Expressions &amp; Sensory Idioms
                    </h2>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {structured.culturalExpressions.map((exp, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onMouseEnter={() => setActiveHighlight(exp.phrase)}
                        onMouseLeave={() => setActiveHighlight(null)}
                        onClick={() => {
                          setShowTranscript(true);
                          setActiveHighlight(exp.phrase);
                        }}
                        className="rounded-2xl border border-clay bg-parchment/70 p-4 text-left transition hover:border-turmeric"
                      >
                        <div className="font-serif text-base font-semibold italic text-terracotta-dark">
                          &ldquo;{exp.phrase}&rdquo;
                        </div>
                        <p className="mt-1 text-sm text-tamarind-muted">{exp.meaning}</p>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* Missing Information & Follow-up Clarification */}
              <ProvenancePanel
                recipe={structured}
                recipeId={record.recipeId}
                languageMode={record.languageMode}
                speakerName={record.speakerName}
                onClarificationMerged={loadRecipe}
              />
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

          {/* Original Transcript (Clearly Marked Demo) */}
          {record.rawTranscript && (
            <section className="rounded-[28px] border border-clay bg-[#FFFDF8] shadow-warm">
              <button
                type="button"
                onClick={() => setShowTranscript((prev) => !prev)}
                className="flex w-full items-center justify-between px-6 py-4 text-left"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-serif text-lg font-bold text-tamarind">
                      Original Transcript
                    </h2>
                    <span className="rounded-full border border-turmeric/50 bg-turmeric-soft px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-terracotta-dark">
                      {record.transcriptionNotice || 'Demo – Not Actually Transcribed'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-tamarind-muted">
                    Sample demonstration transcript · Ready for future Amazon Transcribe output
                    {activeHighlight ? ` · Highlighting "${activeHighlight}"` : ''}
                  </p>
                </div>
                {showTranscript ? (
                  <ChevronUp className="h-5 w-5 text-tamarind-muted" />
                ) : (
                  <ChevronDown className="h-5 w-5 text-tamarind-muted" />
                )}
              </button>

              {showTranscript && (
                <div className="border-t border-clay px-6 py-4">
                  <p className="whitespace-pre-wrap font-serif text-sm leading-relaxed text-tamarind">
                    {highlightTranscript(record.rawTranscript, activeHighlight)}
                  </p>
                </div>
              )}
            </section>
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
    </div>
  );
}
