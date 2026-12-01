# AI-generated and downloaded 3D assets

## Licence gate (before any quality judgement)
Record source URL, author, licence and date for every asset next to the file.
- CC0, no attribution required (still record it): Poly Haven, ambientCG, Kenney.
- Sketchfab: CC-BY needs title, author, link and licence in the credits; NC/ND variants usually unsuitable.
- Image/text-to-3D models change terms often; read the licence at use time:
  - Tencent Hunyuan3D-2: custom licence, excludes EU, UK and South Korea, extra licence above 1M MAU.
  - Microsoft TRELLIS: MIT (verify current repo).
  - Hosted services (Meshy, Tripo): ownership depends on plan; free tiers often attribution-only.
- Photogrammetry (COLMAP, Meshroom) only from photos you have the right to use.

## Cleaning generated meshes
Generated meshes arrive as dense triangle soup with baked lighting, arbitrary scale, orientation and pivot, and messy UVs.
1. Import into Blender; scale to real metres against a known dimension (door, person).
2. Origin to base centre, front to −Y in Blender (exports to +Z).
3. Delete hidden/interior faces; decimate or retopologise to budget.
4. Re-bake textures to clean UVs; strip baked shadows where real lighting will apply.
5. Export and optimise per [blender-gltf.md](blender-gltf.md); compare in the scene next to procedural neighbours.

## Gaussian splats
Visual only: no clean collision mesh, large files, mobile risk. Pair with an invisible proxy mesh for walking. Pin the renderer version (e.g. Spark needs a recent three.js and had breaking 2.0 changes).

## AI as a modelling assistant
- Agents are strongest at parametric code: factories, layout tables, Blender scripts. Keep outputs as readable code the user can review.
- Ask the agent to name its evidence and confidence for each object, not only to produce geometry.
