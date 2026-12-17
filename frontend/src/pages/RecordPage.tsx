import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { AlertCircle, ArrowRight, Globe2, Loader2, ShieldCheck, User } from 'lucide-react';
import { AudioRecorderWidget } from '../components/AudioRecorderWidget';
import { AudioDropzone } from '../components/AudioDropzone';
import {
  createUploadUrl,
  getActiveFamilyId,
  isApiConfigured,
  startProcessing,
  uploadAudioToS3,
} from '../api/client';
import type { LanguageMode } from '../types/recipe';

export function RecordPage() {
  const navigate = useNavigate();
  const apiReady = isApiConfigured();
  const familyId = getActiveFamilyId();

  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('audio/webm');

  const [speakerName, setSpeakerName] = useState<string>('Paati (Grandmother)');
  const [titleHint, setTitleHint] = useState<string>('');
  const [languageMode, setLanguageMode] = useState<LanguageMode>('en-IN');

  const [submitting, setSubmitting] = useState(false);
  const [uploadStage, setUploadStage] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!apiReady) {
      setError(
        'Cannot upload yet: VITE_API_BASE_URL is not configured in frontend/.env. Deploy infra/template.yaml first.'
      );
      return;
    }
    if (!audioBlob || !fileName) {
      setError('Please record a recipe or upload an audio file before continuing.');
      return;
    }
    if (!speakerName.trim()) {
      setError('Please enter who is sharing this recipe (e.g., Paati, Nani, Amma).');
      return;
    }

    try {
      setSubmitting(true);
      setUploadProgress(0);
      setUploadStage('Requesting secure S3 presigned upload URL...');

      const {
        recipeId,
        uploadUrl,
        contentType: signedContentType,
      } = await createUploadUrl({
        familyId,
        fileName,
        contentType: mimeType || 'audio/webm',
        fileSizeBytes: audioBlob.size,
        speakerName: speakerName.trim(),
        titleHint: titleHint.trim() || undefined,
        languageMode,
      });

      setUploadStage('Uploading voice recording directly to private Amazon S3...');
      await uploadAudioToS3(
        uploadUrl,
        audioBlob,
        signedContentType || mimeType || 'audio/webm',
        (pct) => setUploadProgress(pct)
      );

      setUploadStage('Starting Amazon Transcribe job...');
      await startProcessing(recipeId, familyId, languageMode);

      navigate(`/processing/${encodeURIComponent(recipeId)}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Something went wrong while uploading your audio.'
      );
      setSubmitting(false);
      setUploadStage(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-8 flex flex-wrap items-end justify-between gap-4"
      >
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-terracotta/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-terracotta">
            <ShieldCheck className="h-3.5 w-3.5" />
            Private S3 + Strands Anti-Hallucination Pipeline
          </span>
          <h1 className="mt-2 font-serif text-3xl font-bold text-tamarind sm:text-4xl">
            Capture a Family Recipe
          </h1>
          <p className="mt-1.5 text-sm text-tamarind-muted sm:text-base">
            Speak live into the audio mandala or drop an existing family recording.
          </p>
        </div>
      </motion.div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid gap-6 md:grid-cols-2">
          <AudioRecorderWidget
            disabled={submitting}
            onAudioCaptured={(blob, name, mime) => {
              setAudioBlob(blob);
              setFileName(name);
              setMimeType(mime);
              setError(null);
            }}
          />

          <AudioDropzone
            disabled={submitting}
            selectedFileName={fileName}
            onFileSelected={(file) => {
              setAudioBlob(file);
              setFileName(file.name);
              setMimeType(file.type || 'audio/mpeg');
              setError(null);
            }}
            onClearFile={() => {
              setAudioBlob(null);
              setFileName(null);
            }}
          />
        </div>

        {/* Context Form */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="rounded-3xl border border-clay/90 bg-white/90 p-6 shadow-warm backdrop-blur"
        >
          <h2 className="font-serif text-xl font-bold text-tamarind">
            Recipe Context &amp; Language
          </h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-tamarind-muted">
                <User className="h-3.5 w-3.5 text-terracotta" />
                Speaker Name *
              </label>
              <input
                type="text"
                required
                disabled={submitting}
                value={speakerName}
                onChange={(e) => setSpeakerName(e.target.value)}
                placeholder="e.g. Paati, Nani, Amma"
                className="w-full rounded-xl border border-clay bg-parchment/60 px-3.5 py-2.5 text-sm text-tamarind focus:border-terracotta focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-tamarind-muted">
                Dish Title (Optional)
              </label>
              <input
                type="text"
                disabled={submitting}
                value={titleHint}
                onChange={(e) => setTitleHint(e.target.value)}
                placeholder="Leave blank to infer from audio"
                className="w-full rounded-xl border border-clay bg-parchment/60 px-3.5 py-2.5 text-sm text-tamarind focus:border-terracotta focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-tamarind-muted">
                <Globe2 className="h-3.5 w-3.5 text-cardamom" />
                Speech Language
              </label>
              <select
                disabled={submitting}
                value={languageMode}
                onChange={(e) => setLanguageMode(e.target.value as LanguageMode)}
                className="w-full rounded-xl border border-clay bg-parchment/60 px-3.5 py-2.5 text-sm text-tamarind focus:border-terracotta focus:outline-none"
              >
                <option value="en-IN">Indian English (en-IN · Recommended)</option>
                <option value="ta-IN">Tamil (ta-IN · Dual Script)</option>
                <option value="hi-IN">Hindi (hi-IN · Dual Script)</option>
                <option value="auto">Auto Multi-Language (en-IN / ta-IN / hi-IN)</option>
              </select>
            </div>
          </div>
        </motion.div>

        {error && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-terracotta/40 bg-terracotta/10 p-4 text-sm text-terracotta-dark">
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
                transition={{ ease: 'easeOut', duration: 0.25 }}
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
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-terracotta to-terracotta-dark px-8 py-4 text-sm font-semibold text-white shadow-lg shadow-terracotta/25 transition disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Uploading &amp; Launching Pipeline...
              </>
            ) : (
              <>
                Preserve Voice &amp; Extract Recipe
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </motion.button>
        </div>
      </form>
    </div>
  );
}
