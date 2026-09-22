param(
  [string]$Destination = (Join-Path $HOME ".teosfer\signing"),
  [string]$Alias = "teosfer-upload"
)

$ErrorActionPreference = "Stop"

$keytool = Get-Command keytool -ErrorAction Stop
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$destinationFull = [System.IO.Path]::GetFullPath($Destination)

if ($destinationFull.StartsWith($repoRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
  throw "Upload keystore repository içinde oluşturulamaz. Repository dışı bir Destination kullanın."
}

New-Item -ItemType Directory -Path $destinationFull -Force | Out-Null

$keystorePath = Join-Path $destinationFull "teosfer-upload.jks"
$certificatePath = Join-Path $destinationFull "teosfer-upload-certificate.pem"

if (Test-Path $keystorePath) {
  throw "Upload keystore zaten mevcut: $keystorePath`nMevcut anahtarın üzerine yazılmadı."
}

Write-Host "TEOSFER upload key oluşturuluyor." -ForegroundColor Cyan
Write-Host "Parolalar yalnız keytool tarafından etkileşimli olarak istenecek; script parolaları kaydetmez." -ForegroundColor Yellow
Write-Host "Keystore: $keystorePath"
Write-Host "Alias: $Alias"

& $keytool.Source `
  -genkeypair `
  -v `
  -keystore $keystorePath `
  -storetype JKS `
  -alias $Alias `
  -keyalg RSA `
  -keysize 4096 `
  -validity 10000 `
  -dname "CN=TEOSFER Upload Key, O=TEOSFER, C=TR"

if ($LASTEXITCODE -ne 0) {
  throw "keytool upload key oluşturamadı."
}

& $keytool.Source `
  -export `
  -rfc `
  -keystore $keystorePath `
  -alias $Alias `
  -file $certificatePath

if ($LASTEXITCODE -ne 0) {
  throw "Upload certificate dışa aktarılamadı."
}

Write-Host "" 
Write-Host "Upload key hazır." -ForegroundColor Green
Write-Host "Private keystore: $keystorePath"
Write-Host "Play Console'a gerektiğinde verilecek PUBLIC certificate: $certificatePath"
Write-Host "" 
Write-Host "Parolaları bir parola yöneticisinde saklayın. .env, Git, ZIP veya sohbet mesajına yazmayın." -ForegroundColor Yellow
Write-Host "Store build terminalinde aşağıdaki environment değişkenlerini kendi değerlerinizle ayarlayın:"
Write-Host '$env:TEOSFER_UPLOAD_STORE_FILE="<keystore absolute path>"'
Write-Host '$env:TEOSFER_UPLOAD_STORE_PASSWORD="<secret>"'
Write-Host ('$env:TEOSFER_UPLOAD_KEY_ALIAS="' + $Alias + '"')
Write-Host '$env:TEOSFER_UPLOAD_KEY_PASSWORD="<secret>"'
