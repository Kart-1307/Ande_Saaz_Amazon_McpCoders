export type RecipeStatus =
  | 'AWAITING_UPLOAD'
  | 'AUDIO_UPLOADED'
  | 'TRANSCRIPTION_PENDING'
  | 'EXTRACTION_PENDING'
  | 'VERIFICATION_PENDING'
  | 'TRANSCRIBING'
  | 'EXTRACTING'
  | 'READY'
  | 'FAILED';

export type LanguageMode = 'en-IN' | 'ta-IN' | 'hi-IN' | 'auto';

export type RecipeCategory =
  | 'Curries & Gravies'
  | 'Sweets & Halwa'
  | 'Dal & Lentils'
  | 'Breakfast & Snacks'
  | 'Beverages & Filter Coffee'
  | 'Pickles & Chutneys'
  | 'Rice & Biryani'
  | 'Other Family Classics';

export const RECIPE_CATEGORIES: RecipeCategory[] = [
  'Curries & Gravies',
  'Sweets & Halwa',
  'Dal & Lentils',
  'Breakfast & Snacks',
  'Beverages & Filter Coffee',
  'Pickles & Chutneys',
  'Rice & Biryani',
  'Other Family Classics',
];

export type ProvenanceType = 'explicit' | 'ai_organized';

export interface Ingredient {
  name: string;
  group?: string | null;
  spokenQuantity: string;
  beginnerEstimate?: string | null;
  isVague: boolean;
  provenance: ProvenanceType;
}

export interface RecipeStep {
  stepNumber: number;
  instruction: string;
  sensoryCues: string[];
  explicitTiming: string | null;
  beginnerTimingHint?: string | null;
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
  suggestedCategory?: RecipeCategory | null;
  servings?: string | null;
  prepTime?: string | null;
  cookTime?: string | null;
  imagePrompt?: string | null;
  ingredients: Ingredient[];
  steps: RecipeStep[];
  cookingTips: string[];
  culturalExpressions: CulturalExpression[];
  bilingualGlosses?: BilingualGloss[];
  aiOrganizedNotes: string[];
  missingInformation: string[];
}

export interface ProcessingStageItem {
  key:
    | 'AUDIO_UPLOADED'
    | 'TRANSCRIPTION_PENDING'
    | 'EXTRACTION_PENDING'
    | 'VERIFICATION_PENDING'
    | 'READY';
  label: string;
  description: string;
  status: 'pending' | 'active' | 'completed' | 'failed';
  executionMode: 'real' | 'simulated_demo';
  updatedAt: string | null;
}

export interface ClarificationHistoryItem {
  clarificationId: string;
  transcript: string;
  addedAt: string;
  isDemo?: boolean;
}

export interface RecipeRecord {
  recipeId: string;
  userId?: number;
  familyId: string;
  status: RecipeStatus;
  processingStages?: ProcessingStageItem[];
  title: string | null;
  speakerName: string;
  category: RecipeCategory;
  languageMode: LanguageMode;
  audioS3Key: string;
  audioMimeType: string;
  audioFileName?: string | null;
  audioSizeBytes?: number | null;
  audioPlaybackUrl?: string | null;
  imageS3Key?: string | null;
  imageUrl?: string | null;
  storageBackend?: 'aws-s3' | 'local-vault';
  transcribeJobName?: string;
  transcriptS3Key?: string | null;
  isDemoTranscription?: boolean;
  transcriptionNotice?: string;
  isDemoExtraction?: boolean;
  extractionNotice?: string;
  rawTranscript?: string | null;
  structuredRecipe?: StructuredRecipe | null;
  clarificationHistory?: ClarificationHistoryItem[];
  errorMessage?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RecipeSummary {
  recipeId: string;
  userId?: number;
  familyId: string;
  status: RecipeStatus;
  title: string;
  speakerName: string;
  category: RecipeCategory;
  languageMode: LanguageMode;
  dishName?: string | null;
  summary?: string | null;
  imageS3Key?: string | null;
  imageUrl?: string | null;
  ingredientCount?: number;
  vagueIngredientCount?: number;
  stepCount?: number;
  isDemoTranscription?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityLogItem {
  activityId: string;
  userId: number;
  recipeId?: string | null;
  action:
    | 'RECIPE_CREATED'
    | 'AUDIO_UPLOADED'
    | 'DEMO_PROCESSED'
    | 'RECIPE_UPDATED'
    | 'CLARIFICATION_ADDED'
    | 'RECIPE_DELETED';
  title: string;
  detail: string;
  createdAt: string;
}

export interface DashboardSummaryResponse {
  user: {
    userId: number;
    name: string;
    email: string;
    familyName: string | null;
  };
  stats: {
    totalRecipes: number;
    readyRecipes: number;
    totalVagueExpressions: number;
    languagesPreserved: number;
  };
  categoryCounts: Record<string, number>;
  languageCounts: Record<string, number>;
  recentRecipes: RecipeSummary[];
  recentActivity: ActivityLogItem[];
}

export interface BackendHealthResponse {
  ok: boolean;
  service: string;
  aiMode?: 'aws' | 'gemini' | 'groq' | 'hybrid-fast' | 'demo';
  storageBackend: 'aws-s3' | 'local-vault';
  databaseBackend: 'dynamodb' | 'sqlite';
  awsConfigured: {
    s3: boolean;
    dynamodb: boolean;
    eventBridge: boolean;
    transcribe: boolean;
    bedrock: boolean;
    gemini?: boolean;
    groq?: boolean;
    cognito: boolean;
  };
  simulationMode: {
    transcription: string;
    extraction: string;
  } | null;
}

export interface CreateUploadUrlRequest {
  fileName: string;
  contentType: string;
  fileSizeBytes: number;
  speakerName: string;
  titleHint?: string;
  category?: RecipeCategory;
  languageMode: LanguageMode;
}

export interface CreateUploadUrlResponse {
  recipeId: string;
  uploadUrl: string;
  audioS3Key: string;
  contentType: string;
  storageBackend?: 'aws-s3' | 'local-vault';
}

export interface StartProcessResponse {
  recipeId: string;
  status: RecipeStatus;
  simulationNotice?: string;
}

export interface UpdateRecipeRequest {
  title?: string;
  speakerName?: string;
  category?: RecipeCategory;
  languageMode?: LanguageMode;
  rawTranscript?: string | null;
  structuredRecipe?: StructuredRecipe;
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
  isDemo?: boolean;
}

export interface ListRecipesResponse {
  items: RecipeSummary[];
}
