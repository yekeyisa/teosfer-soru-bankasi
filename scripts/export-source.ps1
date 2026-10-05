param(
  [string]$OutputPath
)

$ErrorActionPreference = "Stop"
$archiveStarted = $false

$repoRoot = (
  git rev-parse --show-toplevel 2>$null
).Trim()

if (-not $repoRoot) {
  throw "Git repository root not found."
}

Push-Location $repoRoot

try {
  $status = @(
    git status --porcelain=v1 --untracked-files=all
  )

  if ($status.Count -gt 0) {
    Write-Host "Export cancelled: working tree is not clean." -ForegroundColor Red
    $status | ForEach-Object {
      Write-Host $_
    }

    throw "Commit or clean the working tree before exporting."
  }

  $commit = (
    git rev-parse --verify HEAD
  ).Trim()

  if (-not $OutputPath) {
    $timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
    $repoName = Split-Path $repoRoot -Leaf
    $parent = Split-Path $repoRoot -Parent

    $OutputPath = Join-Path `
      $parent `
      "$repoName-source-$timestamp.zip"
  }

  $outputFullPath = [System.IO.Path]::GetFullPath(
    $OutputPath
  )

  $outputDirectory = Split-Path `
    $outputFullPath `
    -Parent

  if (-not (Test-Path $outputDirectory)) {
    New-Item `
      -ItemType Directory `
      -Path $outputDirectory `
      -Force |
      Out-Null
  }

  if (Test-Path $outputFullPath) {
    throw "Output file already exists: $outputFullPath"
  }

  Write-Host "Creating source archive from commit:"
  Write-Host $commit
  Write-Host ""

  $archiveStarted = $true
  git archive `
    --format=zip `
    --worktree-attributes `
    --output="$outputFullPath" `
    HEAD

  if ($LASTEXITCODE -ne 0) {
    throw "git archive failed."
  }

  Add-Type -AssemblyName System.IO.Compression.FileSystem

  $zip = [System.IO.Compression.ZipFile]::OpenRead(
    $outputFullPath
  )

  try {
    $entries = @(
      $zip.Entries |
        ForEach-Object {
          $_.FullName.Replace("\", "/")
        }
    )

    $violations = @(
      $entries |
        Where-Object {
          $entry = $_

          $entry -match '(^|/)\.vercel(/|$)' -or
          $entry -match '(^|/)node_modules(/|$)' -or
          $entry -match '(^|/)\.next(/|$)' -or
          $entry -match '(^|/)android/build(/|$)' -or
          $entry -match '(^|/)android/[^/]+/build(/|$)' -or
          $entry -match '(^|/)\.(gradle|kotlin)(/|$)' -or
          $entry -match '(^|/)android/local\.properties$' -or
          $entry -match '(^|/)ios/(.*?/)?(build|DerivedData|xcuserdata)(/|$)' -or
          $entry -match '(^|/)supabase/\.temp(/|$)' -or
          $entry -match '\.(apk|aab|pem|tsbuildinfo)$' -or
          $entry -match '(^|/)lint-report\.json$' -or
          $entry -match '\.(jks|keystore)$' -or
          $entry -match '(^|/)android/keystore\.properties$' -or
          (
            $entry -match '(^|/)\.env($|\.)' -and
            $entry -notmatch '(^|/)\.env\.(production\.)?example$'
          )
        }
    )

    if ($violations.Count -gt 0) {
      Write-Host ""
      Write-Host "UNSAFE ARCHIVE CONTENT DETECTED:" -ForegroundColor Red

      $violations |
        Sort-Object -Unique |
        ForEach-Object {
          Write-Host "  $_"
        }

      throw "Source archive failed security validation."
    }

    Write-Host "Archive entries:" $entries.Count
  }
  finally {
    $zip.Dispose()
  }

  $hash = Get-FileHash `
    -Algorithm SHA256 `
    -Path $outputFullPath

  Write-Host ""
  Write-Host "SAFE SOURCE ARCHIVE CREATED"
  Write-Host "Path:" $outputFullPath
  Write-Host "Commit:" $commit
  Write-Host "SHA256:" $hash.Hash
}
catch {
  if (
    $archiveStarted -and
    $outputFullPath -and
    (Test-Path $outputFullPath)
  ) {
    Remove-Item `
      -LiteralPath $outputFullPath `
      -Force `
      -ErrorAction SilentlyContinue
  }

  throw
}
finally {
  Pop-Location
}
