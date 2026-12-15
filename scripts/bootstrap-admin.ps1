$ErrorActionPreference = "Stop"
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Set-Location $projectRoot

$name = Read-Host "First super administrator full name"
$email = (Read-Host "First super administrator email").Trim().ToLowerInvariant()
if ([string]::IsNullOrWhiteSpace($name) -or $email -notmatch "^[^\s@]+@[^\s@]+\.[^\s@]+$") {
  throw "A name and valid email address are required."
}

$passwordSecure = Read-Host "Create a strong password (minimum 12 characters)" -AsSecureString
$confirmSecure = Read-Host "Confirm the password" -AsSecureString
function Convert-SecureToPlain([Security.SecureString]$value) {
  $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($value)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
}
$password = Convert-SecureToPlain $passwordSecure
$confirmation = Convert-SecureToPlain $confirmSecure
if ($password.Length -lt 12) { throw "Password must contain at least 12 characters." }
if ($password -cne $confirmation) { throw "Passwords do not match." }

try {
  $env:FPCT_INITIAL_ADMIN_NAME = $name
  $env:FPCT_INITIAL_ADMIN_EMAIL = $email
  $env:FPCT_INITIAL_ADMIN_PASSWORD = $password
  pnpm db:bootstrap-admin
  if ($LASTEXITCODE -ne 0) { throw "Super administrator bootstrap failed. Read the error above." }
  Write-Host "PASS: First FPCT super administrator created."
} finally {
  Remove-Item Env:FPCT_INITIAL_ADMIN_NAME -ErrorAction SilentlyContinue
  Remove-Item Env:FPCT_INITIAL_ADMIN_EMAIL -ErrorAction SilentlyContinue
  Remove-Item Env:FPCT_INITIAL_ADMIN_PASSWORD -ErrorAction SilentlyContinue
  $password = $null
  $confirmation = $null
}
