$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
$runner = Join-Path $PSScriptRoot "run-monthly-reports.ps1"
$taskName = "FPCT Ararat City Church Monthly Reports"
$taskCommand = "powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$runner`""
& schtasks.exe /Create /SC MONTHLY /D 1 /TN $taskName /TR $taskCommand /ST 08:00 /F
if ($LASTEXITCODE -ne 0) {
  throw "Could not register the monthly report task."
}
Write-Output "Registered '$taskName' for 08:00 on day 1 of each month."
Write-Output "The computer, PostgreSQL and email connection must be available at run time."
