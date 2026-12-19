import { env } from '../../config/env.js';
import type { StructuredRecipe } from '../../types/recipe.js';
import type { AudioStorageService } from '../storage/storageInterface.js';
import {
  AUDIT_SYSTEM_PROMPT,
  CLARIFICATION_SYSTEM_PROMPT,
  EXTRACTION_SYSTEM_PROMPT,
  auditStructuredRecipeDeterministically,
  parseStructuredRecipeCandidate,
  stripJsonFences,
} from './bedrockExtractionService.js';
import { GeminiExtractionService } from './geminiAiServices.js';
import type {
  ClarificationMergeOptions,
  ExtractionRequest,
  ExtractionResult,
  IRecipeExtractionService,
} from './recipeExtractionInterface.js';
import type {
  ITranscriptionService,
  TranscriptionRequest,
  TranscriptionResult,
} from './transcriptionInterface.js';

const GROQ_BASE_URL = 'https://api.groq.com/openai/v1';

function extensionForMime(mimeType: string): string {
  const lower = (mimeType || '').toLowerCase();
  if (lower.includes('wav')) return 'wav';
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3';
  if (lower.includes('mp4') || lower.includes('m4a')) return 'm4a';
  if (lower.includes('ogg')) return 'ogg';
  if (lower.includes('flac')) return 'flac';
  return 'webm';
}

function whisperLanguageCode(languageMode: TranscriptionRequest['languageMode']): string | null {
  if (languageMode === 'ta-IN') return 'ta';
  if (languageMode === 'hi-IN') return 'hi';
  if (languageMode === 'en-IN') return 'en';
  return null;
}

async function callGroqChat(systemPrompt: string, userPrompt: string): Promise<string> {
  if (!env.groqApiKey) {
    throw new Error('GROQ_API_KEY is not configured in backend/node_api/.env.');
  }

  const isReasoningModel = env.groqModel.toLowerCase().includes('gpt-oss');

  const sendRequest = async (useJsonMode: boolean) => {
    const bodyPayload: Record<string, unknown> = {
      model: env.groqModel,
      temperature: 0.1,
      max_completion_tokens: 4096,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    };
    if (isReasoningModel) {
      bodyPayload.reasoning_effort = 'low';
    }
    if (useJsonMode) {
      bodyPayload.response_format = { type: 'json_object' };
    }

    return fetch(`${GROQ_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.groqApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(bodyPayload),
    });
  };

  let response = await sendRequest(true);
  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    const isJsonValidateError =
      response.status === 400 && errText.includes('json_validate_failed');

    if (isJsonValidateError) {
      response = await sendRequest(false);
      if (!response.ok) {
        const retryErr = await response.text().catch(() => '');
        throw new Error(
          `Groq Chat API error (${response.status}): ${retryErr || response.statusText}`
        );
      }
    } else {
      throw new Error(`Groq Chat API error (${response.status}): ${errText || response.statusText}`);
    }
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new Error('Groq Chat API returned an empty response.');
  }
  return content;
}

/**
 * Speech-to-text transcription using Groq Whisper (whisper-large-v3) over real audio.
 */
export class GroqTranscriptionService implements ITranscriptionService {
  constructor(private readonly storage: AudioStorageService) {}

  async transcribe(request: TranscriptionRequest): Promise<TranscriptionResult> {
    if (!env.groqApiKey) {
      throw new Error('GROQ_API_KEY is not configured in backend/node_api/.env.');
    }
    if (!this.storage.readObjectBuffer) {
      throw new Error('Configured audio storage backend does not support server-side buffer reads.');
    }

    const audioBuffer = await this.storage.readObjectBuffer(request.audioS3Key);
    if (!audioBuffer.byteLength) {
      throw new Error('Recorded audio file is empty.');
    }

    const ext = extensionForMime(request.audioMimeType);
    const mime = request.audioMimeType || `audio/${ext}`;
    const blob = new Blob([new Uint8Array(audioBuffer)], { type: mime });

    const form = new FormData();
    form.append('file', blob, `recipe.${ext}`);
    form.append('model', env.groqWhisperModel);
    form.append('response_format', 'verbose_json');
    form.append(
      'prompt',
      [
        'Transcribe the entire spoken Indian family recipe completely without skipping ingredients, timings, or steps.',
        request.titleHint ? `Dish hint: ${request.titleHint}.` : null,
        'Write spoken English loanwords (salt, oil, spoon, cup, minutes) in English spelling rather than phonetic Tamil/Devanagari transliteration. Keep qualitative terms like konjam, thoda sa, oru kai alavu, as needed, to taste.',
      ]
        .filter(Boolean)
        .join(' ')
    );

    const lang = whisperLanguageCode(request.languageMode);
    if (lang) {
      form.append('language', lang);
    }

    const response = await fetch(`${GROQ_BASE_URL}/audio/transcriptions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.groqApiKey}`,
      },
      body: form,
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(
        `Groq Whisper API error (${response.status}): ${errText || response.statusText}`
      );
    }

    const data = (await response.json()) as { text?: string; language?: string };
    const transcript = (data.text || '').trim();
    if (!transcript) {
      throw new Error('Groq Whisper returned empty transcript text.');
    }

    return {
      transcript,
      isDemo: false,
      notice: `Transcribed via Groq Whisper (${env.groqWhisperModel})`,
      providerLabel: `Groq Whisper (${env.groqWhisperModel})`,
      detectedLanguage: request.languageMode,
      sampleKey: 'groq-whisper-audio',
    };
  }
}

/**
 * 2-Pass Structured Recipe Extraction + Anti-Hallucination Audit using Groq LLM.
 */
export class GroqExtractionService implements IRecipeExtractionService {
  async extract(request: ExtractionRequest): Promise<ExtractionResult> {
    const pass1Prompt = [
      `Speaker Name: ${request.speakerName}`,
      `Language Mode: ${request.languageMode}`,
      `Dish Hint: ${request.titleHint || 'Infer from transcript if spoken'}`,
      '',
      'Spoken Recipe Transcript:',
      request.transcript,
    ].join('\n');

    let pass1Parsed: StructuredRecipe;
    try {
      const pass1Raw = await callGroqChat(EXTRACTION_SYSTEM_PROMPT, pass1Prompt);
      pass1Parsed = parseStructuredRecipeCandidate(JSON.parse(stripJsonFences(pass1Raw)));
    } catch (err) {
      if (env.geminiApiKey) {
        return new GeminiExtractionService().extract(request);
      }
      throw err;
    }

    const pass2Prompt = [
      'Original Spoken Transcript:',
      request.transcript,
      '',
      'Candidate Structured Recipe JSON:',
      JSON.stringify(pass1Parsed, null, 2),
      '',
      'Audit and return the verified StructuredRecipe JSON.',
    ].join('\n');

    let audited: StructuredRecipe = pass1Parsed;
    if (!env.fastSinglePass) {
      try {
        const pass2Raw = await callGroqChat(AUDIT_SYSTEM_PROMPT, pass2Prompt);
        audited = parseStructuredRecipeCandidate(JSON.parse(stripJsonFences(pass2Raw)));
      } catch {
        audited = pass1Parsed;
      }
    }

    const finalStructured = auditStructuredRecipeDeterministically(audited, request.transcript);
    return {
      structuredRecipe: finalStructured,
      isDemo: false,
      notice: `Extracted via Groq (${env.groqModel}) with ${
        env.fastSinglePass ? 'single-pass + deterministic audit' : '2-pass anti-hallucination audit'
      }`,
    };
  }

  async mergeClarification(
    existing: StructuredRecipe,
    clarificationTranscript: string,
    options?: ClarificationMergeOptions
  ): Promise<ExtractionResult> {
    const combinedTranscript = `${options?.originalTranscript || ''}\n\n[Clarification]: ${clarificationTranscript}`.trim();

    const mergePrompt = `Language Mode: ${options?.languageMode || 'en-IN'}\n\nExisting StructuredRecipe JSON:\n${JSON.stringify(existing, null, 2)}\n\nFollow-Up Spoken Clarification:\n"""\n${clarificationTranscript.trim()}\n"""\n\nMerge into StructuredRecipe JSON.`;
    let mergedDraft: StructuredRecipe;
    try {
      const mergedRaw = await callGroqChat(CLARIFICATION_SYSTEM_PROMPT, mergePrompt);
      mergedDraft = parseStructuredRecipeCandidate(JSON.parse(stripJsonFences(mergedRaw)));
    } catch (err) {
      if (env.geminiApiKey) {
        return new GeminiExtractionService().mergeClarification(
          existing,
          clarificationTranscript,
          options
        );
      }
      throw err;
    }

    let audited = mergedDraft;
    if (!env.fastSinglePass) {
      const auditPrompt = `Combined Spoken Transcripts:\n"""\n${combinedTranscript}\n"""\n\nUpdated StructuredRecipe JSON:\n${JSON.stringify(mergedDraft, null, 2)}\n\nAudit and return corrected StructuredRecipe JSON.`;
      const auditedRaw = await callGroqChat(AUDIT_SYSTEM_PROMPT, auditPrompt);
      audited = parseStructuredRecipeCandidate(JSON.parse(stripJsonFences(auditedRaw)));
    }

    return {
      structuredRecipe: auditStructuredRecipeDeterministically(audited, combinedTranscript),
      isDemo: false,
      notice: `Clarification merged & audited via Groq (${env.groqModel})`,
    };
  }
}
