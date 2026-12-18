import type {
  ProcessingStageItem,
  RecipeRecord,
  RecipeStatus,
} from '../types/recipe.js';
import type { IRecipeExtractionService } from './ai/recipeExtractionInterface.js';
import type { ITranscriptionService } from './ai/transcriptionInterface.js';
import type { RecipeRepository } from './db/recipeRepoInterface.js';
import type { EventBridgeService } from './events/eventBridgeService.js';
import { logStructured } from './logger.js';

export function buildInitialStages(now: string | null = null): ProcessingStageItem[] {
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
      label: 'Transcription pending',
      description: 'Demo – Not Actually Transcribed (Amazon Transcribe adapter ready).',
      status: 'pending',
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
    private readonly eventBridge: EventBridgeService
  ) {}

  async run(
    userId: number,
    recipeId: string,
    stepDelayMs = 950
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

      await delay(stepDelayMs);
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

      await this.eventBridge.publish('RecipeDemoTranscriptionCompleted', {
        recipeId,
        userId,
        isDemo: true,
      });

      await delay(stepDelayMs);
      await advance('EXTRACTION_PENDING', 'EXTRACTION_PENDING', {
        rawTranscript: transcriptRes.transcript,
        isDemoTranscription: true,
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

      await delay(stepDelayMs);
      await advance('VERIFICATION_PENDING', 'VERIFICATION_PENDING', {
        structuredRecipe: extracted.structuredRecipe,
        isDemoExtraction: true,
        extractionNotice: extracted.notice,
      });

      await delay(stepDelayMs);
      const finalTitle = initial.title || extracted.structuredRecipe.dishName;
      const readyRecord = await advance('READY', 'READY', {
        title: finalTitle,
        rawTranscript: transcriptRes.transcript,
        structuredRecipe: extracted.structuredRecipe,
        isDemoTranscription: true,
        transcriptionNotice: transcriptRes.notice,
        isDemoExtraction: true,
        extractionNotice: extracted.notice,
        errorMessage: null,
      });

      await this.eventBridge.publish('RecipeReady', {
        recipeId,
        userId,
        isDemo: true,
      });

      await this.repo.logActivity({
        activityId: `act_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        userId,
        recipeId,
        action: 'DEMO_PROCESSED',
        title: finalTitle,
        detail: `Audio archived (${initial.storageBackend}) & demo transcript/recipe prepared.`,
        createdAt: new Date().toISOString(),
      });

      return readyRecord;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Simulated processing failed.';
      logStructured('ERROR', 'Pipeline failed', { recipeId, userId, error: msg });
      return this.repo.updateRecipe(userId, recipeId, {
        status: 'FAILED',
        errorMessage: msg,
        updatedAt: new Date().toISOString(),
      });
    }
  }
}
