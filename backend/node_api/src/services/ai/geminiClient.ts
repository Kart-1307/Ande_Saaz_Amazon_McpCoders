import { env } from '../../config/env.js';

const INLINE_AUDIO_LIMIT_BYTES = 15 * 1024 * 1024;
const GEMINI_API_ORIGIN = 'https://generativelanguage.googleapis.com';

interface GeminiPart {
  text?: string;
}

interface GeminiGenerateResponse {
  candidates?: Array<{
    content?: {
      parts?: GeminiPart[];
    };
  }>;
  error?: { message?: string };
}

interface GeminiFileUploadResponse {
  file?: {
    name?: string;
    uri?: string;
    mimeType?: string;
    state?: string;
  };
  error?: { message?: string };
}

function requireGeminiKey(): string {
  const key = env.geminiApiKey.trim();
  if (!key) {
    throw new Error(
      'GEMINI_API_KEY is not configured in backend/node_api/.env. Add a free Google AI Studio key and restart the Node API.'
    );
  }
  return key;
}

export interface GeminiGenerateOptions {
  parts: Array<Record<string, unknown>>;
  systemInstruction?: string;
  jsonMode?: boolean;
  temperature?: number;
  modelOverride?: string;
}

/**
 * Calls Google Gemini generateContent via native fetch using server-side credentials.
 */
export async function generateWithGemini(options: GeminiGenerateOptions): Promise<string> {
  const key = requireGeminiKey();
  const primaryModel = (options.modelOverride || env.geminiModel).trim() || 'gemini-3.5-flash-lite';
  const candidateModels = [...new Set([primaryModel, 'gemini-3.5-flash-lite', 'gemini-3.5-flash'])];

  const payload: Record<string, unknown> = {
    contents: [{ role: 'user', parts: options.parts }],
    generationConfig: {
      temperature: options.temperature ?? 0.1,
      ...(options.jsonMode ? { responseMimeType: 'application/json' } : {}),
    },
  };

  if (options.systemInstruction) {
    payload.systemInstruction = { parts: [{ text: options.systemInstruction }] };
  }

  let lastError: Error | null = null;
  for (let i = 0; i < candidateModels.length; i++) {
    const model = candidateModels[i];
    const url = `${GEMINI_API_ORIGIN}/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(key)}`;

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = (await res.json()) as GeminiGenerateResponse;
    if (res.ok) {
      const text = (data.candidates?.[0]?.content?.parts || [])
        .map((part) => part.text || '')
        .join('\n')
        .trim();

      if (!text) {
        throw new Error('Gemini returned an empty response.');
      }
      return text;
    }

    lastError = new Error(data.error?.message || `Gemini API failed with HTTP ${res.status}`);
    const transientOrDeprecated = res.status === 503 || res.status === 429 || res.status === 404;
    if (!transientOrDeprecated || i === candidateModels.length - 1) {
      throw lastError;
    }
  }

  throw lastError || new Error('Gemini API call failed.');
}

async function uploadAudioToGeminiFiles(
  audioBuffer: Buffer,
  mimeType: string
): Promise<{ name: string; uri: string }> {
  const key = requireGeminiKey();
  const boundary = `----AndaazSeBoundary${Date.now().toString(16)}`;
  const metadataJson = JSON.stringify({ file: { mimeType } });

  const headerPart = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadataJson}\r\n` +
      `--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`,
    'utf8'
  );
  const footerPart = Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8');
  const body = Buffer.concat([headerPart, audioBuffer, footerPart]);

  const res = await fetch(
    `${GEMINI_API_ORIGIN}/upload/v1beta/files?uploadType=multipart&key=${encodeURIComponent(key)}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );

  const data = (await res.json()) as GeminiFileUploadResponse;
  if (!res.ok || !data.file?.uri || !data.file?.name) {
    throw new Error(data.error?.message || `Gemini File upload failed with HTTP ${res.status}`);
  }

  return { name: data.file.name, uri: data.file.uri };
}

async function deleteGeminiFile(fileName: string): Promise<void> {
  const key = env.geminiApiKey.trim();
  if (!key) return;
  try {
    await fetch(
      `${GEMINI_API_ORIGIN}/v1beta/${fileName}?key=${encodeURIComponent(key)}`,
      { method: 'DELETE' }
    );
  } catch {
    // Best-effort temporary media cleanup
  }
}

/**
 * Transcribes raw audio bytes via Gemini inlineData (<=15 MB) or the Gemini Files API (>15 MB).
 */
export async function generateAudioPromptWithGemini(
  audioBuffer: Buffer,
  mimeType: string,
  promptText: string,
  modelOverride?: string
): Promise<string> {
  const baseMime = mimeType.split(';')[0].trim() || 'audio/webm';

  if (audioBuffer.byteLength <= INLINE_AUDIO_LIMIT_BYTES) {
    return generateWithGemini({
      parts: [
        {
          inlineData: {
            mimeType: baseMime,
            data: audioBuffer.toString('base64'),
          },
        },
        { text: promptText },
      ],
      temperature: 0.05,
      modelOverride,
    });
  }

  const uploaded = await uploadAudioToGeminiFiles(audioBuffer, baseMime);
  try {
    return await generateWithGemini({
      parts: [
        {
          fileData: {
            mimeType: baseMime,
            fileUri: uploaded.uri,
          },
        },
        { text: promptText },
      ],
      temperature: 0.05,
      modelOverride,
    });
  } finally {
    await deleteGeminiFile(uploaded.name);
  }
}
