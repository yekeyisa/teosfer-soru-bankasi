$ErrorActionPreference = 'Stop'

$containerMatch = docker ps --format "{{.Names}}" | Select-String '^supabase_db_' | Select-Object -First 1
if (-not $containerMatch) {
  throw 'No running local Supabase database container was found.'
}

$containerName = $containerMatch.ToString().Trim()
Write-Host "Using DB container: $containerName"

$tests = @(
  '.\supabase\tests\legacy_core_schema_baseline_verify.sql',
  '.\supabase\tests\leitner_model_c_phase1_verify.sql'
)

foreach ($test in $tests) {
  if (-not (Test-Path $test)) {
    throw "Missing test file: $test"
  }

  Write-Host "Running $test"
  Get-Content -Raw $test |
    docker exec -i $containerName psql -v ON_ERROR_STOP=1 -U postgres -d postgres

  if ($LASTEXITCODE -ne 0) {
    throw "Database verification failed: $test"
  }
}

Write-Host 'LEGACY BASELINE + PHASE1 SQL VERIFY: PASS'
