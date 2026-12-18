import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const NODE_API_ROOT = path.resolve(__dirname, '../..');
const REPO_ROOT = path.resolve(NODE_API_ROOT, '../..');

dotenv.config({ path: path.join(NODE_API_ROOT, '.env') });

function resolveFromRoot(rawPath: string | undefined, fallbackRelative: string): string {
  if (!rawPath || !rawPath.trim()) {
    return path.resolve(REPO_ROOT, fallbackRelative);
  }
  return path.isAbsolute(rawPath) ? rawPath : path.resolve(NODE_API_ROOT, rawPath);
}

export type AiPipelineMode = 'demo' | 'gemini' | 'aws';

export function resolveAiMode(): AiPipelineMode {
  if (env.simulateAiPipeline) return 'demo';
  const raw = (env.aiMode || process.env.AI_MODE || 'gemini').trim().toLowerCase();
  if (raw === 'aws') return 'aws';
  return 'gemini';
}

export const env = {
  port: Number(process.env.PORT || 8002),
  host: process.env.HOST || '127.0.0.1',
  authJwtSecret: process.env.AUTH_JWT_SECRET || 'change-this-local-development-secret',
  authDbPath: resolveFromRoot(process.env.AUTH_DB_PATH, 'data/andaaz-se.db'),
  localAudioDir: resolveFromRoot(process.env.LOCAL_AUDIO_DIR, 'data/audio'),
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  awsRegion: process.env.AWS_REGION || 'us-east-1',
  s3Bucket: (process.env.AWS_S3_BUCKET || '').trim(),
  dynamoTable: (process.env.AWS_DYNAMODB_TABLE || '').trim(),
  eventBridgeBusName: (process.env.EVENTBRIDGE_BUS_NAME || '').trim(),
  bedrockModelId: (process.env.BEDROCK_MODEL_ID || 'amazon.nova-lite-v1:0').trim(),
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiModel: (process.env.GEMINI_MODEL || 'gemini-3.5-flash').trim(),
  aiMode: (process.env.AI_MODE || 'gemini').trim().toLowerCase(),
  simulateAiPipeline: process.env.SIMULATE_AI_PIPELINE !== 'false',
  repoRoot: REPO_ROOT,
};

export function isS3Configured(): boolean {
  return Boolean(env.s3Bucket);
}

export function isDynamoConfigured(): boolean {
  return Boolean(env.dynamoTable);
}

export function isEventBridgeConfigured(): boolean {
  return Boolean(env.eventBridgeBusName);
}

export function isTranscribeConfigured(): boolean {
  return Boolean(env.s3Bucket && !env.simulateAiPipeline && resolveAiMode() === 'aws');
}

export function isBedrockConfigured(): boolean {
  return Boolean(!env.simulateAiPipeline && resolveAiMode() === 'aws');
}

export function isGeminiConfigured(): boolean {
  return Boolean(!env.simulateAiPipeline && resolveAiMode() === 'gemini' && env.geminiApiKey);
}
