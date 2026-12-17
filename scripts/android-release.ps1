param([switch]$PrepareOnly)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Security
$base = Join-Path $env:LOCALAPPDATA 'LigaColonia\Firma'
New-Item -Path $base -ItemType Directory -Force | Out-Null
$env:LIGA_KEYSTORE=Join-Path $base 'liga-colonia.p12'
$passfile=Join-Path $base 'clave.dpapi'
$scope=[Security.Cryptography.DataProtectionScope]::CurrentUser
if (!(Test-Path -LiteralPath $env:LIGA_KEYSTORE) -and !(Test-Path -LiteralPath $passfile)) {
  $bytes=New-Object byte[] 32
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $env:LIGA_KEY_PASSWORD=[Convert]::ToBase64String($bytes)
  [IO.File]::WriteAllBytes($passfile,[Security.Cryptography.ProtectedData]::Protect($bytes,$null,$scope))
  keytool.exe -genkeypair -storetype PKCS12 -keystore $env:LIGA_KEYSTORE -alias liga-colonia -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=Liga de Colonia, C=UY" -storepass:env LIGA_KEY_PASSWORD
  if ($LASTEXITCODE -ne 0) {throw 'Error de firma'}
}
try {
  $env:LIGA_KEY_PASSWORD=[Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($passfile),$null,$scope))
  keytool.exe -list -keystore $env:LIGA_KEYSTORE -alias liga-colonia -storepass:env LIGA_KEY_PASSWORD
  if ($LASTEXITCODE -ne 0) {throw 'Firma invalida'}
  if (!$PrepareOnly) {
    Push-Location (Join-Path $PSScriptRoot '..\android')
    try {
      $env:NODE_ENV='production'
      .\gradlew.bat :app:bundleRelease --no-daemon --max-workers=2
      if ($LASTEXITCODE -ne 0) {throw 'Fallo al generar el paquete'}
    } finally {Pop-Location}
  }
} finally {Remove-Item Env:LIGA_KEY_PASSWORD -ErrorAction SilentlyContinue}
