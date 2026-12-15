$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $projectRoot
& pnpm.cmd reports:monthly
if ($LASTEXITCODE -ne 0) {
  throw "FPCT monthly report delivery failed with exit code $LASTEXITCODE."
}
