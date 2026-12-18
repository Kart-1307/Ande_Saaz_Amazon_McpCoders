import { useEffect, useLayoutEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChefHat,
  Sparkles,
  X,
} from 'lucide-react';
import { useWalkthrough } from './WalkthroughContext';

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function WalkthroughBot() {
  const prefersReduced = useReducedMotion();
  const {
    isOpen,
    offerVisible,
    stepIndex,
    steps,
    currentStep,
    startTour,
    nextStep,
    prevStep,
    skipTour,
    dismissOffer,
    toggleBotPrompt,
  } = useWalkthrough();

  const [rect, setRect] = useState<SpotlightRect | null>(null);
  const [viewport, setViewport] = useState({
    w: typeof window !== 'undefined' ? window.innerWidth : 1200,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  });

  // Measure highlighted element across route transitions, scrolling, and window resizing
  useLayoutEffect(() => {
    if (!isOpen) {
      setRect(null);
      return;
    }

    let cancelled = false;
    let attempts = 0;

    const measure = () => {
      if (cancelled) return;
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      const el = document.querySelector(currentStep.selector) as HTMLElement | null;
      if (!el) {
        if (attempts < 12) {
          attempts += 1;
          window.setTimeout(measure, 120);
        } else {
          setRect(null);
        }
        return;
      }

      el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });

      const updateBounds = () => {
        if (cancelled) return;
        const b = el.getBoundingClientRect();
        if (b.width === 0 && b.height === 0) return;
        const pad = 10;
        setRect({
          top: Math.max(8, b.top - pad),
          left: Math.max(8, b.left - pad),
          width: Math.min(window.innerWidth - 16, b.width + pad * 2),
          height: Math.min(window.innerHeight - 16, b.height + pad * 2),
        });
      };

      updateBounds();
      // Re-measure after smooth scroll and Framer Motion page transition settle
      window.setTimeout(updateBounds, 340);
    };

    const initialTimer = window.setTimeout(measure, 220);

    const onResizeOrScroll = () => {
      const el = document.querySelector(currentStep.selector) as HTMLElement | null;
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      if (!el) return;
      const b = el.getBoundingClientRect();
      const pad = 10;
      setRect({
        top: Math.max(8, b.top - pad),
        left: Math.max(8, b.left - pad),
        width: Math.min(window.innerWidth - 16, b.width + pad * 2),
        height: Math.min(window.innerHeight - 16, b.height + pad * 2),
      });
    };

    window.addEventListener('resize', onResizeOrScroll);
    window.addEventListener('scroll', onResizeOrScroll, true);

    return () => {
      cancelled = true;
      window.clearTimeout(initialTimer);
      window.removeEventListener('resize', onResizeOrScroll);
      window.removeEventListener('scroll', onResizeOrScroll, true);
    };
  }, [isOpen, currentStep.selector, currentStep.route]);

  // Allow Escape key to close the walkthrough cleanly
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') skipTour();
      if (e.key === 'ArrowRight') nextStep();
      if (e.key === 'ArrowLeft') prevStep();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, skipTour, nextStep, prevStep]);

  // Compute responsive tooltip position near highlighted element
  const cardWidth = Math.min(370, viewport.w - 24);
  const approxCardHeight = 250;
  let cardTop = Math.max(16, (viewport.h - approxCardHeight) / 2);
  let cardLeft = Math.max(12, (viewport.w - cardWidth) / 2);

  if (rect) {
    const spaceBelow = viewport.h - (rect.top + rect.height);
    const spaceAbove = rect.top;

    if (spaceBelow >= approxCardHeight + 20) {
      cardTop = rect.top + rect.height + 14;
    } else if (spaceAbove >= approxCardHeight + 20) {
      cardTop = rect.top - approxCardHeight - 14;
    } else {
      cardTop = Math.max(16, viewport.h - approxCardHeight - 20);
    }
    cardLeft = Math.min(
      Math.max(12, rect.left + rect.width / 2 - cardWidth / 2),
      viewport.w - cardWidth - 12
    );
  }

  const progressPct = ((stepIndex + 1) / steps.length) * 100;

  return (
    <>
      {/* Spotlight Walkthrough Overlay */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="no-print fixed inset-0 z-[70]"
            aria-modal="true"
            role="dialog"
            aria-label={`Walkthrough step ${stepIndex + 1} of ${steps.length}`}
          >
            {/* Dark dimmed SVG overlay with animated spotlight cutout */}
            <svg
              className="pointer-events-auto fixed inset-0 h-full w-full"
              onClick={skipTour}
            >
              <defs>
                <mask id="andaaz-tour-mask">
                  <rect width="100%" height="100%" fill="white" />
                  {rect && (
                    <motion.rect
                      animate={{
                        x: rect.left,
                        y: rect.top,
                        width: rect.width,
                        height: rect.height,
                      }}
                      transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                      rx="20"
                      fill="black"
                    />
                  )}
                </mask>
              </defs>
              <rect
                width="100%"
                height="100%"
                fill="rgba(45, 30, 23, 0.68)"
                mask="url(#andaaz-tour-mask)"
              />
            </svg>

            {/* Glowing spotlight border around highlighted element */}
            {rect && (
              <motion.div
                animate={{
                  top: rect.top,
                  left: rect.left,
                  width: rect.width,
                  height: rect.height,
                }}
                transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                className="pointer-events-none fixed rounded-[20px] border-2 border-turmeric shadow-[0_0_0_4px_rgba(217,155,38,0.28)]"
              />
            )}

            {/* Walkthrough Step Card */}
            <motion.div
              key={currentStep.id}
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{
                opacity: 1,
                y: 0,
                scale: 1,
                top: cardTop,
                left: cardLeft,
              }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 300, damping: 26 }}
              style={{ width: cardWidth }}
              onClick={(e) => e.stopPropagation()}
              className="fixed z-[75] overflow-hidden rounded-[26px] border border-clay bg-[#FFFDF8] p-5 shadow-[0_28px_70px_-18px_rgba(45,30,23,0.55)]"
            >
              {/* Animated Progress Bar */}
              <div className="mb-3.5 flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-parchment-deep">
                  <motion.div
                    animate={{ width: `${progressPct}%` }}
                    transition={{ type: 'spring', stiffness: 220, damping: 24 }}
                    className="h-full rounded-full bg-gradient-to-r from-terracotta via-turmeric to-cardamom"
                  />
                </div>
                <div className="flex items-center gap-1" aria-hidden="true">
                  {steps.map((s, idx) => (
                    <span
                      key={s.id}
                      className={`h-1.5 rounded-full transition-all duration-300 ${
                        idx === stepIndex
                          ? 'w-3.5 bg-terracotta'
                          : idx < stepIndex
                          ? 'w-1.5 bg-cardamom'
                          : 'w-1.5 bg-clay'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-terracotta to-terracotta-dark text-white shadow-sm">
                    <ChefHat className="h-4.5 w-4.5" />
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-terracotta">
                        Step {stepIndex + 1} of {steps.length}
                      </span>
                      {currentStep.badge && (
                        <span className="rounded-full bg-turmeric-soft px-2 py-0.5 text-[10px] font-bold text-terracotta-dark">
                          {currentStep.badge}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-0.5 font-serif text-lg font-bold text-tamarind">
                      {currentStep.title}
                    </h3>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={skipTour}
                  className="rounded-full p-1.5 text-tamarind-muted transition hover:bg-parchment hover:text-tamarind"
                  aria-label="Close walkthrough"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-tamarind-muted sm:text-[13px]">
                {currentStep.description}
              </p>

              <div className="mt-5 flex items-center justify-between gap-2 border-t border-clay pt-3.5">
                <button
                  type="button"
                  onClick={skipTour}
                  className="text-xs font-bold text-tamarind-muted transition hover:text-terracotta"
                >
                  Skip Tour
                </button>

                <div className="flex items-center gap-2">
                  {stepIndex > 0 && (
                    <motion.button
                      whileTap={{ scale: 0.95 }}
                      type="button"
                      onClick={prevStep}
                      className="inline-flex items-center gap-1 rounded-full border border-clay bg-white px-3.5 py-2 text-xs font-bold text-tamarind hover:bg-parchment"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Previous
                    </motion.button>
                  )}

                  <motion.button
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.96 }}
                    type="button"
                    onClick={nextStep}
                    className="inline-flex items-center gap-1.5 rounded-full bg-terracotta px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-terracotta-dark"
                  >
                    {stepIndex === steps.length - 1 ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Finish Tour
                      </>
                    ) : (
                      <>
                        Next
                        <ArrowRight className="h-3.5 w-3.5" />
                      </>
                    )}
                  </motion.button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Assistant / Walkthrough Bot (Internal App Only) */}
      <div className="no-print fixed bottom-20 right-4 z-50 flex flex-col items-end gap-3 md:bottom-6 md:right-6">
        <AnimatePresence>
          {offerVisible && !isOpen && (
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 320, damping: 24 }}
              className="w-72 rounded-[24px] border border-clay bg-[#FFFDF8] p-4 shadow-[0_20px_50px_-16px_rgba(45,30,23,0.42)]"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-turmeric-soft text-terracotta">
                    <Sparkles className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-xs font-bold text-tamarind">
                    Andaaz Se Kitchen Guide
                  </span>
                </div>
                <button
                  type="button"
                  onClick={dismissOffer}
                  className="rounded-full p-1 text-tamarind-muted hover:bg-parchment"
                  aria-label="Dismiss guide prompt"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-tamarind-muted">
                Take a quick 8-step guided tour to explore recording, audio upload, demo processing, and your recipe archive.
              </p>
              <div className="mt-3 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={dismissOffer}
                  className="rounded-full px-3 py-1.5 text-xs font-bold text-tamarind-muted hover:bg-parchment"
                >
                  Maybe later
                </button>
                <motion.button
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.96 }}
                  type="button"
                  onClick={startTour}
                  className="inline-flex items-center gap-1 rounded-full bg-terracotta px-4 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-terracotta-dark"
                >
                  Start Tour
                  <ArrowRight className="h-3 w-3" />
                </motion.button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Floating Bot Button */}
        <motion.button
          type="button"
          onClick={isOpen ? skipTour : offerVisible ? startTour : toggleBotPrompt}
          animate={
            prefersReduced
              ? undefined
              : {
                  y: [0, -5, 0],
                }
          }
          transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.94 }}
          aria-label="Open Andaaz Se interactive tour guide"
          className="group relative flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#FFFDF8] bg-gradient-to-br from-terracotta via-[#B84F2A] to-tamarind text-white shadow-[0_14px_34px_-10px_rgba(200,90,50,0.85)]"
        >
          {!prefersReduced && !isOpen && (
            <motion.span
              animate={{ scale: [1, 1.45], opacity: [0.45, 0] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: 'easeOut' }}
              className="pointer-events-none absolute inset-0 rounded-full bg-turmeric/40"
            />
          )}
          <ChefHat className="relative z-10 h-6 w-6 transition-transform duration-300 group-hover:rotate-6" />
          <span className="absolute -right-0.5 -top-0.5 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-turmeric text-[9px] font-bold text-tamarind shadow">
            <Sparkles className="h-2.5 w-2.5" />
          </span>
          <span className="pointer-events-none absolute right-16 whitespace-nowrap rounded-full border border-clay bg-[#FFFDF8] px-3 py-1 text-[11px] font-bold text-tamarind opacity-0 shadow-md transition-all duration-200 group-hover:opacity-100">
            Kitchen Guide
          </span>
        </motion.button>
      </div>
    </>
  );
}
