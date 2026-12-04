import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createMinimapView,
  drawMinimap,
  minimapContains,
  minimapPointContains,
  minimapToWorld,
  worldToMinimap
} from '../src/minimap.js';

const bounds = { left: -100, right: 300, top: -50, bottom: 250 };
const styles = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');

test('touch walk and fly modes keep the minimap visible', () => {
  assert.doesNotMatch(
    styles,
    /(?:body:not\(\[data-mode="overview"\]\)\s+)?\.inset\s*\{\s*display\s*:\s*none/
  );
});

test('full minimap view preserves world aspect ratio', () => {
  const view = createMinimapView(bounds, 800, 400, { padding: 20 });
  const origin = worldToMinimap(view, { x: 100, z: 100 });
  assert.equal((origin.x - view.offsetX) / view.scale, 100);
  assert.equal((origin.y - view.offsetY) / view.scale, 100);
  assert.ok(minimapContains(view, { x: bounds.left, z: bounds.top }));
  assert.ok(minimapContains(view, { x: bounds.right, z: bounds.bottom }));
  assert.equal(minimapContains(view, { x: bounds.right + 1, z: bounds.top }), false);
  const topLeft = worldToMinimap(view, { x: bounds.left, z: bounds.top });
  assert.ok(minimapPointContains(view, topLeft));
  assert.equal(minimapPointContains(view, { x: 0, y: 0 }), false);
});

test('cropped minimap view and clicks keep the same world transform', () => {
  const view = createMinimapView(bounds, 300, 180, {
    center: { x: 20, z: 30 },
    span: 120,
    padding: 0
  });
  const clicked = { x: 100, y: 70 };
  assert.deepEqual(worldToMinimap(view, minimapToWorld(view, clicked)), clicked);
  assert.deepEqual(
    minimapToWorld(view, worldToMinimap(view, { x: -5, z: 18 })),
    { x: -5, z: 18 }
  );
});

test('draws traveler markers without referencing an undefined label option', () => {
  const context = new Proxy({}, {
    get(target, property) {
      if (!(property in target)) target[property] = () => {};
      return target[property];
    }
  });
  assert.doesNotThrow(() => drawMinimap(context, {
    background: {},
    bounds,
    width: 300,
    height: 180,
    center: { x: 20, z: 30 },
    participants: [{
      id: 'traveler',
      name: 'Sen',
      mode: 'walk',
      self: false,
      position: { x: 20, y: 0, z: 30 }
    }],
    showNames: true
  }));
});
