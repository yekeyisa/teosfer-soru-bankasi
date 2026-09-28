param(
  [string]$OutputDirectory = (Join-Path $HOME ".teosfer\release")
)

$ErrorActionPreference = "Stop"
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Set-Location $repoRoot

function Invoke-Step {
  param([string]$Name, [scriptblock]$Action)
  Write-Host "" 
  Write-Host "==> $Name" -ForegroundColor Cyan
  & $Action
  if ($LASTEXITCODE -ne 0) {
    throw "$Name başarısız (exit code: $LASTEXITCODE)."
  }
}

$javaOutput = (& cmd.exe /d /c "java -version 2>&1" | Out-String)
if ($LASTEXITCODE -ne 0 -or $javaOutput -notmatch 'version "21[\.]') {
  throw "Store release için Java 21 gerekli. Mevcut java -version çıktısı:`n$javaOutput"
}

Invoke-Step "TypeScript" { npm run typecheck }
Invoke-Step "ESLint" { npm run lint }
Invoke-Step "Next.js production build" { npm run build }
Invoke-Step "Capacitor Android sync" { npm run android:sync }
Invoke-Step "Store config gate" { npm run android:release:check:store }
# Web/Vercel deployment credentials are validated separately. They are not required to sign the Android store bundle.

Push-Location (Join-Path $repoRoot "android")
try {
  Invoke-Step "Android signed release AAB" { .\gradlew.bat bundleRelease }
} finally {
  Pop-Location
}

$sourceAab = Join-Path $repoRoot "android\app\build\outputs\bundle\release\app-release.aab"
if (-not (Test-Path $sourceAab)) {
  throw "Release AAB bulunamadı: $sourceAab"
}

$versionCode = $env:TEOSFER_VERSION_CODE
$versionName = $env:TEOSFER_VERSION_NAME
if ([string]::IsNullOrWhiteSpace($versionCode) -or [string]::IsNullOrWhiteSpace($versionName)) {
  throw "TEOSFER_VERSION_CODE ve TEOSFER_VERSION_NAME zorunludur."
}

New-Item -ItemType Directory -Path $OutputDirectory -Force | Out-Null
$outputAab = Join-Path $OutputDirectory "TEOSFER-$versionName-$versionCode.aab"
Copy-Item $sourceAab $outputAab -Force
$hash = (Get-FileHash $outputAab -Algorithm SHA256).Hash.ToLowerInvariant()

Write-Host "" 
Write-Host "TEOSFER signed AAB hazır." -ForegroundColor Green
Write-Host "AAB: $outputAab"
Write-Host "SHA-256: $hash"
Write-Host "Bu dosyayı önce Google Play Internal Testing track'ine yükleyin; canlı satın alma/restore/refund matrisi geçmeden production'a promote etmeyin." -ForegroundColor Yellow
