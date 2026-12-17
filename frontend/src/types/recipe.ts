export type RecipeStatus =
  | 'AWAITING_UPLOAD'
  | 'TRANSCRIBING'
  | 'EXTRACTING'
  | 'READY'
  | 'FAILED';

export type LanguageMode = 'en-IN' | 'ta-IN' | 'hi-IN' | 'auto';

export type ProvenanceType = 'explicit' | 'ai_organized';

export interface Ingredient {
  name: string;
  spokenQuantity: string;
  isVague: boolean;
  provenance: ProvenanceType;
}

export interface RecipeStep {
  stepNumber: number;
  instruction: string;
  sensoryCues: string[];
  explicitTiming: string | null;
  provenance: ProvenanceType;
}

export interface CulturalExpression {
  phrase: string;
  meaning: string;
}

export interface BilingualGloss {
  originalPhrase: string;
  englishMeaning: string;
  language?: string | null;
}

export interface StructuredRecipe {
  dishName: string;
  summary: string;
  ingredients: Ingredient[];
  steps: RecipeStep[];
  culturalExpressions: CulturalExpression[];
  bilingualGlosses?: BilingualGloss[];
  aiOrganizedNotes: string[];
  missingInformation: string[];
}

export interface ClarificationHistoryItem {
  clarificationId: string;
  transcript: string;
  addedAt: string;
}

export interface RecipeRecord {
  recipeId: string;
  familyId: string;
  status: RecipeStatus;
  title: string | null;
  speakerName: string;
  languageMode: LanguageMode;
  audioS3Key: string;
  audioMimeType: string;
  audioPlaybackUrl?: string | null;
  transcribeJobName?: string;
  transcriptS3Key?: string | null;
  rawTranscript?: string | null;
  structuredRecipe?: StructuredRecipe | null;
  clarificationHistory?: ClarificationHistoryItem[];
  errorMessage?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RecipeSummary {
  recipeId: string;
  familyId: string;
  status: RecipeStatus;
  title: string;
  speakerName: string;
  languageMode: LanguageMode;
  dishName?: string | null;
  summary?: string | null;
  ingredientCount?: number;
  stepCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateUploadUrlRequest {
  familyId: string;
  fileName: string;
  contentType: string;
  fileSizeBytes: number;
  speakerName: string;
  titleHint?: string;
  languageMode: LanguageMode;
}

export interface CreateUploadUrlResponse {
  recipeId: string;
  uploadUrl: string;
  audioS3Key: string;
  contentType: string;
}

export interface StartProcessResponse {
  recipeId: string;
  status: RecipeStatus;
}

export interface CreateClarifyUrlResponse {
  recipeId: string;
  clarificationId: string;
  uploadUrl: string;
  audioS3Key: string;
  contentType: string;
}

export interface StartClarifyResponse {
  recipeId: string;
  clarificationId: string;
  status: RecipeStatus;
}

export interface ListRecipesResponse {
  items: RecipeSummary[];
}
