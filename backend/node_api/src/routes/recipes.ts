import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { z } from 'zod';
import {
  env,
  isBedrockConfigured,
  isDynamoConfigured,
  isEventBridgeConfigured,
  isGeminiConfigured,
  isGroqConfigured,
  isS3Configured,
  isTranscribeConfigured,
  resolveAiMode,
} from '../config/env.js';
import { type AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import type { IRecipeExtractionService } from '../services/ai/recipeExtractionInterface.js';
import type { ITranscriptionService } from '../services/ai/transcriptionInterface.js';
import type { RecipeRepository } from '../services/db/recipeRepoInterface.js';
import type { EventBridgeService } from '../services/events/eventBridgeService.js';
import type { IRecipeImageService } from '../services/images/recipeImageService.js';
import { logStructured } from '../services/logger.js';
import {
  SimulatedProcessingPipeline,
  buildInitialStages,
} from '../services/processingPipeline.js';
import {
  LocalAudioStorageService,
  verifyLocalAudioToken,
} from '../services/storage/localStorage.js';
import type { AudioStorageService } from '../services/storage/storageInterface.js';
import type {
  LanguageMode,
  RecipeCategory,
  RecipeRecord,
  RecipeSummary,
} from '../types/recipe.js';

const MAX_AUDIO_BYTES = 25 * 1024 * 1024;

const CATEGORIES = [
  'Curries & Gravies',
  'Sweets & Halwa',
  'Dal & Lentils',
  'Breakfast & Snacks',
  'Beverages & Filter Coffee',
  'Pickles & Chutneys',
  'Rice & Biryani',
  'Other Family Classics',
] as const;

const LANGUAGES = ['en-IN', 'ta-IN', 'hi-IN', 'auto'] as const;

const createUploadSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  contentType: z.string().trim().min(1).max(120),
  fileSizeBytes: z.number().int().positive().max(MAX_AUDIO_BYTES),
  speakerName: z.string().trim().min(1, 'Speaker name is required.').max(100),
  titleHint: z.string().trim().max(150).optional().nullable(),
  category: z.enum(CATEGORIES).optional().default('Other Family Classics'),
  languageMode: z.enum(LANGUAGES).optional().default('en-IN'),
});

const startProcessSchema = z.object({
  languageMode: z.enum(LANGUAGES).optional(),
  simulateDelayMs: z.number().int().min(0).max(5000).optional(),
});

const updateRecipeSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  speakerName: z.string().trim().min(1).max(100).optional(),
  category: z.enum(CATEGORIES).optional(),
  languageMode: z.enum(LANGUAGES).optional(),
  rawTranscript: z.string().max(20000).optional().nullable(),
  structuredRecipe: z
    .object({
      dishName: z.string().trim().min(1).max(160),
      summary: z.string().trim().max(1000),
      suggestedCategory: z.enum(CATEGORIES).nullable().optional(),
      servings: z.string().trim().max(80).nullable().optional(),
      prepTime: z.string().trim().max(80).nullable().optional(),
      cookTime: z.string().trim().max(80).nullable().optional(),
      imagePrompt: z.string().trim().max(600).nullable().optional(),
      ingredients: z.array(
        z.object({
          name: z.string().trim().min(1).max(120),
          group: z.string().trim().max(80).nullable().optional(),
          spokenQuantity: z.string().trim().min(1).max(120),
          beginnerEstimate: z.string().trim().max(160).nullable().optional(),
          isVague: z.boolean(),
          provenance: z.enum(['explicit', 'ai_organized']),
        })
      ),
      steps: z.array(
        z.object({
          stepNumber: z.number().int().min(1),
          instruction: z.string().trim().min(1).max(2000),
          sensoryCues: z.array(z.string().trim().max(200)),
          explicitTiming: z.string().trim().max(120).nullable(),
          beginnerTimingHint: z.string().trim().max(160).nullable().optional(),
          provenance: z.enum(['explicit', 'ai_organized']),
        })
      ),
      cookingTips: z.array(z.string().trim().max(500)),
      culturalExpressions: z.array(
        z.object({
          phrase: z.string().trim().min(1).max(200),
          meaning: z.string().trim().min(1).max(500),
        })
      ),
      bilingualGlosses: z
        .array(
          z.object({
            originalPhrase: z.string().trim().min(1).max(200),
            englishMeaning: z.string().trim().min(1).max(300),
            language: z.string().trim().max(20).nullable().optional(),
          })
        )
        .optional(),
      aiOrganizedNotes: z.array(z.string().trim().max(500)),
      missingInformation: z.array(z.string().trim().max(500)),
    })
    .optional(),
});

const clarifyUrlSchema = z.object({
  fileName: z.string().trim().min(1).max(200).default('clarification.webm'),
  contentType: z.string().trim().min(1).max(120),
  fileSizeBytes: z.number().int().positive().max(MAX_AUDIO_BYTES),
});

const startClarifySchema = z.object({
  clarificationId: z.string().trim().min(1).max(80),
  audioS3Key: z.string().trim().min(1).max(300),
  languageMode: z.enum(LANGUAGES).optional(),
});

function normalizeMime(contentType: string): string {
  return contentType.split(';')[0].trim().toLowerCase();
}

function resolveAudioExt(contentType: string, fileName: string): string {
  const mime = normalizeMime(contentType);
  if (mime.includes('mp4') || mime.includes('m4a') || mime.includes('aac')) return 'mp4';
  if (mime.includes('mpeg') || mime.includes('mp3')) return 'mp3';
  if (mime.includes('wav')) return 'wav';
  if (mime.includes('ogg')) return 'ogg';
  if (mime.includes('flac')) return 'flac';
  const ext = fileName.split('.').pop()?.toLowerCase();
  if (ext && ['webm', 'mp4', 'm4a', 'mp3', 'wav', 'ogg', 'flac'].includes(ext)) {
    return ext === 'm4a' ? 'mp4' : ext;
  }
  return 'webm';
}

function generateId(prefix = 'rec'): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
}

function paramStr(val: string | string[] | undefined): string {
  return Array.isArray(val) ? val[0] || '' : val || '';
}

export interface ApiDependencies {
  repo: RecipeRepository;
  storage: AudioStorageService;
  transcription: ITranscriptionService;
  extraction: IRecipeExtractionService;
  eventBridge: EventBridgeService;
  imageService?: IRecipeImageService;
}

export function registerRoutes(app: Express, deps: ApiDependencies): void {
  const { repo, storage, transcription, extraction, eventBridge, imageService } = deps;
  const pipeline = new SimulatedProcessingPipeline(
    repo,
    transcription,
    extraction,
    eventBridge,
    imageService
  );

  const hydrateSummaryImages = async (items: RecipeSummary[]): Promise<RecipeSummary[]> =>
    Promise.all(
      items.map(async (item) => {
        if (!item.imageS3Key) return item;
        const imageUrl = await storage.createPresignedPlaybackUrl(item.imageS3Key, 3600);
        return { ...item, imageUrl };
      })
    );

  const hydrateRecordMedia = async (record: RecipeRecord): Promise<RecipeRecord> => {
    const audioPlaybackUrl =
      record.audioS3Key && record.status !== 'AWAITING_UPLOAD'
        ? await storage.createPresignedPlaybackUrl(record.audioS3Key, 3600)
        : null;
    const imageUrl = record.imageS3Key
      ? await storage.createPresignedPlaybackUrl(record.imageS3Key, 3600)
      : null;
    return {
      ...record,
      audioPlaybackUrl,
      imageUrl,
    };
  };

  // Health & architecture capabilities probe
  app.get('/health', (_req: Request, res: Response) => {
    const aiMode = resolveAiMode();
    const liveAi =
      aiMode === 'gemini' ||
      aiMode === 'groq' ||
      aiMode === 'hybrid-fast' ||
      (aiMode === 'aws' && isS3Configured());
    res.json({
      ok: true,
      service: 'andaaz-se-node-api',
      aiMode,
      storageBackend: storage.backendName,
      databaseBackend: repo.backendName,
      awsConfigured: {
        s3: isS3Configured(),
        dynamodb: isDynamoConfigured(),
        eventBridge: isEventBridgeConfigured(),
        transcribe: isTranscribeConfigured(),
        bedrock: isBedrockConfigured(),
        gemini: isGeminiConfigured(),
        groq: isGroqConfigured(),
        cognito: false, // Using local SQLite + JWT auth service
      },
      simulationMode: liveAi
        ? null
        : {
          transcription: 'Demo – Not Actually Transcribed',
          extraction: 'Demo – Simulated AI Extraction (Bedrock & Strands Ready)',
        },
    });
  });

  // Local signed audio vault PUT/GET routes (only active when LocalAudioStorageService is used)
  app.put('/storage/upload/:token', async (req: Request, res: Response) => {
    if (!(storage instanceof LocalAudioStorageService)) {
      res.status(404).json({ error: 'Local storage endpoint disabled in S3 mode.' });
      return;
    }
    try {
      const payload = verifyLocalAudioToken(paramStr(req.params.token));
      if (payload.action !== 'put') {
        res.status(403).json({ error: 'Token not valid for upload.' });
        return;
      }
      const chunks: Buffer[] = [];
      let total = 0;
      for await (const chunk of req) {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        total += buf.length;
        if (total > MAX_AUDIO_BYTES) {
          res.status(413).json({ error: 'Audio exceeds 25 MB limit.' });
          return;
        }
        chunks.push(buf);
      }
      if (total <= 0) {
        res.status(400).json({ error: 'Uploaded audio payload is empty.' });
        return;
      }
      await storage.writeObject(payload.key, Buffer.concat(chunks));
      res.status(200).json({ ok: true, key: payload.key, sizeBytes: total });
    } catch (err) {
      res.status(403).json({
        error: err instanceof Error ? err.message : 'Invalid or expired upload URL.',
      });
    }
  });

  app.get('/storage/play/:token', async (req: Request, res: Response) => {
    if (!(storage instanceof LocalAudioStorageService)) {
      res.status(404).json({ error: 'Local storage endpoint disabled in S3 mode.' });
      return;
    }
    try {
      const payload = verifyLocalAudioToken(paramStr(req.params.token));
      if (payload.action !== 'get') {
        res.status(403).json({ error: 'Token not valid for playback.' });
        return;
      }
      const filePath = await storage.readObjectPath(payload.key);
      res.sendFile(filePath);
    } catch (err) {
      res.status(404).json({
        error: err instanceof Error ? err.message : 'Audio recording not found.',
      });
    }
  });

  // Dashboard summary for authenticated user
  app.get('/dashboard/summary', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const start = Date.now();
    const user = req.authUser!;
    const recipes = await repo.listRecipes({ userId: user.userId, limit: 100 });
    const activity = await repo.listActivity(user.userId, 10);

    const categoryCounts: Record<string, number> = {};
    const languageCounts: Record<string, number> = {};
    let totalVaguePhrases = 0;

    for (const r of recipes) {
      categoryCounts[r.category] = (categoryCounts[r.category] || 0) + 1;
      languageCounts[r.languageMode] = (languageCounts[r.languageMode] || 0) + 1;
      totalVaguePhrases += r.vagueIngredientCount || 0;
    }

    logStructured('INFO', 'Dashboard summary fetched', {
      route: 'GET /dashboard/summary',
      userId: user.userId,
      latencyMs: Date.now() - start,
      statusCode: 200,
    });

    const hydratedRecent = await hydrateSummaryImages(recipes.slice(0, 6));

    res.json({
      user: {
        userId: user.userId,
        name: user.name,
        email: user.email,
        familyName: user.familyName,
      },
      stats: {
        totalRecipes: recipes.length,
        readyRecipes: recipes.filter((r) => r.status === 'READY').length,
        totalVagueExpressions: totalVaguePhrases,
        languagesPreserved: Object.keys(languageCounts).length,
      },
      categoryCounts,
      languageCounts,
      recentRecipes: hydratedRecent,
      recentActivity: activity,
    });
  });

  // Activity feed
  app.get('/activity', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
    const items = await repo.listActivity(user.userId, limit);
    res.json({ items });
  });

  // List authenticated user's recipes with search, category, language, sort
  app.get('/recipes', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const start = Date.now();
    const user = req.authUser!;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const language = typeof req.query.language === 'string' ? req.query.language : undefined;
    const rawSort = typeof req.query.sort === 'string' ? req.query.sort : 'newest';
    const sort =
      rawSort === 'oldest' || rawSort === 'title' ? rawSort : 'newest';
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)));

    const items = await hydrateSummaryImages(
      await repo.listRecipes({
        userId: user.userId,
        limit,
        search,
        category,
        language,
        sort,
      })
    );

    logStructured('INFO', 'Listed user recipes', {
      route: 'GET /recipes',
      userId: user.userId,
      latencyMs: Date.now() - start,
      statusCode: 200,
    });

    res.json({ items });
  });

  // Create presigned upload URL + initial recipe record
  app.post('/recipes/upload-url', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const start = Date.now();
    const user = req.authUser!;
    const parsed = createUploadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid upload request payload.',
      });
      return;
    }

    const {
      fileName,
      contentType,
      fileSizeBytes,
      speakerName,
      titleHint,
      category,
      languageMode,
    } = parsed.data;

    const baseMime = normalizeMime(contentType);
    if (!baseMime.startsWith('audio/')) {
      res.status(400).json({
        error: 'Only audio/* uploads are permitted (e.g. audio/webm, audio/mp4, audio/mpeg, audio/wav).',
      });
      return;
    }

    const recipeId = generateId('rec');
    const ext = resolveAudioExt(baseMime, fileName);
    const audioS3Key = `raw-audio/user-${user.userId}/${recipeId}.${ext}`;
    const now = new Date().toISOString();

    const upload = await storage.createPresignedUploadUrl(audioS3Key, baseMime, 900);

    const aiMode = resolveAiMode();
    const liveMode =
      aiMode === 'gemini' ||
      aiMode === 'groq' ||
      aiMode === 'hybrid-fast' ||
      (aiMode === 'aws' && isS3Configured());
    const record: RecipeRecord = {
      recipeId,
      userId: user.userId,
      familyId: user.familyId,
      status: 'AWAITING_UPLOAD',
      processingStages: buildInitialStages(null, liveMode),
      title: titleHint || null,
      speakerName,
      category: category as RecipeCategory,
      languageMode: languageMode as LanguageMode,
      audioS3Key,
      audioMimeType: baseMime,
      audioFileName: fileName,
      audioSizeBytes: fileSizeBytes,
      storageBackend: storage.backendName,
      isDemoTranscription: !liveMode,
      transcriptionNotice:
        liveMode && aiMode === 'hybrid-fast'
          ? `Pending Gemini Audio (${env.geminiAudioModel})`
          : liveMode && aiMode === 'gemini'
          ? `Pending Gemini Audio (${env.geminiModel})`
          : liveMode && aiMode === 'groq'
          ? `Pending Groq Whisper (${env.groqWhisperModel})`
          : liveMode
          ? 'Pending Amazon Transcribe (Batch)'
          : 'Demo – Not Actually Transcribed',
      isDemoExtraction: !liveMode,
      extractionNotice:
        liveMode && aiMode === 'hybrid-fast'
          ? env.groqApiKey
            ? `Pending Groq Fast Extraction (${env.groqModel})`
            : `Pending Gemini Fast Extraction (${env.geminiModel})`
          : liveMode && aiMode === 'gemini'
          ? `Pending Gemini Extraction (${env.geminiModel})`
          : liveMode && aiMode === 'groq'
          ? `Pending Groq Extraction (${env.groqModel})`
          : liveMode
          ? `Pending Amazon Bedrock (${env.bedrockModelId})`
          : 'Demo – Simulated AI Extraction (Amazon Bedrock & Strands Agents Ready)',
      rawTranscript: null,
      structuredRecipe: null,
      clarificationHistory: [],
      errorMessage: null,
      createdAt: now,
      updatedAt: now,
    };

    await repo.createRecipe(record);
    await repo.logActivity({
      activityId: generateId('act'),
      userId: user.userId,
      recipeId,
      action: 'RECIPE_CREATED',
      title: titleHint || `${speakerName}'s Recipe`,
      detail: `Created capture session (${fileName}, ${Math.round(fileSizeBytes / 1024)} KB).`,
      createdAt: now,
    });

    logStructured('INFO', 'Created presigned audio upload URL', {
      route: 'POST /recipes/upload-url',
      userId: user.userId,
      recipeId,
      storageBackend: storage.backendName,
      latencyMs: Date.now() - start,
      statusCode: 201,
    });

    res.status(201).json({
      recipeId,
      uploadUrl: upload.uploadUrl,
      audioS3Key: upload.key,
      contentType: upload.contentType,
      storageBackend: upload.storageBackend,
    });
  });

  // Trigger simulated processing pipeline after audio upload completes
  app.post('/recipes/:recipeId/process', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const start = Date.now();
    const user = req.authUser!;
    const recipeId = paramStr(req.params.recipeId);
    const parsed = startProcessSchema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid processing parameters.' });
      return;
    }

    const existing = await repo.getRecipe(user.userId, recipeId);
    if (!existing) {
      res.status(404).json({ error: `Recipe ${recipeId} not found.` });
      return;
    }

    const objCheck = await storage.verifyObjectExists(existing.audioS3Key);
    if (!objCheck.exists || objCheck.sizeBytes <= 0) {
      res.status(400).json({
        error: 'Audio recording has not been uploaded to storage yet.',
      });
      return;
    }

    const now = new Date().toISOString();
    const languageMode = parsed.data.languageMode || existing.languageMode;
    const aiMode = resolveAiMode();
    const liveMode =
      aiMode === 'gemini' ||
      aiMode === 'groq' ||
      aiMode === 'hybrid-fast' ||
      (aiMode === 'aws' && isS3Configured());
    await repo.updateRecipe(
      user.userId,
      recipeId,
      {
        status: 'AUDIO_UPLOADED',
        languageMode,
        audioSizeBytes: objCheck.sizeBytes,
        processingStages: buildInitialStages(now, liveMode),
        errorMessage: null,
        updatedAt: now,
      },
      existing
    );

    await repo.logActivity({
      activityId: generateId('act'),
      userId: user.userId,
      recipeId,
      action: 'AUDIO_UPLOADED',
      title: existing.title || `${existing.speakerName}'s Recipe`,
      detail:
        liveMode && aiMode === 'hybrid-fast'
          ? `Audio uploaded to ${storage.backendName}. Starting Gemini Audio + ${env.groqApiKey ? 'Groq Fast' : 'Gemini Lite'} pipeline.`
          : liveMode && aiMode === 'groq'
          ? `Audio uploaded to ${storage.backendName}. Starting Groq Whisper + LLM pipeline.`
          : liveMode && aiMode === 'gemini'
          ? `Audio uploaded to ${storage.backendName}. Starting Gemini multimodal pipeline.`
          : liveMode
          ? `Audio uploaded to ${storage.backendName}. Starting live AWS pipeline.`
          : `Audio uploaded to ${storage.backendName}. Starting simulated pipeline.`,
      createdAt: now,
    });

    const stepDelay = parsed.data.simulateDelayMs ?? (liveMode ? 0 : 900);
    if (parsed.data.simulateDelayMs === 0) {
      await pipeline.run(user.userId, recipeId, 0);
    } else {
      void pipeline.run(user.userId, recipeId, stepDelay);
    }

    logStructured(
      'INFO',
      liveMode && aiMode === 'hybrid-fast'
        ? 'Started Hybrid Fast Gemini + Groq pipeline'
        : liveMode && aiMode === 'gemini'
        ? 'Started Gemini + AWS recipe pipeline'
        : liveMode
        ? 'Started live AWS recipe pipeline'
        : 'Started simulated recipe pipeline',
      {
      route: 'POST /recipes/:recipeId/process',
      userId: user.userId,
      recipeId,
      latencyMs: Date.now() - start,
      statusCode: 202,
    });

    res.status(202).json({
      recipeId,
      status: parsed.data.simulateDelayMs === 0 ? 'READY' : 'AUDIO_UPLOADED',
      simulationNotice: liveMode ? null : 'Demo – Not Actually Transcribed',
    });
  });

  // Get single recipe with fresh presigned playback URL
  app.get('/recipes/:recipeId', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const start = Date.now();
    const user = req.authUser!;
    const recipeId = paramStr(req.params.recipeId);
    const record = await repo.getRecipe(user.userId, recipeId);
    if (!record) {
      res.status(404).json({ error: `Recipe ${recipeId} not found.` });
      return;
    }

    const hydrated = await hydrateRecordMedia(record);

    logStructured('INFO', 'Fetched recipe detail', {
      route: 'GET /recipes/:recipeId',
      userId: user.userId,
      recipeId,
      latencyMs: Date.now() - start,
      statusCode: 200,
    });

    res.json(hydrated);
  });

  // Update recipe details (Edit & Save)
  const handleUpdate = async (req: AuthenticatedRequest, res: Response) => {
    const start = Date.now();
    const user = req.authUser!;
    const recipeId = paramStr(req.params.recipeId);
    const parsed = updateRecipeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid recipe update payload.',
      });
      return;
    }

    const existing = await repo.getRecipe(user.userId, recipeId);
    if (!existing) {
      res.status(404).json({ error: `Recipe ${recipeId} not found.` });
      return;
    }

    const now = new Date().toISOString();
    const nextTitle =
      parsed.data.title ??
      parsed.data.structuredRecipe?.dishName ??
      existing.title;

    const updated = await repo.updateRecipe(user.userId, recipeId, {
      ...parsed.data,
      title: nextTitle,
      updatedAt: now,
    });

    await eventBridge.publish('RecipeUpdated', { recipeId, userId: user.userId });
    await repo.logActivity({
      activityId: generateId('act'),
      userId: user.userId,
      recipeId,
      action: 'RECIPE_UPDATED',
      title: nextTitle || 'Untitled Family Recipe',
      detail: 'Updated recipe details and preserved measurements.',
      createdAt: now,
    });

    const hydratedUpdated = updated ? await hydrateRecordMedia(updated) : null;

    logStructured('INFO', 'Updated recipe record', {
      route: `${req.method} /recipes/:recipeId`,
      userId: user.userId,
      recipeId,
      latencyMs: Date.now() - start,
      statusCode: 200,
    });

    res.json(hydratedUpdated);
  };

  app.patch('/recipes/:recipeId', requireAuth, handleUpdate);
  app.put('/recipes/:recipeId', requireAuth, handleUpdate);

  // Delete recipe + associated audio
  app.delete('/recipes/:recipeId', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const start = Date.now();
    const user = req.authUser!;
    const recipeId = paramStr(req.params.recipeId);
    const existing = await repo.getRecipe(user.userId, recipeId);
    if (!existing) {
      res.status(404).json({ error: `Recipe ${recipeId} not found.` });
      return;
    }

    if (existing.audioS3Key) {
      await storage.deleteObject(existing.audioS3Key);
    }
    if (existing.imageS3Key) {
      await storage.deleteObject(existing.imageS3Key);
    }
    await storage.deleteByPrefix(`raw-audio/user-${user.userId}/${recipeId}-clarify-`);
    await repo.deleteRecipe(user.userId, recipeId);

    await repo.logActivity({
      activityId: generateId('act'),
      userId: user.userId,
      recipeId,
      action: 'RECIPE_DELETED',
      title: existing.title || existing.structuredRecipe?.dishName || 'Deleted Recipe',
      detail: 'Removed recipe record and private audio file.',
      createdAt: new Date().toISOString(),
    });

    logStructured('INFO', 'Deleted recipe and audio', {
      route: 'DELETE /recipes/:recipeId',
      userId: user.userId,
      recipeId,
      latencyMs: Date.now() - start,
      statusCode: 200,
    });

    res.json({ deleted: true, recipeId });
  });

  // Generate or regenerate a dish-specific cover image cached in S3 / storage
  app.post('/recipes/:recipeId/regenerate-image', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const recipeId = paramStr(req.params.recipeId);
    const existing = await repo.getRecipe(user.userId, recipeId);
    if (!existing) {
      res.status(404).json({ error: `Recipe ${recipeId} not found.` });
      return;
    }
    if (!imageService) {
      res.status(501).json({ error: 'Recipe image service is not configured.' });
      return;
    }

    const dishName = existing.title || existing.structuredRecipe?.dishName || 'Family Recipe';
    const generated = await imageService.generateAndStoreRecipeImage({
      userId: user.userId,
      recipeId,
      dishName,
      category: existing.category,
      ingredients: (existing.structuredRecipe?.ingredients || []).map((i) => i.name),
      imagePrompt: existing.structuredRecipe?.imagePrompt,
    });

    if (!generated) {
      res.status(502).json({
        error: 'Unable to generate a dish photo right now. Keeping default dish visual.',
      });
      return;
    }

    await repo.updateRecipe(user.userId, recipeId, {
      imageS3Key: generated.imageS3Key,
      updatedAt: new Date().toISOString(),
    });
    const imageUrl = await storage.createPresignedPlaybackUrl(generated.imageS3Key, 3600);

    res.json({
      recipeId,
      imageS3Key: generated.imageS3Key,
      imageUrl,
      providerLabel: generated.providerLabel,
    });
  });

  // Follow-up voice clarification presigned upload URL
  app.post('/recipes/:recipeId/clarify-url', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const recipeId = paramStr(req.params.recipeId);
    const parsed = clarifyUrlSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid clarification upload request.' });
      return;
    }

    const existing = await repo.getRecipe(user.userId, recipeId);
    if (!existing) {
      res.status(404).json({ error: `Recipe ${recipeId} not found.` });
      return;
    }

    const baseMime = normalizeMime(parsed.data.contentType);
    if (!baseMime.startsWith('audio/')) {
      res.status(400).json({ error: 'Only audio/* uploads are permitted.' });
      return;
    }

    const clarificationId = generateId('clr');
    const ext = resolveAudioExt(baseMime, parsed.data.fileName);
    const clarifyKey = `raw-audio/user-${user.userId}/${recipeId}-clarify-${clarificationId}.${ext}`;
    const upload = await storage.createPresignedUploadUrl(clarifyKey, baseMime, 900);

    res.status(201).json({
      recipeId,
      clarificationId,
      uploadUrl: upload.uploadUrl,
      audioS3Key: upload.key,
      contentType: upload.contentType,
    });
  });

  // Process follow-up clarification (Live AWS Transcribe + Bedrock when enabled, else Demo)
  app.post('/recipes/:recipeId/clarify', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const recipeId = paramStr(req.params.recipeId);
    const parsed = startClarifySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid clarification process payload.' });
      return;
    }

    const existing = await repo.getRecipe(user.userId, recipeId);
    if (!existing) {
      res.status(404).json({ error: `Recipe ${recipeId} not found.` });
      return;
    }

    const objCheck = await storage.verifyObjectExists(parsed.data.audioS3Key);
    if (!objCheck.exists) {
      res.status(400).json({ error: 'Clarification audio not uploaded yet.' });
      return;
    }

    const languageMode = parsed.data.languageMode || existing.languageMode;
    const aiMode = resolveAiMode();
    const useLive =
      aiMode === 'gemini' ||
      aiMode === 'groq' ||
      aiMode === 'hybrid-fast' ||
      (aiMode === 'aws' && isS3Configured());
    const clarifyTranscriptResult = useLive
      ? await transcription.transcribe({
        recipeId: `${recipeId}-clarify-${parsed.data.clarificationId}`,
        audioS3Key: parsed.data.audioS3Key,
        audioMimeType: existing.audioMimeType,
        languageMode,
        titleHint: existing.title,
        category: existing.category,
        speakerName: existing.speakerName,
      })
      : null;

    const clarifyText = clarifyTranscriptResult
      ? clarifyTranscriptResult.transcript
      : 'Demo – Not Actually Transcribed: Add sugar or jaggery to taste after the milk reduces, on a low flame.';
    const now = new Date().toISOString();

    const merged = existing.structuredRecipe
      ? (
        await extraction.mergeClarification(existing.structuredRecipe, clarifyText, {
          originalTranscript: existing.rawTranscript || '',
          languageMode,
        })
      ).structuredRecipe
      : null;

    const history = [
      ...(existing.clarificationHistory || []),
      {
        clarificationId: parsed.data.clarificationId,
        transcript: clarifyText,
        addedAt: now,
        isDemo: !clarifyTranscriptResult,
      },
    ];

    const label = clarifyTranscriptResult ? '[Follow-up Clarification]' : '[Follow-up Clarification (Demo)]';
    await repo.updateRecipe(user.userId, recipeId, {
      status: 'READY',
      rawTranscript: `${existing.rawTranscript || ''}\n\n${label}: ${clarifyText}`.trim(),
      structuredRecipe: merged,
      clarificationHistory: history,
      updatedAt: now,
    });

    await repo.logActivity({
      activityId: generateId('act'),
      userId: user.userId,
      recipeId,
      action: 'CLARIFICATION_ADDED',
      title: existing.title || 'Recipe Clarification',
      detail: clarifyTranscriptResult
        ? aiMode === 'hybrid-fast'
          ? `Transcribed & merged follow-up clarification via Gemini (${env.geminiAudioModel}) + ${env.groqApiKey ? `Groq (${env.groqModel})` : `Gemini (${env.geminiModel})`}.`
          : aiMode === 'gemini'
          ? `Transcribed & merged follow-up clarification via Gemini (${env.geminiModel}).`
          : aiMode === 'groq'
          ? `Transcribed & merged follow-up clarification via Groq (${env.groqModel}).`
          : 'Transcribed & merged follow-up clarification via Amazon Transcribe + Bedrock.'
        : 'Recorded follow-up clarification note (Simulated Demo merge).',
      createdAt: now,
    });

    res.status(202).json({
      recipeId,
      clarificationId: parsed.data.clarificationId,
      status: 'READY',
      isDemo: !clarifyTranscriptResult,
    });
  });
}
