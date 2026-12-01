---
name: web-3d-reconstruction
description: Reconstruct a real place or object as a walkable three.js scene from maps, photos, 360° tours, Blender or AI-generated meshes. Use when modelling landmarks, buildings, props or landscape for a web 3D project, importing a GLB, or checking a reconstruction against references.
---

# Web 3D reconstruction

Turn references into lightweight, honest web 3D: geometry and proportions from evidence, original materials, every guess labelled. Fundamentals live in the `threejs-*` and `blender-*` skills; this skill is the workflow that ties them together.

## Steps

1. **Anchor.** Fix one site origin (lon/lat) and one local frame: 1 unit = 1 m, +Y up, +X east, +Z south, model front = local +Z. Put every placement in a layout module (`{id, center, yaw, width, depth, eye}`), never as magic numbers in factories.
   _Done when_ each new object has a layout entry and its coordinates came from a named source (OSM id, geotagged panorama node, map pin).

2. **Gather evidence.** For each object collect: footprint (OSM or satellite), position (GPS of panorama / photo pins), look (photos, 360° tours, official pages), and a confidence label. Read [place-reconstruction.md](references/place-reconstruction.md) for locating from panoramas and the reference-only rules.
   _Done when_ every object has position source + look source + confidence (`measured` / `estimated` / `speculative`) written in a code comment or note.

3. **Choose the build path** per object:
   - Simple architecture, props, repeated items → procedural factory. See [threejs-procedural.md](references/threejs-procedural.md).
   - Organic/complex shapes, baked detail → Blender headless → GLB. See [blender-gltf.md](references/blender-gltf.md).
   - Generated meshes or downloaded assets → [ai-3d-and-licences.md](references/ai-3d-and-licences.md) first; licence decides before quality does.

   _Done when_ each object has one path and any third-party asset has a recorded licence.

4. **Build as variants.** One factory per kind, returning a `THREE.Group` with named children and base-centre pivot. A design change adds a new style/factory (`memorial-v2`) and keeps the old one rendering.
   _Done when_ old styles still pass their tests and new ones are registered beside them.

5. **Place and collide.** Footprints of unmapped buildings join the obstacle list; every viewpoint (`eye`) and decorative prop is checked against walkability, ponds and roads before it ships.
   _Done when_ an automated check proves no new footprint hits a building, water, barrier or road, and every eye point is walkable.

6. **Verify.** Run the loop in [verification.md](references/verification.md): unit tests on geometry, production build, live screenshot from a viewpoint, console clean.
   _Done when_ tests and build pass, each new object has been seen in a screenshot from its viewpoint, and the console shows no errors.

7. **Document honestly.** UI notes say "reconstruction / illustrative" for anything estimated; sources list links to the references; README lists new places.
   _Done when_ every new user-facing place has a note naming its evidence and its uncertainty, and temporary screenshots are deleted.

## Lessons kept from practice

- Merge geometry per colour inside a factory (`mergeGeometries`): draw calls, not triangles, are the usual bottleneck.
- Render on demand; ambient motion (flags, water) runs in a shader via `onBeforeCompile` with one shared time uniform that the loop advances only while motion is allowed (pause button, `prefers-reduced-motion`).
- Text on models (signs, plaques) goes through a canvas texture; tests stub `document.createElement('canvas')` and can assert the rendered strings.
- Deep links into 360° tour players (Pano2VR, krpano) are often overwritten by the player's start node; open a named tab and send a changed hash (`#node12,v2`) to force navigation.
- Rough beats missing: a plausible, labelled reconstruction is more useful than an empty lot, provided its uncertainty is visible.
