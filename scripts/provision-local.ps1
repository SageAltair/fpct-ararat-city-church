$ErrorActionPreference = "Stop"

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$envFile = Join-Path $projectRoot ".env.local"
$databaseName = "fpct_ararat_city_church_local"
$psqlPath = "C:\Program Files\PostgreSQL\18\bin\psql.exe"
if (-not (Test-Path $psqlPath)) {
  $psql = Get-Command psql -ErrorAction SilentlyContinue
  if ($psql) { $psqlPath = $psql.Source } else { throw "PostgreSQL psql.exe was not found." }
}
if (-not (Test-Path $envFile)) {
  throw ".env.local is missing. Create it from .env.example first."
}

Write-Host "This provisions only the local FPCT database roles and database."
Write-Host "It does not delete existing database data."
$secureAdminPassword = Read-Host "Enter the local PostgreSQL postgres administrator password" -AsSecureString
$adminPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureAdminPassword)
try {
  $adminPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($adminPointer)
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($adminPointer)
}

function New-LocalSecret {
  $bytes = New-Object byte[] 32
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
  return ([BitConverter]::ToString($bytes)).Replace("-", "").ToLowerInvariant()
}

$migratorPassword = New-LocalSecret
$appPassword = New-LocalSecret
$tempSql = Join-Path $env:TEMP ("fpct-provision-" + [guid]::NewGuid().ToString("N") + ".sql")

try {
  $env:PGPASSWORD = $adminPassword
  $sql = @"
DO `$`$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fpct_local_migrator') THEN
    EXECUTE format('CREATE ROLE fpct_local_migrator LOGIN PASSWORD %L', '$migratorPassword');
  ELSE
    EXECUTE format('ALTER ROLE fpct_local_migrator WITH LOGIN PASSWORD %L', '$migratorPassword');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fpct_local_app') THEN
    EXECUTE format('CREATE ROLE fpct_local_app LOGIN PASSWORD %L', '$appPassword');
  ELSE
    EXECUTE format('ALTER ROLE fpct_local_app WITH LOGIN PASSWORD %L', '$appPassword');
  END IF;
END
`$`$;
"@
  [IO.File]::WriteAllText($tempSql, $sql, [Text.UTF8Encoding]::new($false))
  & $psqlPath -h 127.0.0.1 -p 5432 -U postgres -d postgres -w -v ON_ERROR_STOP=1 -f $tempSql
  if ($LASTEXITCODE -ne 0) { throw "Could not create the local database roles. Check the PostgreSQL administrator password." }

  $exists = & $psqlPath -h 127.0.0.1 -p 5432 -U postgres -d postgres -w -Atqc "SELECT 1 FROM pg_database WHERE datname = '$databaseName';"
  if ($LASTEXITCODE -ne 0) { throw "Could not inspect the local database." }
  if ($exists -ne "1") {
    & $psqlPath -h 127.0.0.1 -p 5432 -U postgres -d postgres -w -v ON_ERROR_STOP=1 -c "CREATE DATABASE $databaseName OWNER fpct_local_migrator;"
  } else {
    & $psqlPath -h 127.0.0.1 -p 5432 -U postgres -d postgres -w -v ON_ERROR_STOP=1 -c "ALTER DATABASE $databaseName OWNER TO fpct_local_migrator;"
  }
  if ($LASTEXITCODE -ne 0) { throw "Could not create or assign ownership of the FPCT local database." }

  & $psqlPath -h 127.0.0.1 -p 5432 -U postgres -d postgres -w -v ON_ERROR_STOP=1 -c "GRANT CONNECT ON DATABASE $databaseName TO fpct_local_app;"
  if ($LASTEXITCODE -ne 0) { throw "Could not grant database connection access." }

  $lines = [Collections.Generic.List[string]]::new()
  $hasRuntime = $false
  $hasMigration = $false
  foreach ($line in [IO.File]::ReadAllLines($envFile)) {
    if ($line -match "^DATABASE_URL=") {
      $lines.Add("DATABASE_URL=postgresql://fpct_local_app:$appPassword@127.0.0.1:5432/$databaseName")
      $hasRuntime = $true
    } elseif ($line -match "^DATABASE_MIGRATION_URL=") {
      $lines.Add("DATABASE_MIGRATION_URL=postgresql://fpct_local_migrator:$migratorPassword@127.0.0.1:5432/$databaseName")
      $hasMigration = $true
    } else {
      $lines.Add($line)
    }
  }
  if (-not $hasRuntime) { $lines.Add("DATABASE_URL=postgresql://fpct_local_app:$appPassword@127.0.0.1:5432/$databaseName") }
  if (-not $hasMigration) { $lines.Add("DATABASE_MIGRATION_URL=postgresql://fpct_local_migrator:$migratorPassword@127.0.0.1:5432/$databaseName") }
  [IO.File]::WriteAllLines($envFile, $lines, [Text.UTF8Encoding]::new($false))

  Write-Host ""
  Write-Host "PASS: Local FPCT database roles and database are configured."
  Write-Host "PASS: New database passwords were saved only in the ignored .env.local file."
  Write-Host "Next: run pnpm db:auth:migrate, then pnpm db:migrate:church."
} finally {
  Remove-Item $tempSql -Force -ErrorAction SilentlyContinue
  Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
  $adminPassword = $null
  $migratorPassword = $null
  $appPassword = $null
}
