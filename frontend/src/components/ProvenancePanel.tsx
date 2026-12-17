import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Check,
  Copy,
  Info,
  Loader2,
  MessageSquarePlus,
  Sparkles,
} from 'lucide-react';
import {
  createClarifyUploadUrl,
  startClarificationProcessing,
  uploadAudioToS3,
} from '../api/client';
import type { LanguageMode, StructuredRecipe } from '../types/recipe';
import { AudioRecorderWidget } from './AudioRecorderWidget';

interface ProvenancePanelProps {
  recipe: StructuredRecipe;
  recipeId: string;
  familyId: string;
  languageMode: LanguageMode;
  speakerName: string;
}

export function ProvenancePanel({
  recipe,
  recipeId,
  familyId,
  languageMode,
  speakerName,
}: ProvenancePanelProps) {
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);
  const [clarifyOpen, setClarifyOpen] = useState(false);
  const [clarifyBlob, setClarifyBlob] = useState<Blob | null>(null);
  const [clarifyName, setClarifyName] = useState<string>('clarification.webm');
  const [clarifyMime, setClarifyMime] = useState<string>('audio/webm');
  const [uploadingClarify, setUploadingClarify] = useState(false);
  const [clarifyError, setClarifyError] = useState<string | null>(null);

  const explicitIngCount = recipe.ingredients.filter((i) => i.provenance === 'explicit').length;
  const vagueIngCount = recipe.ingredients.filter((i) => i.isVague).length;
  const missingCount = recipe.missingInformation.length;
  const totalChecks = Math.max(1, explicitIngCount + recipe.steps.length + missingCount);
  const groundingPct = Math.round(
    ((explicitIngCount + recipe.steps.length) / totalChecks) * 100
  );

  // Radial gauge SVG constants
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (groundingPct / 100) * circumference;

  const copyChecklist = async () => {
    const checklist = [
      `Questions to Ask ${speakerName} (${recipe.dishName})`,
      ...recipe.missingInformation.map((item, idx) => `${idx + 1}. [ ] ${item}`),
    ].join('\n');

    try {
      await navigator.clipboard.writeText(checklist);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored if blocked
    }
  };

  const submitClarification = async () => {
    if (!clarifyBlob) return;
    setClarifyError(null);
    try {
      setUploadingClarify(true);
      const {
        clarificationId,
        uploadUrl,
        audioS3Key,
        contentType,
      } = await createClarifyUploadUrl(
        recipeId,
        familyId,
        clarifyName,
        clarifyMime,
        clarifyBlob.size
      );

      await uploadAudioToS3(uploadUrl, clarifyBlob, contentType || clarifyMime);
      await startClarificationProcessing(
        recipeId,
        familyId,
        clarificationId,
        audioS3Key,
        contentType || clarifyMime,
        languageMode
      );

      navigate(`/processing/${encodeURIComponent(recipeId)}`);
    } catch (err) {
      setClarifyError(
        err instanceof Error ? err.message : 'Unable to upload follow-up voice note.'
      );
      setUploadingClarify(false);
    }
  };

  return (
    <section className="space-y-5 rounded-3xl border border-clay bg-white/95 p-6 shadow-warm backdrop-blur">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-cardamom">
            Two-Pass Strands Audit
          </span>
          <h2 className="font-serif text-2xl font-bold text-tamarind">
            Honest AI Provenance &amp; Missing Details
          </h2>
        </div>

        {/* Epistemic Honesty Radial Gauge */}
        <div className="flex items-center gap-3 rounded-2xl border border-clay bg-parchment/70 px-4 py-2.5">
          <svg width="84" height="84" viewBox="0 0 84 84" className="-rotate-90">
            <circle
              cx="42"
              cy="42"
              r={radius}
              fill="transparent"
              stroke="#E6DAC8"
              strokeWidth="8"
            />
            <motion.circle
              cx="42"
              cy="42"
              r={radius}
              fill="transparent"
              stroke="#4E6E58"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circumference}
              initial={{ strokeDashoffset: circumference }}
              animate={{ strokeDashoffset: dashOffset }}
              transition={{ duration: 0.9, ease: 'easeOut' }}
            />
          </svg>
          <div>
            <div className="font-serif text-2xl font-bold text-tamarind">{groundingPct}%</div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-cardamom">
              Spoken Grounding
            </div>
            <div className="text-[11px] text-tamarind-muted">0 fabricated grams</div>
          </div>
        </div>
      </div>

      {/* Explicit vs AI-organized summary */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-cardamom/25 bg-cardamom-soft/60 p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-cardamom">
            <Info className="h-4 w-4" />
            Explicit Spoken Facts
          </div>
          <p className="mt-1 text-xs leading-relaxed text-tamarind-muted">
            {explicitIngCount} spoken ingredients ({vagueIngCount} qualitative / “andaaz” phrases preserved verbatim) and {recipe.steps.length} grounded steps.
          </p>
        </div>

        <div className="rounded-2xl border border-clay bg-parchment/70 p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-tamarind">
            <Sparkles className="h-4 w-4 text-terracotta" />
            AI-Organized Guidance
          </div>
          <ul className="mt-1.5 space-y-1 text-xs text-tamarind-muted">
            {recipe.aiOrganizedNotes.length > 0 ? (
              recipe.aiOrganizedNotes.map((note, idx) => <li key={idx}>• {note}</li>)
            ) : (
              <li>• Structured raw narration into sequential steps without adding measurements.</li>
            )}
          </ul>
        </div>
      </div>

      {/* Missing information & Follow-up Clarification Loop */}
      <div className="rounded-2xl border border-turmeric/50 bg-turmeric-soft/75 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-tamarind">
            <AlertTriangle className="h-4 w-4 text-terracotta" />
            Unstated Details (Not Guessed by AI)
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            {recipe.missingInformation.length > 0 && (
              <button
                type="button"
                onClick={copyChecklist}
                className="inline-flex items-center gap-1.5 rounded-full border border-clay bg-white px-3.5 py-1.5 text-xs font-semibold text-tamarind transition hover:bg-parchment-deep"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-cardamom" />
                    Copied Checklist
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Questions
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setClarifyOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full bg-terracotta px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-terracotta-dark"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              {clarifyOpen ? 'Close Voice Patch' : 'Record Follow-Up Clarification'}
            </button>
          </div>
        </div>

        {recipe.missingInformation.length > 0 ? (
          <ul className="mt-3 space-y-1.5 text-sm text-tamarind">
            {recipe.missingInformation.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-terracotta" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-xs text-tamarind-muted">
            All key quantities and steps were explicitly stated by {speakerName}.
          </p>
        )}

        <AnimatePresence>
          {clarifyOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="no-print mt-4 overflow-hidden border-t border-turmeric/40 pt-4"
            >
              <p className="mb-3 text-xs text-tamarind-muted">
                Ask {speakerName} about the missing details above and record a quick follow-up clip. Strands + Bedrock will transcribe and merge the answer directly into this recipe!
              </p>

              <AudioRecorderWidget
                disabled={uploadingClarify}
                onAudioCaptured={(blob, name, mime) => {
                  setClarifyBlob(blob);
                  setClarifyName(name);
                  setClarifyMime(mime);
                  setClarifyError(null);
                }}
              />

              {clarifyError && (
                <p className="mt-2 text-xs font-semibold text-terracotta-dark">{clarifyError}</p>
              )}

              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  disabled={!clarifyBlob || uploadingClarify}
                  onClick={submitClarification}
                  className="inline-flex items-center gap-2 rounded-full bg-tamarind px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-tamarind/90 disabled:opacity-45"
                >
                  {uploadingClarify ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Uploading Clarification to S3...
                    </>
                  ) : (
                    'Upload & Merge Into Recipe'
                  )}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
