import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Pause, Play, Volume2 } from 'lucide-react';

interface VoicePreservationPlayerProps {
  audioUrl: string | null | undefined;
  speakerName: string;
}

function fmt(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

const EQ_BARS = [0.45, 0.8, 0.6, 0.95, 0.55, 0.85, 0.5, 0.75, 0.9, 0.4, 0.7, 0.6];

export function VoicePreservationPlayer({
  audioUrl,
  speakerName,
}: VoicePreservationPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate, setRate] = useState<number>(1);
  const [audioError, setAudioError] = useState<string | null>(null);

  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setAudioError(null);
  }, [audioUrl]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      void el.play().catch(() => {
        setAudioError('Unable to play this audio stream in the browser.');
      });
      setPlaying(true);
    }
  };

  const cycleRate = () => {
    const rates = [0.8, 1, 1.25];
    const next = rates[(rates.indexOf(rate) + 1) % rates.length];
    setRate(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      className="no-print sticky bottom-4 z-30 rounded-2xl border border-parchment/15 bg-tamarind/95 px-4 py-3.5 text-parchment shadow-2xl backdrop-blur-xl sm:px-6"
    >
      {audioUrl ? (
        <>
          <audio
            ref={audioRef}
            src={audioUrl}
            onTimeUpdate={() => setCurrentTime(audioRef.current?.currentTime ?? 0)}
            onLoadedMetadata={() => setDuration(audioRef.current?.duration ?? 0)}
            onEnded={() => setPlaying(false)}
            onError={() => {
              setPlaying(false);
              setAudioError(
                'Presigned S3 audio stream failed or expired. Refresh the page to fetch a fresh 60-minute URL.'
              );
            }}
          />
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <motion.button
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.94 }}
              type="button"
              onClick={togglePlay}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-terracotta to-terracotta-dark text-white shadow-md shadow-terracotta/30"
              aria-label={playing ? 'Pause original voice' : 'Play original voice'}
            >
              {playing ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5" />}
            </motion.button>

            {/* Animated Equalizer Bars */}
            <div className="hidden h-7 items-end gap-0.5 sm:flex" aria-hidden="true">
              {EQ_BARS.map((heightFactor, idx) => (
                <motion.span
                  key={idx}
                  animate={
                    playing
                      ? {
                          scaleY: [0.3, heightFactor, 0.25, heightFactor * 0.85],
                        }
                      : { scaleY: 0.25 }
                  }
                  transition={
                    playing
                      ? {
                          repeat: Infinity,
                          duration: 0.65 + (idx % 4) * 0.14,
                          ease: 'easeInOut',
                        }
                      : { duration: 0.2 }
                  }
                  style={{ originY: 1 }}
                  className="h-6 w-1 rounded-full bg-turmeric"
                />
              ))}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between text-xs text-parchment/85">
                <span className="flex items-center gap-1.5 truncate font-semibold">
                  <Volume2 className="h-3.5 w-3.5 text-turmeric" />
                  Original S3 Voice: {speakerName}
                </span>
                <span className="font-mono tabular-nums">
                  {fmt(currentTime)} / {fmt(duration)}
                </span>
              </div>

              <div className="relative mt-2 h-2 w-full rounded-full bg-parchment/15">
                <div
                  className="pointer-events-none absolute left-0 top-0 h-full rounded-full bg-gradient-to-r from-terracotta to-turmeric"
                  style={{ width: `${progressPct}%` }}
                />
                <input
                  type="range"
                  min={0}
                  max={duration || 100}
                  value={currentTime}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (audioRef.current) audioRef.current.currentTime = val;
                    setCurrentTime(val);
                  }}
                  aria-label="Seek original voice recording"
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
              </div>

              {audioError && <p className="mt-1 text-xs text-turmeric">{audioError}</p>}
            </div>

            <button
              type="button"
              onClick={cycleRate}
              className="rounded-xl border border-parchment/25 bg-white/5 px-3 py-1.5 font-mono text-xs font-bold text-parchment transition hover:bg-white/15"
            >
              {rate}x
            </button>
          </div>
        </>
      ) : (
        <div className="flex items-center gap-2 text-xs sm:text-sm">
          <Volume2 className="h-4 w-4 text-turmeric" />
          <span>
            Original audio stream for <strong>{speakerName}</strong> is not available yet.
          </span>
        </div>
      )}
    </motion.div>
  );
}
