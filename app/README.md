# Meadow · Grass Plugin Chooser

**Skyrim Special Edition / Anniversary Edition · Mod Organizer 2 · Windows x64 · 1.0.1**

Compare grass assignments in plugin order, inspect meshes and textures, explore painted cells in Terrain Atlas and export an ESL-flagged ESP containing edited Landscape Texture overrides.

## Quick start

1. Extract the Windows release with its runtime intact. Add Meadow.exe to MO2 and run it with the desired profile active.
2. Check the Data and mods paths. Paste the corresponding profile folder path. Select **Scan plugins**, review skipped records and open the studio.
3. Choose a landscape brush. Replace copies a column, Merge appends it, and each plus adds one reference. Repeated references are preserved. Revert discards edits for one brush.
4. Open Terrain Atlas to inspect real cells. Use Alt or R with left drag to orbit. V switches to walking. Preview visibility never changes the patch.
5. Review Changes and export to a separate empty folder. Install the resulting ESP as a new MO2 mod, keep original grass mods enabled and load the patch after the plugins it should override. Check masters and LTEX in SSEEdit. Rebuild external grass caches if applicable.

## File access

The application reads the active load order, assets and terrain. It does not edit installed plugins, INIs, mod lists or plugin order. Configuration, edits and terrain caches live in memory. Export can create the selected directory and one new ESP. Existing names are refused. A failed write may leave an incomplete new file. Do not install it. Protected directories include the game, mods, profiles, Overwrite and Meadow. Linked output directories are refused. Use a local folder outside those trees.

The server listens on loopback. Keep its session URL private. Windows, the browser and MO2 may maintain their own history and logs. The application does not manage them.

## Limitations

Grass placement is an estimate. No object collision checks, exact in-game parity or shader reproduction are promised. Unsupported records, complex overrides and missing assets can affect previews. The output still depends on original GRAS and other referenced forms. No game assets are bundled. Verify your patch in SSEEdit and test it in game.

See [the full guide](README.txt), [changes](CHANGELOG.md) and [third-party notices](NOTICE.md).

In Grass Library, open Record Details → Referenced by. Select any brush to open its editor. Matching occurrences are highlighted. Counts include session edits and repeated references.
