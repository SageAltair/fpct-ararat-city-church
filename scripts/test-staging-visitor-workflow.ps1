$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)
$envFile = Join-Path (Get-Location) ".env.staging.local"
if (-not (Test-Path $envFile)) { throw "Staging env file not found. Refusing to run." }
Get-Content $envFile | ForEach-Object {
  if ($_ -match '^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$' -and $matches[1] -notmatch '^#') {
    $name = $matches[1]; $value = $matches[2].Trim()
    if (($value.StartsWith('"') -and $value.EndsWith('"')) -or ($value.StartsWith("'") -and $value.EndsWith("'"))) { $value = $value.Substring(1, $value.Length - 2) }
    [Environment]::SetEnvironmentVariable($name, $value, "Process")
  }
}
if (([uri]$env:DATABASE_URL).Host -notlike "*.pooler.supabase.com") { throw "Database host is not the staging pooler. Refusing to run." }
if ($env:SUPABASE_URL -notmatch 'hbwisnsgduwnphqrmcjp') { throw "Supabase project is not approved staging. Refusing to run." }
try {
  $secure = Read-Host "Enter staging password for super-admin mwaigos123@gmail.com" -AsSecureString
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
  if ($plain.Length -lt 12) { throw "Staging password is shorter than 12 characters." }
  [Environment]::SetEnvironmentVariable("FPCT_STAGING_ADMIN_PASSWORD", $plain, "Process"); $plain = $null
  $env:BETTER_AUTH_URL = "http://localhost:3001"
  pnpm exec tsx scripts/test-staging-visitor-workflow.ts
  if ($LASTEXITCODE -ne 0) { throw "Visitor staging QA failed with exit code $LASTEXITCODE." }
}
finally {
  foreach ($key in @("FPCT_STAGING_ADMIN_PASSWORD","DATABASE_URL","BETTER_AUTH_SECRET","BETTER_AUTH_URL","DATABASE_SSL_CA")) { [Environment]::SetEnvironmentVariable($key,$null,"Process") }
}