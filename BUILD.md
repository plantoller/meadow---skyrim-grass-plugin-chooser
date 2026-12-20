# Build Meadow 1.0.1 for Windows x64

> [!IMPORTANT]
> **For developers and reviewers only.**
>
> Regular users do not need to build Meadow from source.
> The Windows release already includes all required dependencies.
> Simply download the player release, extract it, and launch
> Meadow.exe through Mod Organizer 2.

Use a clean source checkout. The app/BUILD.md file is preserved as shipped. Use the commands here for the icon-enabled build. The plain single-file Go command in the player notes omits the icon.

Install Go 1.23.5, x64 Python 3.12 with pip and the Windows py launcher, plus MinGW-w64 windres on PATH. Download the [official Windows x64 embedded CPython 3.12.10 ZIP](https://www.python.org/ftp/python/3.12.10/python-3.12.10-embed-amd64.zip) to Downloads. Keep that download outside the output folder. Run this block in PowerShell at the repository root.

~~~powershell
$ErrorActionPreference = 'Stop'
if (Test-Path out) { throw 'Use a fresh output directory' }
New-Item -ItemType Directory out | Out-Null
Copy-Item app out/Meadow_1.0.1 -Recurse
Copy-Item app/launcher.go,Meadow.ico,meadow.rc out
Push-Location out
try {
  windres -F pe-x86-64 -i meadow.rc -o meadow_windows_amd64.syso -O coff
  if ($LASTEXITCODE) { throw 'windres failed' }
  go mod init meadow.local/launcher
  if ($LASTEXITCODE) { throw 'go mod init failed' }
  go build -buildvcs=false -trimpath -ldflags="-s -w" -o Meadow_1.0.1/Meadow.exe .
  if ($LASTEXITCODE) { throw 'Go build failed' }
} finally { Pop-Location }
Push-Location out/Meadow_1.0.1
try {
  Expand-Archive "$HOME/Downloads/python-3.12.10-embed-amd64.zip" runtime
  Expand-Archive runtime/python312.zip runtime/Lib
  if (!(Test-Path runtime/Lib/encodings/__init__.pyc)) { throw 'Incomplete standard library' }
  Remove-Item runtime/python312.zip
  [IO.File]::WriteAllBytes((Resolve-Path runtime/python312._pth).Path,[Text.Encoding]::ASCII.GetBytes("Lib`r`n.`r`n..`r`n"))
  py -3.12 -m pip install --only-binary=:all: --no-compile -r requirements.txt --target runtime
  if ($LASTEXITCODE) { throw 'Dependency installation failed' }
  .\runtime\python.exe -B -c "import http.server, PIL, lz4, json; print(json.__file__, PIL.__version__, lz4.__version__)"
  if ($LASTEXITCODE) { throw 'Runtime check failed' }
  py -3.12 -c "import pathlib,hashlib; P=pathlib.Path; P('SHA256SUMS.txt').write_bytes(''.join(hashlib.sha256(p.read_bytes()).hexdigest()+'  '+p.as_posix()+'\n' for p in sorted(P('.').rglob('*')) if p.is_file() and p.name!='SHA256SUMS.txt').encode())"
  if ($LASTEXITCODE) { throw 'Checksum generation failed' }
} finally { Pop-Location }
py -3.12 -m zipfile -c out/Meadow_GPC_1.0.1_Windows_x64.zip out/Meadow_1.0.1
if ($LASTEXITCODE) { throw 'Packaging failed' }
~~~

Test out/Meadow_1.0.1/Meadow.exe from MO2 with a test profile. Check the local browser UI, scan, preview and export to a fresh directory. Inspect the patch in SSEEdit. The standard library must load from runtime/Lib. No nested runtime ZIP is needed.

This rebuild targets equivalent functionality. Meadow.ico contains the seven original icon images recovered from the released executable. Resource linking, Go build metadata, pip metadata and ZIP timestamps may differ. Use verify.py only on the original repack. Keep the regenerated manifest with a new build.
