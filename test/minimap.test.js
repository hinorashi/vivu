import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createMinimapView,
  drawMinimap,
  minimapFitSpan,
  minimapContains,
  minimapPointContains,
  minimapToWorld,
  projectMinimapMarker,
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

test('zoomed minimap marker projects off-screen travelers to the edge', () => {
  const view = createMinimapView(bounds, 300, 180, {
    center: { x: 20, z: 30 },
    span: 120,
    padding: 8
  });
  const marker = projectMinimapMarker(view, { x: 260, z: 30 }, {
    inset: 10
  });
  assert.equal(marker.edge, true);
  assert.equal(marker.point.x, view.right * view.scale + view.offsetX - 10);
  assert.ok(Math.abs(marker.point.y - 90) < 1);

  const inside = projectMinimapMarker(view, { x: 20, z: 30 }, {
    inset: 10
  });
  assert.equal(inside.edge, false);
});

test('fit span keeps the whole world visible for different minimap aspect ratios', () => {
  const wideSpan = minimapFitSpan(bounds, 800, 400, { padding: 20 });
  assert.ok(Math.abs(wideSpan - 633.3333333333) < .001);
  const tallSpan = minimapFitSpan(bounds, 300, 500, { padding: 20 });
  assert.equal(tallSpan, 400);
  const view = createMinimapView(bounds, 300, 500, {
    center: { x: 100, z: 100 },
    span: tallSpan,
    padding: 20
  });
  assert.ok(minimapContains(view, { x: bounds.left, z: bounds.top }));
  assert.ok(minimapContains(view, { x: bounds.right, z: bounds.bottom }));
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

test('draws self as one heading marker instead of overlapping a mode marker', () => {
  let flyRects = 0;
  let fills = 0;
  const context = new Proxy({}, {
    get(target, property) {
      if (property === 'fillRect') return () => { flyRects += 1; };
      if (property === 'fill') return () => { fills += 1; };
      if (!(property in target)) target[property] = () => {};
      return target[property];
    }
  });
  drawMinimap(context, {
    background: {},
    bounds,
    width: 300,
    height: 180,
    center: { x: 20, z: 30 },
    participants: [{
      id: 'self',
      name: 'Bạn',
      mode: 'fly',
      self: true,
      position: { x: 20, y: 8, z: 30 }
    }]
  });
  assert.equal(flyRects, 1);
  assert.equal(fills, 1);
});
