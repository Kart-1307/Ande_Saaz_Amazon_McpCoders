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

interface WikiSearchResponse {
  query?: {
    pages?: Record<
      string,
      {
        thumbnail?: {
          source?: string;
        };
      }
    >;
  };
}

function extFromMime(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes('png')) return 'png';
  if (lower.includes('webp')) return 'webp';
  return 'jpg';
}

/**
 * Generates or fetches a dish-specific photograph and archives it once in Amazon S3 / local storage.
 * Cascade order: Gemini Image API (if quota/billing active) -> Hugging Face FLUX (if HF_API_TOKEN)
 * -> Pollinations FLUX (free no-key) -> Wikipedia food photo lookup.
 */
export class RecipeImageService implements IRecipeImageService {
  constructor(private readonly storage: AudioStorageService) {}

  buildPrompt(request: GenerateDishImageRequest): string {
    if (request.imagePrompt && request.imagePrompt.trim().length > 12) {
      return request.imagePrompt.trim();
    }
    const keyIngs = (request.ingredients || []).slice(0, 4).join(', ');
    const ingClause = keyIngs ? ` featuring ${keyIngs}` : '';
    return `Warm natural-light editorial overhead food photography of homemade Indian "${request.dishName}"${ingClause}, served in an authentic traditional vessel on a rustic wooden kitchen table, appetizing textures, crisp focus, no text or watermarks.`;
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
          signal: AbortSignal.timeout(12000),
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
        // Cascade cleanly to next provider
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
          signal: AbortSignal.timeout(15000),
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
    prompt: string
  ): Promise<{ buffer: Buffer; mimeType: string; providerLabel: string } | null> {
    try {
      const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(
        prompt
      )}?width=900&height=600&nologo=true&model=flux`;
      const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
      const mime = res.headers.get('content-type') || 'image/jpeg';
      if (!res.ok || !mime.startsWith('image/')) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.byteLength < 2048) return null;
      return { buffer: buf, mimeType: mime, providerLabel: 'Pollinations FLUX' };
    } catch {
      return null;
    }
  }

  private async tryWikipediaFoodPhoto(
    dishName: string
  ): Promise<{ buffer: Buffer; mimeType: string; providerLabel: string } | null> {
    try {
      const cleanName = dishName.replace(/\([^)]*\)/g, '').trim();
      const apiUrl = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
        `${cleanName} dish food`
      )}&gsrlimit=3&prop=pageimages&pithumbsize=900&format=json`;
      const searchRes = await fetch(apiUrl, { signal: AbortSignal.timeout(8000) });
      if (!searchRes.ok) return null;

      const data = (await searchRes.json()) as WikiSearchResponse;
      const pages = Object.values(data.query?.pages || {});
      const thumbUrl = pages.find((p) => p.thumbnail?.source)?.thumbnail?.source;
      if (!thumbUrl) return null;

      const imgRes = await fetch(thumbUrl, { signal: AbortSignal.timeout(8000) });
      const mime = imgRes.headers.get('content-type') || 'image/jpeg';
      if (!imgRes.ok || !mime.startsWith('image/')) return null;
      const buf = Buffer.from(await imgRes.arrayBuffer());
      if (buf.byteLength < 2048) return null;
      return { buffer: buf, mimeType: mime, providerLabel: 'Wikimedia Commons Food Photo' };
    } catch {
      return null;
    }
  }

  async generateAndStoreRecipeImage(
    request: GenerateDishImageRequest
  ): Promise<GeneratedDishImageResult | null> {
    if (!this.storage.writeObject) return null;
    const prompt = this.buildPrompt(request);

    const candidate =
      (await this.tryGeminiImage(prompt)) ||
      (await this.tryHuggingFace(prompt)) ||
      (await this.tryPollinations(prompt)) ||
      (await this.tryWikipediaFoodPhoto(request.dishName));

    if (!candidate) {
      logStructured('WARN', 'No dynamic dish image generated; using frontend category visual', {
        recipeId: request.recipeId,
        dishName: request.dishName,
      });
      return null;
    }

    const ext = extFromMime(candidate.mimeType);
    const key = `recipe-images/user-${request.userId}/${request.recipeId}.${ext}`;
    await this.storage.writeObject(key, candidate.buffer, candidate.mimeType);

    logStructured('INFO', 'Stored generated recipe cover image', {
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
