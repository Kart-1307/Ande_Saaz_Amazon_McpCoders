import {
  BedrockRuntimeClient,
  ConverseCommand,
} from '@aws-sdk/client-bedrock-runtime';
import { z } from 'zod';
import { env } from '../../config/env.js';
import type { StructuredRecipe } from '../../types/recipe.js';
import type {
  ClarificationMergeOptions,
  ExtractionRequest,
  ExtractionResult,
  IRecipeExtractionService,
} from './recipeExtractionInterface.js';

const VAGUE_PHRASES = [
  'some',
  'a little',
  'little',
  'bit',
  'a bit',
  'pinch',
  'a pinch',
  'handful',
  'a handful',
  'konjam',
  'thoda',
  'thoda sa',
  'oru kai alavu',
  'kai alavu',
  'as needed',
  'to taste',
  'enough',
  'few',
  'a few',
  'approx',
  'approximately',
  'not specified',
  'unstated',
];

const VAGUE_REGEX = new RegExp(
  `\\b(?:${VAGUE_PHRASES.sort((a, b) => b.length - a.length)
    .map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|')})\\b`,
  'i'
);

const WRITTEN_NUMBERS = new Set([
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'half',
  'quarter',
  'dozen',
  'oru',
  'rendu',
  'moonu',
  'naalu',
  'anju',
  'aru',
  'ezhu',
  'ettu',
  'pathu',
  'arai',
  'kaal',
  'ek',
  'do',
  'teen',
  'chaar',
  'paanch',
  'aadha',
  'pao',
]);

const MEASUREMENT_UNITS = new Set([
  'tbsp',
  'tablespoon',
  'tablespoons',
  'tsp',
  'teaspoon',
  'teaspoons',
  'cup',
  'cups',
  'ml',
  'l',
  'liter',
  'liters',
  'litre',
  'litres',
  'g',
  'gm',
  'gms',
  'gram',
  'grams',
  'kg',
  'oz',
  'ounce',
  'ounces',
  'lb',
  'lbs',
  'pound',
  'pounds',
  'minute',
  'minutes',
  'min',
  'mins',
  'hour',
  'hours',
  'hr',
  'hrs',
  'second',
  'seconds',
  'sec',
  'secs',
  'celsius',
  'fahrenheit',
]);

export const structuredRecipeSchema = z.object({
  dishName: z.string().min(1),
  summary: z.string().default('Traditional spoken family recipe preserved verbatim.'),
  suggestedCategory: z
    .enum([
      'Curries & Gravies',
      'Sweets & Halwa',
      'Dal & Lentils',
      'Breakfast & Snacks',
      'Beverages & Filter Coffee',
      'Pickles & Chutneys',
      'Rice & Biryani',
      'Other Family Classics',
    ])
    .nullable()
    .optional(),
  imagePrompt: z.string().nullable().optional(),
  ingredients: z
    .array(
      z.object({
        name: z.string().min(1),
        group: z.string().nullable().optional(),
        spokenQuantity: z.string().default('not specified'),
        beginnerEstimate: z.string().nullable().optional(),
        isVague: z.boolean().default(true),
        provenance: z.enum(['explicit', 'ai_organized']).default('explicit'),
      })
    )
    .default([]),
  steps: z
    .array(
      z.object({
        stepNumber: z.number().int().min(1),
        instruction: z.string().min(1),
        sensoryCues: z.array(z.string()).default([]),
        explicitTiming: z.string().nullable().default(null),
        beginnerTimingHint: z.string().nullable().optional(),
        provenance: z.enum(['explicit', 'ai_organized']).default('explicit'),
      })
    )
    .default([]),
  cookingTips: z.array(z.string()).default([]),
  culturalExpressions: z
    .array(
      z.object({
        phrase: z.string().min(1),
        meaning: z.string().min(1),
      })
    )
    .default([]),
  bilingualGlosses: z
    .array(
      z.object({
        originalPhrase: z.string().min(1),
        englishMeaning: z.string().min(1),
        language: z.string().nullable().optional(),
      })
    )
    .optional(),
  aiOrganizedNotes: z.array(z.string()).default([]),
  missingInformation: z.array(z.string()).default([]),
});

const VALID_CATEGORIES = [
  'Curries & Gravies',
  'Sweets & Halwa',
  'Dal & Lentils',
  'Breakfast & Snacks',
  'Beverages & Filter Coffee',
  'Pickles & Chutneys',
  'Rice & Biryani',
  'Other Family Classics',
] as const;

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => (typeof item === 'string' ? item.trim() : '')).filter(Boolean);
}

/**
 * Normalizes minor LLM JSON shape variations (e.g. missing optional gloss fields or
 * alias keys) before strict schema validation so transient format quirks never discard valid extractions.
 */
export function parseStructuredRecipeCandidate(raw: unknown): StructuredRecipe {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;

  const rawCat = typeof obj.suggestedCategory === 'string' ? obj.suggestedCategory.trim().toLowerCase() : '';
  const suggestedCategory =
    VALID_CATEGORIES.find((c) => c.toLowerCase() === rawCat) ?? null;

  const ingredients = Array.isArray(obj.ingredients)
    ? obj.ingredients
        .map((item) => {
          const rec = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
          const name = typeof rec.name === 'string' ? rec.name.trim() : '';
          if (!name) return null;
          return {
            name,
            group:
              typeof rec.group === 'string' && rec.group.trim()
                ? rec.group.trim()
                : null,
            spokenQuantity:
              typeof rec.spokenQuantity === 'string' && rec.spokenQuantity.trim()
                ? rec.spokenQuantity.trim()
                : 'not specified',
            beginnerEstimate:
              typeof rec.beginnerEstimate === 'string' && rec.beginnerEstimate.trim()
                ? rec.beginnerEstimate.trim()
                : null,
            isVague: typeof rec.isVague === 'boolean' ? rec.isVague : true,
            provenance: rec.provenance === 'ai_organized' ? 'ai_organized' : 'explicit',
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
    : [];

  const steps = Array.isArray(obj.steps)
    ? obj.steps
        .map((item, idx) => {
          const rec = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
          const instruction =
            typeof rec.instruction === 'string' ? rec.instruction.trim() : '';
          if (!instruction) return null;
          const stepNumber =
            typeof rec.stepNumber === 'number' && Number.isFinite(rec.stepNumber) && rec.stepNumber >= 1
              ? Math.floor(rec.stepNumber)
              : idx + 1;
          return {
            stepNumber,
            instruction,
            sensoryCues: asStringArray(rec.sensoryCues),
            explicitTiming:
              typeof rec.explicitTiming === 'string' && rec.explicitTiming.trim()
                ? rec.explicitTiming.trim()
                : null,
            beginnerTimingHint:
              typeof rec.beginnerTimingHint === 'string' && rec.beginnerTimingHint.trim()
                ? rec.beginnerTimingHint.trim()
                : null,
            provenance: rec.provenance === 'ai_organized' ? 'ai_organized' : 'explicit',
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
    : [];

  const culturalExpressions = Array.isArray(obj.culturalExpressions)
    ? obj.culturalExpressions
        .map((item) => {
          const rec = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
          const phrase =
            typeof rec.phrase === 'string'
              ? rec.phrase.trim()
              : typeof rec.originalPhrase === 'string'
              ? rec.originalPhrase.trim()
              : '';
          const meaning =
            typeof rec.meaning === 'string'
              ? rec.meaning.trim()
              : typeof rec.englishMeaning === 'string'
              ? rec.englishMeaning.trim()
              : typeof rec.translation === 'string'
              ? rec.translation.trim()
              : '';
          return phrase && meaning ? { phrase, meaning } : null;
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
    : [];

  const bilingualGlosses = Array.isArray(obj.bilingualGlosses)
    ? obj.bilingualGlosses
        .map((item) => {
          const rec = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
          const originalPhrase =
            typeof rec.originalPhrase === 'string'
              ? rec.originalPhrase.trim()
              : typeof rec.phrase === 'string'
              ? rec.phrase.trim()
              : typeof rec.term === 'string'
              ? rec.term.trim()
              : '';
          const englishMeaning =
            typeof rec.englishMeaning === 'string'
              ? rec.englishMeaning.trim()
              : typeof rec.meaning === 'string'
              ? rec.meaning.trim()
              : typeof rec.translation === 'string'
              ? rec.translation.trim()
              : '';
          const language =
            typeof rec.language === 'string' && rec.language.trim() ? rec.language.trim() : null;
          return originalPhrase && englishMeaning
            ? { originalPhrase, englishMeaning, language }
            : null;
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
    : undefined;

  return structuredRecipeSchema.parse({
    dishName:
      typeof obj.dishName === 'string' && obj.dishName.trim()
        ? obj.dishName.trim()
        : 'Untitled Family Recipe',
    summary:
      typeof obj.summary === 'string' && obj.summary.trim()
        ? obj.summary.trim()
        : 'Traditional spoken family recipe preserved verbatim.',
    suggestedCategory,
    imagePrompt:
      typeof obj.imagePrompt === 'string' && obj.imagePrompt.trim()
        ? obj.imagePrompt.trim()
        : null,
    ingredients,
    steps,
    cookingTips: asStringArray(obj.cookingTips),
    culturalExpressions,
    bilingualGlosses,
    aiOrganizedNotes: asStringArray(obj.aiOrganizedNotes),
    missingInformation: asStringArray(obj.missingInformation),
  });
}

export const EXTRACTION_SYSTEM_PROMPT = `You are Andaaz Se, a culinary heritage archivist preserving spoken family recipes with strict epistemic honesty PLUS a practical Beginner Cook Guide.

Convert the oral recipe transcript into a single valid JSON object matching StructuredRecipe:
{
  "dishName": string,
  "summary": string,
  "suggestedCategory": "Curries & Gravies" | "Sweets & Halwa" | "Dal & Lentils" | "Breakfast & Snacks" | "Beverages & Filter Coffee" | "Pickles & Chutneys" | "Rice & Biryani" | "Other Family Classics",
  "imagePrompt": string,
  "ingredients": [{ "name": string, "group": string | null, "spokenQuantity": string, "beginnerEstimate": string | null, "isVague": boolean, "provenance": "explicit" | "ai_organized" }],
  "steps": [{ "stepNumber": number, "instruction": string, "sensoryCues": string[], "explicitTiming": string | null, "beginnerTimingHint": string | null, "provenance": "explicit" | "ai_organized" }],
  "cookingTips": string[],
  "culturalExpressions": [{ "phrase": string, "meaning": string }],
  "bilingualGlosses": [{ "originalPhrase": string, "englishMeaning": string, "language": string | null }],
  "aiOrganizedNotes": string[],
  "missingInformation": string[]
}

CRITICAL ANTI-HALLUCINATION + BEGINNER HELPER RULES:
1. NEVER invent numeric measurements in spokenQuantity or explicitTiming unless those exact numbers/units were spoken verbatim.
2. When the speaker uses qualitative/vague quantities ('some', 'a little', 'konjam', 'thoda sa', 'oru naalu slice', 'oru kai alavu', 'pinch', 'to taste') or omits a quantity, set isVague: true and put the exact spoken phrase or "not specified" in spokenQuantity.
3. Group ingredients cleanly when the dish has stages (e.g. "Marinade", "Tempering & Whole Spices", "Gravy & Garnish") or leave group null for simple dishes.
4. ALWAYS provide a practical calibrated estimate in "beginnerEstimate" for every ingredient (especially vague or unstated ones!), scaled sensibly to the dish batch size (prefix with "~").
5. Format spoken durations in "explicitTiming" cleanly with readable numerals/units (e.g. "1 hour", "5–6 mins", "30–45 mins" instead of phonetic Tamil/Hindi transliterations like "5 டு 6 மினிட்ஸ்"). Set explicitTiming to null unless spoken; when null, provide a helpful estimate in "beginnerTimingHint".
6. Provide a vivid, specific "imagePrompt" (1 sentence, editorial overhead food photography, authentic vessel, NO text/watermarks) tailored strictly to the dish (e.g. South Indian rice congee in an earthen bowl, not generic dosa/idli).
7. Capture sensory cues in sensoryCues, avoid duplicate phrases across culturalExpressions and bilingualGlosses, and put unstated details in missingInformation.
8. Return ONLY raw JSON with no markdown commentary.`;

export const AUDIT_SYSTEM_PROMPT = `You are an anti-hallucination auditor verifying a StructuredRecipe JSON against the original spoken transcript.

1. Check every spokenQuantity against the transcript. Replace any numeric measurement not spoken verbatim with "not specified" and set isVague: true.
2. Ensure every vague spoken term (some, a little, konjam, thoda sa, handful, not specified, to taste) has isVague: true.
3. Clear explicitTiming to null if not spoken in the transcript; keep spoken timings clean ("5–6 mins", "1 hour").
4. Keep "beginnerEstimate", "beginnerTimingHint", ingredient "group", "imagePrompt", and "suggestedCategory" populated and calibrated separate from verbatim spoken truth.
5. Ensure unstated heat level, implied sweeteners, and omitted quantities appear in missingInformation.
6. Return ONLY valid JSON matching StructuredRecipe.`;

export const CLARIFICATION_SYSTEM_PROMPT = `You are Andaaz Se updating an existing StructuredRecipe using a follow-up voice clarification.
Merge ONLY details explicitly spoken in the clarification transcript into spokenQuantity/steps/explicitTiming, update beginnerEstimate/beginnerTimingHint accordingly, remove items from missingInformation ONLY if answered, and NEVER invent numbers in spoken fields. Return ONLY valid JSON matching StructuredRecipe.`;

function extractNumberTokens(text: string): string[] {
  return text.toLowerCase().match(/\b\d+(?:\.\d+|\/\d+)?\b/g) || [];
}

function extractWordTokens(text: string): Set<string> {
  return new Set(text.toLowerCase().match(/\b[a-z]+\b/g) || []);
}

function hasUnspokenMeasurement(
  phrase: string,
  transcriptNumbers: Set<string>,
  transcriptWords: Set<string>
): boolean {
  const nums = extractNumberTokens(phrase);
  if (nums.length > 0 && !nums.every((n) => transcriptNumbers.has(n))) {
    return true;
  }

  const words = extractWordTokens(phrase);
  const writtenInPhrase = [...words].filter((w) => WRITTEN_NUMBERS.has(w));
  const unitsInPhrase = [...words].filter((w) => MEASUREMENT_UNITS.has(w));

  if (writtenInPhrase.length > 0 && unitsInPhrase.length > 0) {
    const allPresent =
      writtenInPhrase.every((w) => transcriptWords.has(w)) &&
      unitsInPhrase.every((u) => transcriptWords.has(u));
    if (!allPresent) return true;
  } else if (unitsInPhrase.length > 0 && !unitsInPhrase.every((u) => transcriptWords.has(u))) {
    return true;
  }

  return false;
}

export function auditStructuredRecipeDeterministically(
  recipe: StructuredRecipe,
  rawTranscript: string
): StructuredRecipe {
  const transcriptNumbers = new Set(extractNumberTokens(rawTranscript));
  const transcriptWords = extractWordTokens(rawTranscript);
  const extraMissing: string[] = [];

  const auditedIngredients = recipe.ingredients.map((ing) => {
    let qty = (ing.spokenQuantity || 'not specified').trim();
    let isVague = ing.isVague;

    if (hasUnspokenMeasurement(qty, transcriptNumbers, transcriptWords)) {
      extraMissing.push(`Exact quantity for ${ing.name} was not stated in the original audio.`);
      qty = 'not specified';
      isVague = true;
    }

    const qtyWords = extractWordTokens(qty);
    const hasNumber =
      extractNumberTokens(qty).length > 0 || [...qtyWords].some((w) => WRITTEN_NUMBERS.has(w));
    if (VAGUE_REGEX.test(qty) || !hasNumber) {
      isVague = true;
    }

    return {
      name: ing.name.trim(),
      group: ing.group?.trim() || null,
      spokenQuantity: qty,
      beginnerEstimate: ing.beginnerEstimate?.trim() || null,
      isVague,
      provenance: ing.provenance,
    };
  });

  const auditedSteps = recipe.steps.map((step, idx) => {
    const stepNumber = idx + 1;
    let explicitTiming = step.explicitTiming;
    if (explicitTiming && hasUnspokenMeasurement(explicitTiming, transcriptNumbers, transcriptWords)) {
      explicitTiming = null;
      extraMissing.push(`Exact timing for step ${stepNumber} was not stated in the original audio.`);
    }

    const stepNums = extractNumberTokens(step.instruction);
    if (stepNums.length > 0 && !stepNums.every((n) => transcriptNumbers.has(n))) {
      extraMissing.push(
        `Step ${stepNumber} references numeric details not found verbatim in the original audio.`
      );
    }

    return {
      stepNumber,
      instruction: step.instruction.trim(),
      sensoryCues: step.sensoryCues.map((c) => c.trim()).filter(Boolean),
      explicitTiming,
      beginnerTimingHint: step.beginnerTimingHint?.trim() || null,
      provenance: step.provenance,
    };
  });

  const combinedMissing: string[] = [];
  const seen = new Set<string>();
  for (const item of [...recipe.missingInformation, ...extraMissing]) {
    const cleaned = item.trim();
    if (cleaned && !seen.has(cleaned.toLowerCase())) {
      seen.add(cleaned.toLowerCase());
      combinedMissing.push(cleaned);
    }
  }

  return {
    dishName: recipe.dishName.trim(),
    summary: recipe.summary.trim(),
    suggestedCategory: recipe.suggestedCategory ?? null,
    imagePrompt: recipe.imagePrompt?.trim() || null,
    ingredients: auditedIngredients,
    steps: auditedSteps,
    cookingTips: recipe.cookingTips,
    culturalExpressions: recipe.culturalExpressions,
    bilingualGlosses: recipe.bilingualGlosses,
    aiOrganizedNotes: recipe.aiOrganizedNotes,
    missingInformation: combinedMissing,
  };
}

export function stripJsonFences(raw: string): string {
  let text = raw.trim();
  if (text.startsWith('```')) {
    text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  }
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start !== -1 && end !== -1 && end >= start) {
    return text.slice(start, end + 1);
  }
  return text;
}

export class BedrockExtractionService implements IRecipeExtractionService {
  private readonly client: BedrockRuntimeClient;
  private readonly modelId: string;

  constructor(modelId = env.bedrockModelId, region = env.awsRegion) {
    this.modelId = modelId;
    this.client = new BedrockRuntimeClient({ region });
  }

  private async invokeJson(systemPrompt: string, userPrompt: string): Promise<StructuredRecipe> {
    const resp = await this.client.send(
      new ConverseCommand({
        modelId: this.modelId,
        system: [{ text: systemPrompt }],
        messages: [{ role: 'user', content: [{ text: userPrompt }] }],
        inferenceConfig: { temperature: 0.1, maxTokens: 2048 },
      })
    );

    const textParts = (resp.output?.message?.content || [])
      .map((block) => ('text' in block && typeof block.text === 'string' ? block.text : ''))
      .filter(Boolean);
    const rawText = textParts.join('\n').trim();
    if (!rawText) {
      throw new Error('Amazon Bedrock returned an empty response.');
    }

    const parsed = JSON.parse(stripJsonFences(rawText));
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

    const pass2Prompt = `Original Spoken Transcript:\n"""\n${request.transcript.trim()}\n"""\n\nDraft StructuredRecipe JSON:\n${JSON.stringify(draft, null, 2)}\n\nAudit and return corrected StructuredRecipe JSON.`;
    const audited = await this.invokeJson(AUDIT_SYSTEM_PROMPT, pass2Prompt);

    return {
      structuredRecipe: auditStructuredRecipeDeterministically(audited, request.transcript),
      isDemo: false,
      notice: `Extracted & audited via Amazon Bedrock (${this.modelId})`,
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

    const auditPrompt = `Combined Spoken Transcripts:\n"""\n${combinedTranscript}\n"""\n\nUpdated StructuredRecipe JSON:\n${JSON.stringify(mergedDraft, null, 2)}\n\nAudit and return corrected StructuredRecipe JSON.`;
    const audited = await this.invokeJson(AUDIT_SYSTEM_PROMPT, auditPrompt);

    return {
      structuredRecipe: auditStructuredRecipeDeterministically(audited, combinedTranscript),
      isDemo: false,
      notice: `Clarification merged & audited via Amazon Bedrock (${this.modelId})`,
    };
  }
}
