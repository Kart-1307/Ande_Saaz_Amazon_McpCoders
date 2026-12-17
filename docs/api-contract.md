# Andaaz Se — Frozen API & DynamoDB Contract (Hour 3 Freeze)

Base URL: `https://<api-id>.execute-api.<region>.amazonaws.com`  
Default Workspace (Post-MVP Cognito placeholder): `familyId = "mcpcoders-demo"`

---

## 1. Endpoints

### `GET /health`
- **Response `200 OK`**:
```json
{
  "ok": true,
  "service": "andaaz-se-api"
}
```

### `POST /recipes/upload-url`
Creates a `AWAITING_UPLOAD` item in `AndaazSeRecipes` and returns a 15-minute S3 presigned `PUT` URL.
- **Guardrails**:
  - `contentType` must start with `audio/` (or `video/webm` normalized/accepted only if audio stream; blueprint guardrail: `contentType.startswith("audio/")`).
  - `fileSizeBytes` must be `> 0` and `<= 26214400` (25 MB).
- **Request Body**:
```json
{
  "familyId": "mcpcoders-demo",
  "fileName": "paati-carrot-halwa.webm",
  "contentType": "audio/webm",
  "fileSizeBytes": 420192,
  "speakerName": "Paati (Grandmother)",
  "titleHint": "Paati's Carrot Halwa",
  "languageMode": "en-IN"
}
```
- **Response `201 Created`**:
```json
{
  "recipeId": "01JFA9X2K8M3P",
  "uploadUrl": "https://andaaz-se-media-123456789012.s3.amazonaws.com/raw-audio/01JFA9X2K8M3P.webm?...",
  "audioS3Key": "raw-audio/01JFA9X2K8M3P.webm",
  "contentType": "audio/webm"
}
```

### `POST /recipes/{recipeId}/process`
Verifies S3 object existence via `HeadObject`, updates status to `TRANSCRIBING`, and starts an Amazon Transcribe Batch job (`andaaz-{recipeId}`).
- **Request Body**:
```json
{
  "familyId": "mcpcoders-demo",
  "languageMode": "en-IN"
}
```
  Supported `languageMode`: `"en-IN"` (default), `"ta-IN"`, `"hi-IN"`, `"auto"` (`IdentifyMultipleLanguages` with `["en-IN", "ta-IN", "hi-IN"]`).
- **Response `202 Accepted`**:
```json
{
  "recipeId": "01JFA9X2K8M3P",
  "status": "TRANSCRIBING"
}
```

### `GET /recipes/{recipeId}?familyId=mcpcoders-demo`
Returns the full DynamoDB record enriched with a fresh 60-minute S3 presigned `GET` `audioPlaybackUrl`.
- **Fallback**: If `status === "TRANSCRIBING"` for more than 15 seconds (`updatedAt` age > 15s), checks `transcribe.get_transcription_job` directly and, if `COMPLETED`, invokes `andaaz-se-processor` directly (or updates `FAILED` if job failed) so EventBridge delays never stall the UI.
- **Response `200 OK`**: Full `RecipeRecord` JSON (see Section 2).

### `GET /recipes?familyId=mcpcoders-demo&limit=20`
Queries `GSI1-ByCreatedAt` (`ScanIndexForward=false`) sorted newest-first.
- **Response `200 OK`**:
```json
{
  "items": [
    {
      "recipeId": "01JFA9X2K8M3P",
      "familyId": "mcpcoders-demo",
      "status": "READY",
      "title": "Paati's Carrot Halwa",
      "speakerName": "Paati (Grandmother)",
      "languageMode": "en-IN",
      "dishName": "Carrot Halwa",
      "summary": "Traditional slow-cooked carrot dessert with ghee and roasted cashews.",
      "createdAt": "2026-12-15T13:15:00Z",
      "updatedAt": "2026-12-15T13:15:42Z"
    }
  ]
}
```

### `DELETE /recipes/{recipeId}?familyId=mcpcoders-demo`
Optional cleanup endpoint: deletes the DynamoDB record and the S3 `raw-audio/` object (and `transcripts/` object if present).
- **Response `200 OK`**:
```json
{
  "deleted": true,
  "recipeId": "01JFA9X2K8M3P"
}
```

### `POST /recipes/{recipeId}/clarify-url`
Issues a 15-minute S3 presigned `PUT` URL for recording a follow-up voice clarification (`raw-audio/{recipeId}-clarify-{clarificationId}.{ext}`).
- **Response `201 Created`**:
```json
{
  "recipeId": "01JFA9X2K8M3P",
  "clarificationId": "01JFABCD12",
  "uploadUrl": "https://...",
  "audioS3Key": "raw-audio/01JFA9X2K8M3P-clarify-01JFABCD12.webm",
  "contentType": "audio/webm"
}
```

### `POST /recipes/{recipeId}/clarify`
Verifies S3 `HeadObject` and launches an Amazon Transcribe Batch job (`andaaz-clarify-{recipeId}-{clarificationId}`). When EventBridge fires `COMPLETED`, `andaaz-se-processor` merges the follow-up clarification into `structuredRecipe` via `merge_clarification_with_strands`.
- **Response `202 Accepted`**:
```json
{
  "recipeId": "01JFA9X2K8M3P",
  "clarificationId": "01JFABCD12",
  "status": "TRANSCRIBING"
}
```

---

## 2. DynamoDB Record & `StructuredRecipe` Schema

Table: `AndaazSeRecipes`  
Primary Key: `PK = "FAMILY#<familyId>"`, `SK = "RECIPE#<recipeId>"`  
GSI1 (`GSI1-ByCreatedAt`): `GSI1PK = "FAMILY#<familyId>"`, `GSI1SK = "<ISO8601_createdAt>#<recipeId>"`

Status Lifecycle:
`AWAITING_UPLOAD` -> `TRANSCRIBING` -> `EXTRACTING` -> `READY` (or `FAILED` with `errorMessage`).

```json
{
  "PK": "FAMILY#mcpcoders-demo",
  "SK": "RECIPE#01JFA9X2K8M3P",
  "GSI1PK": "FAMILY#mcpcoders-demo",
  "GSI1SK": "2026-12-15T13:15:00Z#01JFA9X2K8M3P",
  "recipeId": "01JFA9X2K8M3P",
  "familyId": "mcpcoders-demo",
  "status": "READY",
  "title": "Paati's Carrot Halwa",
  "speakerName": "Paati (Grandmother)",
  "languageMode": "en-IN",
  "audioS3Key": "raw-audio/01JFA9X2K8M3P.webm",
  "audioMimeType": "audio/webm",
  "audioPlaybackUrl": "https://...",
  "transcribeJobName": "andaaz-01JFA9X2K8M3P",
  "transcriptS3Key": "transcripts/01JFA9X2K8M3P.json",
  "rawTranscript": "First add some ghee, then roast the cashews until they become golden...",
  "structuredRecipe": {
    "dishName": "Carrot Halwa",
    "summary": "Traditional slow-cooked carrot dessert with ghee and roasted cashews.",
    "ingredients": [
      {
        "name": "Ghee",
        "spokenQuantity": "some",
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
        "provenance": "explicit"
      }
    ],
    "culturalExpressions": [
      {
        "phrase": "until the raw smell goes away",
        "meaning": "Cook until raw moisture evaporates and aroma turns nutty."
      }
    ],
    "aiOrganizedNotes": [
      "Grouped continuous narration into sequential beginner steps."
    ],
    "missingInformation": [
      "Stove flame level and exact sugar quantity were not stated."
    ]
  },
  "errorMessage": null,
  "createdAt": "2026-12-15T13:15:00Z",
  "updatedAt": "2026-12-15T13:15:42Z"
}
```
