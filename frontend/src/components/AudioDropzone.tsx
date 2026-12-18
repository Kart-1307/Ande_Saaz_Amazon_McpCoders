import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  FileAudio,
  Pause,
  Play,
  UploadCloud,
  Volume2,
  X,
} from 'lucide-react';

const MAX_BYTES = 25 * 1024 * 1024;

interface AudioDropzoneProps {
  selectedFile: File | null;
  onFileSelected: (file: File, durationSec: number | null) => void;
  onClearFile: () => void;
  disabled?: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDuration(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec)) return 'Unknown length';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function AudioDropzone({
  selectedFile,
  onFileSelected,
  onClearFile,
  disabled,
}: AudioDropzoneProps) {
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [durationSec, setDurationSec] = useState<number | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setPlaying(false);
      setCurrentTime(0);
      setDurationSec(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [selectedFile]);

  const validateAndPick = async (file: File | undefined) => {
    setError(null);
    if (!file) return;

    const validExt = /\.(webm|mp4|m4a|mp3|wav|ogg|flac)$/i.test(file.name);
    if (!file.type.startsWith('audio/') && !validExt) {
      setError(
        'Unsupported format. Please select an audio file (.mp3, .wav, .m4a, .webm, .mp4, .ogg, or .flac).'
      );
      return;
    }
    if (file.size <= 0) {
      setError('This audio file appears to be empty (0 bytes).');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError(`File size (${formatBytes(file.size)}) exceeds the 25 MB maximum.`);
      return;
    }

    let decodedDuration: number | null = null;
    try {
      const ctx = new AudioContext();
      const buf = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(buf);
      decodedDuration = decoded.duration;
      await ctx.close();
    } catch {
      // Fallback to <audio> element metadata duration if WebAudio decode fails
    }

    setDurationSec(decodedDuration);
    onFileSelected(file, decodedDuration);
  };

  const togglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      void el.play().catch(() => {
        setError('Browser could not decode this audio format for inline preview.');
      });
      setPlaying(true);
    }
  };

  const formatLabel =
    selectedFile?.type ||
    (selectedFile?.name.split('.').pop()?.toUpperCase()
      ? `audio/${selectedFile.name.split('.').pop()?.toLowerCase()}`
      : 'audio');

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="flex flex-col justify-between rounded-[28px] border border-clay/90 bg-[#FFFDF8] p-6 shadow-warm"
    >
      <div>
        <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-cardamom">
          Private Audio Upload
        </span>
        <h2 className="mt-1 font-serif text-2xl font-semibold text-tamarind">
          Select or Drop Family Audio
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-tamarind-muted">
          Supports WhatsApp voice notes &amp; recordings (<code>.mp3</code>, <code>.wav</code>,{' '}
          <code>.m4a</code>, <code>.webm</code>, <code>.mp4</code>, <code>.ogg</code>) up to 25 MB.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-2xl border border-terracotta/30 bg-terracotta/10 p-3.5 text-xs font-medium text-terracotta-dark"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <motion.div
        animate={{
          scale: dragging ? 1.01 : 1,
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
        onClick={() => !disabled && !selectedFile && inputRef.current?.click()}
        className={`mt-5 flex min-h-[220px] flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition ${
          selectedFile ? 'cursor-default border-cardamom/40 bg-cardamom-soft/35' : 'cursor-pointer'
        } ${
          dragging
            ? 'bg-terracotta/10'
            : !selectedFile
            ? 'bg-gradient-to-b from-parchment/70 to-parchment-deep/35 hover:border-terracotta/60'
            : ''
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="audio/*,.m4a,.mp3,.wav,.webm,.mp4,.ogg,.flac"
          className="hidden"
          disabled={disabled}
          onChange={(e) => {
            void validateAndPick(e.target.files?.[0]);
            e.target.value = '';
          }}
        />

        {selectedFile ? (
          <div className="w-full space-y-4 text-left">
            <div className="flex items-start justify-between gap-3 rounded-2xl border border-cardamom/30 bg-white p-4 shadow-sm">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-cardamom-soft text-cardamom">
                  <FileAudio className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-tamarind">{selectedFile.name}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-tamarind-muted">
                    <span className="rounded-full bg-parchment px-2 py-0.5">{formatLabel}</span>
                    <span>{formatBytes(selectedFile.size)}</span>
                    <span>· {formatDuration(durationSec)}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={disabled}
                onClick={(e) => {
                  e.stopPropagation();
                  setError(null);
                  onClearFile();
                }}
                className="rounded-full p-1.5 text-tamarind-muted transition hover:bg-parchment hover:text-terracotta disabled:opacity-40"
                aria-label="Remove selected audio file"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {previewUrl && (
              <div className="rounded-2xl border border-clay bg-white p-3.5 shadow-sm">
                <audio
                  ref={audioRef}
                  src={previewUrl}
                  onLoadedMetadata={() => {
                    if (durationSec === null && audioRef.current?.duration) {
                      setDurationSec(audioRef.current.duration);
                    }
                  }}
                  onTimeUpdate={() => setCurrentTime(audioRef.current?.currentTime ?? 0)}
                  onEnded={() => setPlaying(false)}
                />
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={togglePlay}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-terracotta text-white shadow-sm transition hover:bg-terracotta-dark"
                    aria-label={playing ? 'Pause preview' : 'Play preview'}
                  >
                    {playing ? (
                      <Pause className="h-4 w-4" />
                    ) : (
                      <Play className="ml-0.5 h-4 w-4" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-tamarind-muted">
                      <span className="flex items-center gap-1.5 text-tamarind">
                        <Volume2 className="h-3.5 w-3.5 text-cardamom" />
                        Preview audio before uploading
                        {playing && (
                          <span className="ml-1 inline-flex h-3 items-end gap-0.5" aria-hidden="true">
                            {[0.5, 0.9, 0.65, 1, 0.55].map((f, i) => (
                              <motion.span
                                key={i}
                                animate={{ scaleY: [0.3, f, 0.35] }}
                                transition={{
                                  duration: 0.5 + i * 0.08,
                                  repeat: Infinity,
                                  ease: 'easeInOut',
                                }}
                                style={{ originY: 1 }}
                                className="h-3 w-0.5 rounded-full bg-terracotta"
                              />
                            ))}
                          </span>
                        )}
                      </span>
                      <span className="font-mono tabular-nums">
                        {formatDuration(currentTime)} / {formatDuration(durationSec)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={durationSec || 100}
                      step={0.1}
                      value={currentTime}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (audioRef.current) audioRef.current.currentTime = val;
                        setCurrentTime(val);
                      }}
                      className="mt-1.5 h-1.5 w-full cursor-pointer accent-terracotta"
                      aria-label="Seek preview audio"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-cardamom">
                <CheckCircle2 className="h-4 w-4" />
                Audio validated and ready for private upload
              </span>
              <button
                type="button"
                disabled={disabled}
                onClick={() => inputRef.current?.click()}
                className="font-bold text-terracotta hover:underline disabled:opacity-40"
              >
                Choose different file
              </button>
            </div>
          </div>
        ) : (
          <>
            <motion.div
              animate={{ y: dragging ? -6 : [0, -4, 0] }}
              transition={{ repeat: Infinity, duration: 2.6, ease: 'easeInOut' }}
              className="flex h-14 w-14 items-center justify-center rounded-2xl bg-terracotta/10 text-terracotta"
            >
              <UploadCloud className="h-7 w-7" />
            </motion.div>
            <p className="mt-4 text-sm font-bold text-tamarind">
              Drag &amp; drop an audio file here, or click to browse
            </p>
            <p className="mt-1 max-w-sm text-xs text-tamarind-muted">
              Files are uploaded directly via a private pre-signed URL — never exposed publicly.
            </p>
          </>
        )}
      </motion.div>
    </motion.div>
  );
}
