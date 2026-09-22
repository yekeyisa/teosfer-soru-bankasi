$ErrorActionPreference = 'Stop'

$containerMatch = docker ps --format "{{.Names}}" | Select-String '^supabase_db_' | Select-Object -First 1
if (-not $containerMatch) {
  throw 'No running local Supabase database container was found. Start the fresh local database first.'
}

$containerName = $containerMatch.ToString().Trim()
Write-Host "Using DB container: $containerName"

Write-Host 'Running static runtime dependency audit'
node .\scripts\runtime-completeness-static-audit.mjs
if ($LASTEXITCODE -ne 0) { throw 'Static runtime dependency audit failed.' }

$tests = @(
  '.\supabase\tests\legacy_core_schema_baseline_verify.sql',
  '.\supabase\tests\leitner_model_c_phase1_verify.sql',
  '.\supabase\tests\runtime_completeness_verify.sql'
)

foreach ($test in $tests) {
  if (-not (Test-Path $test)) { throw "Missing test file: $test" }

  Write-Host "Running $test"

  # Do not stream SQL text through the Windows PowerShell native pipeline.
  # Windows PowerShell 5.1 can transcode UTF-8 Turkish policy names (ı, ş, ğ, ü, ö, ç)
  # before they reach psql, causing false-negative exact-name checks. Copy the file
  # byte-for-byte into the already-running DB container and let psql read it directly.
  $localPath = (Resolve-Path $test).Path
  $remotePath = "/tmp/teosfer-verify-$([IO.Path]::GetFileName($test))"

  docker cp $localPath "${containerName}:$remotePath"
  if ($LASTEXITCODE -ne 0) { throw "Failed to copy verifier into DB container: $test" }

  docker exec -i $containerName psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres -f $remotePath
  $psqlExit = $LASTEXITCODE

  docker exec $containerName rm -f $remotePath | Out-Null

  if ($psqlExit -ne 0) { throw "Database verification failed: $test" }
}

Write-Host 'RUNTIME COMPLETENESS VERIFY: PASS'
