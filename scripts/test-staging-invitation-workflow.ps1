$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)
$envFile = Join-Path (Get-Location) ".env.staging.local"
if (-not (Test-Path $envFile)) { throw "Staging env file not found. Refusing to run." }
if (Get-NetTCPConnection -LocalPort 3001 -State Listen -ErrorAction SilentlyContinue) { throw "Port 3001 is already occupied. Refusing to interfere with another server." }
Get-Content $envFile | ForEach-Object {
  if ($_ -match '^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$' -and $matches[1] -notmatch '^#') {
    $name=$matches[1]; $value=$matches[2].Trim()
    if (($value.StartsWith('"') -and $value.EndsWith('"')) -or ($value.StartsWith("'") -and $value.EndsWith("'"))) { $value=$value.Substring(1,$value.Length-2) }
    [Environment]::SetEnvironmentVariable($name,$value,"Process")
  }
}
if ($env:SUPABASE_URL -notmatch 'hbwisnsgduwnphqrmcjp' -or ([uri]$env:DATABASE_URL).Host -notlike "*.pooler.supabase.com") { throw "Staging guard failed. Refusing to run." }
if (-not $env:FPCT_PUBLIC_APP_URL -or $env:FPCT_PUBLIC_APP_URL -match '(^https?://localhost|\.vercel\.app/?$)') { throw "Set FPCT_PUBLIC_APP_URL to the public staging custom domain. Vercel preview URLs are SSO-protected." }
try {
  if (-not $env:FPCT_STAGING_ADMIN_EMAIL) { $env:FPCT_STAGING_ADMIN_EMAIL=Read-Host "Enter staging super-admin email" }
  if ($env:FPCT_STAGING_ADMIN_EMAIL -notmatch '^[^\s@]+@[^\s@]+\.[^\s@]+$') { throw "A valid admin email is required." }
  if (-not $env:FPCT_STAGING_INVITATION_RECIPIENT) { $env:FPCT_STAGING_INVITATION_RECIPIENT=Read-Host "Enter invitation recipient email" }
  if ($env:FPCT_STAGING_INVITATION_RECIPIENT -notmatch '^[^\s@]+@[^\s@]+\.[^\s@]+$') { throw "A valid recipient email is required." }
  $secure=Read-Host "Enter staging super-admin password" -AsSecureString
  $ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { $plain=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
  if ($plain.Length -lt 12) { throw "Password is shorter than 12 characters." }
  $env:FPCT_STAGING_ADMIN_PASSWORD=$plain; $plain=$null
  $env:BETTER_AUTH_URL="http://localhost:3001"

  pnpm exec tsx scripts/test-staging-invitation-workflow.ts
  if ($LASTEXITCODE -ne 0) { throw "Invitation workflow failed with exit code $LASTEXITCODE." }
} finally {
  foreach ($key in @("FPCT_STAGING_ADMIN_PASSWORD","FPCT_STAGING_ADMIN_EMAIL","FPCT_STAGING_INVITATION_RECIPIENT","DATABASE_URL","BETTER_AUTH_SECRET","BETTER_AUTH_URL","NEXT_PUBLIC_APP_URL","FPCT_PUBLIC_APP_URL","DATABASE_SSL_CA","SUPABASE_SECRET_KEY","SUPABASE_SERVICE_ROLE_KEY")) { [Environment]::SetEnvironmentVariable($key,$null,"Process") }
}
