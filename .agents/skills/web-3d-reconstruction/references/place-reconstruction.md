# Reconstructing a real place

## Reference-only rule
Panoramas, Street View, tour screenshots and press photos are for looking. Model geometry and proportions from them; never ship them as textures or store them in the repo. Link the source instead, and delete temporary screenshots after use.

## Locating objects
- Convert lon/lat to local metres around one origin: `dx = Δlon · 111320 · cos(lat)`, `dz = −Δlat · 110540` (good to centimetres over a few km).
- Footprints: OSM building ways first; satellite imagery for unmapped ones.
- 360° tours usually expose node metadata (lat/lon, title) in their XML/JS config (`pano.xml`, `tour.xml`, `pano2vr` player data). Read it from inside a browser session if the host blocks scripted fetches.
- A ground panorama sits in front of or inside what it shows: yard node → building a few metres behind; interior node → inside the footprint. Expect 10–40 m GPS error; cross-check with a published site plan or map pins and record which source won.
- A labelled site plan (operator's brochure, tour map) gives relative order: what is north, which house is next door. Use it to resolve GPS ambiguity.

## Reading a photo for modelling
- List: plan shape, number of bays, roof type and material, wall material, plinth height, columns, openings, distinctive ornaments, surroundings (yard paving, fences, trees).
- Scale from known sizes (door, step, person, brick course).
- Pick the 3–5 features that make the place recognisable and model those; generic detail can be shared with other buildings.

## Honesty markers
- Code comment per factory/layout entry: which nodes/photos it came from.
- UI note per place: evidence and uncertainty in the user's language (e.g. "phỏng dựng", "minh họa", "vị trí ước tính").
- Optional `userData.confidence = 'measured' | 'estimated' | 'speculative'` for tooling.
