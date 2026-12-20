# Andaaz Se — Preserving Traditional Recipes Through Voice & AI

> **Team MCPcoders** · Winter Hacks 2026 (WeMakeDevs × AWS)  
> **Live Web Application (AWS Amplify):** https://ande-saaz-amazon-mcpcoders.amplify.app  
> **Live HTTPS Backend Gateway (AWS EC2 + Caddy):** https://18.215.171.38.sslip.io/health

**Andaaz Se** preserves elders' spoken family recipes in their authentic voice and culinary intuition (*"konjam"*, *"thoda sa"*, *"oru kai alavu"*, *"until the raw smell goes away"*). Original audio streams directly to private **Amazon S3**, structured recipes persist in **Amazon DynamoDB**, workflow events emit on **Amazon EventBridge**, and a low-latency **Hybrid-Fast AI pipeline** (Gemini Audio + Groq LPU + deterministic multilingual anti-hallucination audit) converts raw speech into an **Editorial Cookbook** without inventing unstated measurements.

The repository also includes the full **AWS SAM serverless stack** (`infra/template.yaml`) with **Amazon Transcribe** and **AWS Strands Agents + Amazon Bedrock** adapters ready.

---

## Key Capabilities

- **Voice-First Capture Studio**: Browser microphone capture with a 60fps Web Audio frequency mandala, RMS silence pre-flight check, and drag-and-drop audio upload (`webm`, `mp4`, `mp3`, `wav`, `ogg` up to 25 MB) streamed straight to private **Amazon S3** via 15-minute presigned `PUT` URLs.
- **Hybrid-Fast Multilingual Pipeline (`en-IN`, `ta-IN`, `hi-IN`, `auto`)**:
  - **Verbatim Audio Transcription**: Preserves native vernacular phrases cleanly in `bilingualGlosses` while keeping spoken English culinary terms (`"salt"`, `"oil"`, `"spoon"`) in standard Latin spelling rather than phonetic transliteration.
  - **Single-Pass Fast Extraction & Auto-Fallback**: Low-latency structured extraction via Groq (`openai/gpt-oss-120b`) with automatic JSON-mode retry and Google Gemini fallback.
- **Epistemic Anti-Hallucination & Beginner Aids**:
  - **Separated Honesty Fields**: Keeps `spokenQuantity` and `explicitTiming` strictly verbatim (or `"not specified"`), while optional `beginnerEstimate` and `beginnerTimingHint` helpers are separated and controlled by a **Beginner Guide** toggle.
  - **Deterministic Post-Audit Guardrail**: Verifies numeric quantities and measurement units across English, Tamil (`oru`, `rendu`, `arai`…), and Hindi (`ek`, `do`, `aadha`…) against the spoken transcript, stripping fabricated numbers and surfacing gaps in `missingInformation`.
- **Editorial Cookbook UI & Direct PDF Card Export**:
  - **Typography-First Layout**: Full-width Cookbook Title Banner, category accent stripes, 2-column ingredient cards, and numbered method steps with sensory cues.
  - **1-Click PDF Recipe Card**: Client-side structured PDF generation (`Download Card` via `jsPDF` + `html2canvas`) matching the editorial cookbook styling.
  - **Sticky Voice Preservation Player**: Streams 60-minute S3 presigned `GET` audio with `0.8x` / `1x` / `1.25x` playback speeds.
  - **Transcript Spotlight & Spoken Grounded % Gauge**: Hover any ingredient or cultural idiom to highlight its spoken source in the transcript.
  - **Follow-Up Voice Clarification Loop**: Record short follow-up audio (`POST /recipes/:recipeId/clarify-url` + `/clarify`) to fill gaps in `missingInformation` cleanly.
  - **Hands-Free Cook Mode**: Full-screen kitchen view with Screen Wake Lock API, keyboard navigation, and built-in step countdown timer.
- **Live AWS Telemetry & Onboarding Tour**: Real-time 5-stage pipeline tracker (`AUDIO_UPLOADED` → `READY`), live AWS backend health check in `/settings`, and an interactive **Walkthrough Tour**.

---

## Architecture Overview

See the full [Architecture & Technical Reference (PDF)](docs/Andaaz_Se_Architecture_Document.pdf), [docs/architecture.mmd](docs/architecture.mmd), [docs/api-contract.md](docs/api-contract.md), and the [AWS Account & Service Setup Guide](docs/aws-setup-guide.md).

### Active Hybrid Cloud Runtime + AWS SAM Blueprint

| Component | Service / Stack | Details |
|---|---|---|
| **Frontend Hosting** | **AWS Amplify Hosting** (`https://ande-saaz-amazon-mcpcoders.amplify.app`) | React 18 + Vite + TypeScript + Tailwind + Framer Motion, auto-deployed from `main` (`frontend/` -> `dist`) |
| **EC2 Compute & HTTPS** | **AWS EC2 (Ubuntu 24.04, `us-east-1`) + Caddy `v2.11.9` + `pm2`** | Terminates TLS on `https://18.215.171.38.sslip.io` and reverse-proxies `/auth/*` (`:8001`) and core API (`:8002`) |
| **Auth Service** | **FastAPI + SQLite + bcrypt + HS256 JWT** (`backend/auth_api`) | User registration, login, profile updates, and signed JWT issuance (`:8001`, `pm2`: `andaaz-auth`) |
| **Core Recipe API** | **Node.js 22 / Express + TypeScript + Zod + AWS SDK v3** (`backend/node_api`) | JWT verification, presigned S3 upload/playback, DynamoDB CRUD, EventBridge dispatch, and AI orchestration (`:8002`, `pm2`: `andaaz-node`) |
| **Audio Storage** | **Amazon S3** (`S3AudioStorageService`) | Private bucket `andaaz-se-media-248262247763` (`BlockPublicAccess` ON, `SSE-AES256`), permanent `raw-audio/user-<id>/` archive, CORS enabled (`infra/cors.json`) |
| **Database** | **Amazon DynamoDB** (`AndaazSeRecipes`) | On-demand `PAY_PER_REQUEST`, single-table per-user isolation (`PK: USER#<userId>`, `SK: RECIPE#<recipeId>`, `GSI1-ByCreatedAt`) |
| **Orchestration Bus** | **Amazon EventBridge** (`EventBridgeService`) | Publishes `RecipeAudioUploaded`, `RecipeTranscriptionCompleted`, `RecipeReady`, and `RecipeUpdated` under source `andaazse.recipes` |
| **AI Pipeline (`AI_MODE`)** | **`hybrid-fast` (Default)** · `groq` · `gemini` · `aws` · `demo` | Gemini (`gemini-3.5-flash-lite`) audio STT + Groq (`openai/gpt-oss-120b`) fast JSON extraction + deterministic EN/TA/HI audit |
| **Serverless IaC Stack** | **AWS SAM** (`infra/template.yaml`) + Python Lambdas (`backend/api_handler`, `backend/recipe_processor`) | API Gateway HTTP API, `andaaz-se-api`, Docker ECR `andaaz-se-processor` (Strands Agents + Bedrock + Amazon Transcribe), CloudWatch + `$5`/`$15` SNS alarms |

---

## Repository Structure

```text
andaaz-se/
├── .gitignore
├── .gitattributes
├── pyproject.toml                       # Pyright / IDE path configuration
├── README.md
├── start.ps1                            # Windows PowerShell launcher for all 3 local services
├── docs/
│   ├── Andaaz_Se_Architecture_Document.pdf  # Detailed 4-page System Architecture & Reference PDF
│   ├── architecture.mmd                     # Mermaid serverless architecture diagram
│   ├── api-contract.md                      # HTTP API + DynamoDB contract
│   └── aws-setup-guide.md                   # AWS account & service integration guide
├── infra/
│   ├── template.yaml                    # AWS SAM IaC template (S3, DDB, HTTP API, Lambdas, EventBridge, Alarms)
│   ├── cors.json                        # S3 bucket CORS policy
│   └── deploy.ps1                       # PowerShell SAM build/deploy helper
├── backend/
│   ├── auth_api/
│   │   ├── app.py                       # FastAPI SQLite + bcrypt + HS256 JWT authentication service (:8001)
│   │   └── requirements.txt
│   ├── node_api/
│   │   ├── .env.example                 # Hybrid-fast / AWS / offline configuration template
│   │   ├── package.json                 # Express, Zod, AWS SDK v3 (@aws-sdk/client-s3, dynamodb, eventbridge, bedrock, transcribe)
│   │   ├── src/
│   │   │   ├── app.ts                   # Dependency-injected storage, DB, AI, and EventBridge adapters
│   │   │   ├── routes/recipes.ts        # Authenticated CRUD, presigned upload/playback, process, clarify endpoints
│   │   │   └── services/                # AI extractors/auditors, DynamoDB/SQLite repos, S3/local storage, EventBridge
│   │   └── tests/api.test.ts            # 13 Node.js/TypeScript unit & integration tests
│   ├── api_handler/                     # Python 3.12 HTTP API Lambda (presign, Transcribe, >15s fallback)
│   ├── recipe_processor/                # Dockerized ECR Lambda (AWS Strands Agents SDK + Bedrock + Pydantic v2)
│   └── tests/                           # 12 Python unit tests for SAM Lambda handlers & Strands audit
├── samples/
│   ├── transcripts/                     # Sample recipe transcripts & Transcribe fixture
│   └── audio/
└── frontend/
    ├── .env.example
    ├── package.json
    ├── tailwind.config.js
    └── src/
        ├── api/client.ts                # Authenticated API + S3 presigned PUT client
        ├── lib/recipeCardPdf.ts         # Editorial Cookbook PDF Card generator (jsPDF + html2canvas)
        ├── types/recipe.ts              # Shared TypeScript data contracts
        ├── components/                  # Audio mandala, Waveform player, Cook Mode, WalkthroughBot, Category badges
        └── pages/                       # Landing, Auth, Dashboard, Record, Upload, Processing, Library, Recipe Detail, Settings
```

---

## Quickstart (Run Locally)

### Prerequisites
- **Node.js 20+** and **Python 3.12+**
- *(Optional for live cloud mode)* **AWS CLI v2** credentials (`Amazon S3`, `Amazon DynamoDB`, `Amazon EventBridge`) + free **Google AI Studio** (`GEMINI_API_KEY`) and **Groq** (`GROQ_API_KEY`) keys.
  - Want **zero-key offline testing**? Set `SIMULATE_AI_PIPELINE=true` and leave AWS/AI keys blank in `backend/node_api/.env`.

### 1. Install Dependencies & Configure Environment

```powershell
# Python auth dependencies
python -m pip install -r backend/auth_api/requirements.txt

# Node API dependencies & config
cd backend/node_api
npm install
Copy-Item .env.example .env
# Edit backend/node_api/.env: set AWS_S3_BUCKET, AWS_DYNAMODB_TABLE, EVENTBRIDGE_BUS_NAME,
# AI_MODE=hybrid-fast, GEMINI_API_KEY, and GROQ_API_KEY (or set SIMULATE_AI_PIPELINE=true)

# Frontend dependencies & config
cd ../../frontend
npm install
Copy-Item .env.example .env
```

### 2. Launch All 3 Services

From the repository root:

```powershell
.\start.ps1
```

Or run them manually in three terminals:
1. **Auth API (`:8001`)**: `python -m uvicorn backend.auth_api.app:app --host 127.0.0.1 --port 8001 --reload`
2. **Core Node API (`:8002`)**: `cd backend/node_api; npm run dev`
3. **React Frontend (`:5173`)**: `cd frontend; npm run dev`

Open `http://localhost:5173/signup` to create an account (or `/login` to sign in).

---

## Verification Tests & Production Builds

Run all three test/build suites across the workspace:

```powershell
# 1. Node.js / TypeScript API build + tests (13 tests)
cd backend/node_api
npm run build
npm test

# 2. Python serverless Lambda & Strands audit tests (12 tests)
cd ../..
python -m unittest discover -s backend/tests -v

# 3. Frontend TypeScript check & Vite production bundle
cd frontend
npm run build
```

---

## Optional: Deploy Serverless AWS SAM Stack (`infra/template.yaml`)

For accounts with Amazon Transcribe and Amazon Bedrock model access unlocked:

```powershell
.\infra\deploy.ps1 `
  -Region us-east-1 `
  -BedrockModelId amazon.nova-lite-v1:0 `
  -BillingAlertEmail your-email@example.com
```

This provisions the private S3 bucket, `AndaazSeRecipes` DynamoDB table, API Gateway HTTP API, Python & Docker ECR Lambdas, EventBridge rule, and CloudWatch SNS billing alarms.

---

## Verification Checklist

- [x] **Live Cloud Hosting**: Deployed on **AWS Amplify Hosting** (`https://ande-saaz-amazon-mcpcoders.amplify.app`) backed by **AWS EC2 + Caddy HTTPS** (`https://18.215.171.38.sslip.io`).
- [x] **Private S3 Vault**: Presigned `PUT` upload and 60-minute presigned `GET` playback with public access blocked.
- [x] **DynamoDB Persistence**: Per-user partitioned items (`USER#<userId>`, `RECIPE#<recipeId>`) with reload persistence across `/dashboard`, `/library`, and `/recipes/:id`.
- [x] **Anti-Hallucination & Loanwords**: `"konjam"`, `"thoda sa"`, `"some"` remain verbatim in `spokenQuantity`; English cooking words inside Tamil/Hindi audio stay in Latin script; `beginnerEstimate` stays cleanly separated.
- [x] **Editorial Cookbook & PDF Export**: Zero broken dish image placeholders; 1-click **Download Card** exports a clean formatted PDF.
- [x] **Automated Tests**: Node API (`13/13`), Python (`12/12`), and Frontend Vite build pass cleanly.
