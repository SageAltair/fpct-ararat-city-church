$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $projectRoot
$envFile = Join-Path $projectRoot ".env.staging.local"
if (-not (Test-Path $envFile)) { throw "Missing .env.staging.local. Refusing to run." }

$loadedKeys = @()
Get-Content $envFile | ForEach-Object {
  if ($_ -match '^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$' -and $matches[1] -notmatch '^#') {
    $name = $matches[1]; $value = $matches[2].Trim()
    if (($value.StartsWith('"') -and $value.EndsWith('"')) -or ($value.StartsWith("'") -and $value.EndsWith("'"))) { $value = $value.Substring(1, $value.Length - 2) }
    [Environment]::SetEnvironmentVariable($name, $value, "Process")
    $loadedKeys += $name
  }
}
if (-not $env:DATABASE_URL -or ([uri]$env:DATABASE_URL).Host -notlike "*.pooler.supabase.com") { throw "Staging DATABASE_URL is not the approved Supabase pooler. Refusing to run." }
if (-not $env:SUPABASE_URL -or $env:SUPABASE_URL -notmatch "hbwisnsgduwnphqrmcjp") { throw "SUPABASE_URL does not identify the approved FPCT staging project. Refusing to run." }

$reportPath = Join-Path $env:TEMP ("fpct-staging-release-" + (Get-Date -Format "yyyyMMdd-HHmmss") + ".txt")
$results = [System.Collections.Generic.List[object]]::new()
$started = Get-Date

function Invoke-Check([string]$Name, [string]$Command, [string[]]$Arguments) {
  Write-Host ""
  Write-Host "=== $Name ===" -ForegroundColor Cyan
  $previousPreference = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  $output = & $Command @Arguments 2>&1
  $exitCode = $LASTEXITCODE
  $ErrorActionPreference = $previousPreference
  $output | ForEach-Object { Write-Host $_ }
  $status = if ($exitCode -eq 0) { "PASS" } else { "FAIL" }
  $results.Add([pscustomobject]@{ Name = $Name; Status = $status; ExitCode = $exitCode })
  Write-Host ("{0}: {1} (exit {2})" -f $status, $Name, $exitCode) -ForegroundColor $(if ($exitCode -eq 0) { "Green" } else { "Red" })
}

try {
  Write-Host "FPCT STAGING RELEASE VALIDATION" -ForegroundColor White
  Write-Host "Target: hbwisnsgduwnphqrmcjp | No deployment, migrations, or bootstrap."
  Invoke-Check "TypeScript" "pnpm.cmd" @("typecheck")
  Invoke-Check "ESLint (application source and maintained scripts)" "pnpm.cmd" @("lint:source")
  Invoke-Check "Role and route authorization assertions" "pnpm.cmd" @("test:authorization")
  Invoke-Check "File signature validation" "pnpm.cmd" @("test:file-signatures")
  Invoke-Check "Staging Supabase Storage integration (temporary objects cleaned up)" "pnpm.cmd" @("test:staging:media-storage")
  Invoke-Check "Next.js production-build compilation (staging env inherited)" "pnpm.cmd" @("build")
  Invoke-Check "Git whitespace/error check" "git.exe" @("diff", "--check")

  $failed = @($results | Where-Object Status -eq "FAIL")
  $duration = [math]::Round(((Get-Date) - $started).TotalMinutes, 2)
  $lines = @(
    "FPCT STAGING RELEASE VALIDATION",
    "Target: hbwisnsgduwnphqrmcjp",
    "Started: $($started.ToString('s'))",
    "DurationMinutes: $duration",
    "",
    ($results | ForEach-Object { "$($_.Status) | $($_.Name) | exit $($_.ExitCode)" }),
    "",
    "OVERALL: $(if ($failed.Count -eq 0) { 'PASS' } else { 'FAIL' })",
    "Scope: local validation/build and staging storage integration only. No deployment, migrations, bootstrap, or application database record changes."
  )
  Set-Content -Path $reportPath -Value $lines -Encoding UTF8
  Write-Host ""
  if ($failed.Count -eq 0) { Write-Host "STAGING RELEASE VALIDATION: PASS" -ForegroundColor Green }
  else {
    Write-Host "STAGING RELEASE VALIDATION: FAIL ($($failed.Count) checks)" -ForegroundColor Red
    $failed | ForEach-Object { Write-Host " - $($_.Name)" -ForegroundColor Red }
  }
  Write-Host "Report: $reportPath"
  if ($failed.Count -gt 0) { exit 1 }
}
finally {
  foreach ($key in $loadedKeys) { [Environment]::SetEnvironmentVariable($key, $null, "Process") }
}
