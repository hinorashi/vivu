# Procedural models in three.js

## Factory contract
- `createX(opts, assets?) → THREE.Group`; pivot at base centre (y = 0 on the ground), front faces local +Z, sizes in metres.
- Name the group and key children (`roof`, `sign`, `flag`) so tests, screenshots and picking can find them; prefix with the placement id when added to the scene.
- Validate inputs and throw on missing assets or non-finite sizes instead of rendering a broken model.
- Keep a small builder (`part(color, geometry, x, y, z)`, `box(...)`, `beam(a, b, r)`, `roof(...)`, `sign(...)`) and `finish()` that merges parts by material. Every factory then reads as a list of dimensions.

## Proportions that read as real
- Door 2.0–2.1 × 0.8–0.9 m, step riser 0.15–0.18 m, tread 0.28–0.30 m, rail 0.9 m, person 1.7 m, column Ø 0.2–0.3 m for timber halls.
- Vernacular roofs: rise ≈ 0.3–0.4 × span for thatch, flatter and curled eaves for tiled temples.
- Scale every new factory against an existing one in the same screenshot before tuning details.

## Performance
- Draw calls over triangles: merge static parts per material (`BufferGeometryUtils.mergeGeometries`, apply transforms first); `InstancedMesh` for many copies (trees, lanterns, flowers).
- Share materials and textures through a cache keyed by colour/texture; dispose only when nothing uses them.
- `renderer.setPixelRatio(Math.min(devicePixelRatio, 2))`; check `renderer.info.render.calls` after adding a module.
- Render on demand for static scenes; animate only what is visible and allowed.

## Animation without per-frame CPU work
- Extend a built-in material with `onBeforeCompile`: inject `uniform float uTime` and displace in `#include <begin_vertex>`; set `customProgramCacheKey` when variants differ.
- Drive all such materials from one shared `{ value }` uniform object; advance it in the render loop only when motion is enabled, so pausing freezes every flag and wave at once.

## Colour and textures
- Colour textures `colorSpace = SRGBColorSpace`; data maps (normal, roughness) stay linear.
- Repeat tiling textures by world size (`uv * size / tileSize`) so materials keep scale across factory sizes.
- Use original, procedural or CC0 textures; reference photos never become textures.

## Sources
- three.js docs: InstancedMesh, BufferGeometryUtils, Material.onBeforeCompile, WebGLRenderer.info, Box3 (threejs.org/docs).
- three.js manual: rendering on demand, cleanup, color management.
- Rule-of-thumb budgets (≈100–200 draw calls on mobile) are not from an authoritative source; measure on target devices.
