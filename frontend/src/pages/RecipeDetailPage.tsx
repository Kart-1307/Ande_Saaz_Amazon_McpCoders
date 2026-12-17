import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  Flame,
  Languages,
  Printer,
  Share2,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import { deleteRecipe, getActiveFamilyId, getRecipe } from '../api/client';
import { CookModeModal } from '../components/CookModeModal';
import { ProvenancePanel } from '../components/ProvenancePanel';
import { RecipeStatusBadge } from '../components/RecipeStatusBadge';
import { VoicePreservationPlayer } from '../components/VoicePreservationPlayer';
import type { RecipeRecord } from '../types/recipe';

function highlightTranscript(transcript: string, term: string | null) {
  if (!term || term.trim().length < 2) {
    return <span>“{transcript}”</span>;
  }
  const escaped = term.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = transcript.split(regex);
  return (
    <span>
      “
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
      ”
    </span>
  );
}

export function RecipeDetailPage() {
  const { recipeId } = useParams<{ recipeId: string }>();
  const navigate = useNavigate();
  const familyId = getActiveFamilyId();

  const [record, setRecord] = useState<RecipeRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showTranscript, setShowTranscript] = useState(true);
  const [activeHighlight, setActiveHighlight] = useState<string | null>(null);
  const [sharedCopied, setSharedCopied] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [cookModeOpen, setCookModeOpen] = useState(false);

  useEffect(() => {
    if (!recipeId) return;
    let active = true;
    setLoading(true);
    getRecipe(recipeId, familyId)
      .then((data) => {
        if (!active) return;
        setRecord(data);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load recipe.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [recipeId, familyId]);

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
    if (!recipeId || !window.confirm('Delete this recipe and its S3 audio permanently?')) {
      return;
    }
    try {
      setDeleting(true);
      await deleteRecipe(recipeId, familyId);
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
      <div className="mx-auto max-w-4xl px-4 py-14 text-center text-sm text-tamarind-muted">
        Loading preserved recipe from DynamoDB...
      </div>
    );
  }

  if (error || !record) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14 text-center">
        <p className="text-sm text-terracotta-dark">{error || 'Recipe not found.'}</p>
        <Link
          to="/library"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-terracotta hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Family Recipes
        </Link>
      </div>
    );
  }

  const dishTitle = record.title || structured?.dishName || 'Untitled Family Recipe';

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      {/* Top Action Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/library"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-tamarind-muted hover:text-terracotta"
        >
          <ArrowLeft className="h-4 w-4" />
          All Family Recipes
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {structured && structured.steps.length > 0 && (
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={() => setCookModeOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-terracotta to-terracotta-dark px-4 py-2 text-xs font-semibold text-white shadow-md shadow-terracotta/25"
            >
              <Flame className="h-3.5 w-3.5" />
              Enter Cook Mode
            </motion.button>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-full border border-clay bg-white px-3.5 py-2 text-xs font-semibold text-tamarind hover:bg-parchment-deep"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Heirloom Card
          </button>

          <button
            type="button"
            onClick={copyShareUrl}
            className="inline-flex items-center gap-1.5 rounded-full border border-clay bg-white px-3.5 py-2 text-xs font-semibold text-tamarind hover:bg-parchment-deep"
          >
            {sharedCopied ? (
              <>
                <Check className="h-3.5 w-3.5 text-cardamom" />
                Link Copied
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5" />
                Share Link
              </>
            )}
          </button>

          <button
            type="button"
            disabled={deleting}
            onClick={handleDelete}
            className="inline-flex items-center gap-1.5 rounded-full border border-terracotta/30 bg-white px-3.5 py-2 text-xs font-semibold text-terracotta hover:bg-terracotta/10 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {deleting ? 'Deleting...' : 'Delete'}
          </button>
        </div>
      </div>

      {/* Recipe Header */}
      <motion.header
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-3xl border border-clay bg-white/95 p-6 shadow-warm backdrop-blur sm:p-8"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <RecipeStatusBadge status={record.status} />
          <span className="inline-flex items-center gap-1 rounded-full bg-parchment-deep px-3 py-0.5 text-xs font-semibold text-tamarind">
            <User className="h-3 w-3 text-terracotta" />
            {record.speakerName}
          </span>
          <span className="rounded-full border border-clay px-2.5 py-0.5 text-xs font-medium text-tamarind-muted">
            {record.languageMode}
          </span>
        </div>

        <h1 className="mt-4 font-serif text-3xl font-bold text-tamarind sm:text-4xl">
          {dishTitle}
        </h1>

        {structured?.summary && (
          <p className="mt-2 text-base leading-relaxed text-tamarind-muted">
            {structured.summary}
          </p>
        )}

        <div className="hidden print-only mt-4 rounded-xl border border-clay p-3 text-xs text-tamarind-muted">
          Archived on Andaaz Se · Hear {record.speakerName}&apos;s original voice at:{' '}
          <span className="font-mono">{window.location.href}</span>
        </div>
      </motion.header>

      {structured ? (
        <>
          {/* Ingredients Card with Interactive Provenance Highlighting */}
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="rounded-3xl border border-clay bg-white/95 p-6 shadow-warm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-xl font-bold text-tamarind">
                Ingredients &amp; Andaaz Quantities
              </h2>
              <span className="no-print text-xs text-tamarind-muted">
                Hover or tap any pill to spotlight it in the transcript below
              </span>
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
                  className="flex items-center justify-between gap-3 rounded-2xl border border-clay bg-parchment/60 px-4 py-3 text-left transition hover:border-turmeric"
                >
                  <span className="font-semibold text-tamarind">{ing.name}</span>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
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

          {/* Step Timeline */}
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08 }}
            className="rounded-3xl border border-clay bg-white/95 p-6 shadow-warm"
          >
            <h2 className="font-serif text-xl font-bold text-tamarind">
              Step-by-Step Method
            </h2>

            <ol className="mt-5 space-y-4">
              {structured.steps.map((step) => (
                <li
                  key={step.stepNumber}
                  className="relative flex gap-4 rounded-2xl border border-clay bg-parchment/45 p-4 transition hover:border-terracotta/40 sm:p-5"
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
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </motion.section>

          {/* Dual-Script Regional Glosses (when ta-IN / hi-IN / auto produced bilingual pairs) */}
          {bilingualList.length > 0 && (
            <section className="rounded-3xl border border-clay bg-white/95 p-6 shadow-warm">
              <div className="flex items-center gap-2">
                <Languages className="h-5 w-5 text-cardamom" />
                <h2 className="font-serif text-xl font-bold text-tamarind">
                  Original Regional Script &amp; English Translation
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
                      → {item.englishMeaning}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Cultural Expressions Glossary */}
          {structured.culturalExpressions.length > 0 && (
            <section className="rounded-3xl border border-clay bg-white/95 p-6 shadow-warm">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-turmeric" />
                <h2 className="font-serif text-xl font-bold text-tamarind">
                  Cultural Expressions &amp; Sensory Idioms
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
                      “{exp.phrase}”
                    </div>
                    <p className="mt-1 text-sm text-tamarind-muted">{exp.meaning}</p>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Provenance, Honesty Gauge & Follow-Up Voice Clarification */}
          <ProvenancePanel
            recipe={structured}
            recipeId={record.recipeId}
            familyId={record.familyId}
            languageMode={record.languageMode}
            speakerName={record.speakerName}
          />
        </>
      ) : (
        <div className="rounded-2xl border border-clay bg-white p-6 text-sm text-tamarind-muted">
          This recipe is currently in status <strong>{record.status}</strong>.{' '}
          {record.status !== 'FAILED' && (
            <Link
              to={`/processing/${encodeURIComponent(record.recipeId)}`}
              className="font-semibold text-terracotta hover:underline"
            >
              View live processing telemetry →
            </Link>
          )}
        </div>
      )}

      {/* Interactive Spoken Transcript Accordion */}
      {record.rawTranscript && (
        <section className="rounded-3xl border border-clay bg-white/95 shadow-warm">
          <button
            type="button"
            onClick={() => setShowTranscript((prev) => !prev)}
            className="flex w-full items-center justify-between px-6 py-4 text-left"
          >
            <div>
              <h2 className="font-serif text-lg font-bold text-tamarind">
                Original Spoken Transcript
              </h2>
              <p className="text-xs text-tamarind-muted">
                Verbatim Amazon Transcribe output
                {activeHighlight ? ` · Highlighting “${activeHighlight}”` : ''}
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

      {/* Sticky Waveform Voice Preservation Player */}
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
