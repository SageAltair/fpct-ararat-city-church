$ErrorActionPreference = "Stop"
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Set-Location $projectRoot

$target = (Read-Host "Target environment (staging/local)").Trim().ToLowerInvariant()
switch ($target) {
  "staging" { $envFile = Join-Path $projectRoot ".env.staging.local" }
  "local"   { $envFile = Join-Path $projectRoot ".env.local" }
  default   { throw "Choose exactly 'staging' or 'local'. No changes made." }
}
if (-not (Test-Path -LiteralPath $envFile -PathType Leaf)) { throw "Environment file not found. No changes made." }
$env:FPCT_ENV_FILE = $envFile

function Convert-SecureToPlain([Security.SecureString]$value) {
  $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($value)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
}

try {
  foreach ($key in @("1", "2")) {
    $email = if ($key -eq "1") { "mwaigos123@gmail.com" } else { "altairsage@gmail.com" }
    $displayName = (Read-Host "Display name for $email").Trim()
    if ([string]::IsNullOrWhiteSpace($displayName)) { throw "A display name is required for $email." }

    $passwordSecure = Read-Host "Create a strong password for $email (minimum 12 characters)" -AsSecureString
    $confirmSecure = Read-Host "Confirm password for $email" -AsSecureString
    $password = Convert-SecureToPlain $passwordSecure
    $confirmation = Convert-SecureToPlain $confirmSecure
    if ($password.Length -lt 12) { throw "Password must contain at least 12 characters." }
    if ($password -cne $confirmation) { throw "Passwords do not match for $email." }

    Set-Item -Path ("Env:FPCT_ADMIN_" + $key + "_NAME") -Value $displayName
    Set-Item -Path ("Env:FPCT_ADMIN_" + $key + "_PASSWORD") -Value $password
    $password = $null; $confirmation = $null; $passwordSecure = $null; $confirmSecure = $null
  }

  pnpm db:bootstrap-admin
  if ($LASTEXITCODE -ne 0) { throw "Super administrator bootstrap failed. Read the error above." }
  Write-Host "PASS: both FPCT super administrator accounts verified in $target."
} finally {
  Remove-Item Env:FPCT_ENV_FILE -ErrorAction SilentlyContinue
  foreach ($key in @("1", "2")) {
    Remove-Item ("Env:FPCT_ADMIN_" + $key + "_NAME") -ErrorAction SilentlyContinue
    Remove-Item ("Env:FPCT_ADMIN_" + $key + "_PASSWORD") -ErrorAction SilentlyContinue
  }
}
