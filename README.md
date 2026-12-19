# Meadow – Grass Plugin Chooser 1.0

Windows x64 · Skyrim SE/AE · Mod Organizer 2 · [Nexus Mods 203933](https://www.nexusmods.com/skyrimspecialedition/mods/203933)

Compare grass overrides, preview terrain and export edited Landscape Texture grass lists to a new ESL-flagged ESP. Keep the original grass plugins and assets enabled.

## Reviewer guide

- [Build on Windows](BUILD.md) · [Player guide](app/README.txt) · [Third-party notices](app/NOTICE.md) · [GPL text](app/COPYING.txt)
- [Go launcher](app/launcher.go) starts the bundled interpreter with bytecode writes disabled. [Python entry point](app/main.py) serves the UI on IPv4 loopback using a dynamic port. [Start.cmd](app/Start.cmd) is the alternate entry point.
- [Record handling](app/records.py) · [Placement adaptation](app/vanilla.js) · [Frontend](app/studio.js)
- The app folder contains the exact top-level player files except Meadow.exe and the checksum manifest. The original manifest is [PLAYER-SHA256.txt](PLAYER-SHA256.txt). The Windows runtime is supplied separately during build. No game data or player profiles are included.

## Verify the repacked release

Run the following with Python 3.12 from the repository root. This checks the original archive digest, the full extracted file inventory, 795 individual checksums and the files in app/. It does not execute any player code.

    py -3.12 verify.py path/to/Meadow_GPC_1.0_Windows_x64.zip

SHA-256 of Meadow_GPC_1.0_Windows_x64.zip

    408b894523238abffcfbb935fd323010805e3f69dd20b3de556358238fa4f675

This identifies the repack with runtime/Lib. The earlier 1.0 archive with python312.zip has a different digest.
