import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  AudioWaveform,
  CheckCircle2,
  Cpu,
  Database,
  HardDrive,
  Info,
  Loader2,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { getRecipe } from '../api/client';
import { AmbientKitchenBackdrop } from '../components/MotionPrimitives';
import type { ProcessingStageItem, RecipeRecord } from '../types/recipe';

const DEFAULT_STAGES: ProcessingStageItem[] = [
  {
    key: 'AUDIO_UPLOADED',
    label: 'Audio uploaded',
    description: 'Original audio archived in private storage.',
    status: 'completed',
    executionMode: 'real',
    updatedAt: null,
  },
  {
    key: 'TRANSCRIPTION_PENDING',
    label: 'Transcription pending',
    description: 'Demo – Not Actually Transcribed (Amazon Transcribe adapter ready).',
    status: 'active',
    executionMode: 'simulated_demo',
    updatedAt: null,
  },
  {
    key: 'EXTRACTION_PENDING',
    label: 'Recipe extraction pending',
    description: 'Demo – Simulated AI extraction preserving vague measurements.',
    status: 'pending',
    executionMode: 'simulated_demo',
    updatedAt: null,
  },
  {
    key: 'VERIFICATION_PENDING',
    label: 'Recipe verification pending',
    description: 'Demo – Anti-hallucination check & missing-details audit.',
    status: 'pending',
    executionMode: 'simulated_demo',
    updatedAt: null,
  },
  {
    key: 'READY',
    label: 'Recipe ready',
    description: 'Persisted in database with original audio playback.',
    status: 'pending',
    executionMode: 'real',
    updatedAt: null,
  },
];

const STAGE_ICONS = {
  AUDIO_UPLOADED: HardDrive,
  TRANSCRIPTION_PENDING: AudioWaveform,
  EXTRACTION_PENDING: Cpu,
  VERIFICATION_PENDING: ShieldCheck,
  READY: Database,
};

const HERITAGE_TIPS = [
  'Phrases like “until the raw smell goes away” signal when volatile aromatics have cooked off—timing depends on your pan and flame.',
  'Andaaz Se preserves “konjam”, “oru kai alavu”, and “as needed” verbatim instead of inventing fake teaspoon numbers.',
  'Your original audio file is stored privately so future generations can always hear the speaker’s real voice.',
];

export function ProcessingPage() {
  const { recipeId } = useParams<{ recipeId: string }>();
  const navigate = useNavigate();

  const isTourPreview = recipeId === 'tour-preview';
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
    if (isTourPreview) {
      setRecord({
        recipeId: 'tour-preview',
        familyId: 'tour',
        status: 'EXTRACTION_PENDING',
        processingStages: DEFAULT_STAGES,
        title: "Paati's Brass Filter Coffee (Tour Preview)",
        speakerName: 'Paati (Grandmother)',
        category: 'Beverages & Filter Coffee',
        languageMode: 'ta-IN',
        audioS3Key: 'tour-preview',
        audioMimeType: 'audio/webm',
        isDemoTranscription: true,
        transcriptionNotice: 'Demo – Not Actually Transcribed',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      setPollError(null);
      return;
    }
    let active = true;

    const poll = async () => {
      try {
        const data = await getRecipe(recipeId);
        if (!active) return;
        setRecord(data);
        setPollError(null);
      } catch (err) {
        if (!active) return;
        setPollError(err instanceof Error ? err.message : 'Unable to fetch processing status.');
      }
    };

    void poll();
    const interval = window.setInterval(() => {
      void poll();
    }, 800);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [recipeId, isTourPreview]);

  const stages = record?.processingStages?.length ? record.processingStages : DEFAULT_STAGES;
  const completedCount = stages.filter((s) => s.status === 'completed').length;
  const progressPct = record?.status === 'READY' ? 100 : Math.round((completedCount / stages.length) * 100);

  if (record?.status === 'FAILED' || pollError) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-14">
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="rounded-[28px] border border-terracotta/40 bg-[#FFFDF8] p-8 text-center shadow-warm"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-terracotta/10 text-terracotta">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <h1 className="mt-4 font-serif text-2xl font-bold text-tamarind">
            Processing Interrupted
          </h1>
          <p className="mt-2 text-sm text-tamarind-muted">
            {record?.errorMessage || pollError || 'Unable to process this audio recording.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to="/record"
              className="inline-flex items-center gap-2 rounded-full bg-terracotta px-6 py-3 text-sm font-bold text-white hover:bg-terracotta-dark"
            >
              <RotateCcw className="h-4 w-4" />
              Record Again
            </Link>
            <Link
              to="/library"
              className="inline-flex items-center gap-2 rounded-full border border-clay bg-white px-5 py-3 text-sm font-bold text-tamarind hover:bg-parchment"
            >
              Back to Collection
            </Link>
          </div>
        </motion.div>
      </div>
    );
  }

  const isReady = record?.status === 'READY';
  const isLivePipeline = record ? record.isDemoTranscription === false : false;
  const noticeLower = (record?.transcriptionNotice || '').toLowerCase();
  const extractNoticeLower = (record?.extractionNotice || '').toLowerCase();
  const isHybridFast = Boolean(
    isLivePipeline && noticeLower.includes('gemini') && extractNoticeLower.includes('groq')
  );
  const isGeminiAi = Boolean(isLivePipeline && !isHybridFast && noticeLower.includes('gemini'));
  const isGroqAi = Boolean(
    isLivePipeline &&
      !isHybridFast &&
      (noticeLower.includes('groq') || noticeLower.includes('whisper'))
  );

  return (
    <div className="relative mx-auto max-w-5xl px-5 py-10 pb-24 lg:px-8">
      <AmbientKitchenBackdrop variant="studio" />
      <div
        data-tour="processing-pipeline"
        className="rounded-[32px] border border-clay bg-[#FFFDF8]/95 p-6 shadow-warm backdrop-blur sm:p-10"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-turmeric-soft px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-terracotta-dark">
              <Info className="h-3.5 w-3.5" />
              {isHybridFast
                ? 'Live Pipeline · Gemini Audio + Groq Fast + AWS S3'
                : isGroqAi
                ? 'Live Pipeline · Groq Whisper + Groq AI + AWS S3'
                : isGeminiAi
                ? 'Live Pipeline · AWS S3 + Gemini Audio AI + DynamoDB'
                : isLivePipeline
                ? 'Live AWS Pipeline · S3 + Transcribe + Bedrock + DynamoDB'
                : 'Simulated Demo Pipeline · Real Audio & DB Persistence'}
            </div>
            <h1 className="mt-3 font-serif text-3xl font-bold text-tamarind sm:text-4xl">
              {isReady
                ? `${record?.title || 'Family Recipe'} is Ready`
                : `Preparing ${record?.speakerName ? `${record.speakerName}’s` : 'your'} recipe...`}
            </h1>
            <p className="mt-1.5 text-sm text-tamarind-muted">
              {isHybridFast
                ? 'Audio is archived privately in Amazon S3, transcribed via Gemini Audio AI, structured with fast Groq LLM, and persisted in DynamoDB.'
                : isGroqAi
                ? 'Audio is archived privately in Amazon S3, transcribed verbatim via Groq Whisper, and structured with Groq AI.'
                : isGeminiAi
                ? 'Audio is archived privately in Amazon S3, transcribed & structured by Google Gemini, and persisted in DynamoDB.'
                : isLivePipeline
                ? 'Audio is archived in private Amazon S3, transcribed via Amazon Transcribe, and structured by Amazon Bedrock.'
                : 'Audio archival is live; speech-to-text and AI structuring run in clearly labelled Demo mode (no live AI call yet).'}
            </p>
          </div>

          <div className="rounded-2xl border border-clay bg-parchment px-4 py-2.5 text-right">
            <div className="text-[11px] font-bold uppercase tracking-wider text-tamarind-muted">
              Pipeline Progress
            </div>
            <div className="font-serif text-2xl font-bold text-terracotta">{progressPct}%</div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-6 h-2.5 w-full overflow-hidden rounded-full bg-parchment-deep">
          <motion.div
            animate={{ width: `${progressPct}%` }}
            transition={{ duration: 0.4, ease: 'easeOut' }}
            className="h-full rounded-full bg-gradient-to-r from-terracotta via-turmeric to-cardamom"
          />
        </div>

        {/* 5-Stage Pipeline Cards */}
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {stages.map((stage, idx) => {
            const Icon = STAGE_ICONS[stage.key] || HardDrive;
            const done = stage.status === 'completed';
            const active = stage.status === 'active';

            return (
              <motion.div
                key={stage.key}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.06 }}
                className={`relative flex flex-col justify-between rounded-2xl border p-4 transition-all ${done
                  ? 'border-cardamom/40 bg-cardamom-soft/65'
                  : active
                    ? 'border-terracotta bg-turmeric-soft/75 shadow-md shadow-terracotta/10'
                    : 'border-clay bg-parchment/45 opacity-70'
                  }`}
              >
                {active && (
                  <span className="absolute -right-1.5 -top-1.5 flex h-4 w-4">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-terracotta opacity-75" />
                    <span className="relative inline-flex h-4 w-4 rounded-full bg-terracotta" />
                  </span>
                )}

                <div>
                  <div className="flex items-center justify-between">
                    <span
                      className={`flex h-10 w-10 items-center justify-center rounded-xl ${done
                        ? 'bg-cardamom text-white'
                        : active
                          ? 'bg-terracotta text-white'
                          : 'border border-clay bg-white text-tamarind-muted'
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
                    <span className="font-mono text-[11px] font-bold text-tamarind-muted">
                      0{idx + 1}
                    </span>
                  </div>

                  <h2 className="mt-3 text-sm font-bold text-tamarind">{stage.label}</h2>
                  <p className="mt-1 text-xs leading-relaxed text-tamarind-muted">
                    {stage.description}
                  </p>
                </div>

                <div className="mt-3 border-t border-clay/60 pt-2">
                  <span
                    className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${stage.executionMode === 'real'
                      ? 'bg-cardamom/15 text-cardamom'
                      : 'bg-turmeric/25 text-terracotta-dark'
                      }`}
                  >
                    {stage.executionMode === 'real' ? 'Live Storage / DB' : 'Simulated Demo'}
                  </span>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Ready Action Banner */}
        <AnimatePresence>
          {isReady && recipeId && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-cardamom/35 bg-cardamom-soft p-5"
            >
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-cardamom">
                  Recipe Ready
                </p>
                <p className="mt-0.5 font-serif text-lg font-semibold text-tamarind">
                  {isLivePipeline
                    ? 'View your structured cookbook card, verbatim transcript, and original audio playback.'
                    : 'View your structured recipe, demo transcript, and original audio playback.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate(`/recipes/${encodeURIComponent(recipeId)}`)}
                className="inline-flex items-center gap-2 rounded-full bg-terracotta px-6 py-3 text-sm font-bold text-white shadow-md transition hover:bg-terracotta-dark"
              >
                Open Structured Recipe
                <ArrowRight className="h-4 w-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Heritage Note Carousel */}
        <div className="mt-8 overflow-hidden rounded-2xl border border-clay bg-parchment/75 p-5">
          <div className="text-xs font-bold uppercase tracking-wider text-terracotta-dark">
            Heritage Preservation Note
          </div>
          <div className="mt-1.5 min-h-[42px]">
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
