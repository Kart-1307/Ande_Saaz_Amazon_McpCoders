import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Clock,
  Globe2,
  Mic,
  Sparkles,
  UploadCloud,
  User,
  UtensilsCrossed,
} from 'lucide-react';
import { checkApiHealth, getDashboardSummary } from '../api/client';
import { useAuth } from '../auth';
import { DishCoverVisual, getCategoryMeta, getRecipeVisual } from '../components/CategoryVisual';
import {
  AmbientKitchenBackdrop,
  AnimatedCounter,
  SectionReveal,
  TiltCard,
} from '../components/MotionPrimitives';
import { RecipeStatusBadge } from '../components/RecipeStatusBadge';
import { DashboardSkeleton } from '../components/SkeletonCards';
import {
  RECIPE_CATEGORIES,
  type BackendHealthResponse,
  type DashboardSummaryResponse,
} from '../types/recipe';

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function DashboardPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<DashboardSummaryResponse | null>(null);
  const [health, setHealth] = useState<BackendHealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([getDashboardSummary(), checkApiHealth().catch(() => null)])
      .then(([dashData, healthData]) => {
        if (!active) return;
        setSummary(dashData);
        setHealth(healthData);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <DashboardSkeleton />;
  }

  const stats = summary?.stats ?? {
    totalRecipes: 0,
    readyRecipes: 0,
    totalVagueExpressions: 0,
    languagesPreserved: 0,
  };

  return (
    <div className="relative mx-auto max-w-[1240px] space-y-8 px-5 py-8 pb-24 lg:px-8">
      <AmbientKitchenBackdrop variant="warm" />

      {/* Editorial Welcome Hero */}
      <motion.section
        data-tour="dashboard-hero"
        initial={{ opacity: 0, y: 16, scale: 0.99 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="relative overflow-hidden rounded-[32px] border border-clay bg-[#FFFDF8]/95 p-7 shadow-warm backdrop-blur sm:p-9"
      >
        {/* Subtle drifting gradient accents inside hero */}
        <motion.div
          animate={{ x: [0, 20, 0], y: [0, -14, 0] }}
          transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-turmeric/20 blur-3xl"
        />
        <motion.div
          animate={{ x: [0, -18, 0], y: [0, 14, 0] }}
          transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute -bottom-24 right-28 h-64 w-64 rounded-full bg-terracotta/15 blur-3xl"
        />

        <div className="relative grid items-center gap-8 lg:grid-cols-[1.35fr_0.9fr]">
          <div>
            <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-clay bg-parchment px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-cardamom">
              <span className="h-2 w-2 animate-pulse rounded-full bg-cardamom" />
              {user?.familyName || 'Family Kitchen Vault'}
              {health && (
                <span className="text-tamarind-muted">
                  · {health.storageBackend === 'aws-s3' ? 'AWS S3 + DynamoDB' : 'Local Private Vault'}
                </span>
              )}
            </div>

            <h1 className="mt-4 font-serif text-3xl font-semibold tracking-[-0.03em] text-tamarind sm:text-5xl">
              Namaste, <em className="font-medium text-terracotta">{user?.name || 'Chef'}</em>.
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-7 text-tamarind-muted sm:text-[15px]">
              Keep your elders&apos; voices, sensory cues, and beloved <em>andaaz</em> expressions like{' '}
              <strong>&ldquo;konjam&rdquo;</strong> and <strong>&ldquo;oru kai alavu&rdquo;</strong> safe for future generations.
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <motion.div whileHover={{ y: -2, scale: 1.02 }} whileTap={{ scale: 0.97 }}>
                <Link
                  to="/record"
                  className="inline-flex items-center gap-2 rounded-full bg-terracotta px-6 py-3.5 text-sm font-bold text-white shadow-[0_14px_30px_-14px_rgba(200,90,50,0.85)] transition hover:bg-terracotta-dark"
                >
                  <Mic className="h-4 w-4" />
                  Record a Recipe
                </Link>
              </motion.div>
              <motion.div whileHover={{ y: -2, scale: 1.02 }} whileTap={{ scale: 0.97 }}>
                <Link
                  to="/upload"
                  className="inline-flex items-center gap-2 rounded-full border border-clay bg-white px-6 py-3.5 text-sm font-bold text-tamarind transition hover:border-terracotta/40 hover:bg-parchment"
                >
                  <UploadCloud className="h-4 w-4 text-cardamom" />
                  Upload Audio
                </Link>
              </motion.div>
            </div>
          </div>

          <div data-tour="dashboard-quick-actions" className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-1">
            <TiltCard tiltMax={5} liftY={-5} float floatDelay={0.1}>
              <Link
                to="/record"
                className="group flex items-center justify-between rounded-2xl border border-terracotta/25 bg-gradient-to-r from-terracotta to-terracotta-dark p-4 text-white shadow-lg shadow-terracotta/20"
              >
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-white/80">
                    Live Studio
                  </p>
                  <p className="mt-0.5 font-serif text-lg font-semibold">Capture Elder&apos;s Voice</p>
                </div>
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3">
                  <Mic className="h-5 w-5" />
                </span>
              </Link>
            </TiltCard>

            <TiltCard tiltMax={5} liftY={-5} float floatDelay={0.5}>
              <Link
                to="/upload"
                className="group flex items-center justify-between rounded-2xl border border-cardamom/30 bg-cardamom-soft p-4 text-tamarind shadow-sm transition hover:shadow-md"
              >
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-cardamom">
                    WhatsApp / Voice Note
                  </p>
                  <p className="mt-0.5 font-serif text-lg font-semibold">Upload Existing Audio</p>
                </div>
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-cardamom text-white transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3">
                  <UploadCloud className="h-5 w-5" />
                </span>
              </Link>
            </TiltCard>
          </div>
        </div>
      </motion.section>

      {error && (
        <div className="rounded-2xl border border-terracotta/30 bg-terracotta/10 p-4 text-sm text-terracotta-dark">
          {error}
        </div>
      )}

      {/* Animated Stats Cards with 3D Tilt & Count-up */}
      <section data-tour="dashboard-stats" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: 'Total Recipes Preserved',
            numericValue: stats.totalRecipes,
            sub: `${stats.readyRecipes} ready in collection`,
            icon: BookOpen,
            accent: 'bg-terracotta/10 text-terracotta',
          },
          {
            label: 'Andaaz Phrases Kept',
            numericValue: stats.totalVagueExpressions,
            sub: 'Untouched qualitative measures',
            icon: Sparkles,
            accent: 'bg-turmeric-soft text-terracotta-dark',
          },
          {
            label: 'Languages Archived',
            numericValue: stats.languagesPreserved,
            sub: 'English, Tamil, Hindi & Auto',
            icon: Globe2,
            accent: 'bg-cardamom-soft text-cardamom',
          },
          {
            label: 'Pipeline Mode',
            textValue:
              health?.aiMode === 'hybrid-fast'
                ? 'Hybrid Fast'
                : health?.aiMode === 'gemini'
                ? 'Gemini Live'
                : health?.aiMode === 'groq'
                ? 'Groq Live'
                : health?.aiMode === 'aws'
                ? 'AWS Live'
                : 'Demo',
            sub:
              health?.aiMode === 'hybrid-fast'
                ? 'Gemini Audio + Groq Fast + AWS'
                : health?.aiMode === 'gemini'
                ? 'Gemini multimodal + AWS'
                : health?.aiMode === 'groq'
                ? 'Groq Whisper + Fast AI'
                : health?.aiMode === 'aws'
                ? 'Transcribe + Bedrock + AWS'
                : 'Transcription & AI simulated',
            icon: Activity,
            accent: 'bg-parchment-deep text-tamarind',
          },
        ].map((card, idx) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={card.label}
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ delay: idx * 0.07, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            >
              <TiltCard
                tiltMax={6}
                liftY={-6}
                float
                floatDelay={idx * 0.45}
                className="h-full rounded-3xl border border-clay bg-[#FFFDF8]/95 p-5 shadow-warm transition-shadow hover:border-terracotta/40 hover:shadow-xl"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-tamarind-muted">
                    {card.label}
                  </span>
                  <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.accent}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 font-serif text-3xl font-bold text-tamarind">
                  {typeof card.numericValue === 'number' ? (
                    <AnimatedCounter value={card.numericValue} />
                  ) : (
                    card.textValue
                  )}
                </p>
                <p className="mt-1 text-xs text-tamarind-muted">{card.sub}</p>
              </TiltCard>
            </motion.div>
          );
        })}
      </section>

      {/* Categories & Recent Activity */}
      <SectionReveal className="grid gap-6 lg:grid-cols-[1.35fr_0.9fr]">
        <section className="rounded-[28px] border border-clay bg-[#FFFDF8]/95 p-6 shadow-warm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-terracotta">
                Explore by Tradition
              </p>
              <h2 className="mt-1 font-serif text-2xl font-semibold text-tamarind">
                Recipe Categories
              </h2>
            </div>
            <Link
              to="/library"
              className="inline-flex items-center gap-1 text-xs font-bold text-terracotta hover:underline"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {RECIPE_CATEGORIES.map((category, idx) => {
              const count = summary?.categoryCounts?.[category] ?? 0;
              const meta = getCategoryMeta(category);
              return (
                <motion.div
                  key={category}
                  initial={{ opacity: 0, y: 10 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ delay: idx * 0.03 }}
                  whileHover={{ y: -3, scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                >
                  <Link
                    to={`/library?category=${encodeURIComponent(category)}`}
                    className="group flex items-center justify-between rounded-2xl border border-clay/80 bg-parchment/60 p-3.5 transition hover:border-terracotta/50 hover:bg-white hover:shadow-md"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl border border-clay/70 bg-gradient-to-br ${meta.accent} text-terracotta transition-transform duration-300 group-hover:scale-105`}
                      >
                        <UtensilsCrossed className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-tamarind group-hover:text-terracotta">
                          {category}
                        </p>
                        <p className="text-xs text-tamarind-muted">
                          {count} {count === 1 ? 'recipe' : 'recipes'}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 text-tamarind-muted transition-transform group-hover:translate-x-1 group-hover:text-terracotta" />
                  </Link>
                </motion.div>
              );
            })}
          </div>
        </section>

        <section className="rounded-[28px] border border-clay bg-[#FFFDF8]/95 p-6 shadow-warm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-cardamom">
                Kitchen Timeline
              </p>
              <h2 className="mt-1 font-serif text-2xl font-semibold text-tamarind">
                Recent Activity
              </h2>
            </div>
            <Clock className="h-5 w-5 text-tamarind-muted" />
          </div>

          {!summary?.recentActivity?.length ? (
            <div className="mt-8 rounded-2xl border border-dashed border-clay bg-parchment/50 p-6 text-center">
              <UtensilsCrossed className="mx-auto h-7 w-7 text-terracotta/70" />
              <p className="mt-2 text-sm font-semibold text-tamarind">No activity yet</p>
              <p className="mt-1 text-xs text-tamarind-muted">
                Record or upload a family recipe to start your activity log.
              </p>
            </div>
          ) : (
            <ol className="mt-5 space-y-3">
              {summary.recentActivity.map((act, idx) => (
                <motion.li
                  key={act.activityId}
                  initial={{ opacity: 0, x: -10 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: idx * 0.04 }}
                  className="flex items-start gap-3 rounded-2xl border border-clay/70 bg-parchment/50 p-3.5 transition hover:bg-white"
                >
                  <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-terracotta" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-bold text-tamarind">{act.title}</p>
                      <span className="shrink-0 text-[11px] text-tamarind-muted">
                        {formatRelativeTime(act.createdAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-tamarind-muted">{act.detail}</p>
                  </div>
                </motion.li>
              ))}
            </ol>
          )}
        </section>
      </SectionReveal>

      {/* Recently Added Recipes */}
      <SectionReveal>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-terracotta">
              Fresh from the kitchen
            </p>
            <h2 className="mt-1 font-serif text-2xl font-semibold text-tamarind sm:text-3xl">
              Recently Added Recipes
            </h2>
          </div>
          <Link
            to="/library"
            className="inline-flex items-center gap-1.5 rounded-full border border-clay bg-white px-4 py-2 text-xs font-bold text-tamarind transition hover:border-terracotta/40"
          >
            Open Full Collection
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {!summary?.recentRecipes?.length ? (
          <div className="mt-5 rounded-[28px] border border-clay bg-[#FFFDF8] p-10 text-center shadow-warm">
            <BookOpen className="mx-auto h-10 w-10 text-terracotta/70" />
            <h3 className="mt-3 font-serif text-2xl font-semibold text-tamarind">
              Your family archive is waiting for its first recipe
            </h3>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-tamarind-muted">
              Record a 30-second recipe directly from your microphone or upload a family voice note to begin.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                to="/record"
                className="inline-flex items-center gap-2 rounded-full bg-terracotta px-6 py-3 text-sm font-bold text-white hover:bg-terracotta-dark"
              >
                <Mic className="h-4 w-4" />
                Record First Recipe
              </Link>
              <Link
                to="/upload"
                className="inline-flex items-center gap-2 rounded-full border border-clay bg-white px-6 py-3 text-sm font-bold text-tamarind hover:bg-parchment"
              >
                <UploadCloud className="h-4 w-4" />
                Upload Audio File
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {summary.recentRecipes.map((item, idx) => {
              const meta = getRecipeVisual(
                item.category,
                [item.title, item.dishName, item.summary].filter(Boolean).join(' '),
                undefined,
                item.imageUrl
              );
              const isProcessing =
                item.status !== 'READY' &&
                item.status !== 'FAILED' &&
                item.status !== 'AWAITING_UPLOAD';
              const target = isProcessing
                ? `/processing/${encodeURIComponent(item.recipeId)}`
                : `/recipes/${encodeURIComponent(item.recipeId)}`;

              return (
                <motion.div
                  key={item.recipeId}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ delay: idx * 0.06, duration: 0.35 }}
                >
                  <TiltCard
                    tiltMax={5}
                    liftY={-6}
                    float
                    floatDelay={idx * 0.35}
                    className="h-full overflow-hidden rounded-[26px] border border-clay bg-[#FFFDF8] shadow-warm transition-shadow hover:border-terracotta/50 hover:shadow-xl"
                  >
                    <Link to={target} className="group flex h-full flex-col">
                      <div className="relative h-40 overflow-hidden sm:h-44">
                        <DishCoverVisual
                          src={meta.image}
                          alt={item.title || item.category}
                          category={item.category}
                          accent={meta.accent}
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-tamarind/60 to-transparent" />
                        <div className="absolute bottom-2.5 left-3.5 right-3.5 flex items-center justify-between gap-2">
                          <span className="rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-bold text-tamarind shadow-sm">
                            {item.category}
                          </span>
                          <span className="rounded-full bg-tamarind/80 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                            {item.languageMode}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-1 flex-col justify-between p-5">
                        <div>
                          <RecipeStatusBadge status={item.status} />
                          <h3 className="mt-3 font-serif text-xl font-bold text-tamarind transition-colors group-hover:text-terracotta">
                            {item.title}
                          </h3>
                          <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-tamarind-muted">
                            <User className="h-3.5 w-3.5 text-terracotta" />
                            {item.speakerName}
                          </p>
                          {item.summary && (
                            <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-tamarind-muted">
                              {item.summary}
                            </p>
                          )}
                        </div>

                        <div className="mt-4 flex items-center justify-between border-t border-clay pt-3 text-xs font-bold text-terracotta">
                          <span>
                            {item.ingredientCount ?? 0} ingredients · {item.stepCount ?? 0} steps
                          </span>
                          <span className="inline-flex items-center gap-1 transition-transform group-hover:translate-x-1">
                            Open <ArrowRight className="h-3.5 w-3.5" />
                          </span>
                        </div>
                      </div>
                    </Link>
                  </TiltCard>
                </motion.div>
              );
            })}
          </div>
        )}
      </SectionReveal>
    </div>
  );
}
