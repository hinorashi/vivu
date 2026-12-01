# Verification loop

Run cheapest first; each layer catches what the previous cannot.

## 1. Geometry tests (Node, no GPU)
- Build the factory; `new THREE.Box3().setFromObject(group)` and assert size in metres, bottom at y ≈ 0, height range, named children present.
- Assert placement: footprint not walkable, `eye` walkable, no overlap with other new models (`Box3.intersectsBox`), no hit on roads/water.
- Old variants still build (additive-variant rule).
- Stub canvas for text: `globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect(){}, fillText(t){ labels.push(t); } }) }) }`, then restore it in `finally`.
- Optional budgets: mesh count, triangle count, no NaN in positions.

## 2. Build
Production build must succeed; size warnings are fine, errors are not.

## 3. Live check (Playwright)
- Open the dev server, jump to each new place, switch to first-person view, screenshot, look at it.
- Check console for errors and warnings.
- If headless WebGL fails, launch Chromium with SwiftShader/ANGLE flags.
- For repeatable diffs expose a ready flag and fixed camera/time, then use `toHaveScreenshot()`.
- Delete screenshots and logs written during the check.

## 4. Exported assets
`gltf-transform validate` passes; file size within budget; model appears at the right scale beside procedural neighbours.
