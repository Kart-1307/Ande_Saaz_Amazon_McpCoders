import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { UploadCloud, FileAudio, AlertCircle, X, CheckCircle2 } from 'lucide-react';

const MAX_BYTES = 25 * 1024 * 1024;

interface AudioDropzoneProps {
  selectedFileName: string | null;
  onFileSelected: (file: File, durationSec: number | null) => void;
  onClearFile: () => void;
  disabled?: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AudioDropzone({
  selectedFileName,
  onFileSelected,
  onClearFile,
  disabled,
}: AudioDropzoneProps) {
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [metaText, setMetaText] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const validateAndPick = async (file: File | undefined) => {
    setError(null);
    setMetaText(null);
    if (!file) return;

    if (!file.type.startsWith('audio/') && !/\.(webm|mp4|m4a|mp3|wav|ogg|flac)$/i.test(file.name)) {
      setError('Please select an audio file (.webm, .mp4, .m4a, .mp3, .wav, .ogg).');
      return;
    }
    if (file.size <= 0 || file.size > MAX_BYTES) {
      setError('Audio file must be between 1 byte and 25 MB.');
      return;
    }

    let durationSec: number | null = null;
    try {
      const ctx = new AudioContext();
      const buf = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(buf);
      durationSec = decoded.duration;
      await ctx.close();
      setMetaText(`${formatBytes(file.size)} · ${Math.round(durationSec)}s decoded`);
    } catch {
      setMetaText(formatBytes(file.size));
    }

    onFileSelected(file, durationSec);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: 0.06 }}
      className="flex flex-col justify-between rounded-3xl border border-clay/90 bg-white/90 p-6 shadow-warm backdrop-blur"
    >
      <div>
        <span className="text-[11px] font-bold uppercase tracking-wider text-cardamom">
          Direct S3 Upload Portal
        </span>
        <h2 className="font-serif text-xl font-bold text-tamarind">
          Or Drop a Family Voice Note
        </h2>
        <p className="mt-1 text-xs text-tamarind-muted">
          Supports WhatsApp notes &amp; clips (<code>.webm</code>, <code>.mp4</code>, <code>.mp3</code>, <code>.wav</code>) up to 25 MB.
        </p>
      </div>

      {error && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-terracotta/30 bg-terracotta/10 p-3 text-xs text-terracotta-dark">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <motion.div
        animate={{
          scale: dragging ? 1.02 : 1,
          borderColor: dragging ? '#C85A32' : '#E6DAC8',
        }}
        transition={{ type: 'spring', stiffness: 300, damping: 24 }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!disabled) void validateAndPick(e.dataTransfer.files?.[0]);
        }}
        onClick={() => !disabled && inputRef.current?.click()}
        className={`mt-5 flex min-h-[195px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition ${
          dragging
            ? 'bg-terracotta/10'
            : 'bg-gradient-to-b from-parchment/60 to-parchment-deep/30 hover:border-terracotta/60'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="audio/*,.m4a,.mp3,.wav,.webm,.mp4,.ogg"
          className="hidden"
          disabled={disabled}
          onChange={(e) => void validateAndPick(e.target.files?.[0])}
        />

        {selectedFileName ? (
          <div className="w-full space-y-2">
            <div className="flex w-full items-center justify-between gap-3 rounded-xl border border-cardamom/30 bg-cardamom-soft px-4 py-3 text-left">
              <div className="flex items-center gap-2.5 overflow-hidden">
                <FileAudio className="h-5 w-5 shrink-0 text-cardamom" />
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-tamarind">
                    {selectedFileName}
                  </div>
                  {metaText && (
                    <div className="text-[11px] font-medium text-cardamom">{metaText}</div>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMetaText(null);
                  onClearFile();
                }}
                className="rounded-full p-1 text-tamarind-muted hover:bg-white hover:text-terracotta"
                aria-label="Remove selected file"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center justify-center gap-1.5 text-xs font-medium text-cardamom">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Ready for private S3 presigned upload
            </div>
          </div>
        ) : (
          <>
            <motion.div
              animate={{ y: dragging ? -6 : [0, -4, 0] }}
              transition={{ repeat: Infinity, duration: 2.6, ease: 'easeInOut' }}
              className="flex h-12 w-12 items-center justify-center rounded-2xl bg-terracotta/10 text-terracotta"
            >
              <UploadCloud className="h-6 w-6" />
            </motion.div>
            <p className="mt-3 text-sm font-semibold text-tamarind">
              Drag &amp; drop an audio file here, or click to browse
            </p>
            <p className="mt-1 text-xs text-tamarind-muted">
              Streamed straight to private S3—never buffered through API Gateway
            </p>
          </>
        )}
      </motion.div>
    </motion.div>
  );
}
