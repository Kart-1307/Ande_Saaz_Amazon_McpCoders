import { env } from '../../config/env.js';
import { logStructured } from '../logger.js';
import type { AudioStorageService } from '../storage/storageInterface.js';

export interface GenerateDishImageRequest {
  userId: number;
  recipeId: string;
  dishName: string;
  category?: string;
  ingredients?: string[];
  imagePrompt?: string | null;
}

export interface GeneratedDishImageResult {
  imageS3Key: string;
  providerLabel: string;
}

export interface IRecipeImageService {
  generateAndStoreRecipeImage(
    request: GenerateDishImageRequest
  ): Promise<GeneratedDishImageResult | null>;
}

interface GeminiImageResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        inlineData?: {
          mimeType?: string;
          data?: string;
        };
      }>;
    };
  }>;
}

interface CloudflareWorkersAiImageResponse {
  success?: boolean;
  result?: {
    image?: string;
  };
  errors?: Array<{ message?: string }>;
}

function extFromMime(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes('png')) return 'png';
  if (lower.includes('webp')) return 'webp';
  return 'jpg';
}

function seedFromId(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash % 1000000;
}

function detectImageMime(buffer: Buffer, headerMime?: string): string {
  if (buffer.byteLength >= 4 && buffer[0] === 0x89 && buffer[1] === 0x50) {
    return 'image/png';
  }
  if (headerMime && headerMime.startsWith('image/')) {
    return headerMime;
  }
  return 'image/jpeg';
}

/**
 * Generates real-time, watermark-free dish photography from the spoken recipe's structured prompt
 * and archives it in private Amazon S3 / storage.
 * Priority: Gemini Image (when GEMINI_IMAGE_ENABLED=true) -> Cloudflare Workers AI (FLUX.1-schnell)
 * -> Hugging Face Inference (if HF_API_TOKEN set). Returns null cleanly when none succeed.
 */
export class RecipeImageService implements IRecipeImageService {
  constructor(private readonly storage: AudioStorageService) {}

  buildPrompt(request: GenerateDishImageRequest): string {
    if (request.imagePrompt && request.imagePrompt.trim().length > 12) {
      return request.imagePrompt.trim();
    }
    const keyIngs = (request.ingredients || []).slice(0, 5).join(', ');
    const ingClause = keyIngs ? ` made with ${keyIngs}` : '';
    const lowerDish = request.dishName.toLowerCase();
    const exclusion =
      lowerDish.includes('sambar') || lowerDish.includes('sambhar')
        ? ' Close-up of only the bowl of steaming South Indian sambar lentil vegetable stew; NO dosa, NO idli, NO large side plates.'
        : lowerDish.includes('fish') || lowerDish.includes('meen')
        ? ' Clearly recognizable bone-in fish steaks or fillets in deep red-brown tamarind curry gravy with curry leaves in a clay pot; NO butter cream, NO chicken, NO paneer.'
        : '';
    return `Warm natural-light editorial overhead food photography of homemade Indian "${request.dishName}"${ingClause}, served in an authentic traditional vessel on a rustic wooden kitchen table, appetizing textures, crisp focus, no text or watermarks.${exclusion}`;
  }

  private async tryGeminiImage(
    prompt: string
  ): Promise<{ buffer: Buffer; mimeType: string; providerLabel: string } | null> {
    if (!env.geminiImageEnabled || !env.geminiApiKey) return null;
    const models = [
      ...new Set([env.geminiImageModel, 'gemini-3.1-flash-image', 'gemini-2.5-flash-image']),
    ].filter(Boolean);

    for (const model of models) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { responseModalities: ['IMAGE'] },
          }),
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) continue;

        const data = (await res.json()) as GeminiImageResponse;
        const inline = data.candidates?.[0]?.content?.parts?.find(
          (p) => p.inlineData?.data
        )?.inlineData;
        if (inline?.data) {
          return {
            buffer: Buffer.from(inline.data, 'base64'),
            mimeType: inline.mimeType || 'image/png',
            providerLabel: `Gemini Image (${model})`,
          };
        }
      } catch {
        // Fall through cleanly
      }
    }
    return null;
  }

  private async tryCloudflareWorkersAi(
    prompt: string,
    seed: number
  ): Promise<{ buffer: Buffer; mimeType: string; providerLabel: string } | null> {
    if (!env.cloudflareAccountId || !env.cloudflareApiToken) return null;

    const models = [
      ...new Set([
        env.cloudflareImageModel,
        '@cf/black-forest-labs/flux-1-schnell',
        '@cf/stabilityai/stable-diffusion-xl-base-1.0',
      ]),
    ].filter(Boolean);

    const boundedPrompt = prompt.slice(0, 2000);

    for (const model of models) {
      try {
        const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
          env.cloudflareAccountId
        )}/ai/run/${model}`;
        const isFlux = model.toLowerCase().includes('flux');
        const payload = isFlux
          ? { prompt: boundedPrompt, steps: env.cloudflareImageSteps, seed }
          : { prompt: boundedPrompt };

        const res = await fetch(url, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.cloudflareApiToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(12500),
        });

        const ct = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
        if (!res.ok) {
          logStructured('WARN', 'Cloudflare Workers AI image model returned non-OK', {
            model,
            status: res.status,
          });
          continue;
        }

        if (ct.startsWith('image/')) {
          const buf = Buffer.from(await res.arrayBuffer());
          if (buf.byteLength < 2048) continue;
          return {
            buffer: buf,
            mimeType: detectImageMime(buf, ct),
            providerLabel: `Cloudflare Workers AI (${model.split('/').pop() || model})`,
          };
        }

        const data = (await res.json()) as CloudflareWorkersAiImageResponse;
        const b64 = data.result?.image;
        if (b64) {
          const buf = Buffer.from(b64, 'base64');
          if (buf.byteLength < 2048) continue;
          return {
            buffer: buf,
            mimeType: detectImageMime(buf),
            providerLabel: `Cloudflare Workers AI (${model.split('/').pop() || model})`,
          };
        }
      } catch (err) {
        logStructured('WARN', 'Cloudflare Workers AI image request failed cleanly', {
          model,
          error: err instanceof Error ? err.message : 'Request failed',
        });
      }
    }
    return null;
  }

  private async tryHuggingFace(
    prompt: string
  ): Promise<{ buffer: Buffer; mimeType: string; providerLabel: string } | null> {
    if (!env.hfApiToken) return null;

    const models = [
      ...new Set([
        env.hfImageModel,
        'black-forest-labs/FLUX.1-schnell',
        'stabilityai/stable-diffusion-xl-base-1.0',
      ]),
    ].filter(Boolean);

    for (const model of models) {
      try {
        const res = await fetch(
          `https://router.huggingface.co/hf-inference/models/${model}`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${env.hfApiToken}`,
              'Content-Type': 'application/json',
              Accept: 'image/jpeg',
            },
            body: JSON.stringify({
              inputs: prompt,
              options: { wait_for_model: true },
            }),
            signal: AbortSignal.timeout(13500),
          }
        );
        const mime = (res.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
        if (!res.ok || !mime.startsWith('image/')) continue;
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.byteLength < 2048) continue;
        return {
          buffer: buf,
          mimeType: mime,
          providerLabel: `Hugging Face (${model.split('/').pop() || model})`,
        };
      } catch {
        // Fall through cleanly
      }
    }
    return null;
  }

  async generateAndStoreRecipeImage(
    request: GenerateDishImageRequest
  ): Promise<GeneratedDishImageResult | null> {
    if (!this.storage.writeObject) return null;

    const hasGemini = Boolean(env.geminiImageEnabled && env.geminiApiKey);
    const hasCloudflare = Boolean(env.cloudflareAccountId && env.cloudflareApiToken);
    const hasHf = Boolean(env.hfApiToken);
    if (!hasGemini && !hasCloudflare && !hasHf) {
      return null;
    }

    const prompt = this.buildPrompt(request);
    const seed = seedFromId(request.recipeId);
    const candidate =
      (await this.tryGeminiImage(prompt)) ||
      (await this.tryCloudflareWorkersAi(prompt, seed)) ||
      (await this.tryHuggingFace(prompt));

    if (!candidate) {
      logStructured('WARN', 'No AI dish image generated; displaying clean Dish Crest Card', {
        recipeId: request.recipeId,
        dishName: request.dishName,
      });
      return null;
    }

    const ext = extFromMime(candidate.mimeType);
    const key = `recipe-images/user-${request.userId}/${request.recipeId}.${ext}`;
    await this.storage.writeObject(key, candidate.buffer, candidate.mimeType);

    logStructured('INFO', 'Stored real-time AI recipe cover image', {
      recipeId: request.recipeId,
      imageS3Key: key,
      provider: candidate.providerLabel,
      bytes: candidate.buffer.byteLength,
    });

    return {
      imageS3Key: key,
      providerLabel: candidate.providerLabel,
    };
  }
}
