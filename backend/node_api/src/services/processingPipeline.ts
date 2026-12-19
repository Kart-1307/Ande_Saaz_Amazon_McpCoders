import { env, isS3Configured, resolveAiMode } from '../config/env.js';
import type {
  ProcessingStageItem,
  RecipeRecord,
  RecipeStatus,
} from '../types/recipe.js';
import type { IRecipeExtractionService } from './ai/recipeExtractionInterface.js';
import type { ITranscriptionService } from './ai/transcriptionInterface.js';
import type { RecipeRepository } from './db/recipeRepoInterface.js';
import type { EventBridgeService } from './events/eventBridgeService.js';
import type { IRecipeImageService } from './images/recipeImageService.js';
import { logStructured } from './logger.js';

export function buildInitialStages(
  now: string | null = null,
  liveAi = resolveAiMode() === 'gemini' ||
    resolveAiMode() === 'groq' ||
    (resolveAiMode() === 'aws' && isS3Configured())
): ProcessingStageItem[] {
  const mode: 'real' | 'simulated_demo' = liveAi ? 'real' : 'simulated_demo';
  const aiMode = resolveAiMode();
  const isGemini = liveAi && aiMode === 'gemini';
  const isGroq = liveAi && aiMode === 'groq';
  return [
    {
      key: 'AUDIO_UPLOADED',
      label: 'Audio uploaded',
      description: 'Original audio archived in private storage.',
      status: now ? 'completed' : 'pending',
      executionMode: 'real',
      updatedAt: now,
    },
    {
      key: 'TRANSCRIPTION_PENDING',
      label: isGroq
        ? 'Groq Whisper Transcription'
        : isGemini
        ? 'Gemini Audio Transcription'
        : liveAi
        ? 'Amazon Transcribe'
        : 'Transcription pending',
      description: isGroq
        ? `Groq (${env.groqWhisperModel}) transcribing spoken audio verbatim.`
        : isGemini
        ? `Gemini (${env.geminiModel}) transcribing spoken audio verbatim.`
        : liveAi
        ? 'Amazon Transcribe Batch converting spoken audio to text.'
        : 'Demo – Not Actually Transcribed (Amazon Transcribe adapter ready).',
      status: 'pending',
      executionMode: mode,
      updatedAt: null,
    },
    {
      key: 'EXTRACTION_PENDING',
      label: isGroq
        ? 'Groq Recipe Extraction'
        : isGemini
        ? 'Gemini Recipe Extraction'
        : liveAi
        ? 'Amazon Bedrock Extraction'
        : 'Recipe extraction pending',
      description: isGroq
        ? `Groq (${env.groqModel}) structuring spoken ingredients & steps.`
        : isGemini
        ? `Gemini (${env.geminiModel}) structuring spoken ingredients & steps.`
        : liveAi
        ? `Amazon Bedrock (${env.bedrockModelId}) structuring ingredients & steps.`
        : 'Demo – Simulated AI extraction preserving vague measurements.',
      status: 'pending',
      executionMode: mode,
      updatedAt: null,
    },
    {
      key: 'VERIFICATION_PENDING',
      label: liveAi ? 'Anti-Hallucination Audit' : 'Recipe verification pending',
      description: isGroq
        ? 'Pass 2 Groq + deterministic audit verifying spoken quantities.'
        : isGemini
        ? 'Pass 2 Gemini + deterministic audit verifying spoken quantities.'
        : liveAi
        ? 'Pass 2 Bedrock + deterministic audit verifying spoken quantities.'
        : 'Demo – Anti-hallucination check & missing-details audit.',
      status: 'pending',
      executionMode: mode,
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
}

function updateStageList(
  stages: ProcessingStageItem[],
  activeKey: ProcessingStageItem['key'],
  now: string
): ProcessingStageItem[] {
  const order = [
    'AUDIO_UPLOADED',
    'TRANSCRIPTION_PENDING',
    'EXTRACTION_PENDING',
    'VERIFICATION_PENDING',
    'READY',
  ];
  const targetIdx = order.indexOf(activeKey);
  return stages.map((stage, idx) => {
    if (activeKey === 'READY') {
      return { ...stage, status: 'completed', updatedAt: stage.updatedAt || now };
    }
    if (idx < targetIdx) {
      return { ...stage, status: 'completed', updatedAt: stage.updatedAt || now };
    }
    if (idx === targetIdx) {
      return { ...stage, status: 'active', updatedAt: now };
    }
    return { ...stage, status: 'pending' };
  });
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class SimulatedProcessingPipeline {
  constructor(
    private readonly repo: RecipeRepository,
    private readonly transcription: ITranscriptionService,
    private readonly extraction: IRecipeExtractionService,
    private readonly eventBridge: EventBridgeService,
    private readonly imageService?: IRecipeImageService
  ) { }

  async run(
    userId: number,
    recipeId: string,
    stepDelayMs = env.simulateAiPipeline ? 950 : 0
  ): Promise<RecipeRecord | null> {
    const initial = await this.repo.getRecipe(userId, recipeId);
    if (!initial) return null;

    const advance = async (
      status: RecipeStatus,
      stageKey: ProcessingStageItem['key'],
      extra: Partial<RecipeRecord> = {}
    ) => {
      const current = await this.repo.getRecipe(userId, recipeId);
      if (!current) return null;
      const now = new Date().toISOString();
      const stages = updateStageList(
        current.processingStages?.length ? current.processingStages : buildInitialStages(now),
        stageKey,
        now
      );
      return this.repo.updateRecipe(userId, recipeId, {
        status,
        processingStages: stages,
        updatedAt: now,
        ...extra,
      });
    };

    try {
      await advance('AUDIO_UPLOADED', 'AUDIO_UPLOADED');
      await this.eventBridge.publish('RecipeAudioUploaded', {
        recipeId,
        userId,
        audioS3Key: initial.audioS3Key,
      });

      if (stepDelayMs > 0) await delay(stepDelayMs);
      await advance('TRANSCRIPTION_PENDING', 'TRANSCRIPTION_PENDING');

      const transcriptRes = await this.transcription.transcribe({
        recipeId,
        audioS3Key: initial.audioS3Key,
        audioMimeType: initial.audioMimeType,
        languageMode: initial.languageMode,
        titleHint: initial.title,
        category: initial.category,
        speakerName: initial.speakerName,
      });

      await this.eventBridge.publish(
        transcriptRes.isDemo ? 'RecipeDemoTranscriptionCompleted' : 'RecipeTranscriptionCompleted',
        {
          recipeId,
          userId,
          isDemo: transcriptRes.isDemo,
          transcribeJobName: transcriptRes.transcribeJobName,
        }
      );

      if (stepDelayMs > 0) await delay(stepDelayMs);
      await advance('EXTRACTION_PENDING', 'EXTRACTION_PENDING', {
        rawTranscript: transcriptRes.transcript,
        transcriptS3Key: transcriptRes.transcriptS3Key ?? null,
        transcribeJobName: transcriptRes.transcribeJobName,
        isDemoTranscription: transcriptRes.isDemo,
        transcriptionNotice: transcriptRes.notice,
      });

      const extracted = await this.extraction.extract({
        transcript: transcriptRes.transcript,
        titleHint: initial.title,
        speakerName: initial.speakerName,
        languageMode: initial.languageMode,
        category: initial.category,
        sampleKey: transcriptRes.sampleKey,
      });

      if (stepDelayMs > 0) await delay(stepDelayMs);
      await advance('VERIFICATION_PENDING', 'VERIFICATION_PENDING', {
        structuredRecipe: extracted.structuredRecipe,
        isDemoExtraction: extracted.isDemo,
        extractionNotice: extracted.notice,
      });

      if (stepDelayMs > 0) await delay(stepDelayMs);
      const finalTitle = initial.title || extracted.structuredRecipe.dishName;
      const refinedCategory =
        initial.category === 'Other Family Classics' &&
        extracted.structuredRecipe.suggestedCategory
          ? extracted.structuredRecipe.suggestedCategory
          : initial.category;

      let imageS3Key: string | null = initial.imageS3Key ?? null;
      if (!imageS3Key && !transcriptRes.isDemo && !extracted.isDemo && this.imageService) {
        try {
          const generatedImage = await this.imageService.generateAndStoreRecipeImage({
            userId,
            recipeId,
            dishName: finalTitle,
            category: refinedCategory,
            ingredients: extracted.structuredRecipe.ingredients.map((i) => i.name),
            imagePrompt: extracted.structuredRecipe.imagePrompt,
          });
          if (generatedImage) {
            imageS3Key = generatedImage.imageS3Key;
          }
        } catch (imgErr) {
          logStructured('WARN', 'Recipe image generation skipped cleanly', {
            recipeId,
            userId,
            error: imgErr instanceof Error ? imgErr.message : 'Image generation failed',
          });
        }
      }

      const readyRecord = await advance('READY', 'READY', {
        title: finalTitle,
        category: refinedCategory,
        imageS3Key,
        rawTranscript: transcriptRes.transcript,
        transcriptS3Key: transcriptRes.transcriptS3Key ?? null,
        transcribeJobName: transcriptRes.transcribeJobName,
        structuredRecipe: extracted.structuredRecipe,
        isDemoTranscription: transcriptRes.isDemo,
        transcriptionNotice: transcriptRes.notice,
        isDemoExtraction: extracted.isDemo,
        extractionNotice: extracted.notice,
        errorMessage: null,
      });

      await this.eventBridge.publish('RecipeReady', {
        recipeId,
        userId,
        isDemo: transcriptRes.isDemo || extracted.isDemo,
      });

      await this.repo.logActivity({
        activityId: `act_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        userId,
        recipeId,
        action: transcriptRes.isDemo ? 'DEMO_PROCESSED' : 'RECIPE_UPDATED',
        title: finalTitle,
        detail: transcriptRes.isDemo
          ? `Audio archived (${initial.storageBackend}) & demo transcript/recipe prepared.`
          : resolveAiMode() === 'groq'
          ? `Transcribed via Groq (${env.groqWhisperModel}) & structured with Groq (${env.groqModel}).`
          : resolveAiMode() === 'gemini'
          ? `Transcribed & structured with Gemini (${env.geminiModel}) from ${initial.storageBackend}.`
          : `Transcribed via Amazon Transcribe & structured with Amazon Bedrock (${env.bedrockModelId}).`,
        createdAt: new Date().toISOString(),
      });

      return readyRecord;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Processing failed.';
      logStructured('ERROR', 'Pipeline failed', { recipeId, userId, error: msg });
      return this.repo.updateRecipe(userId, recipeId, {
        status: 'FAILED',
        errorMessage: msg,
        updatedAt: new Date().toISOString(),
      });
    }
  }
}

export const RecipeProcessingPipeline = SimulatedProcessingPipeline;
