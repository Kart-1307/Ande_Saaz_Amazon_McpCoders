import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  Globe2,
  Info,
  Loader2,
  Mic,
  ShieldCheck,
  Tag,
  UploadCloud,
  User,
} from 'lucide-react';
import { AmbientKitchenBackdrop } from '../components/MotionPrimitives';
import { AudioRecorderWidget } from '../components/AudioRecorderWidget';
import {
  createUploadUrl,
  startProcessing,
  uploadAudioToS3,
} from '../api/client';
import {
  RECIPE_CATEGORIES,
  type LanguageMode,
  type RecipeCategory,
} from '../types/recipe';

export function RecordPage() {
  const navigate = useNavigate();

  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('audio/webm');

  const [speakerName, setSpeakerName] = useState<string>('Paati (Grandmother)');
  const [titleHint, setTitleHint] = useState<string>('');
  const [category, setCategory] = useState<RecipeCategory>('Other Family Classics');
  const [languageMode, setLanguageMode] = useState<LanguageMode>('en-IN');

  const [submitting, setSubmitting] = useState(false);
  const [uploadStage, setUploadStage] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!audioBlob || !fileName) {
      setError('Please record your recipe using the microphone before saving.');
      return;
    }
    if (!speakerName.trim()) {
      setError('Please enter the speaker’s name (e.g., Paati, Nani, Amma).');
      return;
    }

    try {
      setSubmitting(true);
      setUploadProgress(0);
      setUploadStage('Requesting secure pre-signed upload URL...');

      const { recipeId, uploadUrl, contentType } = await createUploadUrl({
        fileName,
        contentType: mimeType || 'audio/webm',
        fileSizeBytes: audioBlob.size,
        speakerName: speakerName.trim(),
        titleHint: titleHint.trim() || undefined,
        category,
        languageMode,
      });

      setUploadStage('Saving original voice recording to private audio storage...');
      await uploadAudioToS3(
        uploadUrl,
        audioBlob,
        contentType || mimeType || 'audio/webm',
        (pct) => setUploadProgress(pct)
      );

      setUploadStage('Initializing processing pipeline...');
      await startProcessing(recipeId, languageMode);

      navigate(`/processing/${encodeURIComponent(recipeId)}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Something went wrong while saving your recording.'
      );
      setSubmitting(false);
      setUploadStage(null);
    }
  };

  return (
    <div className="relative mx-auto max-w-4xl px-5 py-8 pb-24 lg:px-8">
      <AmbientKitchenBackdrop variant="studio" />
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-6 flex flex-wrap items-end justify-between gap-4"
      >
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-terracotta/10 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-terracotta">
            <Mic className="h-3.5 w-3.5" />
            Voice Capture Studio
          </span>
          <h1 className="mt-2 font-serif text-3xl font-bold text-tamarind sm:text-4xl">
            Record a Family Recipe
          </h1>
          <p className="mt-1 text-sm text-tamarind-muted">
            Capture an elder&apos;s story and exact spoken measurements—pause, resume, preview, and save.
          </p>
        </div>

        <Link
          to="/upload"
          className="inline-flex items-center gap-2 rounded-full border border-clay bg-white px-4 py-2.5 text-xs font-bold text-tamarind transition hover:border-terracotta/40"
        >
          <UploadCloud className="h-4 w-4 text-cardamom" />
          Have a file instead? Upload Audio
        </Link>
      </motion.div>

      <div className="mb-6 flex items-start gap-3 rounded-2xl border border-turmeric/40 bg-turmeric-soft/70 p-4 text-xs leading-relaxed text-tamarind">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-terracotta" />
        <div>
          <strong>Real Audio Storage + Simulated AI Demo:</strong> Your voice recording is genuinely saved in private storage and linked to your account. After saving, transcription &amp; recipe structuring run as a clearly labelled <strong>Demo simulation</strong> (Amazon Transcribe &amp; Bedrock integration pending).
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div data-tour="record-studio">
          <AudioRecorderWidget
            disabled={submitting}
            onAudioCaptured={(blob, name, mime) => {
              setAudioBlob(blob);
              setFileName(name);
              setMimeType(mime);
              setError(null);
            }}
          />
        </div>

        {/* Recipe Metadata Card */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="rounded-[28px] border border-clay bg-[#FFFDF8] p-6 shadow-warm"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif text-xl font-bold text-tamarind">
              Recipe Context &amp; Attribution
            </h2>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-cardamom">
              <ShieldCheck className="h-3.5 w-3.5" />
              Preserves vague phrasing verbatim
            </span>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-tamarind-muted">
                <User className="h-3.5 w-3.5 text-terracotta" />
                Original Speaker Name *
              </label>
              <input
                type="text"
                required
                disabled={submitting}
                value={speakerName}
                onChange={(e) => setSpeakerName(e.target.value)}
                placeholder="e.g. Paati, Nani, Amma"
                className="w-full rounded-2xl border border-clay bg-parchment/50 px-4 py-3 text-sm text-tamarind outline-none transition focus:border-terracotta focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-tamarind-muted">
                Recipe Title (Optional)
              </label>
              <input
                type="text"
                disabled={submitting}
                value={titleHint}
                onChange={(e) => setTitleHint(e.target.value)}
                placeholder="e.g. Paati's Filter Coffee or Carrot Halwa"
                className="w-full rounded-2xl border border-clay bg-parchment/50 px-4 py-3 text-sm text-tamarind outline-none transition focus:border-terracotta focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-tamarind-muted">
                <Tag className="h-3.5 w-3.5 text-turmeric" />
                Category
              </label>
              <select
                disabled={submitting}
                value={category}
                onChange={(e) => setCategory(e.target.value as RecipeCategory)}
                className="w-full rounded-2xl border border-clay bg-parchment/50 px-4 py-3 text-sm text-tamarind outline-none transition focus:border-terracotta focus:bg-white"
              >
                {RECIPE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-tamarind-muted">
                <Globe2 className="h-3.5 w-3.5 text-cardamom" />
                Spoken Language
              </label>
              <select
                disabled={submitting}
                value={languageMode}
                onChange={(e) => setLanguageMode(e.target.value as LanguageMode)}
                className="w-full rounded-2xl border border-clay bg-parchment/50 px-4 py-3 text-sm text-tamarind outline-none transition focus:border-terracotta focus:bg-white"
              >
                <option value="en-IN">Indian English (en-IN)</option>
                <option value="ta-IN">Tamil + English (ta-IN)</option>
                <option value="hi-IN">Hindi + English (hi-IN)</option>
                <option value="auto">Auto Multi-Language</option>
              </select>
            </div>
          </div>
        </motion.div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-terracotta/40 bg-terracotta/10 p-4 text-sm text-terracotta-dark"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {submitting && uploadStage && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="rounded-2xl border border-clay bg-white p-5 shadow-warm"
          >
            <div className="flex items-center justify-between text-sm font-semibold text-tamarind">
              <span className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-terracotta" />
                {uploadStage}
              </span>
              <span className="font-mono text-xs tabular-nums">{uploadProgress}%</span>
            </div>
            <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-parchment-deep">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${uploadProgress}%` }}
                className="h-full rounded-full bg-gradient-to-r from-terracotta to-turmeric"
              />
            </div>
          </motion.div>
        )}

        <div className="flex justify-end">
          <motion.button
            whileHover={{ scale: audioBlob && !submitting ? 1.02 : 1 }}
            whileTap={{ scale: audioBlob && !submitting ? 0.98 : 1 }}
            type="submit"
            disabled={submitting || !audioBlob}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-terracotta to-terracotta-dark px-8 py-4 text-sm font-bold text-white shadow-lg shadow-terracotta/25 transition disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Saving Recording...
              </>
            ) : (
              <>
                Save Recording &amp; Continue
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </motion.button>
        </div>
      </form>
    </div>
  );
}
