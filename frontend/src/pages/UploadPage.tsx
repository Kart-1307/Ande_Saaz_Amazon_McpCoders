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
  Tag,
  UploadCloud,
  User,
} from 'lucide-react';
import { AmbientKitchenBackdrop } from '../components/MotionPrimitives';
import { AudioDropzone } from '../components/AudioDropzone';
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

export function UploadPage() {
  const navigate = useNavigate();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [speakerName, setSpeakerName] = useState<string>('Paati (Grandmother)');
  const [titleHint, setTitleHint] = useState<string>('');
  const [category, setCategory] = useState<RecipeCategory>('Other Family Classics');
  const [languageMode, setLanguageMode] = useState<LanguageMode>('en-IN');

  const [uploading, setUploading] = useState(false);
  const [uploadStage, setUploadStage] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!selectedFile) {
      setError('Please select an audio file to upload.');
      return;
    }
    if (!speakerName.trim()) {
      setError('Please enter who shared this recipe.');
      return;
    }

    const ext = selectedFile.name.split('.').pop()?.toLowerCase() || '';
    const extMimeMap: Record<string, string> = {
      mp3: 'audio/mpeg',
      wav: 'audio/wav',
      m4a: 'audio/mp4',
      mp4: 'audio/mp4',
      ogg: 'audio/ogg',
      flac: 'audio/flac',
      webm: 'audio/webm',
    };
    const mime =
      selectedFile.type && selectedFile.type.startsWith('audio/')
        ? selectedFile.type
        : extMimeMap[ext] || 'audio/mpeg';

    try {
      setUploading(true);
      setUploadProgress(0);
      setUploadStage('Creating private upload URL...');

      const { recipeId, uploadUrl, contentType } = await createUploadUrl({
        fileName: selectedFile.name,
        contentType: mime,
        fileSizeBytes: selectedFile.size,
        speakerName: speakerName.trim(),
        titleHint: titleHint.trim() || undefined,
        category,
        languageMode,
      });

      setUploadStage(`Uploading ${selectedFile.name} to private storage...`);
      await uploadAudioToS3(
        uploadUrl,
        selectedFile,
        contentType || mime,
        (pct) => setUploadProgress(pct)
      );

      setUploadStage('Starting recipe processing workflow...');
      await startProcessing(recipeId, languageMode);

      navigate(`/processing/${encodeURIComponent(recipeId)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
      setUploading(false);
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
          <span className="inline-flex items-center gap-1.5 rounded-full bg-cardamom-soft px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-cardamom">
            <UploadCloud className="h-3.5 w-3.5" />
            Audio Archive Upload
          </span>
          <h1 className="mt-2 font-serif text-3xl font-bold text-tamarind sm:text-4xl">
            Upload a Family Audio File
          </h1>
          <p className="mt-1 text-sm text-tamarind-muted">
            Import WhatsApp voice notes or saved recordings—preview audio, track progress, and preserve it safely.
          </p>
        </div>

        <Link
          to="/record"
          className="inline-flex items-center gap-2 rounded-full border border-clay bg-white px-4 py-2.5 text-xs font-bold text-tamarind transition hover:border-terracotta/40"
        >
          <Mic className="h-4 w-4 text-terracotta" />
          Record Live Instead
        </Link>
      </motion.div>

      <div className="mb-6 flex items-start gap-3 rounded-2xl border border-turmeric/40 bg-turmeric-soft/70 p-4 text-xs leading-relaxed text-tamarind">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-terracotta" />
        <div>
          <strong>Private AWS S3 Archival + Multilingual AI:</strong> Your uploaded audio is stored privately in Amazon S3, streamed via expiring signed URLs, and transcribed verbatim + structured directly from your audio file.
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div data-tour="upload-dropzone">
          <AudioDropzone
            disabled={uploading}
            selectedFile={selectedFile}
            onFileSelected={(file) => {
              setSelectedFile(file);
              setError(null);
            }}
            onClearFile={() => setSelectedFile(null)}
          />
        </div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="rounded-[28px] border border-clay bg-[#FFFDF8] p-6 shadow-warm"
        >
          <h2 className="font-serif text-xl font-bold text-tamarind">
            Recipe Details
          </h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-tamarind-muted">
                <User className="h-3.5 w-3.5 text-terracotta" />
                Original Speaker Name *
              </label>
              <input
                type="text"
                required
                disabled={uploading}
                value={speakerName}
                onChange={(e) => setSpeakerName(e.target.value)}
                placeholder="e.g. Nani, Paati, Amma"
                className="w-full rounded-2xl border border-clay bg-parchment/50 px-4 py-3 text-sm text-tamarind outline-none transition focus:border-terracotta focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-tamarind-muted">
                Dish Title (Optional)
              </label>
              <input
                type="text"
                disabled={uploading}
                value={titleHint}
                onChange={(e) => setTitleHint(e.target.value)}
                placeholder="e.g. Jeera Tadka Dal or Besan Ladoo"
                className="w-full rounded-2xl border border-clay bg-parchment/50 px-4 py-3 text-sm text-tamarind outline-none transition focus:border-terracotta focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-tamarind-muted">
                <Tag className="h-3.5 w-3.5 text-turmeric" />
                Category
              </label>
              <select
                disabled={uploading}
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
                disabled={uploading}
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

        {uploading && uploadStage && (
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
                className="h-full rounded-full bg-gradient-to-r from-cardamom to-turmeric"
              />
            </div>
          </motion.div>
        )}

        <div className="flex justify-end">
          <motion.button
            whileHover={{ scale: selectedFile && !uploading ? 1.02 : 1 }}
            whileTap={{ scale: selectedFile && !uploading ? 0.98 : 1 }}
            type="submit"
            disabled={uploading || !selectedFile}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-terracotta to-terracotta-dark px-8 py-4 text-sm font-bold text-white shadow-lg shadow-terracotta/25 transition disabled:cursor-not-allowed disabled:opacity-50"
          >
            {uploading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Uploading Audio...
              </>
            ) : (
              <>
                Upload Audio &amp; Continue
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </motion.button>
        </div>
      </form>
    </div>
  );
}
