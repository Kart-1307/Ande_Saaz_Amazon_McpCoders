import type { LanguageMode, RecipeCategory } from '../../types/recipe.js';

export interface TranscriptionRequest {
  recipeId: string;
  audioS3Key: string;
  audioMimeType: string;
  languageMode: LanguageMode;
  titleHint?: string | null;
  category?: RecipeCategory;
  speakerName: string;
}

export interface TranscriptionResult {
  transcript: string;
  isDemo: boolean;
  notice: string;
  providerLabel: string;
  detectedLanguage: LanguageMode;
  sampleKey: string;
  transcriptS3Key?: string | null;
  transcribeJobName?: string;
}

/**
 * Modular transcription interface.
 * Swap SimulatedTranscriptionService for AwsTranscribeService (StartTranscriptionJobCommand)
 * without changing any frontend or pipeline contract.
 */
export interface ITranscriptionService {
  transcribe(request: TranscriptionRequest): Promise<TranscriptionResult>;
}

interface SampleTranscriptPreset {
  key: string;
  keywords: string[];
  category: RecipeCategory;
  languageMode: LanguageMode;
  transcript: string;
}

const SAMPLE_PRESETS: SampleTranscriptPreset[] = [
  {
    key: 'carrot_halwa',
    keywords: ['carrot', 'halwa', 'gajar'],
    category: 'Sweets & Halwa',
    languageMode: 'en-IN',
    transcript:
      'First add some ghee, then roast the cashews until they become golden. After that, add the grated carrots and saute for a few minutes until the raw smell goes away. Then pour milk and add a little salt to balance the sweetness.',
  },
  {
    key: 'filter_coffee',
    keywords: ['coffee', 'filter', 'kaapi', 'decoction'],
    category: 'Beverages & Filter Coffee',
    languageMode: 'ta-IN',
    transcript:
      'Put konjam coffee powder in the brass filter and press gently with the plunger. Pour boiling hot water on top and keep it closed until the thick decoction drips down. Mix that first decoction with frothy boiled milk and sugar as needed.',
  },
  {
    key: 'rasam_tamil_english',
    keywords: ['rasam', 'pepper', 'tamarind', 'garlic'],
    category: 'Curries & Gravies',
    languageMode: 'ta-IN',
    transcript:
      'Soak a small lemon sized ball of tamarind in warm water and squeeze out the juice. Add crushed garlic, black pepper, jeera, and a little turmeric with oru kai alavu of fresh curry leaves. Let it froth up nicely on the sides, do not let it boil over, and finish with mustard seeds spluttering in ghee.',
  },
  {
    key: 'jeera_tadka_dal',
    keywords: ['dal', 'tadka', 'jeera', 'toor', 'lentil'],
    category: 'Dal & Lentils',
    languageMode: 'hi-IN',
    transcript:
      'Wash the toor dal and boil with a pinch of turmeric and enough water until soft and mushy. In a small tadka pan heat some ghee, put jeera and let it crackle nicely, then add hing and dried red chillies and pour right over the hot dal.',
  },
  {
    key: 'besan_ladoo',
    keywords: ['ladoo', 'laddu', 'besan', 'sweet'],
    category: 'Sweets & Halwa',
    languageMode: 'hi-IN',
    transcript:
      'Slow roast the besan in some melted ghee until the raw smell goes and it turns aromatic and light golden. Take it off the stove, let it cool till warm to the touch, then mix in powdered sugar and a pinch of cardamom before shaping into round ladoos.',
  },
];

function selectPreset(request: TranscriptionRequest): SampleTranscriptPreset {
  const hint = (request.titleHint || '').toLowerCase();
  const byKeyword = SAMPLE_PRESETS.find((preset) =>
    preset.keywords.some((kw) => hint.includes(kw))
  );
  if (byKeyword) return byKeyword;

  const byCategory = SAMPLE_PRESETS.find((preset) => preset.category === request.category);
  if (byCategory) return byCategory;

  const byLang = SAMPLE_PRESETS.find((preset) => preset.languageMode === request.languageMode);
  if (byLang) return byLang;

  return SAMPLE_PRESETS[0];
}

/**
 * Simulated Transcription Service.
 * NEVER calls Amazon Transcribe; returns clearly labelled demo sample transcripts
 * so the full UI, S3 upload, and processing workflow can be evaluated safely.
 */
export class SimulatedTranscriptionService implements ITranscriptionService {
  async transcribe(request: TranscriptionRequest): Promise<TranscriptionResult> {
    const preset = selectPreset(request);
    return {
      transcript: preset.transcript,
      isDemo: true,
      notice: 'Demo – Not Actually Transcribed',
      providerLabel: 'Simulated Sample Transcript (Amazon Transcribe integration pending)',
      detectedLanguage: request.languageMode,
      sampleKey: preset.key,
    };
  }
}

/**
 * Future Amazon Transcribe integration point (not invoked in current stage).
 * Implement using @aws-sdk/client-transcribe StartTranscriptionJobCommand + EventBridge.
 */
export class AwsTranscribeServiceStub implements ITranscriptionService {
  async transcribe(_request: TranscriptionRequest): Promise<TranscriptionResult> {
    throw new Error(
      'Amazon Transcribe live integration is intentionally disabled in this stage. Use SimulatedTranscriptionService.'
    );
  }
}
