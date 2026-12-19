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

async function firstSuccessful<T>(tasks: Array<Promise<T | null>>): Promise<T | null> {
  if (tasks.length === 0) return null;
  try {
    return await Promise.any(
      tasks.map((p) =>
        p.then((res) => {
          if (!res) throw new Error('empty');
          return res;
        })
      )
    );
  } catch {
    return null;
  }
}

/**
 * Generates a real-time, dish-specific AI photograph directly from the spoken recipe's
 * structured prompt and archives it in private Amazon S3 / storage (zero stock/Wikipedia fallback).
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
        ? ' Clearly recognizable bone-in fish steaks or fillets in deep red-brown tamarind curry gravy with curry leaves in a clay pot; NO butter cream, NO chicken.'
        : '';
    return `Warm natural-light editorial overhead food photography of homemade Indian "${request.dishName}"${ingClause}, served in an authentic traditional vessel on a rustic wooden kitchen table, appetizing textures, crisp focus, no text or watermarks.${exclusion}`;
  }

  private async tryGeminiImage(
    prompt: string
  ): Promise<{ buffer: Buffer; mimeType: string; providerLabel: string } | null> {
    if (!env.geminiApiKey) return null;
    const models = [...new Set([env.geminiImageModel, 'gemini-2.5-flash-image'])].filter(Boolean);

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
          signal: AbortSignal.timeout(4500),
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
        // Cascade cleanly to next real-time provider
      }
    }
    return null;
  }

  private async tryHuggingFace(
    prompt: string
  ): Promise<{ buffer: Buffer; mimeType: string; providerLabel: string } | null> {
    if (!env.hfApiToken) return null;
    try {
      const res = await fetch(
        'https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.hfApiToken}`,
            'Content-Type': 'application/json',
            Accept: 'image/jpeg',
          },
          body: JSON.stringify({ inputs: prompt }),
          signal: AbortSignal.timeout(12000),
        }
      );
      const mime = res.headers.get('content-type') || 'image/jpeg';
      if (!res.ok || !mime.startsWith('image/')) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.byteLength < 2048) return null;
      return { buffer: buf, mimeType: mime, providerLabel: 'Hugging Face FLUX.1' };
    } catch {
      return null;
    }
  }

  private async tryPollinations(
    prompt: string,
    seed: number
  ): Promise<{ buffer: Buffer; mimeType: string; providerLabel: string } | null> {
    const cleanPrompt = prompt
      .replace(/[;/#?&]+/g, ', ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 220);
    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(
      cleanPrompt
    )}?width=900&height=600&nologo=true&model=flux&seed=${seed}`;

    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt > 0) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(13000) });
        const mime = res.headers.get('content-type') || 'image/jpeg';
        if (!res.ok || !mime.startsWith('image/')) {
          continue;
        }
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.byteLength < 2048) continue;
        return { buffer: buf, mimeType: mime, providerLabel: 'Pollinations FLUX' };
      } catch {
        // Retry once on transient error if budget permits
      }
    }
    return null;
  }

  async generateAndStoreRecipeImage(
    request: GenerateDishImageRequest
  ): Promise<GeneratedDishImageResult | null> {
    if (!this.storage.writeObject) return null;
    const prompt = this.buildPrompt(request);
    const seed = seedFromId(request.recipeId);

    const candidate = await firstSuccessful([
      this.tryGeminiImage(prompt),
      ...(env.hfApiToken ? [this.tryHuggingFace(prompt)] : []),
      this.tryPollinations(prompt, seed),
    ]);

    if (!candidate) {
      logStructured('WARN', 'Real-time AI image generation returned no candidate', {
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
