# Building the Windows edition

Use a clean Windows x64 checkout. The front end and Python modules run directly. No web build or online service is required.

1. Extract the official CPython 3.12.10 Windows x64 embeddable distribution into runtime. Extract runtime/python312.zip into runtime/Lib, preserving paths. Verify runtime/Lib/encodings/__init__.pyc exists, then remove the inner ZIP from staging. Set runtime/python312._pth to three ASCII lines in order: Lib, . and .. (one per line).
2. Using a separate x64 Python 3.12 installation, run `py -3.12 -m pip install --only-binary=:all: --no-compile -r requirements.txt --target runtime`. Preserve all dependency license files.
3. From the repository root run `go build -trimpath -ldflags="-s -w" -o Meadow.exe launcher.go`. Start.cmd also starts the embedded interpreter with bytecode caching disabled.
4. Test in a separate MO2 profile. Check blocked paths and repeated references. Compare the exported plugin in SSEEdit. Verify mouse capture, orbit, folder picker and asset loading on Windows.
5. Archive the application directory, licenses, documentation, launcher and runtime. Omit test fixtures, generated outputs, local profiles, repository metadata and caches. Attach the corresponding source alongside each release.
