import type {
  CreateClarifyUrlResponse,
  CreateUploadUrlRequest,
  CreateUploadUrlResponse,
  LanguageMode,
  ListRecipesResponse,
  RecipeRecord,
  RecipeSummary,
  StartClarifyResponse,
  StartProcessResponse,
} from '../types/recipe';

const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || '';
const FAMILY_STORAGE_KEY = 'andaaz_se_family_id';
const DEFAULT_FAMILY_ID =
  (import.meta.env.VITE_FAMILY_ID as string | undefined)?.trim() || 'mcpcoders-demo';

export function isApiConfigured(): boolean {
  return Boolean(API_BASE_URL);
}

export function getApiBaseUrl(): string {
  return API_BASE_URL;
}

export function getActiveFamilyId(): string {
  try {
    const saved = localStorage.getItem(FAMILY_STORAGE_KEY)?.trim();
    return saved || DEFAULT_FAMILY_ID;
  } catch {
    return DEFAULT_FAMILY_ID;
  }
}

export function setActiveFamilyId(familyId: string): void {
  const cleaned = familyId.trim() || DEFAULT_FAMILY_ID;
  try {
    localStorage.setItem(FAMILY_STORAGE_KEY, cleaned);
  } catch {
    // ignore storage failures
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  if (!API_BASE_URL) {
    throw new Error(
      'VITE_API_BASE_URL is not configured. Deploy the AWS SAM stack (infra/template.yaml) and set VITE_API_BASE_URL in frontend/.env.'
    );
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    let message = `API request failed with HTTP ${response.status}`;
    try {
      const errBody = (await response.json()) as { error?: string };
      if (errBody.error) message = errBody.error;
    } catch {
      // keep HTTP status fallback
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}

export async function checkApiHealth(): Promise<{ ok: boolean; service: string }> {
  return apiFetch<{ ok: boolean; service: string }>('/health');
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
        reject(new Error(`S3 presigned PUT failed with HTTP ${xhr.status}`));
      }
    };

    xhr.onerror = () =>
      reject(
        new Error(
          'Network/CORS error uploading directly to Amazon S3. Verify S3 Bucket CORS allows your origin.'
        )
      );
    xhr.send(file);
  });
}

export async function startProcessing(
  recipeId: string,
  familyId: string,
  languageMode: LanguageMode
): Promise<StartProcessResponse> {
  return apiFetch<StartProcessResponse>(`/recipes/${encodeURIComponent(recipeId)}/process`, {
    method: 'POST',
    body: JSON.stringify({ familyId, languageMode }),
  });
}

export async function getRecipe(
  recipeId: string,
  familyId: string = getActiveFamilyId()
): Promise<RecipeRecord> {
  return apiFetch<RecipeRecord>(
    `/recipes/${encodeURIComponent(recipeId)}?familyId=${encodeURIComponent(familyId)}`
  );
}

export async function listRecipes(
  familyId: string = getActiveFamilyId(),
  limit: number = 25
): Promise<RecipeSummary[]> {
  const res = await apiFetch<ListRecipesResponse>(
    `/recipes?familyId=${encodeURIComponent(familyId)}&limit=${limit}`
  );
  return res.items;
}

export async function deleteRecipe(
  recipeId: string,
  familyId: string = getActiveFamilyId()
): Promise<void> {
  await apiFetch<{ deleted: boolean }>(
    `/recipes/${encodeURIComponent(recipeId)}?familyId=${encodeURIComponent(familyId)}`,
    { method: 'DELETE' }
  );
}

export async function createClarifyUploadUrl(
  recipeId: string,
  familyId: string,
  fileName: string,
  contentType: string,
  fileSizeBytes: number
): Promise<CreateClarifyUrlResponse> {
  return apiFetch<CreateClarifyUrlResponse>(
    `/recipes/${encodeURIComponent(recipeId)}/clarify-url`,
    {
      method: 'POST',
      body: JSON.stringify({ familyId, fileName, contentType, fileSizeBytes }),
    }
  );
}

export async function startClarificationProcessing(
  recipeId: string,
  familyId: string,
  clarificationId: string,
  audioS3Key: string,
  contentType: string,
  languageMode: LanguageMode
): Promise<StartClarifyResponse> {
  return apiFetch<StartClarifyResponse>(
    `/recipes/${encodeURIComponent(recipeId)}/clarify`,
    {
      method: 'POST',
      body: JSON.stringify({
        familyId,
        clarificationId,
        audioS3Key,
        contentType,
        languageMode,
      }),
    }
  );
}
