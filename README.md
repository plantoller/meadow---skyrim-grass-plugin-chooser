# Meadow – Grass Plugin Chooser 1.0.1

## [📖 Read the Meadow 1.0.1 User Guide](docs/Meadow_1.0.1_User_Guide.md)

**[Download the offline HTML guide](https://github.com/plantoller/meadow---skyrim-grass-plugin-chooser/raw/refs/heads/main/docs/Meadow_1.0.1_User_Guide.html)** · [Player releases](https://github.com/plantoller/meadow---skyrim-grass-plugin-chooser/releases)

Start with MO2 setup, compare grass overrides, explore terrain and export your first patch. Open the downloaded HTML file in any browser to read offline.

Windows x64 · Skyrim SE/AE · Mod Organizer 2 · [Nexus Mods 203933](https://www.nexusmods.com/skyrimspecialedition/mods/203933)

Compare grass overrides, preview terrain and export edited Landscape Texture grass lists to a new ESL-flagged ESP. Keep the original grass plugins and assets enabled.

## Play on Windows

For the 1.0.1 player build, use **Meadow_GPC_1.0.1_Windows_x64.zip** when available on Nexus Mods or the [Releases page](https://github.com/plantoller/meadow---skyrim-grass-plugin-chooser/releases). Extract it to a fresh folder, add Meadow.exe to MO2 and run it from the desired profile. The player build includes Python. No commands are needed to play.

Read the [1.0.1 changes](app/CHANGELOG.md) and [player guide](app/README.txt). Press F to reset Orbit View. In Grass Preview, expand How slope affects grass to understand zero placements.

## Reviewer guide

Use the unpacked [app source](app/) and the root BUILD.md for 1.0.1. The older Meadow_1.0_GitHub_Source.zip in the repository is an archive of version 1.0 only.

- [Build on Windows](BUILD.md) · [Player guide](app/README.txt) · [Third-party notices](app/NOTICE.md) · [GPL text](app/COPYING.txt)
- [Go launcher](app/launcher.go) starts the bundled interpreter with bytecode writes disabled. [Python entry point](app/main.py) serves the UI on IPv4 loopback using a dynamic port. [Start.cmd](app/Start.cmd) is the alternate entry point.
- [Record handling](app/records.py) · [Placement adaptation](app/vanilla.js) · [Frontend](app/studio.js)
- The app folder contains the exact top-level player files except Meadow.exe and the checksum manifest. The original manifest is [PLAYER-SHA256.txt](PLAYER-SHA256.txt). The Windows runtime is supplied separately during build. No game data or player profiles are included.

## Optional verification for reviewers and developers

Run the following with Python 3.12 from the repository root. This checks the original archive digest, the full extracted file inventory, 795 individual checksums and the files in app/. It does not execute any player code.

    py -3.12 verify.py path/to/Meadow_GPC_1.0.1_Windows_x64.zip

SHA-256 of Meadow_GPC_1.0.1_Windows_x64.zip

    879ca04e4f6c3b56004fc64728bf24d783091368598f6c67a7b6ccc3443f67af

