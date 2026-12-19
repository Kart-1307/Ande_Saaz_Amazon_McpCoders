import type {
  BackendHealthResponse,
  CreateClarifyUrlResponse,
  CreateUploadUrlRequest,
  CreateUploadUrlResponse,
  DashboardSummaryResponse,
  LanguageMode,
  ListRecipesResponse,
  RecipeRecord,
  RecipeSummary,
  StartClarifyResponse,
  StartProcessResponse,
  UpdateRecipeRequest,
} from '../types/recipe';

const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ||
  'http://127.0.0.1:8002';
const TOKEN_KEY = 'andaaz_se_auth_token';

export function isApiConfigured(): boolean {
  return Boolean(API_BASE_URL);
}

export function getApiBaseUrl(): string {
  return API_BASE_URL;
}

function getAuthHeaders(): Record<string, string> {
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeaders(),
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new Error(
      `Cannot reach the Andaaz Se backend API (${API_BASE_URL}). Please ensure the backend server is running.`
    );
  }

  if (!response.ok) {
    let message = `API request failed with HTTP ${response.status}`;
    try {
      const errBody = (await response.json()) as { error?: string; detail?: string };
      if (errBody.error) message = errBody.error;
      else if (errBody.detail) message = errBody.detail;
    } catch {
      // keep fallback status message
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}

export async function checkApiHealth(): Promise<BackendHealthResponse> {
  return apiFetch<BackendHealthResponse>('/health');
}

export async function getDashboardSummary(): Promise<DashboardSummaryResponse> {
  return apiFetch<DashboardSummaryResponse>('/dashboard/summary');
}

export async function createUploadUrl(
  payload: CreateUploadUrlRequest
): Promise<CreateUploadUrlResponse> {
  return apiFetch<CreateUploadUrlResponse>('/recipes/upload-url', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function uploadAudioToS3(
  uploadUrl: string,
  file: Blob,
  contentType: string,
  onProgress?: (percent: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl);
    xhr.setRequestHeader('Content-Type', contentType);

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && onProgress) {
        onProgress(Math.round((evt.loaded / evt.total) * 100));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve();
      } else {
        reject(new Error(`Audio upload failed with HTTP ${xhr.status}`));
      }
    };

    xhr.onerror = () =>
      reject(
        new Error(
          'Network/CORS error uploading audio to storage. Verify CORS configuration.'
        )
      );
    xhr.send(file);
  });
}

export async function startProcessing(
  recipeId: string,
  languageMode: LanguageMode
): Promise<StartProcessResponse> {
  return apiFetch<StartProcessResponse>(
    `/recipes/${encodeURIComponent(recipeId)}/process`,
    {
      method: 'POST',
      body: JSON.stringify({ languageMode }),
    }
  );
}

export async function getRecipe(recipeId: string): Promise<RecipeRecord> {
  return apiFetch<RecipeRecord>(`/recipes/${encodeURIComponent(recipeId)}`);
}

export interface ListRecipesParams {
  search?: string;
  category?: string;
  language?: string;
  sort?: 'newest' | 'oldest' | 'title';
  limit?: number;
}

export async function listRecipes(
  params: ListRecipesParams = {}
): Promise<RecipeSummary[]> {
  const query = new URLSearchParams();
  if (params.search?.trim()) query.set('search', params.search.trim());
  if (params.category && params.category !== 'ALL') query.set('category', params.category);
  if (params.language && params.language !== 'ALL') query.set('language', params.language);
  if (params.sort) query.set('sort', params.sort);
  query.set('limit', String(params.limit ?? 50));

  const res = await apiFetch<ListRecipesResponse>(`/recipes?${query.toString()}`);
  return res.items;
}

export async function updateRecipe(
  recipeId: string,
  patch: UpdateRecipeRequest
): Promise<RecipeRecord> {
  return apiFetch<RecipeRecord>(`/recipes/${encodeURIComponent(recipeId)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function deleteRecipe(recipeId: string): Promise<void> {
  await apiFetch<{ deleted: boolean }>(
    `/recipes/${encodeURIComponent(recipeId)}`,
    { method: 'DELETE' }
  );
}

export async function regenerateRecipeImage(recipeId: string): Promise<{
  recipeId: string;
  imageS3Key: string;
  imageUrl: string | null;
  providerLabel: string;
}> {
  return apiFetch(`/recipes/${encodeURIComponent(recipeId)}/regenerate-image`, {
    method: 'POST',
  });
}

export async function createClarifyUploadUrl(
  recipeId: string,
  fileName: string,
  contentType: string,
  fileSizeBytes: number
): Promise<CreateClarifyUrlResponse> {
  return apiFetch<CreateClarifyUrlResponse>(
    `/recipes/${encodeURIComponent(recipeId)}/clarify-url`,
    {
      method: 'POST',
      body: JSON.stringify({ fileName, contentType, fileSizeBytes }),
    }
  );
}

export async function startClarificationProcessing(
  recipeId: string,
  clarificationId: string,
  audioS3Key: string,
  languageMode: LanguageMode
): Promise<StartClarifyResponse> {
  return apiFetch<StartClarifyResponse>(
    `/recipes/${encodeURIComponent(recipeId)}/clarify`,
    {
      method: 'POST',
      body: JSON.stringify({
        clarificationId,
        audioS3Key,
        languageMode,
      }),
    }
  );
}
