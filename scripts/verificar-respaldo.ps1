param([Parameter(Mandatory)] [string]$Archivo)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Security
$scope=[Security.Cryptography.DataProtectionScope]::CurrentUser
$data=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes((Resolve-Path -LiteralPath $Archivo).Path),$null,$scope)
$source=[IO.MemoryStream]::new($data)
$gzip=[IO.Compression.GzipStream]::new($source,[IO.Compression.CompressionMode]::Decompress)
$reader=[IO.StreamReader]::new($gzip)
try {
  $copy=ConvertFrom-Json -InputObject $reader.ReadToEnd()
  if ($copy.projectId -ne "miappf-2d9c0" -or !$copy.documents.'seasons/2027') { throw 'Respaldo inesperado' }
  [PSCustomObject]@{Fecha=$copy.date;Documentos=@($copy.documents.PSObject.Properties).Count; Cuentas=$copy.users.Count; Archivos=$copy.files.Count}
} finally {$reader.Dispose(); $gzip.Dispose(); $source.Dispose()}
