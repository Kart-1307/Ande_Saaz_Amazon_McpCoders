import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Flame,
  Pause,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
import type { RecipeStep } from '../types/recipe';

interface CookModeModalProps {
  open: boolean;
  onClose: () => void;
  dishName: string;
  speakerName: string;
  steps: RecipeStep[];
}

function playGentleChime() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.25);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
    window.setTimeout(() => void ctx.close(), 700);
  } catch {
    // AudioContext blocked or unsupported
  }
}

export function CookModeModal({
  open,
  onClose,
  dishName,
  speakerName,
  steps,
}: CookModeModalProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [timerSec, setTimerSec] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);

  // Screen Wake Lock so kitchen phones/tablets stay awake
  useEffect(() => {
    if (!open) return;
    let sentinel: { release: () => Promise<void> } | null = null;
    const navWithWake = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };

    navWithWake.wakeLock
      ?.request('screen')
      .then((s) => {
        sentinel = s;
        setWakeLockActive(true);
      })
      .catch(() => {
        setWakeLockActive(false);
      });

    return () => {
      setWakeLockActive(false);
      if (sentinel) void sentinel.release().catch(() => {});
    };
  }, [open]);

  // Keyboard navigation
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setStepIdx((i) => Math.min(steps.length - 1, i + 1));
      if (e.key === 'ArrowLeft') setStepIdx((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, steps.length, onClose]);

  // Countdown kitchen timer
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerSec((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          playGentleChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const currentStep = steps[stepIdx];

  const addMinutes = (mins: number) => {
    setTimerSec((prev) => prev + mins * 60);
  };

  const fmtTimer = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  return (
    <AnimatePresence>
      {open && currentStep && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex flex-col justify-between bg-tamarind p-4 text-parchment sm:p-8"
        >
          {/* Top Bar */}
          <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-turmeric">
                <Flame className="h-4 w-4" />
                Hands-Free Cook Mode · {speakerName}
                {wakeLockActive && (
                  <span className="rounded-full bg-cardamom/30 px-2 py-0.5 text-[10px] text-cardamom-soft">
                    Screen Awake
                  </span>
                )}
              </div>
              <h2 className="mt-1 font-serif text-xl font-bold text-white sm:text-2xl">
                {dishName}
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-parchment/25 bg-white/10 p-2.5 text-parchment transition hover:bg-white/20"
              aria-label="Exit Cook Mode"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Step Focus Card */}
          <div className="mx-auto my-auto w-full max-w-3xl">
            <div className="mb-4 flex items-center justify-between text-xs font-semibold text-parchment/70">
              <span>
                Step {currentStep.stepNumber} of {steps.length}
              </span>
              <div className="flex gap-1.5">
                {steps.map((s, idx) => (
                  <button
                    key={s.stepNumber}
                    type="button"
                    onClick={() => setStepIdx(idx)}
                    aria-label={`Jump to step ${idx + 1}`}
                    className={`h-2 rounded-full transition-all ${
                      idx === stepIdx ? 'w-8 bg-terracotta' : 'w-2 bg-parchment/30'
                    }`}
                  />
                ))}
              </div>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={currentStep.stepNumber}
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.22 }}
                className="rounded-3xl border border-parchment/15 bg-white/10 p-6 backdrop-blur-lg sm:p-10"
              >
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-terracotta font-serif text-xl font-bold text-white">
                  {currentStep.stepNumber}
                </span>

                <p className="mt-5 font-serif text-2xl font-medium leading-snug text-white sm:text-3xl">
                  {currentStep.instruction}
                </p>

                <div className="mt-6 flex flex-wrap gap-2.5">
                  {currentStep.sensoryCues.map((cue, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1.5 rounded-full border border-cardamom-soft/40 bg-cardamom/30 px-4 py-1.5 text-sm font-medium text-cardamom-soft"
                    >
                      <Eye className="h-4 w-4 text-turmeric" />
                      {cue}
                    </span>
                  ))}

                  {currentStep.explicitTiming && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-turmeric/40 bg-turmeric/20 px-4 py-1.5 text-sm font-medium text-turmeric">
                      <Clock className="h-4 w-4" />
                      Spoken timing: {currentStep.explicitTiming}
                    </span>
                  )}

                  {!currentStep.explicitTiming && currentStep.beginnerTimingHint && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-turmeric/40 bg-turmeric/15 px-4 py-1.5 text-sm font-medium text-turmeric">
                      <Clock className="h-4 w-4" />
                      Beginner guide timing: {currentStep.beginnerTimingHint}
                    </span>
                  )}
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Bottom Controls + Kitchen Timer */}
          <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-4 border-t border-parchment/15 pt-4">
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-parchment/20 bg-white/5 px-3.5 py-2">
              <Clock className="h-4 w-4 text-turmeric" />
              <span className="font-mono text-base font-bold tabular-nums text-white">
                {fmtTimer(timerSec)}
              </span>
              <button
                type="button"
                onClick={() => addMinutes(1)}
                className="rounded-lg bg-white/10 px-2 py-1 text-xs font-semibold hover:bg-white/20"
              >
                +1m
              </button>
              <button
                type="button"
                onClick={() => addMinutes(3)}
                className="rounded-lg bg-white/10 px-2 py-1 text-xs font-semibold hover:bg-white/20"
              >
                +3m
              </button>
              <button
                type="button"
                onClick={() => setTimerRunning((r) => (timerSec > 0 ? !r : false))}
                disabled={timerSec === 0}
                className="rounded-lg bg-terracotta px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-40"
              >
                {timerRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTimerRunning(false);
                  setTimerSec(0);
                }}
                className="rounded-lg p-1 text-parchment/70 hover:text-white"
                aria-label="Reset timer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={stepIdx === 0}
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1.5 rounded-full border border-parchment/25 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10 disabled:opacity-35"
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </button>

              <button
                type="button"
                disabled={stepIdx >= steps.length - 1}
                onClick={() => setStepIdx((i) => Math.min(steps.length - 1, i + 1))}
                className="inline-flex items-center gap-1.5 rounded-full bg-terracotta px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-terracotta-dark disabled:opacity-35"
              >
                Next Step
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
