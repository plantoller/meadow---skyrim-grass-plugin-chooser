# Meadow 1.0.1

## Grass Preview
- Gentle Terrain replaces Flat. It includes level ground and mild slopes up to 8°. Natural Slope replaces the constant incline with a 5°–35° hillside. Rolling Hills now ranges from 5.7° to 27.8°.
- The visible 10 × 10 m terrain follows the placement grid. No grass types are forced into the sample.
- View every referenced grass type, including types with no placements. Inspect density, height variation, Min Slope, Max Slope, Fit to Slope and placement warnings.

## Cell Explorer
- Reset camera input on entry, start at 45° and keep the world up direction upright across signed orbit angles. Press F to reset Orbit View.
- No changes to ESP export or full-cell placement rules.

# Meadow 1.0

Player release based on the final preview build. This repack updates version labels and documentation only.

- Record Details now links to every effective LTEX referencing the selected GRAS FormID. Repeated entries are counted and highlighted in the patch list.


- Embedded a seven-size Meadow icon in the Windows executable.
- Added a prominent Cell Explorer button with a contextual guide.
- Made Record Details available for every grass type. Separated effective LTEX references from plugin version filtering.
- Replaced the external PowerShell picker with a read-only in-app folder chooser with navigation, cancellation and timeout feedback.


- Restored the Terrain Atlas launch action alongside the hover guide. Added live indexing, terrain and rendering feedback with elapsed time and error context.
- Renamed Grass Status filters to distinguish in-game grass from all plugin versions.


- Added a guided Terrain Atlas button, an expanded setup screen and searchable scan results. Enter the active profile folder manually.
- Replaced Grass Library checkboxes with six status filters. Winning conflicts and Overridden isolate opposite sides of the same GRAS override chain.
- Expanded Cell Explorer orbit tilt to ±82° and increased horizontal rotation speed. Removed the duplicate footer hint.
- Track repeated grass references by plugin column and row. Use Replace on any column or edit the current list directly. Removed Copy winning list and Try demo.
- Removed startup shortcut creation, saved path files and disk terrain caches. Verify plugin bytes in memory before creating a new ESP exclusively. Protected locations and existing destinations are rejected.
