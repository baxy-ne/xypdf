# Builds the Tesseract that the Windows installer carries, for OCR with umlauts and accents.
#
#   pwsh packaging/windows/build-tesseract.ps1 [-OutDir apps/xypdf-desktop/src-tauri/tesseract]
#
# - Tesseract (Apache-2.0) from vcpkg, static and release-only (packaging/vcpkg-triplets), without
#   its optional curl and libarchive features: everything it links is permissively licensed
#   (Leptonica BSD-2, libpng, zlib, libjpeg-turbo, libtiff, giflib, libwebp, OpenJPEG). One exe,
#   no DLLs.
# - German and English data from tesseract-ocr/tessdata_fast 4.1.0 (Apache-2.0), checked by
#   SHA-256. Tesseract finds tessdata/ beside its exe on Windows.
# - LICENSES.txt: Tesseract's, every linked library's and the data's licence texts.
# Needs vcpkg ($env:VCPKG_ROOT or $env:VCPKG_INSTALLATION_ROOT, as on GitHub's Windows runners).

param([string]$OutDir = "apps/xypdf-desktop/src-tauri/tesseract")
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$root = if ($env:VCPKG_ROOT) { $env:VCPKG_ROOT } elseif ($env:VCPKG_INSTALLATION_ROOT) { $env:VCPKG_INSTALLATION_ROOT } else { throw 'vcpkg not found: set VCPKG_ROOT' }
$vcpkg = Join-Path $root 'vcpkg.exe'
$triplet = 'x64-windows-static-release'

& $vcpkg install "tesseract[core]:$triplet" --overlay-triplets (Join-Path $repo 'packaging/vcpkg-triplets') --clean-after-build
if ($LASTEXITCODE -ne 0) { throw "vcpkg install failed ($LASTEXITCODE)" }

$installed = Join-Path $root "installed/$triplet"
$exe = Get-ChildItem -Path $installed -Recurse -Filter tesseract.exe | Select-Object -First 1
if (-not $exe) { throw "tesseract.exe not found under $installed" }

$out = Join-Path $repo $OutDir
Remove-Item -Recurse -Force $out -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force (Join-Path $out 'tessdata') | Out-Null
Copy-Item $exe.FullName (Join-Path $out 'tesseract.exe')

$data = @{
  'deu.traineddata' = '19d219bbb6672c869d20a9636c6816a81eb9a71796cb93ebe0cb1530e2cdb22d'
  'eng.traineddata' = '7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2'
}
foreach ($name in $data.Keys) {
  $target = Join-Path $out "tessdata/$name"
  Invoke-WebRequest -UseBasicParsing -Uri "https://github.com/tesseract-ocr/tessdata_fast/raw/4.1.0/$name" -OutFile $target
  $hash = (Get-FileHash -Algorithm SHA256 $target).Hash.ToLowerInvariant()
  if ($hash -ne $data[$name]) { throw "$name has SHA-256 $hash, expected $($data[$name])" }
}

# Licence texts: every package vcpkg installed for this triplet, then the language data.
$licences = New-Object System.Text.StringBuilder
[void]$licences.AppendLine('Tesseract OCR as bundled with xypdf, and the libraries and data it carries.')
[void]$licences.AppendLine('Built from vcpkg (tesseract[core], static); language data from tesseract-ocr/tessdata_fast 4.1.0.')
foreach ($copyright in Get-ChildItem -Path (Join-Path $installed 'share') -Recurse -Filter copyright | Sort-Object FullName) {
  $package = Split-Path (Split-Path $copyright.FullName -Parent) -Leaf
  if ($package -like 'vcpkg-*') { continue }
  [void]$licences.AppendLine(''); [void]$licences.AppendLine('=' * 78); [void]$licences.AppendLine($package); [void]$licences.AppendLine('=' * 78)
  [void]$licences.AppendLine((Get-Content -Raw $copyright.FullName))
}
$dataLicence = Invoke-WebRequest -UseBasicParsing -Uri 'https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/4.1.0/LICENSE'
[void]$licences.AppendLine(''); [void]$licences.AppendLine('=' * 78); [void]$licences.AppendLine('tessdata_fast (deu, eng)'); [void]$licences.AppendLine('=' * 78)
[void]$licences.AppendLine($dataLicence.Content)
[System.IO.File]::WriteAllText((Join-Path $out 'LICENSES.txt'), $licences.ToString().Replace("`r`n", "`n"))

# Smoke test: the bundled copy finds its own data.
$langs = & (Join-Path $out 'tesseract.exe') --list-langs 2>&1 | Out-String
if ($langs -notmatch '\bdeu\b' -or $langs -notmatch '\beng\b') { throw "tesseract --list-langs did not report deu and eng:`n$langs" }
Write-Host "Tesseract ready in $out"
Get-ChildItem -Recurse $out | Select-Object FullName, Length | Format-Table -AutoSize
