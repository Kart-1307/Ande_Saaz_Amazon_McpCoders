import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { listRecipes } from '../api/client';
import { useAuth } from '../auth';

export interface TourStep {
  id: string;
  title: string;
  description: string;
  route: string;
  selector: string;
  badge?: string;
}

interface WalkthroughContextValue {
  isOpen: boolean;
  offerVisible: boolean;
  stepIndex: number;
  steps: TourStep[];
  currentStep: TourStep;
  startTour: () => void;
  nextStep: () => void;
  prevStep: () => void;
  skipTour: () => void;
  dismissOffer: () => void;
  toggleBotPrompt: () => void;
}

const WalkthroughContext = createContext<WalkthroughContextValue | null>(null);

function storageKey(userId?: number): string {
  return `andaaz_se_tour_status_${userId ?? 'guest'}`;
}

export function WalkthroughProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [isOpen, setIsOpen] = useState(false);
  const [offerVisible, setOfferVisible] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [sampleRecipeId, setSampleRecipeId] = useState<string>('tour-preview');

  useEffect(() => {
    if (!user) return;
    // Check if user already has a saved recipe to showcase in Step 7
    listRecipes({ limit: 1 })
      .then((items) => {
        if (items.length > 0 && items[0].status === 'READY') {
          setSampleRecipeId(items[0].recipeId);
        } else {
          setSampleRecipeId('tour-preview');
        }
      })
      .catch(() => {
        setSampleRecipeId('tour-preview');
      });

    try {
      const saved = localStorage.getItem(storageKey(user.id));
      if (!saved) {
        const timer = window.setTimeout(() => {
          setOfferVisible(true);
        }, 900);
        return () => window.clearTimeout(timer);
      }
    } catch {
      // ignore storage errors
    }
  }, [user]);

  const steps: TourStep[] = useMemo(
    () => [
      {
        id: 'welcome',
        title: 'Welcome to Andaaz Se',
        badge: 'Kitchen Heritage',
        description:
          'Andaaz Se preserves your elders’ spoken family recipes—keeping their voice, sensory cues, and natural expressions like “konjam” and “oru kai alavu” untouched.',
        route: '/dashboard',
        selector: '[data-tour="dashboard-hero"]',
      },
      {
        id: 'dashboard',
        title: 'Your Kitchen Dashboard',
        badge: 'Overview',
        description:
          'Track total preserved recipes, qualitative expressions saved, recipe categories, and your latest kitchen activity at a glance.',
        route: '/dashboard',
        selector: '[data-tour="dashboard-stats"]',
      },
      {
        id: 'record',
        title: 'Record a Recipe',
        badge: 'Live Studio',
        description:
          'Tap the microphone to record live with a real-time waveform. You can pause, resume, preview playback, and save directly to private storage.',
        route: '/record',
        selector: '[data-tour="record-studio"]',
      },
      {
        id: 'upload',
        title: 'Upload Audio',
        badge: 'Voice Notes',
        description:
          'Already have a WhatsApp voice note or audio recording? Drag and drop it here to see format, size, duration, inline audio preview, and upload progress.',
        route: '/upload',
        selector: '[data-tour="upload-dropzone"]',
      },
      {
        id: 'processing',
        title: 'Recipe Processing (Demo)',
        badge: 'Simulated Stage',
        description:
          'Watch your audio move through 5 stages—from Audio Uploaded to Recipe Ready. Transcription and AI extraction currently run as clearly labelled Demo simulations.',
        route: '/processing/tour-preview',
        selector: '[data-tour="processing-pipeline"]',
      },
      {
        id: 'collection',
        title: 'My Recipe Collection',
        badge: 'Organize & Search',
        description:
          'Search by dish or elder, filter by category and language, sort by date, and quickly edit or delete any saved recipe.',
        route: '/library',
        selector: '[data-tour="collection-controls"]',
      },
      {
        id: 'details',
        title: 'Structured Recipe Details',
        badge: 'Heirloom View',
        description:
          'Review ingredients with verbatim vague measurements, step-by-step sensory cues, cooking tips, flagged missing info, and original audio playback.',
        route: `/recipes/${encodeURIComponent(sampleRecipeId)}`,
        selector: '[data-tour="recipe-ingredients"]',
      },
      {
        id: 'settings',
        title: 'Profile & Settings',
        badge: 'Account & Tour',
        description:
          'Edit your profile and family space name, inspect AWS vs. Demo status, restart this walkthrough anytime, or log out securely.',
        route: '/settings',
        selector: '[data-tour="settings-profile"]',
      },
    ],
    [sampleRecipeId]
  );

  const markStatus = useCallback(
    (status: 'completed' | 'skipped') => {
      if (!user) return;
      try {
        localStorage.setItem(storageKey(user.id), status);
      } catch {
        // ignore storage errors
      }
    },
    [user]
  );

  const goToStep = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(steps.length - 1, idx));
      const target = steps[clamped];
      setStepIndex(clamped);
      if (location.pathname !== target.route) {
        navigate(target.route);
      }
    },
    [steps, location.pathname, navigate]
  );

  const startTour = useCallback(() => {
    setOfferVisible(false);
    setIsOpen(true);
    goToStep(0);
  }, [goToStep]);

  const nextStep = useCallback(() => {
    if (stepIndex >= steps.length - 1) {
      markStatus('completed');
      setIsOpen(false);
      return;
    }
    goToStep(stepIndex + 1);
  }, [stepIndex, steps.length, markStatus, goToStep]);

  const prevStep = useCallback(() => {
    if (stepIndex <= 0) return;
    goToStep(stepIndex - 1);
  }, [stepIndex, goToStep]);

  const skipTour = useCallback(() => {
    markStatus('skipped');
    setOfferVisible(false);
    setIsOpen(false);
  }, [markStatus]);

  const dismissOffer = useCallback(() => {
    markStatus('skipped');
    setOfferVisible(false);
  }, [markStatus]);

  const toggleBotPrompt = useCallback(() => {
    if (isOpen) {
      setIsOpen(false);
      return;
    }
    setOfferVisible((prev) => !prev);
  }, [isOpen]);

  return (
    <WalkthroughContext.Provider
      value={{
        isOpen,
        offerVisible,
        stepIndex,
        steps,
        currentStep: steps[stepIndex],
        startTour,
        nextStep,
        prevStep,
        skipTour,
        dismissOffer,
        toggleBotPrompt,
      }}
    >
      {children}
    </WalkthroughContext.Provider>
  );
}

export function useWalkthrough() {
  const ctx = useContext(WalkthroughContext);
  if (!ctx) {
    throw new Error('useWalkthrough must be used inside WalkthroughProvider');
  }
  return ctx;
}
