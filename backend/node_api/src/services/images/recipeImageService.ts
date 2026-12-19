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

const MISMATCHED_IMAGE_TERMS = [
  'dosa',
  'idli',
  'thali',
  'vada',
  'uttapam',
  'butter_chicken',
  'tikka',
  'paneer',
  'naan',
  'roti',
  'biryani',
  'samosa',
];

function sanitizeDishSearchQuery(dishName: string): string {
  return dishName
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\bsambhar\b/gi, 'sambar lentil stew')
    .replace(/\bmeen\s*kuzhambu\b/gi, 'South Indian fish curry')
    .replace(/\bmeen\s*kulambu\b/gi, 'South Indian fish curry')
    .replace(/\s+/g, ' ')
    .trim();
}

function isMismatchedThumbnail(urlOrTitle: string, dishName: string): boolean {
  const targetLower = urlOrTitle.toLowerCase();
  const dishLower = dishName.toLowerCase();
  for (const term of MISMATCHED_IMAGE_TERMS) {
    const readable = term.replace(/_/g, ' ');
    if (
      (targetLower.includes(term) || targetLower.includes(readable)) &&
      !dishLower.includes(readable) &&
      !dishLower.includes(term)
    ) {
      return true;
    }
  }
  return false;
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
 * Generates or fetches a dish-specific photograph and archives it once in Amazon S3 / local storage.
 * Races generative providers in parallel (Gemini Image -> Hugging Face FLUX -> Pollinations FLUX)
 * and falls back to dish-verified Wikimedia lookup with mismatch filtering.
 */
export class RecipeImageService implements IRecipeImageService {
  constructor(private readonly storage: AudioStorageService) {}

  buildPrompt(request: GenerateDishImageRequest): string {
    if (request.imagePrompt && request.imagePrompt.trim().length > 12) {
      return request.imagePrompt.trim();
    }
    const keyIngs = (request.ingredients || []).slice(0, 4).join(', ');
    const ingClause = keyIngs ? ` featuring ${keyIngs}` : '';
    const lowerDish = request.dishName.toLowerCase();
    const exclusion = lowerDish.includes('sambar') || lowerDish.includes('sambhar')
      ? ' Close-up of only the bowl of vegetable lentil sambar stew, NO dosa, NO idli, NO large side plates.'
      : lowerDish.includes('fish') || lowerDish.includes('meen')
      ? ' Clearly recognizable bone-in fish steaks/slices in deep red-brown tamarind curry gravy with curry leaves in a clay pot, NO cream, NO butter chicken.'
      : '';
    return `Warm natural-light editorial overhead food photography of homemade Indian "${request.dishName}"${ingClause}, served in an authentic traditional vessel on a rustic wooden kitchen table, crisp focus, no text or watermarks.${exclusion}`;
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
          signal: AbortSignal.timeout(4000),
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
          signal: AbortSignal.timeout(4500),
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
      const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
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
      const cleanName = sanitizeDishSearchQuery(dishName);
      const apiUrl = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
        `${cleanName} dish food`
      )}&gsrlimit=6&prop=pageimages&pithumbsize=900&format=json`;
      const searchRes = await fetch(apiUrl, { signal: AbortSignal.timeout(3500) });
      if (!searchRes.ok) return null;

      const data = (await searchRes.json()) as WikiSearchResponse & {
        query?: { pages?: Record<string, { title?: string; thumbnail?: { source?: string } }> };
      };
      const pages = Object.values(data.query?.pages || {});
      const matchedPage = pages.find(
        (p) =>
          p.thumbnail?.source &&
          !isMismatchedThumbnail(`${p.title || ''} ${p.thumbnail.source}`, dishName)
      );
      const thumbUrl = matchedPage?.thumbnail?.source;
      if (!thumbUrl) return null;

      const imgRes = await fetch(thumbUrl, { signal: AbortSignal.timeout(3500) });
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

    // Try generative AI providers first (parallel when multiple enabled), then fall back to filtered Wikimedia.
    const generativeCandidate = await firstSuccessful([
      this.tryGeminiImage(prompt),
      ...(env.hfApiToken ? [this.tryHuggingFace(prompt)] : []),
      this.tryPollinations(prompt),
    ]);
    const candidate =
      generativeCandidate || (await this.tryWikipediaFoodPhoto(request.dishName));

    if (!candidate) {
      logStructured('WARN', 'No dynamic dish image generated; using frontend curated visual', {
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
