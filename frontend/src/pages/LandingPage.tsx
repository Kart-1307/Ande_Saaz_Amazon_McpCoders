import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  AudioWaveform,
  BookOpen,
  CheckCircle2,
  Cpu,
  Database,
  HardDrive,
  Mic,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { isApiConfigured } from '../api/client';

const AWS_STAGES = [
  {
    id: 's3',
    title: 'Amazon S3',
    role: 'Permanent Voice Vault',
    detail: 'Presigned PUT stores raw-audio/ privately with BlockPublicAccess ON.',
    icon: HardDrive,
  },
  {
    id: 'transcribe',
    title: 'Amazon Transcribe',
    role: 'Batch ASR Engine',
    detail: 'Handles en-IN, ta-IN, hi-IN, and browser webm/mp4 natively.',
    icon: AudioWaveform,
  },
  {
    id: 'strands',
    title: 'EventBridge → Strands',
    role: '2-Pass Bedrock Audit',
    detail: 'Extracts StructuredRecipe and strips any unstated numbers.',
    icon: Cpu,
  },
  {
    id: 'ddb',
    title: 'Amazon DynamoDB',
    role: 'Family Recipe Archive',
    detail: 'Single-table GSI1-ByCreatedAt with 60-min presigned audio playback.',
    icon: Database,
  },
];

export function LandingPage() {
  const apiReady = isApiConfigured();
  const [diffMode, setDiffMode] = useState<'honest' | 'naive'>('honest');
  const [activeStage, setActiveStage] = useState<string>('strands');

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-16">
      {!apiReady && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8 flex items-start gap-3 rounded-2xl border border-turmeric/50 bg-turmeric-soft px-5 py-4 text-sm text-tamarind"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-terracotta" />
          <div>
            <strong>Backend API URL not configured:</strong> Deploy{' '}
            <code className="rounded bg-white/80 px-1.5 py-0.5 text-xs">infra/template.yaml</code>{' '}
            and set{' '}
            <code className="rounded bg-white/80 px-1.5 py-0.5 text-xs">VITE_API_BASE_URL</code>{' '}
            in <code className="rounded bg-white/80 px-1.5 py-0.5 text-xs">frontend/.env</code> to enable live S3 uploads &amp; Bedrock extraction.
          </div>
        </motion.div>
      )}

      {/* Kinetic Split Hero */}
      <section className="relative grid items-center gap-12 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="inline-flex items-center gap-2 rounded-full border border-clay bg-white/90 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-terracotta shadow-sm"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Oral Culinary Heritage · AWS Serverless
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.06 }}
            className="mt-5 font-serif text-4xl font-bold leading-[1.08] tracking-tight text-tamarind sm:text-5xl lg:text-6xl"
          >
            Preserve recipes in their{' '}
            <span className="bg-gradient-to-r from-terracotta to-turmeric bg-clip-text text-transparent">
              exact voice &amp; andaaz
            </span>
            .
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.12 }}
            className="mt-5 text-base leading-relaxed text-tamarind-muted sm:text-lg"
          >
            Grandparents don&apos;t cook in grams—they cook with{' '}
            <em className="font-serif text-tamarind">“konjam ghee”</em> and{' '}
            <em className="font-serif text-tamarind">“until the raw smell goes away.”</em>{' '}
            Andaaz Se archives their voice permanently in Amazon S3 and uses two-pass{' '}
            <strong className="text-tamarind">AWS Strands Agents + Amazon Bedrock</strong>{' '}
            to structure recipes without inventing a single measurement.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.18 }}
            className="mt-8 flex flex-wrap items-center gap-3.5"
          >
            <Link
              to="/record"
              className="group inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-terracotta to-terracotta-dark px-7 py-4 text-sm font-semibold text-white shadow-lg shadow-terracotta/25 transition hover:-translate-y-0.5"
            >
              <Mic className="h-4 w-4" />
              Record a Family Recipe
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>

            <Link
              to="/library"
              className="inline-flex items-center gap-2 rounded-full border border-clay bg-white/90 px-6 py-4 text-sm font-semibold text-tamarind shadow-sm transition hover:bg-parchment-deep"
            >
              <BookOpen className="h-4 w-4 text-terracotta" />
              Open Family Vault
            </Link>
          </motion.div>
        </div>

        {/* Interactive X-Ray Diff Card */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="lg:col-span-6"
        >
          <div className="relative rounded-3xl border border-clay bg-white/95 p-6 shadow-2xl shadow-tamarind/10 backdrop-blur">
            {/* Mode Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-clay pb-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-terracotta">
                  Interactive AI X-Ray
                </span>
                <h2 className="font-serif text-xl font-bold text-tamarind">
                  Paati&apos;s Carrot Halwa
                </h2>
              </div>

              <div className="inline-flex rounded-full border border-clay bg-parchment p-1">
                {(['honest', 'naive'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setDiffMode(mode)}
                    className={`relative rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      diffMode === mode ? 'text-white' : 'text-tamarind-muted'
                    }`}
                  >
                    {diffMode === mode && (
                      <motion.span
                        layoutId="hero-diff-pill"
                        transition={{ type: 'spring', stiffness: 400, damping: 28 }}
                        className={`absolute inset-0 rounded-full ${
                          mode === 'honest' ? 'bg-cardamom' : 'bg-terracotta'
                        }`}
                      />
                    )}
                    <span className="relative z-10">
                      {mode === 'honest' ? 'Andaaz Se Honest' : 'Generic AI'}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <blockquote className="mt-4 rounded-2xl border-l-4 border-turmeric bg-parchment/90 p-3.5 font-serif text-sm italic text-tamarind">
              “First add <span className="rounded bg-turmeric/25 px-1 font-semibold not-italic">some ghee</span>, roast cashews until <span className="rounded bg-cardamom/20 px-1 font-semibold not-italic">golden</span>... saute until <span className="rounded bg-cardamom/20 px-1 font-semibold not-italic">raw smell goes away</span>, then add <span className="rounded bg-turmeric/25 px-1 font-semibold not-italic">a little salt</span> to balance the sweetness.”
            </blockquote>

            <AnimatePresence mode="wait">
              {diffMode === 'honest' ? (
                <motion.div
                  key="honest"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.22 }}
                  className="mt-4 space-y-3"
                >
                  <div className="flex flex-wrap gap-2">
                    {[
                      { name: 'Ghee', qty: 'some' },
                      { name: 'Cashews', qty: 'not specified' },
                      { name: 'Salt', qty: 'a little' },
                    ].map((ing) => (
                      <span
                        key={ing.name}
                        className="inline-flex items-center gap-1.5 rounded-full border border-turmeric/50 bg-turmeric-soft px-3 py-1 text-xs font-medium text-tamarind"
                      >
                        <strong>{ing.name}:</strong>
                        <span className="italic text-terracotta-dark">{ing.qty}</span>
                      </span>
                    ))}
                  </div>

                  <div className="rounded-xl border border-cardamom/30 bg-cardamom-soft/60 p-3 text-xs text-cardamom">
                    <div className="flex items-center gap-1.5 font-bold">
                      <ShieldCheck className="h-4 w-4" />
                      Flagged in Missing Info (Never Fabricated):
                    </div>
                    <p className="mt-1 text-tamarind-muted">
                      • Sugar/sweetener was implied (&apos;balance the sweetness&apos;) but omitted.
                      <br />• Stove flame level and exact quantities were not stated.
                    </p>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="naive"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.22 }}
                  className="mt-4 space-y-3"
                >
                  <div className="flex flex-wrap gap-2">
                    {[
                      { name: 'Ghee', qty: '2 tbsp (HALLUCINATED)' },
                      { name: 'Sugar', qty: '1/2 cup (INVENTED)' },
                      { name: 'Salt', qty: '1/4 tsp (GUESSED)' },
                    ].map((ing) => (
                      <span
                        key={ing.name}
                        className="inline-flex items-center gap-1.5 rounded-full border border-terracotta/40 bg-terracotta/10 px-3 py-1 text-xs font-semibold text-terracotta-dark line-through"
                      >
                        {ing.name}: {ing.qty}
                      </span>
                    ))}
                  </div>

                  <div className="rounded-xl border border-terracotta/30 bg-terracotta/10 p-3 text-xs text-terracotta-dark">
                    <div className="flex items-center gap-1.5 font-bold">
                      <ShieldAlert className="h-4 w-4" />
                      Why Generic LLMs Break Oral Heritage:
                    </div>
                    <p className="mt-1">
                      Unconstrained models silently invent fake tablespoons, fake sugar ratios, and fake timers—erasing the cook&apos;s real instinct.
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      </section>

      {/* Interactive AWS Serverless Architecture Explorer */}
      <section className="mt-20">
        <div className="text-center">
          <span className="text-xs font-bold uppercase tracking-wider text-terracotta">
            End-to-End Event-Driven AWS Stack
          </span>
          <h2 className="mt-1 font-serif text-3xl font-bold text-tamarind">
            How Voice Flows Through AWS
          </h2>
          <p className="mt-2 text-sm text-tamarind-muted">
            Click any AWS node below to inspect how voice stays durable and AI stays honest.
          </p>
        </div>

        <div className="mt-10 rounded-3xl border border-clay bg-white/90 p-6 shadow-warm backdrop-blur sm:p-8">
          <svg
            aria-hidden="true"
            viewBox="0 0 900 24"
            className="hidden w-full md:block"
            preserveAspectRatio="none"
          >
            <line
              x1="90"
              y1="12"
              x2="810"
              y2="12"
              stroke="#C85A32"
              strokeWidth="3"
              strokeLinecap="round"
              className="animate-dash-flow"
            />
          </svg>

          <div className="mt-2 grid gap-4 md:grid-cols-4">
            {AWS_STAGES.map((stage, idx) => {
              const Icon = stage.icon;
              const isSelected = activeStage === stage.id;
              return (
                <motion.button
                  key={stage.id}
                  type="button"
                  whileHover={{ y: -3 }}
                  onClick={() => setActiveStage(stage.id)}
                  className={`rounded-2xl border p-5 text-left transition ${
                    isSelected
                      ? 'border-terracotta bg-turmeric-soft/60 shadow-md'
                      : 'border-clay bg-parchment/50 hover:border-terracotta/50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                        isSelected ? 'bg-terracotta text-white' : 'bg-white text-terracotta border border-clay'
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="font-mono text-xs font-bold text-tamarind-muted">
                      0{idx + 1}
                    </span>
                  </div>
                  <div className="mt-3 font-serif text-lg font-bold text-tamarind">
                    {stage.title}
                  </div>
                  <div className="text-xs font-semibold text-cardamom">{stage.role}</div>
                  <p className="mt-2 text-xs leading-relaxed text-tamarind-muted">
                    {stage.detail}
                  </p>
                </motion.button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Honest AI Promise Banner */}
      <section className="mt-16 rounded-3xl border border-clay bg-tamarind p-7 text-parchment shadow-2xl sm:p-10">
        <div className="grid gap-8 md:grid-cols-2">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-turmeric">
              <ShieldAlert className="h-4 w-4" />
              What Naive Recipe AI Does Wrong
            </div>
            <p className="mt-3 text-sm leading-relaxed text-parchment/85">
              When an elder says <em>“some ghee, a little salt to balance the sweetness”</em>, generic LLMs silently hallucinate <strong>“2 tbsp ghee, 1/2 cup sugar, 1/4 tsp salt”</strong>—destroying authenticity and misleading beginners.
            </p>
          </div>

          <div>
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cardamom-soft">
              <ShieldCheck className="h-4 w-4 text-turmeric" />
              The Andaaz Se Honest AI Promise
            </div>
            <ul className="mt-3 space-y-2 text-sm text-parchment/90">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-turmeric" />
                <span>Preserves <em>“some”</em>, <em>“a little”</em>, and <em>“konjam”</em> verbatim.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-turmeric" />
                <span>Hands-Free Cook Mode with sensory cues &amp; kitchen wake lock.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-turmeric" />
                <span>Follow-up voice notes let families fill missing details interactively.</span>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
