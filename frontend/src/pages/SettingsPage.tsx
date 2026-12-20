import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  Cloud,
  Compass,
  Database,
  LogOut,
  Mail,
  Save,
  Server,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { checkApiHealth } from '../api/client';
import { useAuth } from '../auth';
import { AmbientKitchenBackdrop } from '../components/MotionPrimitives';
import { useWalkthrough } from '../components/WalkthroughContext';
import type { BackendHealthResponse } from '../types/recipe';

export function SettingsPage() {
  const { user, updateProfile, logout } = useAuth();
  const { startTour } = useWalkthrough();
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name || '');
  const [familyName, setFamilyName] = useState(user?.familyName || '');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [health, setHealth] = useState<BackendHealthResponse | null>(null);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setFamilyName(user.familyName || '');
    }
  }, [user]);

  useEffect(() => {
    checkApiHealth()
      .then((h) => setHealth(h))
      .catch(() => setHealth(null));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg('');
    setErrorMsg('');
    if (name.trim().length < 2) {
      setErrorMsg('Please enter at least 2 characters for your name.');
      return;
    }

    try {
      setSaving(true);
      await updateProfile(name.trim(), familyName.trim());
      setSavedMsg('Profile updated and saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="relative mx-auto max-w-4xl space-y-6 px-5 py-8 pb-24 lg:px-8">
      <AmbientKitchenBackdrop variant="warm" />
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        <span className="text-xs font-bold uppercase tracking-[0.18em] text-terracotta">
          Account &amp; Workspace
        </span>
        <h1 className="mt-1 font-serif text-3xl font-bold text-tamarind sm:text-4xl">
          Profile &amp; Settings
        </h1>
        <p className="mt-1 text-sm text-tamarind-muted">
          Manage your family archive profile and inspect connected AWS &amp; AI pipeline services.
        </p>
      </motion.div>

      <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        {/* Profile Edit Form */}
        <motion.form
          data-tour="settings-profile"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          onSubmit={handleSave}
          className="space-y-5 rounded-[28px] border border-clay bg-[#FFFDF8] p-6 shadow-warm sm:p-8"
        >
          <div className="flex items-center gap-4 border-b border-clay pb-5">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-cardamom to-[#395442] font-serif text-2xl font-bold text-white">
              {user?.name?.charAt(0).toUpperCase() || 'A'}
            </div>
            <div>
              <h2 className="font-serif text-xl font-bold text-tamarind">{user?.name}</h2>
              <p className="text-xs text-tamarind-muted">{user?.email}</p>
            </div>
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-tamarind-muted">
              <UserRound className="h-3.5 w-3.5 text-terracotta" />
              Full Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-2xl border border-clay bg-parchment/50 px-4 py-3 text-sm text-tamarind outline-none transition focus:border-terracotta focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-tamarind-muted">
              <Mail className="h-3.5 w-3.5 text-cardamom" />
              Email Address
            </label>
            <input
              type="email"
              disabled
              value={user?.email || ''}
              className="w-full cursor-not-allowed rounded-2xl border border-clay bg-parchment-deep/60 px-4 py-3 text-sm text-tamarind-muted"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-tamarind-muted">
              Family Space Name
            </label>
            <input
              type="text"
              value={familyName}
              onChange={(e) => setFamilyName(e.target.value)}
              placeholder="e.g. The Subramanian Family"
              className="w-full rounded-2xl border border-clay bg-parchment/50 px-4 py-3 text-sm text-tamarind outline-none transition focus:border-terracotta focus:bg-white"
            />
          </div>

          {errorMsg && (
            <p className="rounded-xl border border-terracotta/30 bg-terracotta/10 px-4 py-3 text-xs font-semibold text-terracotta-dark">
              {errorMsg}
            </p>
          )}
          {savedMsg && (
            <p className="flex items-center gap-2 rounded-xl border border-cardamom/30 bg-cardamom-soft px-4 py-3 text-xs font-semibold text-cardamom">
              <CheckCircle2 className="h-4 w-4" />
              {savedMsg}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-clay pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-2 rounded-full border border-terracotta/30 px-5 py-2.5 text-xs font-bold text-terracotta transition hover:bg-terracotta/10"
              >
                <LogOut className="h-4 w-4" />
                Log Out
              </button>
              <button
                type="button"
                onClick={startTour}
                className="inline-flex items-center gap-2 rounded-full border border-clay bg-white px-4 py-2.5 text-xs font-bold text-tamarind transition hover:border-turmeric hover:bg-turmeric-soft/50"
              >
                <Compass className="h-4 w-4 text-turmeric" />
                Take a Website Tour
              </button>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-full bg-terracotta px-6 py-2.5 text-xs font-bold text-white shadow-md transition hover:bg-terracotta-dark disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </motion.form>

        {/* AWS & Pipeline Status */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.06 }}
          className="space-y-4 rounded-[28px] border border-clay bg-[#FFFDF8] p-6 shadow-warm"
        >
          <div className="flex items-center gap-2">
            <Cloud className="h-5 w-5 text-terracotta" />
            <h2 className="font-serif text-xl font-bold text-tamarind">
              Architecture &amp; AWS Status
            </h2>
          </div>

          <div className="space-y-2.5 text-xs">
            {[
              {
                label: 'Authentication',
                status: 'SQLite + JWT Active',
                detail: 'Cognito not configured (local JWT active)',
                active: true,
                icon: ShieldCheck,
              },
              {
                label: 'Audio Storage',
                status: health?.awsConfigured.s3 ? 'Amazon S3 Connected' : 'Local Signed Vault',
                detail: health?.awsConfigured.s3
                  ? 'Private S3 presigned URLs'
                  : 'Set AWS_S3_BUCKET to enable live S3',
                active: Boolean(health?.awsConfigured.s3),
                icon: Server,
              },
              {
                label: 'Recipe Database',
                status: health?.awsConfigured.dynamodb
                  ? 'Amazon DynamoDB Connected'
                  : 'Local SQLite Active',
                detail: health?.awsConfigured.dynamodb
                  ? 'User-scoped DynamoDB items'
                  : 'Set AWS_DYNAMODB_TABLE to enable DynamoDB',
                active: Boolean(health?.awsConfigured.dynamodb),
                icon: Database,
              },
              {
                label: 'Speech-to-Text & AI',
                status:
                  health?.aiMode === 'hybrid-fast'
                    ? 'Hybrid Fast AI Active'
                    : health?.aiMode === 'gemini'
                    ? 'Google Gemini AI Active'
                    : health?.aiMode === 'groq'
                    ? 'Groq AI Active'
                    : health?.aiMode === 'aws'
                    ? 'Amazon Transcribe & Bedrock'
                    : 'Simulated Demo Mode',
                detail:
                  health?.aiMode === 'hybrid-fast'
                    ? 'Gemini Audio transcription + Groq fast extraction'
                    : health?.aiMode === 'gemini'
                    ? 'Gemini audio transcription & structured extraction'
                    : health?.aiMode === 'groq'
                    ? 'Groq Whisper transcription + fast LLM extraction'
                    : health?.aiMode === 'aws'
                    ? 'Amazon Transcribe + Amazon Bedrock + Strands'
                    : 'Demo – Not Actually Transcribed (Live AI pipelines ready)',
                active: Boolean(health?.aiMode && health.aiMode !== 'demo'),
                icon: Cloud,
              },
            ].map((row) => {
              const Icon = row.icon;
              return (
                <div
                  key={row.label}
                  className="rounded-2xl border border-clay/80 bg-parchment/60 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-bold text-tamarind">
                      <Icon className="h-3.5 w-3.5 text-terracotta" />
                      {row.label}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        row.active
                          ? 'bg-cardamom-soft text-cardamom'
                          : 'bg-turmeric-soft text-terracotta-dark'
                      }`}
                    >
                      {row.status}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-tamarind-muted">{row.detail}</p>
                </div>
              );
            })}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
