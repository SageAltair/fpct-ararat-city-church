$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)
$envFile = Join-Path (Get-Location) ".env.staging.local"
if (-not (Test-Path $envFile)) { throw "Staging env file not found. Refusing to run." }

# Load only staging settings into this PowerShell process. Existing shell values are overridden.
Get-Content $envFile | ForEach-Object {
  if ($_ -match '^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$' -and $matches[1] -notmatch '^#') {
    $name = $matches[1]
    $value = $matches[2].Trim()
    if (($value.StartsWith('"') -and $value.EndsWith('"')) -or ($value.StartsWith("'") -and $value.EndsWith("'"))) {
      $value = $value.Substring(1, $value.Length - 2)
    }
    [Environment]::SetEnvironmentVariable($name, $value, "Process")
  }
}
$stagingHost = ([uri]$env:DATABASE_URL).Host
if ($stagingHost -notlike "*.pooler.supabase.com") { throw "Database host is not the approved Supabase staging pooler. Refusing to run." }
if ($env:BETTER_AUTH_URL -notmatch '^http://localhost:3000/?$') { throw "Unexpected Better Auth base URL. Refusing to run." }

$secrets = @{}
try {
  foreach ($account in @(
    @{ Key = "FPCT_ADMIN_1_PASSWORD"; Email = "mwaigos123@gmail.com" },
    @{ Key = "FPCT_ADMIN_2_PASSWORD"; Email = "altairsage@gmail.com" }
  )) {
    $secure = Read-Host "Enter staging password for $($account.Email)" -AsSecureString
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
    if ($plain.Length -lt 12) { throw "Password for $($account.Email) is shorter than 12 characters." }
    $secrets[$account.Key] = $plain
    [Environment]::SetEnvironmentVariable($account.Key, $plain, "Process")
    $plain = $null
  }

  $env:FPCT_ENV_FILE = ".env.staging.local"
  pnpm exec tsx scripts/test-staging-super-admin-auth.ts
  if ($LASTEXITCODE -ne 0) { throw "Staging super-admin authentication QA failed with exit code $LASTEXITCODE." }
}
finally {
  foreach ($key in @("FPCT_ADMIN_1_PASSWORD", "FPCT_ADMIN_2_PASSWORD", "DATABASE_URL", "BETTER_AUTH_SECRET", "BETTER_AUTH_URL", "DATABASE_SSL_CA", "SUPABASE_SECRET_KEY", "SUPABASE_SERVICE_ROLE_KEY")) {
    [Environment]::SetEnvironmentVariable($key, $null, "Process")
  }
  $secrets.Clear()
}
