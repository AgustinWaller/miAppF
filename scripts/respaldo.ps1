$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$base = Join-Path $env:LOCALAPPDATA 'LigaColonia\Respaldos'
New-Item -Path $base -ItemType Directory -Force | Out-Null
$env:GOOGLE_APPLICATION_CREDENTIALS = (Resolve-Path (Join-Path $PSScriptRoot '..\firebase-admin-nueva.json')).Path
$env:LIGA_CIFRAR = 'DPAPI'
$raw = & node (Join-Path $PSScriptRoot 'respaldo.cjs')
if ($LASTEXITCODE -ne 0 -or !$raw) { throw 'Respaldo interrumpido' }
$source = [Convert]::FromBase64String($raw)
$scope = [Security.Cryptography.DataProtectionScope]::CurrentUser
$cipher = [Security.Cryptography.ProtectedData]::Protect($source,$null,$scope)
$file = Join-Path $base ("firebase-$(Get-Date -Format yyyyMMdd-HHmmss).json.gz.dpapi")
[IO.File]::WriteAllBytes($file,$cipher)
$check = [Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($file),$null,$scope)
if ([Convert]::ToBase64String($check) -cne $raw) { throw 'Fallo al verificar' }
Write-Output "Respaldo verificado en $file"
