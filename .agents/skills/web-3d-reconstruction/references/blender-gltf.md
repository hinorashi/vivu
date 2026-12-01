# Blender → GLB for the web

## Running Blender from an agent
- Locate `blender` via a `BLENDER` env var, then PATH, then the OS install folder (Windows: `C:\Program Files\Blender Foundation\Blender <ver>\blender.exe`). Wrap this in a repo script so the agent never hard-codes a path.
- Headless: `blender -b [file.blend] --factory-startup -P script.py -- --out out.glb`. Arguments after `--` belong to the script: `sys.argv[sys.argv.index('--') + 1:]`. Exit non-zero on failure (`sys.exit(1)`).
- Provide a `--check` mode that prints the Blender version and exits; run it before any export task.
- Prefer the data API (`bpy.data.meshes.new`, `bmesh`) over `bpy.ops`: operators depend on context, selection and mode, and break headless.
- Agent-written scripts on disk are reviewable; live bridges (Blender MCP sockets) run arbitrary Python with user privileges. Use them only from the official repo, locally, with code review.

## Modelling for export
- Unit scale 1.0 = 1 m; origin at base centre; apply rotation and scale (`transform_apply(rotation=True, scale=True)`).
- Unique object/material names without spaces; `.001` suffixes signal accidental duplicates.
- Only Principled BSDF maps cleanly to glTF (base colour, metallic, roughness, normal via Normal Map node with Non-Color image, emission, alpha). Procedural nodes do not export: bake to textures first.
- Textures power-of-two, ≤ 2048 px for props; LODs via Decimate (`Name_LOD0`, `Name_LOD1`) and `THREE.LOD`.

## Export
- `bpy.ops.export_scene.gltf(filepath=..., export_format='GLB', export_yup=True, export_apply=True)`; `export_apply` applies modifiers but drops shape keys.
- Validate and optimise: `gltf-transform inspect`, then `prune → dedup → weld → (simplify) → resize → compress`, then `gltf-transform validate`.
- Compression: meshopt by default for interactive scenes (fast decode, animation support); Draco when download size dominates; textures via KTX2 (ETC1S colour, UASTC normals) or WebP.
- Loader wiring: `GLTFLoader` + `setMeshoptDecoder`, `setDRACOLoader(...setDecoderPath)`, `setKTX2Loader(...setTranscoderPath).detectSupport(renderer)`; serve decoder files or the model loads blank.

## Integration
- Commit GLB plus its licence/source note; load once and clone into factories so procedural and imported parts share placement code.
- A redesigned GLB gets a new file name; the old one stays referenced until removed deliberately.

## Sources
- glTF 2.0 spec (coordinate system, units): registry.khronos.org/glTF/specs/2.0
- Blender manual: glTF add-on, command-line arguments, apply transforms, Cycles baking; Blender Python API "gotchas".
- gltf-transform CLI: gltf-transform.dev/cli
- Draco vs meshopt comparisons are third-party articles; check zeux/meshoptimizer and KHR_draco_mesh_compression for primary detail.
- Related skill packs: `el4cteo/blender-skills` (Blender 5.x, headless QA), `full-stack-skills/threejs-skills`.
