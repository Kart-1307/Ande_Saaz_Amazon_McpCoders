# Andaaz Se — Preserving Traditional Recipes Through Voice & AI

> **Team MCPcoders** · Winter Hacks 2026 (WeMakeDevs × AWS)

**Andaaz Se** preserves elders' spoken family recipes in their authentic voice and culinary intuition (*"konjam"*, *"some ghee"*, *"until the raw smell goes away"*). Audio is archived permanently in private **Amazon S3**, transcribed asynchronously by **Amazon Transcribe**, orchestrated via **Amazon EventBridge**, and structured by **AWS Strands Agents + Amazon Bedrock** using a **two-pass anti-hallucination audit** that never fabricates unstated measurements.

---

## Key Capabilities

- **Voice-First Capture Studio**: Browser microphone capture with a 60fps Web Audio frequency mandala, RMS silence pre-flight check, and drag-and-drop upload (`webm`, `mp4`, `mp3`, `wav`, `ogg` up to 25 MB) streamed straight to private S3 via presigned `PUT` URLs.
- **Two-Pass Epistemic Honesty (Strands + Bedrock)**:
  - **Pass 1 (Extraction)**: Maps spoken transcripts into strict Pydantic v2 models (`StructuredRecipe`) with ingredients, sequential steps, sensory cues, cultural idioms, and optional dual-script bilingual glosses (`ta-IN`, `hi-IN`, `auto`).
  - **Pass 2 (Self-Audit + Deterministic Guardrail)**: Verifies every quantity and timing against the original transcript, flags unstated details (heat level, sweeteners, omitted quantities) in `missingInformation`, and deterministically strips fabricated numeric units.
- **Live AWS Telemetry Stepper**: Animated node-edge pipeline graph tracking `AWAITING_UPLOAD → TRANSCRIBING → EXTRACTING → READY` (with a >15s `GetTranscriptionJob` fallback inside `GET /recipes/{recipeId}`).
- **Interactive Kitchen Studio**:
  - **Sticky Voice Preservation Player**: Equalizer-animated player streaming 60-min S3 presigned `GET` audio with `0.8x` / `1x` / `1.25x` speed toggles.
  - **Epistemic Honesty Radial Gauge & Transcript Highlighter**: Visualizes spoken grounding percentage and highlights transcript phrases when hovering ingredients or idioms.
  - **Follow-Up Voice Clarification Loop**: Record a short follow-up answer (`POST /recipes/{recipeId}/clarify-url` + `/clarify`) that merges newly spoken details into the existing DynamoDB recipe.
  - **Hands-Free Cook Mode & Heirloom Print**: Full-screen kitchen mode with Screen Wake Lock API, keyboard navigation, and countdown timer, plus `@media print` heirloom cards.

---

## AWS Serverless Architecture

See [docs/architecture.mmd](docs/architecture.mmd), [docs/api-contract.md](docs/api-contract.md), and the step-by-step [AWS Account & Service Setup Guide](docs/aws-setup-guide.md).

| Component | AWS Service | Details |
|---|---|---|
| Frontend Hosting | **AWS Amplify Hosting** | React 18 + Vite + TypeScript + Tailwind CSS + Framer Motion |
| Audio & Transcripts | **Amazon S3** | Private bucket (`BlockPublicAccess` ON), permanent `raw-audio/`, 30-day `transcripts/` lifecycle |
| HTTP API | **Amazon API Gateway (HTTP API)** | CORS-enabled `/health` & `/recipes/*` routes |
| API Compute | **AWS Lambda** (`andaaz-se-api`) | Python 3.12 (256 MB, 15s timeout), least-privilege IAM role |
| Speech-to-Text | **Amazon Transcribe (Batch)** | `en-IN`, `ta-IN`, `hi-IN`, `auto` (`IdentifyMultipleLanguages`) |
| Orchestration | **Amazon EventBridge** | Triggers `andaaz-se-processor` on `andaaz-*` `COMPLETED`/`FAILED` events |
| AI Processor | **AWS Lambda + Amazon ECR** | `linux/amd64` Docker image bundling `strands-agents`, `pydantic`, `boto3` |
| AI Models | **AWS Strands + Amazon Bedrock** | Supports **Amazon Nova** (`amazon.nova-lite-v1:0`) or Anthropic Claude Haiku |
| Database | **Amazon DynamoDB** (`AndaazSeRecipes`) | Single-table (`PK: FAMILY#<id>`, `SK: RECIPE#<id>`, `GSI1-ByCreatedAt`) |
| Observability | **Amazon CloudWatch + SNS** | Structured JSON logs (`recipeId`, `latencyMs`) + \$5 / \$15 billing alarms |

---

## Repository Structure

```text
andaaz-se/
├── .gitignore
├── .gitattributes
├── pyproject.toml                       # Pyright / IDE path configuration
├── README.md
├── docs/
│   ├── architecture.mmd                 # Mermaid serverless architecture diagram
│   ├── api-contract.md                  # Frozen HTTP API + DynamoDB schema
│   └── aws-setup-guide.md               # AWS account & service integration guide
├── infra/
│   ├── template.yaml                    # AWS SAM IaC template
│   ├── cors.json                        # S3 bucket CORS policy
│   └── deploy.ps1                       # PowerShell SAM build/deploy + frontend/.env writer
├── backend/
│   ├── api_handler/
│   │   ├── app.py                       # HTTP API Lambda (presign, Transcribe, clarify, CRUD)
│   │   └── requirements.txt
│   ├── recipe_processor/
│   │   ├── Dockerfile                   # linux/amd64 container image for Strands + Pydantic
│   │   ├── handler.py                   # EventBridge & clarification merge Lambda handler
│   │   ├── agent.py                     # 2-pass Strands + Bedrock extractor & deterministic audit
│   │   ├── schemas.py                   # Strict Pydantic v2 models
│   │   └── requirements.txt
│   └── tests/
│       ├── _boto_stub.py                # Local boto3/botocore mock helper for offline unit tests
│       ├── test_api_handler.py
│       └── test_recipe_processor.py
├── samples/
│   ├── transcripts/                     # Sample transcripts & Transcribe JSON fixture
│   └── audio/
└── frontend/
    ├── .env.example
    ├── package.json
    ├── tailwind.config.js
    └── src/
        ├── api/client.ts                # Live HTTP API + S3 presigned PUT client
        ├── types/recipe.ts              # TypeScript contract matching schemas.py
        ├── components/                  # Audio mandala, dropzone, waveform player, Cook Mode, provenance
        └── pages/                       # Landing, Record, Processing, Recipe Detail, Library
```

---

## Quickstart

### Prerequisites
- **AWS Account** with Amazon Bedrock model access enabled (see [docs/aws-setup-guide.md](docs/aws-setup-guide.md))
- **AWS CLI v2**, **AWS SAM CLI**, and **Docker Desktop**
- **Node.js 20+** and **Python 3.12+**

### 1. Deploy the AWS Backend Stack
```powershell
.\infra\deploy.ps1 `
  -Region us-east-1 `
  -BedrockModelId amazon.nova-lite-v1:0 `
  -BillingAlertEmail your-email@example.com
```
This provisions all AWS resources and writes `VITE_API_BASE_URL` into `frontend/.env` (ignored by Git).

### 2. Run the Frontend Locally Against Live AWS
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

### 3. Run Verification Tests & Build Checks
```bash
# Backend unit tests (12 tests)
python -m unittest discover -s backend/tests -v

# Frontend TypeScript check & Vite production bundle
cd frontend
npm run build
```

---

## Pre-Submission Checklist

- [ ] **Private S3**: Block all public access ON; raw S3 URL returns `403`, presigned `GET` plays audio.
- [ ] **Multi-Format Audio**: Chrome `webm`, Safari `mp4`, and uploaded `.mp3`/`.wav` transcribe cleanly.
- [ ] **Amazon Transcribe Proof**: `COMPLETED` jobs visible under `andaaz-*` in AWS Console.
- [ ] **Anti-Hallucination Audit**: `"some"`, `"a little"`, `"konjam"` remain vague; unstated heat/sugar appear in `missingInformation`.
- [ ] **Persistence**: Hard refresh on `/recipes/:id` and `/library` reloads DynamoDB + S3 audio.
- [ ] **CloudWatch Logs**: Both Lambdas emit structured JSON logs with `recipeId` and `latencyMs`.
- [ ] **Live Amplify Deploy**: Full E2E flow passes on the deployed Amplify URL.
