import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  AudioWaveform,
  CheckCircle2,
  Cpu,
  Database,
  HardDrive,
  Loader2,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { getActiveFamilyId, getRecipe } from '../api/client';
import type { RecipeRecord, RecipeStatus } from '../types/recipe';

const PIPELINE_NODES = [
  {
    key: 'S3',
    label: 'Amazon S3',
    sublabel: 'Private Audio Vault',
    description: 'Original voice recording archived with BlockPublicAccess ON.',
    icon: HardDrive,
  },
  {
    key: 'TRANSCRIBING',
    label: 'Amazon Transcribe',
    sublabel: 'Batch Speech-to-Text',
    description: 'Converting oral speech & cooking idioms to transcript JSON.',
    icon: AudioWaveform,
  },
  {
    key: 'EXTRACTING',
    label: 'EventBridge → Strands',
    sublabel: '2-Pass Bedrock Audit',
    description: 'Pass 1 extracts schema; Pass 2 audits quantities against transcript.',
    icon: Cpu,
  },
  {
    key: 'READY',
    label: 'Amazon DynamoDB',
    sublabel: 'Verified & Persisted',
    description: 'Recipe saved READY with preserved qualitative pills & audio link.',
    icon: Database,
  },
];

const HERITAGE_TIPS = [
  'Did you know? Phrases like “until the raw smell goes away” signal when volatile aromatics have cooked off—timing depends on your pan and flame.',
  'Andaaz Se never converts “konjam” or “a little” into fake teaspoons so you preserve your elder’s real intuition.',
  'Every generated recipe keeps a sticky waveform player linked directly to the original speaker’s voice in private S3.',
];

function statusToStepIndex(status: RecipeStatus): number {
  switch (status) {
    case 'AWAITING_UPLOAD':
      return 0;
    case 'TRANSCRIBING':
      return 1;
    case 'EXTRACTING':
      return 2;
    case 'READY':
      return 3;
    default:
      return 1;
  }
}

export function ProcessingPage() {
  const { recipeId } = useParams<{ recipeId: string }>();
  const navigate = useNavigate();
  const familyId = getActiveFamilyId();

  const [record, setRecord] = useState<RecipeRecord | null>(null);
  const [pollError, setPollError] = useState<string | null>(null);
  const [tipIndex, setTipIndex] = useState(0);

  useEffect(() => {
    const tipTimer = window.setInterval(() => {
      setTipIndex((i) => (i + 1) % HERITAGE_TIPS.length);
    }, 4500);
    return () => window.clearInterval(tipTimer);
  }, []);

  useEffect(() => {
    if (!recipeId) return;
    let active = true;

    const poll = async () => {
      try {
        const data = await getRecipe(recipeId, familyId);
        if (!active) return;
        setRecord(data);
        setPollError(null);

        if (data.status === 'READY') {
          window.setTimeout(() => {
            if (active) navigate(`/recipes/${encodeURIComponent(recipeId)}`, { replace: true });
          }, 800);
        }
      } catch (err) {
        if (!active) return;
        setPollError(err instanceof Error ? err.message : 'Unable to fetch status');
      }
    };

    void poll();
    const interval = window.setInterval(() => {
      void poll();
    }, 3000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [recipeId, familyId, navigate]);

  const currentIdx = record ? statusToStepIndex(record.status) : 1;

  if (record?.status === 'FAILED' || pollError) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="rounded-3xl border border-terracotta/40 bg-white p-8 text-center shadow-warm"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-terracotta/10 text-terracotta">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <h1 className="mt-4 font-serif text-2xl font-bold text-tamarind">
            We couldn&apos;t finish processing this clip
          </h1>
          <p className="mt-2 text-sm text-tamarind-muted">
            {record?.errorMessage || pollError || 'The audio may have been empty or unreadable.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to="/record"
              className="inline-flex items-center gap-2 rounded-full bg-terracotta px-6 py-3 text-sm font-semibold text-white hover:bg-terracotta-dark"
            >
              <RotateCcw className="h-4 w-4" />
              Try Another Recording
            </Link>
            <Link
              to="/library"
              className="inline-flex items-center gap-2 rounded-full border border-clay px-5 py-3 text-sm font-semibold text-tamarind hover:bg-parchment-deep"
            >
              Back to Library
            </Link>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <div className="rounded-3xl border border-clay bg-white/95 p-6 shadow-warm backdrop-blur sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-turmeric-soft px-3 py-1 text-xs font-bold uppercase tracking-wider text-terracotta-dark">
              <Sparkles className="h-3.5 w-3.5" />
              Live AWS Serverless Telemetry
            </div>
            <h1 className="mt-3 font-serif text-3xl font-bold text-tamarind">
              Structuring {record?.speakerName ? `${record.speakerName}’s` : 'your'} recipe...
            </h1>
          </div>

          <span className="rounded-full border border-clay bg-parchment px-3.5 py-1.5 font-mono text-xs text-tamarind-muted">
            Polling <code>GET /recipes/{recipeId?.slice(0, 10)}…</code>
          </span>
        </div>

        {/* Animated Node-Edge AWS Pipeline Topology */}
        <div className="relative mt-10">
          {/* Desktop Animated Connector SVG */}
          <svg
            aria-hidden="true"
            viewBox="0 0 900 24"
            className="pointer-events-none hidden w-full md:block"
            preserveAspectRatio="none"
          >
            <line
              x1="90"
              y1="12"
              x2="810"
              y2="12"
              stroke="#E6DAC8"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <line
              x1="90"
              y1="12"
              x2={90 + Math.min(3, currentIdx) * 240}
              y2="12"
              stroke="#4E6E58"
              strokeWidth="4"
              strokeLinecap="round"
            />
            {currentIdx < 3 && (
              <line
                x1={90 + currentIdx * 240}
                y1="12"
                x2={90 + (currentIdx + 1) * 240}
                y2="12"
                stroke="#C85A32"
                strokeWidth="4"
                strokeLinecap="round"
                className="animate-dash-flow"
              />
            )}
          </svg>

          <div className="mt-2 grid gap-4 md:grid-cols-4">
            {PIPELINE_NODES.map((node, idx) => {
              const Icon = node.icon;
              const done = idx < currentIdx || record?.status === 'READY';
              const active = idx === currentIdx && record?.status !== 'READY';

              return (
                <motion.div
                  key={node.key}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{
                    opacity: done || active ? 1 : 0.6,
                    y: 0,
                    scale: active ? 1.02 : 1,
                  }}
                  transition={{ duration: 0.35, delay: idx * 0.08 }}
                  className={`relative rounded-2xl border p-4 transition-colors ${
                    done
                      ? 'border-cardamom/40 bg-cardamom-soft/60'
                      : active
                      ? 'border-terracotta bg-turmeric-soft/70 shadow-md shadow-terracotta/15'
                      : 'border-clay bg-parchment/40'
                  }`}
                >
                  {active && (
                    <span className="absolute -right-1.5 -top-1.5 flex h-4 w-4">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-terracotta opacity-75" />
                      <span className="relative inline-flex h-4 w-4 rounded-full bg-terracotta" />
                    </span>
                  )}

                  <div className="flex items-center justify-between">
                    <span
                      className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                        done
                          ? 'bg-cardamom text-white'
                          : active
                          ? 'bg-terracotta text-white'
                          : 'bg-white text-tamarind-muted border border-clay'
                      }`}
                    >
                      {done ? (
                        <CheckCircle2 className="h-5 w-5" />
                      ) : active ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <Icon className="h-5 w-5" />
                      )}
                    </span>
                    <span className="font-mono text-[11px] font-bold uppercase text-tamarind-muted">
                      0{idx + 1}
                    </span>
                  </div>

                  <div className="mt-3 text-sm font-bold text-tamarind">{node.label}</div>
                  <div className="text-[11px] font-semibold text-terracotta-dark">
                    {node.sublabel}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-tamarind-muted">
                    {node.description}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Animated Heritage Tips Carousel */}
        <div className="mt-8 overflow-hidden rounded-2xl border border-clay bg-parchment/80 p-5">
          <div className="text-xs font-bold uppercase tracking-wider text-terracotta-dark">
            While You Wait · Heritage Note
          </div>
          <div className="mt-1.5 min-h-[44px]">
            <AnimatePresence mode="wait">
              <motion.p
                key={tipIndex}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.25 }}
                className="font-serif text-sm italic text-tamarind sm:text-base"
              >
                {HERITAGE_TIPS[tipIndex]}
              </motion.p>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}
