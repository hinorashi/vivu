import * as T from 'three';
import { drawHeritage } from './heritage.js';

function roofOf(ring, height) {
  const corners = ring.slice(0, -1);
  if (corners.length !== 4) return null;
  const len = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  if (len(corners[0], corners[1]) < len(corners[1], corners[2])) corners.push(corners.shift());
  const cx = corners.reduce((s, p) => s + p[0] / 4, 0);
  const cz = corners.reduce((s, p) => s + p[1] / 4, 0);
  const [a, b, c, d] = corners.map(([x, z]) => [cx + (x - cx) * 1.1, height, cz + (z - cz) * 1.1]);
  const ridgeY = height + Math.min(3.2, len(corners[1], corners[2]) * .32);
  const ridge = (p, q) => [
    (p[0] + q[0]) * .41 + cx * .18,
    ridgeY,
    (p[2] + q[2]) * .41 + cz * .18
  ];
  const l = ridge(a, d), r = ridge(b, c);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(
    [a,b,r, a,r,l, b,c,r, c,d,l, c,l,r, d,a,l].flat(), 3
  ));
  geometry.computeVertexNormals();
  return geometry;
}

function clearPlaceholder(landscape, id) {
  const placeholder = landscape.skeleton.getObjectByName(id);
  if (!placeholder) return;
  placeholder.geometry?.dispose();
  placeholder.material?.dispose();
  landscape.skeleton.remove(placeholder);
}

export function drawLandscapeBuilding(feature, scene, assets, landscape, {
  group,
  roofHeight = 3.4
}) {
  const existing = scene.children.length;
  if (drawHeritage(feature, scene, assets)) {
    clearPlaceholder(landscape, feature.id);
    return scene.children.slice(existing);
  }

  clearPlaceholder(landscape, feature.id);
  const ring = feature.points[0];
  const shape = new T.Shape(ring.slice(0, -1).map(([x, z]) => new T.Vector2(x, -z)));
  const wall = new T.ExtrudeGeometry(shape, {
    depth: roofHeight,
    bevelEnabled: false
  }).rotateX(-Math.PI / 2);
  group('#e5cda6', wall);
  const roof = roofOf(ring, roofHeight);
  if (roof) {
    group(feature.id === 'way/241936043' ? '#a78550' : '#b59672', roof);
  } else {
    group('#aa896e', new T.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, roofHeight + .02, 0));
  }
  return [];
}
