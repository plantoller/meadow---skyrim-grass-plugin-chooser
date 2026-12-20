# Meadow – Grass Plugin Chooser

**Player guide · Version 1.0.1 · Skyrim SE / AE · Windows x64 · Mod Organizer 2**

Meadow lets you choose which grasses can grow on each landscape texture. You can borrow individual grasses from several mods, inspect their models, try the combination on a hillside and check it in a real Skyrim cell before exporting a patch.

> **The most important rule**  
> An edit belongs to a Landscape Texture record. It follows that record wherever the game uses it. Clicking a cell helps you find the right texture. It does not limit your patch to that cell.

## Find your starting point

| What you know | Where to start |
|---|---|
| You are new to grass modding | [Preliminaries](#preliminaries) |
| You need to connect a modlist | [Installation and setup](#setup) |
| You know the ground texture | [01 Landscape](#landscape) |
| You recognize a grass model or want to compare mods | [02 Grass](#grass) |
| You want to keep most of a list, remove grass or export | [03 Patch](#patch) |
| You know a place, road or cell coordinate | [04 Terrain Atlas](#atlas) |
| A preview looks wrong or the patch has no effect | [Troubleshooting](#help) |

<a name="preliminaries"></a>

## Preliminaries · How grass gets into the world

### P1. Follow a blade of grass back to its records

Imagine standing beside a road outside Riften. The ground under your feet blends a dirt trail into forest soil. A tuft of grass appears to lean over the road. To understand why, start at the ground and follow the links below.

| Record or file | What it contributes |
|---|---|
| **WRLD · Worldspace** | The coordinate system for a world such as Tamriel or Solstheim. The same coordinates can identify different places in different worlds. |
| **CELL · Exterior cell** | A square of the world, 4,096 game units on each side. Meadow uses approximately 70 units per metre, so a side is about 58.5 m in the preview. |
| **LAND · Landscape** | Terrain heights, painted layers and blend data. A cell can contain several ground textures, with different mixtures at different points. |
| **LTEX · Landscape Texture** | A reusable terrain brush. Among its fields are a texture set, a material type and a list of grass references. This list is the part you edit in Meadow. |
| **TXST · Texture Set** | Points to files that give the ground its appearance. Replacing a ground image can change the look of a road while leaving its grass list intact. |
| **GRAS · Grass** | Defines a grass type, including a model path and placement properties. Several LTEX records can reference the same GRAS. |
| **NIF · Mesh** | Defines the model's geometry, texture coordinates and material references. A single mesh can depict an entire clump of plants. |
| **DDS · Texture** | Supplies image data such as leaf colour, transparency or surface detail. A grass mesh can reference several DDS files. |

In SSEEdit, follow **Landscape Texture → Grasses** to inspect the individual **GNAM** references. Each points to a GRAS record. Follow **GRAS → Model** to find the NIF, or **GRAS → DATA** to inspect placement properties. The ground's TXST and the grass model's DDS files serve different purposes.

### P2. Understand the three numbers you see in Meadow

- **References** count entries in a grass list. A list containing A, A, B, B has four references.
- **Unique types** count distinct grass record identities. The same list contains two types.
- **Instances** count placements generated for a particular preview. A single reference can produce many instances or none.

A repeated reference can give a grass more opportunities to appear and can consume a type slot. Two entries do not guarantee twice the visible coverage. Keep repetitions when reproducing another mod's list unless you intend to change them.

### P3. How placement works

The following is a practical model for interpreting Meadow's previews. Meadow adapts placement logic from [FasterNGIO](https://github.com/panthuncia/FasterNGIO). Skyrim and installed plugins can apply additional rules.

1. The terrain supplies a height and a mixture of painted layers. Each layer points to an LTEX.
2. The grass list supplies candidate GRAS records. List order, repeated entries, density and spacing affect which candidates are considered.
3. A candidate position is tested against local conditions such as slope and, when available, water level. A successful position is a **root**.
4. The model is placed at that root. Orientation, variation and the size of the mesh determine how much space the plant appears to occupy.

**A point showing 100% Pine Forest 03** tells you which ground layer dominates at the pointer. It does not promise that every grass in that list will grow there. The Cell Explorer grass list covers the entire active cell. Some of its plants can belong to other layers farther away.

| Property | How to interpret it |
|---|---|
| Density | Affects how often candidate placements succeed. A value of 30 does not mean 30 plants per square metre. |
| Min Slope / Max Slope | The permitted ground inclination in degrees. Horizontal ground is 0°. A grass with Min Slope 10° is ineligible on an 8° incline. |
| Fit to Slope | Aligns the model's growth axis with the ground normal. This affects orientation separately from slope eligibility. |
| Position range | Contributes to spacing in the preview. Large spacing can leave very few candidates in a small plot. |
| Height range / Color range | Allow variation between instances. The size of the original mesh also matters. |
| Wave period | A wind-related property shown for inspection. Meadow does not reproduce in-game wind animation. |
| Water distance / Water rule | Restrict placement relative to a known water level. The small terrain presets have no real cell water data. |
| Flags | A set of switches stored together. Grass Preview translates Fit to Slope into an Enabled or Disabled label. |

### P4. A short guide to grass models

Many grass models use thin intersecting surfaces called **cards**. A colour texture draws the leaves, and its alpha channel tells the renderer which parts of the surface to hide. **UV coordinates** select the portion of the image used by each surface. One DDS can contain several plants or packed texture regions.

When inspecting a model, rotate it to see its silhouette from the front, side and above. Try a contrasting background. A thin card may disappear edge-on. A wide clump can cover a road even when its root lies in the verge. A rectangular block may indicate an alpha or texture interpretation problem. If the entire tuft seems to float, inspect the geometry relative to the model's origin and check whether the correct DDS was loaded.

For a closer inspection, open a copy of the NIF in NifSkope. Check the shape, shader, texture set and alpha properties. Compare the paths with Meadow's viewer and the winning files in MO2. A visible DDS thumbnail confirms that an image decoded. It does not establish that every shape or shader rendered correctly.

### P5. Three kinds of conflict

A record's **Editor ID** is its readable name. Its **FormID** identifies the record within a load order. Meadow also displays keys such as `Skyrim.esm|001234`, combining the originating plugin with a local ID. Compare record identities when names look alike.

| Conflict | Example | What Meadow can do |
|---|---|---|
| LTEX override | Two plugins assign different lists to the same brush. | Compare columns and assemble a new list. |
| GRAS override | Two plugins change the model path or slope limits of the same grass record. | Inspect both versions. The patch references the existing identity, so the winning GRAS applies. |
| Asset overwrite | Two mods supply different files at the same NIF or DDS path. | Inspect file origins. Manage the winning files in MO2. Meadow does not copy assets into its patch. |

**Plugin load order** decides which record override wins. **File priority** affects which model or texture is available at a path. An earlier LTEX list can therefore produce different visuals from the ones its author originally saw.

<a name="setup"></a>

## Installation and setup

### Install the player build

1. Obtain **Meadow_GPC_1.0.1_Windows_x64.zip** from the [Nexus page](https://www.nexusmods.com/skyrimspecialedition/mods/203933) or [GitHub Releases](https://github.com/plantoller/meadow---skyrim-grass-plugin-chooser/releases) when available. Check the version. GitHub's two automatic Source code downloads are for developers.
2. Extract the whole archive to a dedicated tools folder. Keep `Meadow.exe`, the application files and `runtime` together. For an upgrade, use a fresh folder and update the MO2 executable path.
3. In MO2, open **Edit Executables**, add an executable from file and choose `Meadow.exe`. Set **Start in** to its containing folder if needed.
4. Select the intended MO2 profile. Enable the grass and landscape mods you want to compare. Disable previous Meadow output for this workflow. Run Meadow from MO2.
5. Leave the console open. If a browser tab does not open, press Enter in the console or paste its full local URL into a WebGL 2 browser. Use one tab.

The player package includes Python. No build commands, external Python installation or internet connection are required for normal use. The browser displays a local interface. Launching through MO2 gives the tool access to your virtual Data folder.

### Connect your load order

Use **Detect paths** as a starting point. Check each field against the instance you launched. The following paths are examples.

| Field | Example | What to check |
|---|---|---|
| Game directory | `D:\MO2\Stock Game` | Contains the intended SkyrimSE.exe, including a stock-game copy if your list uses one. |
| Game Data | `D:\MO2\Stock Game\Data` | The Data folder belonging to that game. Recheck it after changing Game directory. |
| MO2 mods | `D:\MO2\mods` | The folder containing individual installed mod directories. |
| Active profile | `D:\MO2\profiles\Main` | Enter the full profile folder manually. It must contain both plugins.txt and modlist.txt. |
| Patch output | `D:\Meadow Output` | A dedicated output folder outside the game, installed mods, profiles, Overwrite and Meadow itself. |

Choose **Scan plugins**. The scan shows enabled plugins, providers, GRAS records and LTEX records. Search the provider table by plugin or mod name. Only plugins supplying GRAS or LTEX appear in this table. The atlas can still index other enabled plugins. Counts can include multiple versions of the same record.

Expand any skipped-record warnings. If a relevant record was skipped, check the plugin and its masters in SSEEdit before trusting the result. Correct the paths or load order and rescan as needed. Select **Open studio**.

> **Session edits live in memory.** Switching between textures keeps them. Setup reloads the interface, and reopening the studio starts a fresh editing session. Export before reloading, rescanning or exiting. An exported ESP is a game plugin, not a reloadable Meadow project.

<a name="landscape"></a>

## 01 · Landscape

**Where:** Left column of the studio. Hover over the green heading for a short guide.

Use this panel to choose the brush whose grass list you want to change. If you only know the location, start with [Terrain Atlas](#atlas) and use **Edit grass** to return here.

1. Search by texture name, FormID or part of the ground texture path. Try a short fragment such as `PineForest` if your modlist uses compact Editor IDs.
2. Click the **thumbnail** to enlarge the ground texture. Click the enlarged image to dismiss it. Click the **row or name** to load the brush into Grass and Patch.
3. Read the version count and grass reference count. A dot marks a session edit. The count follows your custom list once you edit it.

| Filter | What remains visible |
|---|---|
| Conflicts only | LTEX records with multiple loaded versions. Their grass lists may still be identical. |
| Has grass | Textures with at least one resolvable grass in the current edited or winning list. |
| Both enabled | Only textures satisfying both conditions. |

Turn off **Has grass** to add grass to a previously empty brush. A brush you just cleared may stay visible while selected, then disappear under this filter when you switch away.

**Example · Keep a forest mix and add flowers.** Select the forest brush and check the patch heading. If the winner contains 11 entries, record that number. Your intended final count after adding one flower is 12. The next section explains why the order of clicks matters.

<a name="grass"></a>

## 02 · Grass

**Where:** Centre column. **Overrides** compares the selected brush. **Grass library** searches across loaded grasses. **Grass Preview** tests the assembled list.

### 2.1 Read the Overrides columns

Scroll horizontally from lower to higher plugin priority. The rightmost **Winning** column supplies the starting list. **Overridden** columns show earlier assignments. The plugin in a column header owns that version of the LTEX. A grass beneath it may come from another plugin.

| Control | Effect on the selected brush |
|---|---|
| Replace | Start or replace the custom list with this entire column, preserving order and repetitions. |
| Merge | Append every entry in the column to the existing custom list. With no custom list, this starts with that column alone. |
| + on a grass row | Add one occurrence. Clicking again adds another. |
| Grass image or name | Inspect the model and texture paths without changing the list. |

> **To keep the winner and add one grass, click Replace on the winning column first.** While Patch says **Winning list**, the first **+** starts a custom list with just that one entry. The displayed winner is a starting reference until you explicitly adopt or edit it.

For the forest example, click **Replace** above the 11 winning entries, then click **+** once on the flower in another column. Check for **Custom · 12 grasses**. If you see one entry, choose **Revert** and repeat these two steps.

### 2.2 Find grass in the library

Open **Grass library**. Filter by plugin or search by name, plugin, model path or record key. You can add a grass even if its original mod never assigned it to the selected brush.

| Grass Status | Results |
|---|---|
| Winners + Uncontested | One effective version per available grass identity, including unused grass. |
| All versions | All loaded versions, including earlier overrides. |
| All conflicts | Every side of a GRAS override conflict. |
| Conflict winners | Only the winning versions of contested records. |
| Overridden | Earlier versions that lost a conflict. |
| Uncontested | Records with no competing version. |

If the conflict filters are hidden, the scan found no competing GRAS versions.

**LTEX usage** answers a separate question. **Referenced** means at least one effective LTEX list includes this grass, with session edits applied. **Unreferenced** means none of those lists includes it. **Any usage** removes that filter. A brush counts once whether it references the grass once or five times. Usage does not count cells, plants or files that are safe to delete.

Click **Add to patch**, **Add again** or **Add winning version** as appropriate. An overridden card can help you investigate a conflict, but selecting it cannot preserve an older model against a later GRAS override. A deleted record with no usable winner cannot be added.

### 2.3 Trace a grass back to the landscape

Open **Record Details** on any library card, including one with a single version.

1. Check the record key and winning plugin. For conflicts, read versions from left to right. Highlighted rows mark differences.
2. Compare Editor ID, model and texture paths, density, slope, position, height, colour, wave, water and flag settings.
3. Choose **View 3D model** under a particular version to inspect its source assets.
4. Expand **Referenced by**. Select an LTEX to jump to its editor. Matching entries in Patch are highlighted, including repetitions.

This is the fastest way to answer “Where else am I using this flower?” To find the locations of one of those brushes, open Terrain Atlas after the jump.

### 2.4 Inspect a single model

In the model viewer, **left-drag** rotates, **Shift + left-drag** pans and the **wheel** zooms. Use **Reset view** to recover the initial framing. Change the background colour to check pale edges or dark foliage. Click a DDS thumbnail to enlarge it.

Read the mesh path, source and Bethesda stream version above the model. Read each DDS source separately. A source-specific preview looks for local files and archives before falling back to available resources. The Patch preview uses the active asset view. A fallback can be valid when another mod supplies part of the plant.

If a texture fails, note its full path. An empty secondary slot such as `textures\.dds` can be reported as a placeholder. A missing named diffuse texture deserves investigation. Use **Retry preview** after a transient error. The viewer supports common static SSE stream 100 meshes and some legacy stream 83 shapes. It does not reproduce every shader, wind effect or lighting setup.

### 2.5 Test a combination with Grass Preview

Select **Grass Preview** above the centre column. This is a lightweight **10 × 10 m** plot painted entirely with the selected brush. Use it to compare combinations without loading a world.

| Terrain preset | Sampled inclination | Best use |
|---|---|---|
| Gentle Terrain | 0°–8° | Check level ground and mild variations. Includes horizontal patches. |
| Natural Slope | 5°–35° | Test a hillside with gentle shelves and steeper sections. |
| Rolling Hills | 5.7°–27.8° | Inspect a mix on changing slopes and aspects. |

1. Start with **Original** to see the winning list. Switch to **Modified** to include your edit. Keep the preset and settings unchanged for the comparison.
2. Read the type count and total estimated placements. The side panel retains zero-instance entries and groups repeated references under a multiplier.
3. Expand **How slope affects grass**. Compare each plant's Min Slope, Max Slope and Fit to Slope with the ground range. Try a different preset when ranges do not overlap.
4. Toggle individual checkboxes to isolate the visual contribution of a grass. The assignment stays in Patch. Use **Regenerate** to try a new random seed after comparing the two lists.
5. Drag to rotate or look around. Use the wheel to adjust orbit distance. Switch to **Player view** for a fixed eye-level look, then **Orbit** to return. Use Cell Explorer for walking.

**Why did only one of 11 types appear?** Suppose ten types require a minimum of 10°. On Gentle Terrain only the remaining type is eligible. Try Natural Slope. If a plant is still absent, check the reason beside its row. Other causes include zero density, spacing, the type limit, missing GRAS data or simply no successful placement within this small sample.

**iMinGrassSize** affects candidate spacing. Larger values generally reduce density. **Type limit** follows the current placement routine's counting convention. A value of 2 can process up to three list entries, including repetitions. Neither setting changes your INI files. The plot displays up to 24,000 instances.


<a name="patch"></a>

## 03 · Patch

**Where:** Right column for the selected brush. The **Export patch** button in the top bar collects edits from the whole session.

### 3.1 Build the list you actually want

Check the heading before editing. **Winner** names the plugin supplying the effective LTEX. **Baseline** provides context about its source. **Third-party references** is an early warning about dependencies. Check the final master list after export.

| Intended result | Actions |
|---|---|
| Keep everything and add a flower | In Overrides, **Replace** from the winner. Then add the flower with **+**. |
| Start a completely new mix | **Clear grass**, then add entries individually from any available column or library card. |
| Combine two lists | **Replace** from the first, then **Merge** from the second. Check for repeats. |
| Remove one of several identical entries | Click **×** on that row. Removing directly from the displayed winner retains the other entries. |
| Duplicate one entry | Once the list says **Custom**, click **+** beside that entry. |
| Leave this brush bare | Choose **Clear grass** and keep the empty custom list. |
| Discard this brush's changes | Choose **Revert**. The winner reappears and the brush leaves the export plan. |

**Clear grass and Revert have different results.** Clearing a four-entry brush writes an LTEX with no grass references. Reverting leaves that LTEX out of the patch. If another painted layer still supplies grass, a cleared brush alone may not make the area bare.

You can move between brushes without losing session edits. Watch the edited-texture count. Adopting an unchanged column still creates a custom entry. Use Revert on any brush you want omitted.

### 3.2 Review and export

1. Click **Export patch**. Under **Patch Summary**, check **Modified Landscape Textures**, **Grass References** and **Unique Grass Types**. Two edited brushes containing A, A, B and B, C should report **2**, **5** and **3** respectively.
2. Expand **Review Changes**, then expand each brush. Compare the before and after counts per FormKey. Equal counts can conceal a change of order. Check the visible list in Patch if order matters.
3. Enter a new **Plugin name**, for example `Meadow_Rift_01.esp`. Use a simple ASCII filename. Meadow supplies the .esp extension if omitted. An installed plugin or existing destination file with the same name will block export.
4. Type an **Output directory** or select **Browse…**. Use **Drives** to change drives, **Up** to reach the parent, or enter a path and press **Go**. Click **Select folder**. A fresh, dedicated folder is easiest. An existing folder may contain only ordinary ESP files. Do not use a protected game, mod, profile, Overwrite or application directory.
5. Select **Export Patch** in the dialog. Wait for verification. Read the output location, plugin name, LTEX count and masters in the confirmation. **Cancel** returns to editing.

**What the ESP contains.** Meadow writes a new ESL-flagged .esp with overrides for the brushes in your edit plan. It replaces their GNAM lists and carries forward supported non-grass fields from the winning LTEX, including texture-set and material references. Required FormIDs are remapped to the output's master table. An unsupported LTEX field can stop export.

**What stays on your system.** No new GRAS records, NIFs, DDS files, terrain edits or caches are exported. A master can be required by the LTEX itself, its material or texture set, or a referenced grass. Other mods may supply winning records or assets without appearing as direct masters. **Keep your original grass plugins and assets enabled.** A successful export verifies the plugin structure and grass lists. It does not validate every model or texture.

### 3.3 Install, verify and roll back

1. In MO2, create a dedicated empty mod for this patch. Open its folder and copy the exported ESP directly into its root. Alternatively, archive just the ESP at the root and install that archive through MO2.
2. Enable the new mod on the left and its plugin on the right. Load it after the landscape and grass plugins whose assignments it should override. Check for later patches touching the same LTEX.
3. Launch SSEEdit through the same profile. Inspect the patch's **File Header** for the ESL flag and masters. Under **Landscape Texture**, compare the winning grass references, including duplicates, with your intended list. Check the material type, texture set and other non-grass fields against the previous winner.
4. If your setup uses a grass cache, rebuild it with the final load order. Follow your grass LOD workflow if it depends on that cache. Test the intended area and a second location using the same brush.
5. To undo the change, disable the patch and restore or rebuild caches appropriate to the previous setup. To create a replacement, disable the earlier output before rescanning. Keep the old file as a backup outside the active load order.

<a name="atlas"></a>

## 04 · Terrain Atlas

**Where:** **Terrain Atlas** in the top bar. Hover over the button for its guide. Select a cell in the atlas to reveal **Cell Explorer**.

### 4.1 Find the brush from a place

You can start with any selected LTEX. Suppose you want to remove a tall plant from a verge outside Riften but have no idea what the ground texture is called.

1. Open Terrain Atlas. The first load reads enabled plugins, indexes cells and places, loads terrain geometry, composites textures and renders the map. Large lists take longer. The index is kept in memory for the session.
2. Choose the right **worldspace**. Start with Tamriel for a road outside a city. A city interior worldspace or a DLC world may have its own terrain. A world with zero matches can still be explored.
3. Search for a place such as `Riften` or enter coordinates such as `45, -18`. Pick **Go to cell** for an exact indexed coordinate. A place result centres on the marker and may select a nearby matching cell. Check the coordinates and click the actual terrain you want.
4. Read the cell's worldspace, coordinates, match indicator, nearby city and landmark. Distances are in cells. Expand **Record details** for the cell key and winning LAND plugin. That plugin supplies terrain data and may have no GRAS records.
5. Inspect the cell's listed landscape textures even if the selected brush is absent. Click **Cell Explorer** for a closer look. Hover over the verge and the road separately. Compare the names and weights under the pointer.
6. Under **Landscape Layers**, find the brush you want and choose **Edit grass**. Change its list in the studio. Select **Return to cell** in the top bar, then compare **Original** and **Modified**. Check other locations before exporting.

If the same forest brush covers both the verge and a large forest, removing the plant changes both. To affect only that stretch of road, you would need a different terrain or exclusion workflow.

### 4.2 Read the atlas

| Control | When to use it |
|---|---|
| Terrain | Inspect the painted ground using available landscape textures. Zoom in and pause for higher detail. |
| Relief | Read terrain height and shape without relying on the ground colour. |
| Isolation | Focus on where the selected brush appears. |
| Texture weight | Examine how strongly the selected brush contributes after blending. |
| Highlight / Highlight color | Toggle the overlay. Try Electric cyan over orange leaves or Magenta over snow. Lime, Gold and White are also available. |
| Min. weight | Raise the display threshold to reduce weak highlights. It does not change the grass list. |
| Grid / Coordinates | Reveal cell boundaries and coordinate labels. Zoom in if labels are hidden. |
| Places / Cities / Towns / Landmarks | Show or filter markers. Gold cities and cyan towns have priority. Search for a missing label before assuming the site is absent. |
| Lighting / Normals | Compare surface shading and available normal-map detail. Neither changes placement. |
| Tilt / Fit world | Adjust the view angle or restore the world overview. |
| Hide panel / Show panel | Trade the side panel for a larger map, then bring the controls back. |

**Navigation.** Left-drag to pan. Hold **R** or **Alt** and left-drag to rotate. Zoom with the wheel or **+ / −**. Use **Close** to return to the studio.

**What the map can show.** The atlas reads exterior terrain from enabled plugins, including world-only mods. A child city may be represented by an approximate entrance on a parent map. Some interiors, inherited terrain and unmarked sites have no independent map entry. A marker does not mean its building is rendered. The terrain preview omits buildings, trees, characters, object roads, rendered water and dynamic seasonal changes.

### 4.3 Cell Explorer · Inspect the terrain

The explorer loads a **3 × 3** neighbourhood where terrain exists. It automatically generates grass across the **one active cell**. You do not need to select a plot centre. In Orbit View, click another available cell to activate it. Double-click a point to centre and zoom in.

Keep these three measurements separate:

- **Match count** records where an LTEX is referenced. A layer may be completely covered by another layer.
- **Cell coverage** is the estimated average contribution across the cell, sampled on a 64 × 64 grid.
- **Hover weight** describes the blend at one point. A brush covering only 2% of the cell can still contribute 100% at that point.

Use **1K** or **2K** to set the source texture resolution ceiling. With more than six active materials, 2K falls back to 1K. Some surfaces retain a lower-resolution composite. This setting does not increase the number of terrain samples or grass instances.

| Landscape Layers action | Result |
|---|---|
| Highlight | Select this LTEX as the atlas target and show its distribution. |
| Mask | Switch to the weight view for this layer. |
| Hide / Show | Hide or restore the live material rendering. The layer remains in the coverage report and grass assignments. |
| Edit grass | Open this LTEX in the studio. Use Return to cell after editing from the explorer. |

Choose **Back** to leave the detailed view and return to the world overview.

### 4.4 Cell Explorer · Compare grass

Use **Original** for winning lists and **Modified** for your current edits. Allow generation and model loading to finish before comparing counts.

- **Show grass** toggles the entire grass display.
- **Show root positions** replaces the models with cyan points. A point marks a predicted placement. It does not outline the full plant.
- **Grass Visibility** lists generated types. Untick a type to hide it, use **Solo** to isolate it and **Show all** or **Hide all** for a quick comparison. These controls do not remove any entries from Patch.

**Example · Why is there grass on a road?** Enable root positions. If the cyan points lie beside the road, leaves may simply extend over it. If a point lies on the road, hover at its base and inspect the combined bare-ground weight. A stone road placed as a separate object can cover grassy LAND in the game. Meadow does not test collisions with that object.

### 4.5 Cell Explorer · Camera controls

| Control | Orbit View | Player View |
|---|---|---|
| V or the view button | Enter Player View at the active cell centre | Return to Orbit View |
| Left mouse | Drag to pan. Click a cell to activate it. Double-click to focus. | Click to capture the pointer. Move to look around or left-drag if capture is unavailable. |
| R or Alt + left-drag | Rotate around the target | Use mouse look instead |
| Wheel | Zoom around the pointer | Adjust walking speed |
| W A S D / Shift | Move / accelerate | Walk / accelerate |
| Q / E | Lower / raise the orbit target | — |
| F | Re-centre on the active cell and restore a 45° view | Switch to Orbit first |
| Hold C | — | Crouch from about 1.65 m to 0.95 m. Ctrl can also work with mouse capture. |
| Esc | May close the current dialog | Release mouse capture first |

Orbit tilt runs from −82° to +82° relative to overhead. Crossing overhead reverses the horizontal heading to keep vertical objects upright. Player View follows terrain height and switches active cells as you walk onto adjacent terrain with height data. It does not simulate gravity or collisions. If keys stop responding, move focus out of search or numeric inputs and back to the viewport.

### 4.6 Placement settings and advanced checks

Open **Placement settings** in Cell Explorer. Changes affect the preview only.

| Setting | What to check |
|---|---|
| Suppress grass on bare ground | Enabled by default. For each candidate root, Meadow sums the blended contribution of resolved LTEX records with empty grass lists. Names such as Road or Dirt are irrelevant. |
| Bare ground threshold (%) | The default is 60%. A root at 60% passes this filter. A root at 60.1% is suppressed. The effective lists depend on Original or Modified. |
| Density sources | Inspect where Meadow obtained the grass settings. Check the active profile and plugin INIs if the values surprise you. |
| iMinGrassSize | Adjust spacing for comparison. Increase it if placement exceeds the preview memory budget. |
| Type limit | Restricts the number of grass references considered for a brush. Repeats can use up available entries. |
| Texture cutoff (%) | Influences placement sampling for weak contributions. It is independent of the atlas display threshold. |
| Apply known water levels | Apply GRAS water conditions where the cell's water level is available. This does not draw water or test object collisions. |

For example, a root over two bare layers contributing 40% and 25% is suppressed at the default threshold, even though neither layer exceeds 60% alone. Conversely, a brush that lists grass but generates none because of slope restrictions still has a non-empty list.

**Compare counts** is optional. For the same world, cell and configuration, enter one GRAS FormKey and reference count per line, such as `skyrim.esm|001234,25`. Choose **Compare**. The comparison adds the absolute count differences by type and relates them to the reference total. A match does not establish identical root positions. For Tamriel, Density sources can show arguments for an external FasterNGIO check. External tools cannot see unsaved Meadow edits.

Cell Explorer can display up to 180,000 instances. Reported counts may include placements beyond the display budget. Meadow does not load or generate NGIO grass caches.

<a name="help"></a>

## Troubleshooting and final checks

| Symptom | First action |
|---|---|
| Console opens but no interface appears | Keep it open and paste the complete local address into a WebGL 2 browser. A previous session's address may no longer work. |
| Profile rejected or active plugin missing | Confirm the full Active profile folder and the instance that launched Meadow. Check plugins.txt, modlist.txt and virtual Data. |
| Invalid master index or skipped records | Identify the affected plugin and inspect it with its masters in SSEEdit. A skipped winner can change what you see. |
| A texture or grass seems absent | Clear text and plugin filters. Turn off Has grass or Conflicts only. In the library, try All versions with Any usage. |
| Only one grass remains after adding a flower | Revert, Replace from the winning column, then add the flower. |
| A model looks different from its library card | Compare the winning GRAS and the actual NIF and DDS sources. Check MO2 file conflicts separately. |
| Grass appears inverted in Orbit | Press F and inspect the same patch from Player View. If it persists, record the worldspace, cell, camera mode, grass ID and screenshots. |
| Export is unavailable or fails | Check for an edited LTEX, missing references, scan warnings, protected paths, a duplicate filename or an unsupported field. |
| The game still shows the old mix | Confirm both MO2 checkboxes, check the last LTEX override in SSEEdit and rebuild any stale grass cache. |
| A preview differs from the game | Compare active INIs, model sources, terrain slope, water, object exclusions, seasonal swaps and cache state. No preview guarantees an exact in-game match. |

**Before you play:** confirm the intended LTEX records, repeated entries, masters and load order. Keep original assets enabled. Test in game before committing to a large cache rebuild if your setup allows it. Use **Exit** to stop the local server when you are finished.

## Reference links

- [Meadow 1.0.1 source and player notes](https://github.com/plantoller/meadow---skyrim-grass-plugin-chooser/tree/8676a0af31f71b8f77a4aabca467d3f80477bcee/app)
- [Meadow on Nexus Mods](https://www.nexusmods.com/skyrimspecialedition/mods/203933)
- [FasterNGIO · placement and external inspection](https://github.com/panthuncia/FasterNGIO)
- [DynDOLOD · grass LOD and cache workflow](https://dyndolod.info/Help/Grass-LOD)
- [Hoddminir · inspecting plant meshes and texture paths in NifSkope](https://hoddminir.blogspot.com/2012/04/making-more-plants-for-skyrim-part-ii.html)
