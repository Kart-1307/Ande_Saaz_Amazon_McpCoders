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
import {
  generateAudioPromptWithGemini,
  generateWithGemini,
} from './geminiClient.js';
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

/**
 * Multimodal speech-to-text transcription using Google Gemini over real audio read from S3 / storage.
 */
export class GeminiTranscriptionService implements ITranscriptionService {
  constructor(private readonly storage: AudioStorageService) {}

  async transcribe(request: TranscriptionRequest): Promise<TranscriptionResult> {
    if (!this.storage.readObjectBuffer) {
      throw new Error('Configured audio storage backend does not support server-side buffer reads.');
    }

    const audioBuffer = await this.storage.readObjectBuffer(request.audioS3Key);
    if (!audioBuffer.byteLength) {
      throw new Error('Recorded audio file is empty.');
    }

    const languageInstruction =
      request.languageMode === 'ta-IN'
        ? 'Tamil and Indian English (ta-IN / Tanglish)'
        : request.languageMode === 'hi-IN'
        ? 'Hindi and Indian English (hi-IN / Hinglish)'
        : request.languageMode === 'auto'
        ? 'automatically detect Indian spoken languages (English, Tamil, Hindi, mixed vernacular)'
        : 'Indian English with native culinary phrases (en-IN)';

    const prompt = [
      'Transcribe the ENTIRE spoken recipe recording from start to finish accurately and completely—never skip, summarize, or omit any ingredient, seasoning, tempering spice, garnish, step, timing, heat level, or cooking tip.',
      `Expected language mode: ${languageInstruction}.`,
      request.titleHint ? `Context dish name hint: ${request.titleHint}.` : null,
      `Speaker: ${request.speakerName}.`,
      'SCRIPT & LOANWORD RULE: When the speaker says English words inside Tamil or Hindi sentences (for example "salt", "oil", "water", "onion", "tomato", "noodles", "spoon", "cup", "pan", "cooker", "minutes"), write those English words in standard English Latin spelling ("salt", "oil", "spoon"), NEVER phonetically transliterated into Tamil or Devanagari script (never write "சால்ட்", "ஆயில்", "ஸ்பூன்"). Write native Tamil/Hindi words cleanly in proper native script or colloquial form.',
      'Preserve qualitative culinary terms verbatim (such as "some", "a little", "konjam", "thoda sa", "oru kai alavu", "கொஞ்சம்", "தேவையான அளவு", "as needed", "to taste") and never convert vague quantities into invented numbers.',
      'Return ONLY the spoken transcript plain text with no timestamps or markdown.',
    ]
      .filter(Boolean)
      .join(' ');

    const transcript = (
      await generateAudioPromptWithGemini(
        audioBuffer,
        request.audioMimeType,
        prompt,
        env.geminiAudioModel
      )
    ).trim();

    if (!transcript) {
      throw new Error('Gemini transcription returned empty text.');
    }

    return {
      transcript,
      isDemo: false,
      notice: `Transcribed via Gemini Multimodal Audio (${env.geminiAudioModel})`,
      providerLabel: `Google Gemini (${env.geminiAudioModel})`,
      detectedLanguage: request.languageMode,
      sampleKey: 'gemini-audio',
    };
  }
}

/**
 * Two-pass grounded recipe extraction and anti-hallucination audit powered by Google Gemini.
 */
export class GeminiExtractionService implements IRecipeExtractionService {
  private async invokeJson(systemPrompt: string, userPrompt: string): Promise<StructuredRecipe> {
    const raw = await generateWithGemini({
      systemInstruction: systemPrompt,
      parts: [{ text: userPrompt }],
      jsonMode: true,
      temperature: 0.1,
    });
    const parsed = JSON.parse(stripJsonFences(raw));
    return parseStructuredRecipeCandidate(parsed);
  }

  async extract(request: ExtractionRequest): Promise<ExtractionResult> {
    const context = [
      `Language Mode: ${request.languageMode}`,
      `Category: ${request.category}`,
      `Speaker: ${request.speakerName}`,
      request.titleHint ? `Optional Dish Title Hint: ${request.titleHint}` : null,
    ]
      .filter(Boolean)
      .join('\n');

    const pass1Prompt = `${context}\n\nRaw Spoken Transcript:\n"""\n${request.transcript.trim()}\n"""\n\nExtract the StructuredRecipe JSON strictly following all anti-hallucination rules.`;
    const draft = await this.invokeJson(EXTRACTION_SYSTEM_PROMPT, pass1Prompt);

    let audited = draft;
    if (!env.fastSinglePass) {
      const pass2Prompt = `Original Spoken Transcript:\n"""\n${request.transcript.trim()}\n"""\n\nDraft StructuredRecipe JSON:\n${JSON.stringify(draft, null, 2)}\n\nAudit and return corrected StructuredRecipe JSON.`;
      audited = await this.invokeJson(AUDIT_SYSTEM_PROMPT, pass2Prompt);
    }

    return {
      structuredRecipe: auditStructuredRecipeDeterministically(audited, request.transcript),
      isDemo: false,
      notice: `Extracted & audited via Gemini (${env.geminiModel}) (${
        env.fastSinglePass ? 'single-pass + deterministic audit' : '2-pass audit'
      })`,
    };
  }

  async mergeClarification(
    existing: StructuredRecipe,
    clarificationTranscript: string,
    options?: ClarificationMergeOptions
  ): Promise<ExtractionResult> {
    const combinedTranscript = `${options?.originalTranscript || ''}\n\n[Clarification]: ${clarificationTranscript}`.trim();

    const mergePrompt = `Language Mode: ${options?.languageMode || 'en-IN'}\n\nExisting StructuredRecipe JSON:\n${JSON.stringify(existing, null, 2)}\n\nFollow-Up Spoken Clarification:\n"""\n${clarificationTranscript.trim()}\n"""\n\nMerge into StructuredRecipe JSON.`;
    const mergedDraft = await this.invokeJson(CLARIFICATION_SYSTEM_PROMPT, mergePrompt);

    let audited = mergedDraft;
    if (!env.fastSinglePass) {
      const auditPrompt = `Combined Spoken Transcripts:\n"""\n${combinedTranscript}\n"""\n\nUpdated StructuredRecipe JSON:\n${JSON.stringify(mergedDraft, null, 2)}\n\nAudit and return corrected StructuredRecipe JSON.`;
      audited = await this.invokeJson(AUDIT_SYSTEM_PROMPT, auditPrompt);
    }

    return {
      structuredRecipe: auditStructuredRecipeDeterministically(audited, combinedTranscript),
      isDemo: false,
      notice: `Clarification merged & audited via Gemini (${env.geminiModel})`,
    };
  }
}
