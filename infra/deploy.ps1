param(
  [string]$StackName = "andaaz-se",
  [string]$Region = "us-east-1",
  [string]$BedrockModelId = "anthropic.claude-3-haiku-20240307-v1:0",
  [string]$AllowedOrigin = "http://localhost:5173",
  [string]$AmplifyOrigin = "https://main.example.amplifyapp.com",
  [string]$BillingAlertEmail = ""
)

$ErrorActionPreference = "Stop"

Write-Host "1. Building AWS SAM application (including Docker image for andaaz-se-processor)..." -ForegroundColor Cyan
Push-Location $PSScriptRoot
try {
  sam build --template-file template.yaml

  Write-Host "2. Deploying stack '$StackName' to region '$Region'..." -ForegroundColor Cyan
  sam deploy `
    --stack-name $StackName `
    --region $Region `
    --resolve-s3 `
    --resolve-image-repos `
    --capabilities CAPABILITY_IAM CAPABILITY_NAMED_IAM `
    --parameter-overrides `
      BedrockModelId=$BedrockModelId `
      AllowedOrigin=$AllowedOrigin `
      AmplifyOrigin=$AmplifyOrigin `
      BillingAlertEmail=$BillingAlertEmail

  $apiUrl = aws cloudformation describe-stacks `
    --stack-name $StackName `
    --region $Region `
    --query "Stacks[0].Outputs[?OutputKey=='HttpApiUrl'].OutputValue" `
    --output text

  Write-Host "`nDeployed HttpApiUrl: $apiUrl" -ForegroundColor Green

  $envFile = Join-Path (Split-Path $PSScriptRoot -Parent) "frontend\.env"
  "VITE_API_BASE_URL=$apiUrl`nVITE_FAMILY_ID=mcpcoders-demo" | Set-Content -Path $envFile -Encoding UTF8
  Write-Host "Wrote $envFile" -ForegroundColor Green
}
finally {
  Pop-Location
}
