import cors from 'cors';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import {
  env,
  isDynamoConfigured,
  isS3Configured,
  resolveAiMode,
} from './config/env.js';
import { registerRoutes, type ApiDependencies } from './routes/recipes.js';
import { AwsTranscribeService } from './services/ai/awsTranscribeService.js';
import { BedrockExtractionService } from './services/ai/bedrockExtractionService.js';
import {
  GeminiExtractionService,
  GeminiTranscriptionService,
} from './services/ai/geminiAiServices.js';
import {
  GroqExtractionService,
  GroqTranscriptionService,
} from './services/ai/groqAiServices.js';
import { SimulatedStrandsExtractionService } from './services/ai/recipeExtractionInterface.js';
import { SimulatedTranscriptionService } from './services/ai/transcriptionInterface.js';
import { DynamoRecipeRepository } from './services/db/dynamoRecipeRepo.js';
import { SqliteRecipeRepository } from './services/db/sqliteRecipeRepo.js';
import { EventBridgeService } from './services/events/eventBridgeService.js';
import { logStructured } from './services/logger.js';
import { LocalAudioStorageService } from './services/storage/localStorage.js';
import { RecipeImageService } from './services/images/recipeImageService.js';
import { S3AudioStorageService } from './services/storage/s3Storage.js';

export function createDefaultDependencies(): ApiDependencies {
  const repo = isDynamoConfigured()
    ? new DynamoRecipeRepository()
    : new SqliteRecipeRepository();

  const storage = isS3Configured()
    ? new S3AudioStorageService()
    : new LocalAudioStorageService();

  const aiMode = resolveAiMode();
  const transcription =
    aiMode === 'aws' && isS3Configured()
      ? new AwsTranscribeService()
      : aiMode === 'groq'
      ? new GroqTranscriptionService(storage)
      : aiMode === 'gemini' || aiMode === 'hybrid-fast'
      ? new GeminiTranscriptionService(storage)
      : new SimulatedTranscriptionService();
  const extraction =
    aiMode === 'aws'
      ? new BedrockExtractionService()
      : aiMode === 'groq'
      ? new GroqExtractionService()
      : aiMode === 'hybrid-fast'
      ? env.groqApiKey
        ? new GroqExtractionService()
        : new GeminiExtractionService()
      : aiMode === 'gemini'
      ? new GeminiExtractionService()
      : new SimulatedStrandsExtractionService();

  return {
    repo,
    storage,
    transcription,
    extraction,
    eventBridge: new EventBridgeService(),
    imageService: new RecipeImageService(storage),
  };
}

export function createApp(deps: ApiDependencies = createDefaultDependencies()): Express {
  const app = express();

  app.use(
    cors({
      origin: env.corsOrigins,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  app.use(express.json({ limit: '2mb' }));

  registerRoutes(app, deps);

  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : 'Internal server error';
    logStructured('ERROR', 'Unhandled Express error', {
      route: `${req.method} ${req.path}`,
      error: message,
      statusCode: 500,
    });
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
