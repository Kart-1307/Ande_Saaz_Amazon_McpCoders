# Andaaz Se — Complete AWS Account Setup & Service Integration Guide

This guide walks through creating an AWS account, enabling every required **Amazon Web Services (AWS)** component from the blueprint, deploying the stack via **AWS SAM**, and verifying the live end-to-end pipeline.

---

## 1. AWS Services Integrated (100% AWS Serverless Stack)

Every component in **Andaaz Se** runs on managed AWS services defined in [template.yaml](../infra/template.yaml):

| Layer | AWS Service | Resource / Configuration in Stack |
|---|---|---|
| **Audio & Transcript Storage** | **Amazon S3** | Private bucket `andaaz-se-media-<account-id>` (`BlockPublicAccess` ON, CORS for `PUT`/`GET`/`HEAD`, permanent `raw-audio/`, 30-day expiry on `transcripts/`) |
| **Database** | **Amazon DynamoDB** | Table `AndaazSeRecipes` (`PAY_PER_REQUEST`, `PK`, `SK`, plus `GSI1-ByCreatedAt` for newest-first family library) |
| **HTTP API** | **Amazon API Gateway (HTTP API)** | `andaaz-se-http-api` with CORS enabled for `/health` and `/recipes/*` |
| **API Compute** | **AWS Lambda** (`andaaz-se-api`) | Python 3.12 (256 MB RAM, 15s timeout), least-privilege `andaaz-se-api-role-<region>` |
| **Speech-to-Text** | **Amazon Transcribe (Batch)** | `en-IN` default, `ta-IN`, `hi-IN`, and `auto` (`IdentifyMultipleLanguages`), native `webm`/`mp4`/`wav`/`mp3` |
| **Event Orchestration** | **Amazon EventBridge** | Rule `andaaz-se-transcribe-events` matching `aws.transcribe` `COMPLETED`/`FAILED` jobs with prefix `andaaz-` |
| **AI Processor Compute** | **AWS Lambda** (`andaaz-se-processor`) + **Amazon ECR** | `linux/amd64` Docker container image (1024 MB RAM, 120s timeout), least-privilege `andaaz-se-processor-role-<region>` |
| **AI Agent & LLM** | **AWS Strands Agents SDK + Amazon Bedrock** | 2-pass extraction & anti-hallucination self-audit; supports **Amazon Nova** (`amazon.nova-lite-v1:0`) or Anthropic Claude Haiku |
| **Monitoring & Cost Guardrails** | **Amazon CloudWatch + Amazon SNS + AWS Budgets** | Structured JSON logs (`recipeId`, `jobName`, `latencyMs`) and \$5 / \$15 billing alerts |
| **Frontend Hosting** | **AWS Amplify Hosting** | Hosts `frontend/` (React 18 + Vite + TypeScript) connected to `HttpApiUrl` |

---

## 2. Setting Up Your Amazon (AWS) Account

### A. Create an AWS Account
1. Go to [https://aws.amazon.com](https://aws.amazon.com) and click **Create an AWS Account**.
2. Enter your root email address and an AWS account name (e.g., `andaaz-se-prod`).
3. Verify your email, select **Personal** (or Business), and enter a payment method (required even for Free Tier services).
4. Complete phone/SMS identity verification and choose the **Basic support – Free** plan.

### B. Secure Root & Create an Admin IAM User (Best Practice)
Never use the root account for CLI/SAM deployments:
1. Sign in as root → open **IAM** → **Security recommendations** → enable **MFA** on the root user.
2. Go to **IAM → Users → Create user** (e.g. `andaaz-deployer`).
3. Attach **AdministratorAccess** (or scoped CloudFormation/S3/Lambda/ECR/DDB/APIGW/EventBridge/IAM/Bedrock/Transcribe permissions) during initial hackathon/stack provisioning.
4. Open the new user → **Security credentials → Create access key → Command Line Interface (CLI)** → save the **Access key ID** and **Secret access key**.

### C. Enable Billing Alerts (Before Deploying)
1. Open **Billing and Cost Management** → **Billing preferences** (in `us-east-1` / global billing).
2. Check **Receive CloudWatch Billing Alerts** and **Save preferences** (required for `AWS/Billing` `EstimatedCharges` alarms in `template.yaml` to fire).
3. Also open **AWS Budgets → Create budget → Zero spend / Cost budget** and set notifications at **\$5** and **\$15** to your email.

---

## 3. Availing & Enabling Required AWS Services

Choose **one single region** for all resources—recommended: **`us-east-1` (N. Virginia)** (broadest Amazon Bedrock & Amazon Nova/Claude model availability + billing metrics) or **`ap-south-1` (Mumbai)** (lowest latency in India).

### A. Enable Amazon Bedrock Foundation Models
Amazon Bedrock requires model access/use-case activation depending on your account status:
1. Open **Amazon Bedrock** Console in your target region (e.g. `us-east-1`).
2. In the left sidebar, go to **Model catalog** (or **Model access**).
3. Locate the model you want to use:
   - **100% Amazon Native Option (Recommended)**: **Amazon Nova Lite** (`amazon.nova-lite-v1:0` or cross-region inference profile `us.amazon.nova-lite-v1:0`) or **Amazon Nova Micro** (`amazon.nova-micro-v1:0`).
   - **Anthropic Option**: **Claude 3 Haiku** (`anthropic.claude-3-haiku-20240307-v1:0`) or Claude 3.5 Haiku (first-time Anthropic users may need to submit a 1-minute use-case form in the Bedrock Console).
4. Run a quick test in **Bedrock → Playgrounds → Chat / Text** (or via CLI below) to confirm your account can invoke the model before deploying Lambda.

### B. Verify Amazon Transcribe Free Tier & Service Availability
- **Amazon Transcribe** requires no separate opt-in and includes **60 minutes/month Free Tier for 12 months** for new AWS accounts.
- Keep test clips to **20–60 seconds** during development.

### C. Verify Amazon S3, DynamoDB, API Gateway, EventBridge, ECR, Lambda
- All six services are active by default on new AWS accounts and are provisioned automatically by [template.yaml](../infra/template.yaml)—you do **not** need to click-create them manually in the console.

---

## 4. Install Local Tools & Authenticate CLI (Windows PowerShell)

1. Install **AWS CLI v2**, **AWS SAM CLI**, and ensure **Docker Desktop** is running:
   ```powershell
   winget install Amazon.AWSCLI
   winget install Amazon.SAM-CLI
   ```
2. Restart PowerShell and verify all tools:
   ```powershell
   aws --version
   sam --version
   docker --version
   docker ps
   ```
3. Configure your IAM user credentials:
   ```powershell
   aws configure
   # AWS Access Key ID: <your-key>
   # AWS Secret Access Key: <your-secret>
   # Default region name: us-east-1
   # Default output format: json
   ```
4. Verify credentials and Bedrock access from CLI (testing **Amazon Nova Lite**):
   ```powershell
   aws sts get-caller-identity

   aws bedrock-runtime converse `
     --region us-east-1 `
     --model-id amazon.nova-lite-v1:0 `
     --messages '[{"role":"user","content":[{"text":"Reply with OK"}]}]'
   ```

---

## 5. Deploy the Entire AWS Backend Stack

From `d:\ANDE-SAAZ`, run [deploy.ps1](../infra/deploy.ps1). To use **Amazon Nova Lite** (100% Amazon-native LLM on Bedrock), pass `-BedrockModelId amazon.nova-lite-v1:0`:

```powershell
.\infra\deploy.ps1 `
  -Region us-east-1 `
  -BedrockModelId amazon.nova-lite-v1:0 `
  -BillingAlertEmail your-email@example.com
```

What this script executes automatically:
1. `sam build --template-file template.yaml` — packages `andaaz-se-api` and builds the `linux/amd64` Docker image for `andaaz-se-processor` (`strands-agents`, `pydantic`, `boto3`).
2. `sam deploy --resolve-s3 --resolve-image-repos --capabilities CAPABILITY_IAM CAPABILITY_NAMED_IAM` — creates the S3 bucket, DynamoDB table + GSI, ECR repository + image, both Lambdas, least-privilege IAM roles, HTTP API Gateway, EventBridge rule, and SNS billing alarms.
3. Fetches `HttpApiUrl` from CloudFormation outputs and writes `frontend\.env` with `VITE_API_BASE_URL` and `VITE_FAMILY_ID=mcpcoders-demo`.

> **Important:** If you provided `-BillingAlertEmail`, check your inbox for the **AWS Notification - Subscription Confirmation** email from Amazon SNS and click **Confirm subscription**.

---

## 6. Connect & Test the Frontend Locally Against Live AWS

1. Check API Gateway health:
   ```powershell
   $apiUrl = (Get-Content frontend\.env | Select-String "VITE_API_BASE_URL=").ToString().Split("=")[1]
   Invoke-RestMethod "$apiUrl/health"
   ```
   Expected response: `ok: True`, `service: andaaz-se-api`.

2. Start the frontend:
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```
   Open `http://localhost:5173`. The navbar indicator should show **AWS Connected · mcpcoders-demo**.

3. Record or upload a 20-second audio clip on `/record` and verify each AWS service in the AWS Console:
   - **Amazon S3 (`andaaz-se-media-<account-id>`)**: `raw-audio/<recipeId>.webm` and `transcripts/<recipeId>.json` appear; direct unauthenticated S3 object URL returns `403 AccessDenied`, while the recipe detail page streams audio via a 60-min presigned `GET` URL.
   - **Amazon Transcribe**: Job `andaaz-<recipeId>` shows status `Complete`.
   - **Amazon EventBridge**: Rule `andaaz-se-transcribe-events` invokes `andaaz-se-processor`.
   - **Amazon CloudWatch Logs**: Both `/aws/lambda/andaaz-se-api` and `/aws/lambda/andaaz-se-processor` log structured JSON with `recipeId` and `latencyMs`.
   - **Amazon DynamoDB (`AndaazSeRecipes`)**: Item transitions `AWAITING_UPLOAD -> TRANSCRIBING -> EXTRACTING -> READY` with `structuredRecipe` populated.

---

## 7. Host the Frontend on AWS Amplify

1. Push your repository to GitHub (ensure `frontend/.env` is not committed if it contains environment-specific settings).
2. Open **AWS Amplify Console → Create new app → Host web app → GitHub**.
3. Select your repository and branch; set the **App root / monorepo directory** to `frontend` (Build command: `npm ci && npm run build`, Output directory: `dist`).
4. Under **Environment variables**, add:
   - `VITE_API_BASE_URL` = your deployed `HttpApiUrl` (e.g. `https://xxxxxxxxxx.execute-api.us-east-1.amazonaws.com`)
   - `VITE_FAMILY_ID` = `mcpcoders-demo`
5. Deploy the Amplify app and copy your live Amplify URL (e.g., `https://main.d1234abcd.amplifyapp.com`).
6. Re-run [deploy.ps1](../infra/deploy.ps1) with `-AmplifyOrigin` so **both S3 CORS and API Gateway CORS** allow requests from your production Amplify URL:
   ```powershell
   .\infra\deploy.ps1 `
     -Region us-east-1 `
     -BedrockModelId amazon.nova-lite-v1:0 `
     -AmplifyOrigin https://main.d1234abcd.amplifyapp.com `
     -BillingAlertEmail your-email@example.com
   ```

---

## 8. Pre-Submission AWS Verification Checklist

- [ ] **Private S3**: Block all public access ON; raw S3 URL returns `403`, presigned `GET` plays audio in sticky player.
- [ ] **Multi-Format Audio**: Both browser `MediaRecorder` `.webm` and uploaded `.mp3`/`.wav` transcribe cleanly.
- [ ] **Amazon Transcribe Proof**: `COMPLETED` jobs visible under `andaaz-*` in Transcribe Console.
- [ ] **Anti-Hallucination Audit**: `"some"` / `"a little"` / `"konjam"` stay `isVague: true`; unstated heat/sweetener appear in `missingInformation`.
- [ ] **Persistence**: Hard refresh on `/recipes/:id` and `/library` reloads DynamoDB record + fresh S3 presigned playback URL.
- [ ] **CloudWatch Logs**: Structured JSON logs visible in `/aws/lambda/andaaz-se-api` and `/aws/lambda/andaaz-se-processor`.
- [ ] **Live Amplify URL**: End-to-end flow passes on the deployed `*.amplifyapp.com` URL.
