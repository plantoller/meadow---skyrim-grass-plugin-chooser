# Notices

Meadow's integrated placement code is distributed under GPL-3.0-only. See COPYING.txt. The editable application scripts and Go launcher source are included. This is an independent utility, unaffiliated with Bethesda or the MO2 team.

- vanilla.js adapts the VanillaPlacement, Placement, PlacementCommon and CellCache logic of [panthuncia/FasterNGIO](https://github.com/panthuncia/FasterNGIO/tree/5a1bff6ad3e44b5b9c4b5acdd0663ae20860ca40). Changes include a JavaScript worker, local preview patches, browser transforms and optional bare-ground suppression.
- Three.js r160 is included under the MIT license. See THREE-LICENSE.txt.
- The Windows launcher uses Go. See GO-LICENSE.txt.
- The Windows distribution includes CPython 3.12.10, Pillow 12.2.0 and python-lz4 4.4.4. See runtime/LICENSE.txt and the licenses under the two runtime dist-info directories. Third-party components retain their respective licenses.

Packaging note for Meadow 1.0.1: The embedded CPython standard library is extracted unchanged into runtime/Lib. The path file points to that directory. The original 1.0 Windows executables are unchanged. Preview scripts and UI files have been updated.
