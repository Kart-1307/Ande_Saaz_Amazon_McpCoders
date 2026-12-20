# Andaaz Se — API & DynamoDB Contract

- **Live Frontend (AWS Amplify):** `https://ande-saaz-amazon-mcpcoders.amplify.app`
- **Live HTTPS Backend Gateway (AWS EC2 + Caddy TLS):** `https://18.215.171.38.sslip.io`
  - `/auth/*` proxies to **Auth API** (`backend/auth_api/app.py` on `127.0.0.1:8001`)
  - All other API routes proxy to **Node Core API** (`backend/node_api` on `127.0.0.1:8002`)

---

## 1. Authentication API Endpoints (`:8001`)

### `POST /auth/signup`
Registers a user (`name`, `email`, `password >= 8`, optional `family_name`) with bcrypt hashing in SQLite and returns `{ token, user }` (HS256 JWT, 24h TTL).

### `POST /auth/login`
Authenticates email/password and returns `{ token, user }`.

### `GET /auth/me` · `PATCH /auth/me` · `POST /auth/logout`
Requires `Authorization: Bearer <token>`. Reads or updates user profile (`name`, `family_name`), or acknowledges logout (`204`).

---

## 2. Core Recipe API Endpoints (`:8002`)

All routes below require `Authorization: Bearer <token>` except `GET /health` and signed local-vault URLs. User isolation is derived server-side from verified JWT `sub`.

### `GET /health`
- **Response `200 OK`**:
```json
{
  "ok": true,
  "service": "andaaz-se-node-api",
  "aiMode": "hybrid-fast",
  "storageBackend": "aws-s3",
  "databaseBackend": "dynamodb",
  "awsConfigured": {
    "s3": true,
    "dynamodb": true,
    "eventBridge": true,
    "gemini": true,
    "groq": true
  }
}
```

### `GET /dashboard/summary` · `GET /activity`
Returns user-scoped counts (`totalRecipes`, `readyRecipes`, `totalVagueExpressions`, `languagesPreserved`), `categoryCounts`, `languageCounts`, recent 6 recipes, and recent activity.

### `GET /recipes?q=&category=&languageMode=`
Queries user recipes newest-first (`GSI1-ByCreatedAt` in DynamoDB with `ScanIndexForward: false`) and applies optional search, category, and language filters.

### `POST /recipes/upload-url`
Creates an `AWAITING_UPLOAD` item in `AndaazSeRecipes` and returns a 15-minute S3 presigned `PUT` URL.
- **Guardrails**:
  - `contentType` must start with `audio/` (or `video/webm`).
  - `fileSizeBytes` must be `> 0` and `<= 26214400` (`25 MB`).
- **Response `201 Created`**:
```json
{
  "recipeId": "rec_mxu...",
  "uploadUrl": "https://andaaz-se-media-248262247763.s3.us-east-1.amazonaws.com/raw-audio/user-4/rec_mxu....webm?...",
  "audioS3Key": "raw-audio/user-4/rec_mxu....webm",
  "contentType": "audio/webm"
}
```

### `POST /recipes/:recipeId/process`
Verifies S3 object existence via `HeadObject`, emits `RecipeAudioUploaded` to **Amazon EventBridge**, and starts the async **Hybrid-Fast** pipeline (Gemini STT -> Groq Extraction + Deterministic Audit -> DynamoDB `READY` + `RecipeReady` event).
- **Supported `languageMode`**: `"en-IN"` (default), `"ta-IN"`, `"hi-IN"`, `"auto"`.
- **Response `202 Accepted`**: `{ "recipeId": "...", "status": "TRANSCRIPTION_PENDING" }`.

### `GET /recipes/:recipeId`
Returns the full `RecipeRecord` enriched with a fresh 60-minute S3 presigned `GET` `audioPlaybackUrl`.

### `PATCH /recipes/:recipeId` · `PUT /recipes/:recipeId`
Updates title, category, speaker name, or edited `structuredRecipe` fields and emits `RecipeUpdated`.

### `DELETE /recipes/:recipeId`
Deletes the recipe item from DynamoDB and removes stored audio objects from S3.

### `POST /recipes/:recipeId/clarify-url` · `POST /recipes/:recipeId/clarify`
Issues a 15-minute presigned `PUT` URL for a follow-up voice clip, verifies via S3 `HeadObject`, transcribes, merges newly spoken facts into `structuredRecipe` via `mergeClarification(...)`, re-runs deterministic auditing, and updates DynamoDB.

---

## 3. DynamoDB Schema (`AndaazSeRecipes`)

- **Table Name:** `AndaazSeRecipes` (`PAY_PER_REQUEST`)
- **Primary Key:** `PK = "USER#<userId>"`, `SK = "RECIPE#<recipeId>"`
- **GSI (`GSI1-ByCreatedAt`):** `GSI1PK = "USER#<userId>"`, `GSI1SK = "<ISO8601_createdAt>#<recipeId>"`
- **Status Lifecycle:** `AWAITING_UPLOAD` -> `TRANSCRIPTION_PENDING` -> `EXTRACTION_PENDING` -> `VERIFICATION_PENDING` -> `READY` (or `FAILED` with `errorMessage`).

```json
{
  "PK": "USER#4",
  "SK": "RECIPE#rec_mxu123",
  "GSI1PK": "USER#4",
  "GSI1SK": "2026-12-20T10:15:00.000Z#rec_mxu123",
  "recipeId": "rec_mxu123",
  "userId": 4,
  "status": "READY",
  "title": "Paati's Carrot Halwa",
  "speakerName": "Paati (Grandmother)",
  "category": "Sweets & Halwa",
  "languageMode": "en-IN",
  "audioS3Key": "raw-audio/user-4/rec_mxu123.webm",
  "audioMimeType": "audio/webm",
  "storageBackend": "aws-s3",
  "rawTranscript": "First add some ghee, then roast the cashews until golden...",
  "structuredRecipe": {
    "dishName": "Carrot Halwa",
    "summary": "Traditional slow-cooked carrot dessert with ghee and roasted cashews.",
    "ingredients": [
      {
        "name": "Ghee",
        "spokenQuantity": "some",
        "beginnerEstimate": "2 tbsp",
        "isVague": true,
        "provenance": "explicit"
      }
    ],
    "steps": [
      {
        "stepNumber": 1,
        "instruction": "Add some ghee to a pan and roast cashews until golden.",
        "sensoryCues": ["Visual: cashews turn golden"],
        "explicitTiming": null,
        "beginnerTimingHint": "1-2 mins on low heat",
        "provenance": "explicit"
      }
    ],
    "cookingTips": [],
    "culturalExpressions": [
      {
        "phrase": "until the raw smell goes away",
        "meaning": "Cook until raw moisture evaporates and aroma turns nutty."
      }
    ],
    "bilingualGlosses": [],
    "aiOrganizedNotes": [],
    "missingInformation": ["Exact sugar quantity was not stated."]
  },
  "createdAt": "2026-12-20T10:15:00.000Z",
  "updatedAt": "2026-12-20T10:15:04.000Z"
}
```
