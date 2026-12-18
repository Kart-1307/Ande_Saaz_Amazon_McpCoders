param(
  [string]$StackName = "andaaz-se",
  [string]$Region = "us-east-1",
  [string]$BedrockModelId = "amazon.nova-lite-v1:0",
  [string]$AllowedOrigin = "http://localhost:5173",
  [string]$AmplifyOrigin = "https://main.example.amplifyapp.com",
  [string]$BillingAlertEmail = ""
)

$ErrorActionPreference = "Stop"
$env:SAM_CLI_TELEMETRY = "0"

Write-Host "1. Building AWS SAM application (including Docker image for andaaz-se-processor)..." -ForegroundColor Cyan
Push-Location $PSScriptRoot
try {
  sam build --template-file template.yaml --use-container
  if ($LASTEXITCODE -ne 0) {
    throw "sam build failed with exit code $LASTEXITCODE"
  }

  $paramOverrides = @(
    "BedrockModelId=$BedrockModelId",
    "AllowedOrigin=$AllowedOrigin",
    "AmplifyOrigin=$AmplifyOrigin"
  )
  if (-not [string]::IsNullOrWhiteSpace($BillingAlertEmail)) {
    $paramOverrides += "BillingAlertEmail=$BillingAlertEmail"
  }

  Write-Host "2. Deploying stack '$StackName' to region '$Region'..." -ForegroundColor Cyan
  sam deploy `
    --stack-name $StackName `
    --region $Region `
    --resolve-s3 `
    --resolve-image-repos `
    --no-confirm-changeset `
    --capabilities CAPABILITY_IAM CAPABILITY_NAMED_IAM `
    --parameter-overrides @paramOverrides
  if ($LASTEXITCODE -ne 0) {
    throw "sam deploy failed with exit code $LASTEXITCODE"
  }

  $apiUrl = aws cloudformation describe-stacks `
    --stack-name $StackName `
    --region $Region `
    --query "Stacks[0].Outputs[?OutputKey=='HttpApiUrl'].OutputValue" `
    --output text

  $bucketName = aws cloudformation describe-stacks `
    --stack-name $StackName `
    --region $Region `
    --query "Stacks[0].Outputs[?OutputKey=='MediaBucketName'].OutputValue" `
    --output text

  $tableName = aws cloudformation describe-stacks `
    --stack-name $StackName `
    --region $Region `
    --query "Stacks[0].Outputs[?OutputKey=='RecipesTableName'].OutputValue" `
    --output text

  Write-Host "`nDeployed HttpApiUrl   : $apiUrl" -ForegroundColor Green
  Write-Host "Deployed S3 Bucket    : $bucketName" -ForegroundColor Green
  Write-Host "Deployed DynamoDB     : $tableName" -ForegroundColor Green

  $repoRoot = Split-Path $PSScriptRoot -Parent
  $utf8NoBom = [System.Text.UTF8Encoding]::new($false)

  $nodeEnvFile = Join-Path $repoRoot "backend\node_api\.env"
  $nodeEnvContent = @"
PORT=8002
HOST=127.0.0.1
AUTH_JWT_SECRET=change-this-local-development-secret
AUTH_DB_PATH=../../data/andaaz-se.db
LOCAL_AUDIO_DIR=../../data/audio
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
AWS_REGION=$Region
AWS_S3_BUCKET=$bucketName
AWS_DYNAMODB_TABLE=$tableName
EVENTBRIDGE_BUS_NAME=default
BEDROCK_MODEL_ID=$BedrockModelId
SIMULATE_AI_PIPELINE=false
"@
  [System.IO.File]::WriteAllText($nodeEnvFile, $nodeEnvContent, $utf8NoBom)
  Write-Host "Wrote $nodeEnvFile (wired to live S3 + DynamoDB + EventBridge)" -ForegroundColor Green

  $frontendEnvFile = Join-Path $repoRoot "frontend\.env"
  if (-not (Test-Path $frontendEnvFile)) {
    $frontendEnvContent = @"
VITE_API_BASE_URL=http://127.0.0.1:8002
VITE_AUTH_API_URL=http://127.0.0.1:8001
"@
    [System.IO.File]::WriteAllText($frontendEnvFile, $frontendEnvContent, $utf8NoBom)
    Write-Host "Wrote $frontendEnvFile" -ForegroundColor Green
  }
}
finally {
  Pop-Location
}
