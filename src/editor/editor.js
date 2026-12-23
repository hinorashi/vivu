import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import dataUrl from '../../lang-sen.geo.json?url';
import satelliteUrl from '../../assets/sentinel.png';
import { inside, meanPoint, readMap, roadWidth } from '../map.js';
import { readPlaces } from '../places.js';
import { readArrival } from '../arrival.js';
import { readWalkways } from '../walkways.js';
import { readParkingPath } from '../parking.js';
import { parkingSites } from '../village-layout.js';
import { houseEntrances } from '../house-access.js';
import { createLandscapeSkeleton } from '../landscape-skeleton.js';
import { catalogEntry, catalogGroups, createCatalogInstance, measureCatalogInstance, sceneCatalog } from '../scene-catalog.js';
import { createSceneEditsLayer } from '../scene-edits-runtime.js';
import {
  emptySceneEdits, moverLoops, nextEditId, normalizeSceneEdits, pathHighways, pathSurfaces,
  routeTrack, serializeSceneEdits, summarizeSceneEdits, transformPoint
} from '../scene-edits-domain.js';
import { toast } from '../toast.js';
import './editor.css';

const api = '/__vivu-editor/scene-edits';
const degrees = Math.PI / 180;
const $ = selector => document.querySelector(selector);
const canvas = $('#editor-scene'), stage = $('.editor-stage'), hint = $('#editor-hint'), statusBar = $('#editor-status');
const inspector = $('#inspector'), issuesList = $('#issues');
const lockedTransforms = new Set(houseEntrances.map(house => house.id));
const highwayLabels = { footway: 'Lối đi bộ', path: 'Đường mòn', pedestrian: 'Phố đi bộ', service: 'Đường nội bộ', residential: 'Đường làng', track: 'Đường đất' };
const surfaceLabels = { paving_stones: 'Đá lát', concrete: 'Bê tông', asphalt: 'Nhựa', ground: 'Đất', sett: 'Đá hộc' };
const loopLabels = { pingpong: 'Đi rồi quay lại', loop: 'Vòng khép kín', once: 'Đi một lần' };
const kindLabels = { building: 'Nhà', water: 'Mặt nước', barrier: 'Vật cản', garden: 'Vườn', plaza: 'Sân', parking: 'Bãi xe', road: 'Đường' };

const clone = value => structuredClone(value);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const round = value => Math.round(value * 1000) / 1000 || 0;
const yieldFrame = () => new Promise(resolve => requestAnimationFrame(() => resolve()));
const featureKey = edits => JSON.stringify([edits.hidden, edits.transforms, edits.roads]);

const state = {
  data: null, satellite: null, assets: null,
  saved: { edits: emptySceneEdits(), hash: '', source: '' },
  edits: emptySceneEdits(),
  baseMap: null, map: null,
  undo: [], redo: [],
  tool: 'select', selection: null, handle: -1,
  draft: null, ghost: null, playing: false,
  live: null, builtKey: '', building: false
};

const renderer = new T.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
const camera = new T.PerspectiveCamera(50, 1, .2, 6000);
camera.position.set(80, 160, 220);
const orbit = new OrbitControls(camera, canvas);
orbit.target.set(0, 0, 0);
orbit.maxPolarAngle = 1.48;
orbit.maxDistance = 1600;
orbit.enableDamping = true;
const transform = new TransformControls(camera, canvas);
transform.setSize(.8);
const overlay = new T.Group();
overlay.name = 'editor-overlay';
const proxy = new T.Object3D();
proxy.name = 'editor-proxy';
let scene = new T.Scene(), layer = null, landscape = null, buildToken = 0;

const raycaster = new T.Raycaster(), pointer = new T.Vector2(), groundPlane = new T.Plane(new T.Vector3(0, 1, 0), 0);
const lineMaterials = {
  path: new T.LineBasicMaterial({ color: '#2f6fd1', depthTest: false, transparent: true }),
  road: new T.LineBasicMaterial({ color: '#d3742f', depthTest: false, transparent: true }),
  roadBase: new T.LineBasicMaterial({ color: '#8d8d80', depthTest: false, transparent: true, opacity: .7 }),
  route: new T.LineBasicMaterial({ color: '#9a3fb8', depthTest: false, transparent: true }),
  hidden: new T.LineBasicMaterial({ color: '#d0342c', depthTest: false, transparent: true }),
  moved: new T.LineBasicMaterial({ color: '#e0a21c', depthTest: false, transparent: true }),
  draft: new T.LineBasicMaterial({ color: '#ffffff', depthTest: false, transparent: true }),
  pick: new T.LineBasicMaterial({ color: '#ffe066', depthTest: false, transparent: true })
};
const handleGeometry = new T.SphereGeometry(.5, 14, 10);
const handleMaterial = new T.MeshBasicMaterial({ color: '#ffffff', depthTest: false });
const handleActive = new T.MeshBasicMaterial({ color: '#ffcf3a', depthTest: false });

function snap(value, step = .5) {
  return $('#snap').checked ? Math.round(value / step) * step : round(value);
}

function setHint(text) {
  hint.textContent = text;
}

function polygonArea(ring) {
  return Math.abs(ring.slice(1).reduce((sum, b, i) => sum + ring[i][0] * b[1] - b[0] * ring[i][1], 0) / 2);
}

function ringOf(feature) {
  if (!Array.isArray(feature.points?.[0])) return null;
  return Array.isArray(feature.points[0][0]) ? feature.points[0] : null;
}

function baseFeature(id) {
  return state.baseMap.features.find(feature => feature.id === id) ?? null;
}

function selectionLabel(selection) {
  if (!selection) return '';
  const item = findEditItem(selection);
  if (item) return item.label || catalogEntry(item.catalog)?.label || selection.id;
  const feature = baseFeature(selection.id);
  return feature?.name || selection.id;
}

function findEditItem(selection) {
  if (!selection) return null;
  const list = { object: state.edits.objects, mover: state.edits.movers, path: state.edits.paths }[selection.type];
  return list?.find(item => item.id === selection.id) ?? null;
}

// ---- Lịch sử và áp dụng thay đổi ----

function commit(mutate, { select } = {}) {
  const before = clone(state.edits);
  const draft = clone(state.edits);
  try {
    mutate(draft);
    const next = normalizeSceneEdits(draft);
    if (same(next, before)) return false;
    state.undo.push(before);
    if (state.undo.length > 200) state.undo.shift();
    state.redo = [];
    state.edits = next;
  } catch (error) {
    toast.error(error.message);
    return false;
  }
  if (select !== undefined) state.selection = select;
  apply();
  return true;
}

function beginLive() {
  if (!state.live) state.live = clone(state.edits);
}

function endLive() {
  const before = state.live;
  state.live = null;
  if (!before) return;
  try {
    const next = normalizeSceneEdits(state.edits);
    if (!same(next, before)) {
      state.undo.push(before);
      state.redo = [];
    }
    state.edits = next;
  } catch (error) {
    toast.error(error.message);
    state.edits = before;
  }
  apply();
}

function travel(from, to) {
  if (!from.length) return;
  to.push(clone(state.edits));
  state.edits = from.pop();
  if (state.selection && !findEditItem(state.selection) && ['object', 'mover', 'path'].includes(state.selection.type)) {
    state.selection = null;
  }
  apply();
}

function apply({ repaint = true } = {}) {
  layer?.sync(state.edits);
  if (repaint) {
    try {
      state.map = readMap(state.data, { edits: state.edits });
      landscape?.repaint(state.map, safeArrival(state.map));
    } catch (error) {
      setHint(`Bản đồ chưa hợp lệ: ${error.message}`);
    }
  }
  drawOverlay();
  attachTransform();
  renderInspector();
  updateChrome();
}

function safeArrival(map) {
  try {
    return readArrival(map);
  } catch {
    return readArrival(state.baseMap);
  }
}

function updateChrome() {
  const dirty = !same(state.edits, state.saved.edits);
  $('#undo').disabled = !state.undo.length;
  $('#redo').disabled = !state.redo.length;
  $('#save').disabled = !dirty;
  $('[data-tool="route"]').disabled = state.selection?.type !== 'mover';
  const stale = featureKey(state.edits) !== state.builtKey;
  $('#rebuild').classList.toggle('ui-button--primary', stale);
  $('#rebuild').classList.toggle('ui-button--secondary', !stale);
  for (const button of document.querySelectorAll('[data-tool]')) {
    button.setAttribute('aria-pressed', String(button.dataset.tool === state.tool));
  }
  statusBar.innerHTML = '';
  const parts = [
    dirty ? '<b>● Chưa lưu</b>' : 'Đã đồng bộ với src/scene-edits.js',
    summarizeSceneEdits(state.edits),
    stale ? '<b>Nhà/đường gốc đã đổi · bấm “Dựng lại cảnh” để xem đầy đủ</b>' : '',
    state.building ? 'Đang dựng cảnh…' : ''
  ].filter(Boolean);
  statusBar.innerHTML = parts.map(part => `<span>${part}</span>`).join('');
  document.title = `${dirty ? '● ' : ''}Live Editor · Vi Vu Làng Sen`;
}

// ---- Cảnh 3D ----

function addLights(target) {
  target.background = new T.Color('#d9e3cd');
  target.add(new T.HemisphereLight('#fff8e4', '#b8c5a6', 1.65));
  const sun = new T.DirectionalLight('#fff2d6', 1.65);
  sun.position.set(-170, 230, -110);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -245, right: 245, top: 245, bottom: -245, near: 1, far: 640 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = .12;
  target.add(sun);
}

function disposeScene(target) {
  target.traverse(object => {
    if (object === overlay || overlay.getObjectById(object.id)) return;
    object.geometry?.dispose?.();
    for (const material of [object.material].flat()) {
      if (material?.map?.isCanvasTexture) material.map.dispose();
    }
  });
}

async function buildScene() {
  const token = ++buildToken;
  let map;
  try {
    map = readMap(state.data, { edits: state.edits });
  } catch (error) {
    toast.error(`Chưa dựng lại được cảnh: ${error.message}`);
    return;
  }
  state.building = true;
  updateChrome();
  const next = new T.Scene();
  addLights(next);
  const nextLandscape = createLandscapeSkeleton(next, renderer, map, state.satellite, safeArrival(map));
  const buildings = new Set(map.features.filter(feature => feature.kind === 'building').map(feature => feature.id));
  const nextLayer = createSceneEditsLayer(next, {
    assets: state.assets, edits: state.edits, featureDriven: name => buildings.has(name),
    onError: (message, error) => { console.warn(message, error); toast.warning(message); }
  });
  nextLayer.seek(layer?.time ?? 0);
  next.add(overlay, transform.getHelper(), proxy);
  const previous = scene;
  scene = next;
  layer = nextLayer;
  landscape = nextLandscape;
  state.map = map;
  state.builtKey = featureKey(state.edits);
  if (state.ghost) scene.add(state.ghost.root);
  disposeScene(previous);
  apply({ repaint: false });
  const { completeLandscape } = await import('../landscape.js');
  await completeLandscape(next, map, state.assets, nextLandscape, {
    yieldFrame,
    onRootsAdded: roots => { if (token === buildToken) nextLayer.applyExisting(roots); },
    onProgress: message => { if (token === buildToken) setHint(`Đang dựng ${message.toLowerCase()}…`); }
  });
  if (token !== buildToken) return;
  renderer.shadowMap.needsUpdate = true;
  state.building = false;
  nextLayer.sync(state.edits);
  setToolHint();
  updateChrome();
}

// ---- Lớp phủ: đường, tuyến, đối tượng ẩn và điểm điều khiển ----

function line(points, material, y = .35, closed = false) {
  const vertices = points.map(([x, z]) => new T.Vector3(x, y, z));
  if (closed && vertices.length) vertices.push(vertices[0].clone());
  const geometry = new T.BufferGeometry().setFromPoints(vertices);
  const object = new T.Line(geometry, material);
  object.renderOrder = 20;
  object.frustumCulled = false;
  return object;
}

function selectedPolyline() {
  const selection = state.selection;
  if (!selection) return null;
  if (selection.type === 'path') return findEditItem(selection)?.points ?? null;
  if (selection.type === 'mover') return findEditItem(selection)?.route ?? null;
  if (selection.type === 'road') return state.edits.roads[selection.id]?.points ?? baseFeature(selection.id)?.points ?? null;
  return null;
}

function drawOverlay() {
  for (const child of [...overlay.children]) {
    overlay.remove(child);
    child.geometry?.dispose?.();
  }
  for (const path of state.edits.paths) overlay.add(line(path.points, lineMaterials.path));
  for (const [id, road] of Object.entries(state.edits.roads)) {
    const original = baseFeature(id);
    if (original) overlay.add(line(original.points, lineMaterials.roadBase, .3));
    overlay.add(line(road.points, lineMaterials.road));
  }
  for (const mover of state.edits.movers) overlay.add(line(mover.route, lineMaterials.route, .5, mover.loop === 'loop'));
  for (const feature of state.baseMap.features) {
    const hidden = state.edits.hidden.some(id => feature.id === id || feature.id.startsWith(`${id}/`));
    if (hidden) {
      const ring = ringOf(feature) ?? (Array.isArray(feature.points[0]) ? feature.points : null);
      if (ring) overlay.add(line(ring, lineMaterials.hidden, .45));
    }
  }
  for (const [id, item] of Object.entries(state.edits.transforms)) {
    for (const feature of state.baseMap.features.filter(f => f.id === id || f.id.startsWith(`${id}/`))) {
      const ring = ringOf(feature);
      if (ring) overlay.add(line(ring.map(point => transformPoint(point, item)), lineMaterials.moved, .45));
    }
  }
  if (state.selection?.type === 'feature') {
    for (const feature of state.baseMap.features.filter(f => f.id === state.selection.id || f.id.startsWith(`${state.selection.id}/`))) {
      const ring = ringOf(feature);
      if (ring) overlay.add(line(ring, lineMaterials.pick, .5));
    }
  }
  if (state.selection?.type === 'road' && !state.edits.roads[state.selection.id]) {
    overlay.add(line(baseFeature(state.selection.id).points, lineMaterials.pick, .5));
  }
  const points = state.tool === 'select' ? selectedPolyline() : null;
  points?.forEach(([x, z], index) => {
    const handle = new T.Mesh(handleGeometry, index === state.handle ? handleActive : handleMaterial);
    handle.position.set(x, .5, z);
    handle.renderOrder = 30;
    handle.userData.handle = index;
    handle.userData.dot = true;
    overlay.add(handle);
  });
  if (state.draft) {
    const preview = state.draft.cursor ? [...state.draft.points, state.draft.cursor] : state.draft.points;
    if (preview.length > 1) overlay.add(line(preview, lineMaterials.draft, .55));
    state.draft.points.forEach(([x, z]) => {
      const dot = new T.Mesh(handleGeometry, handleActive);
      dot.position.set(x, .5, z);
      dot.renderOrder = 30;
      dot.userData.dot = true;
      overlay.add(dot);
    });
  }
}

// ---- Gizmo biến đổi ----

function attachTransform() {
  transform.detach();
  const selection = state.selection;
  if (!selection || state.tool !== 'select' || state.building && !layer) return;
  transform.showX = transform.showY = transform.showZ = true;
  if (selection.type === 'object') {
    const root = layer?.objectRoot(selection.id);
    if (root) transform.attach(root);
  } else if (selection.type === 'mover') {
    const root = layer?.objectRoot(selection.id);
    if (!root) return;
    transform.setMode('translate');
    transform.showY = false;
    transform.attach(root);
  } else if (selection.type === 'feature' && !lockedTransforms.has(selection.id)) {
    const pivot = featurePivot(selection.id);
    const item = state.edits.transforms[selection.id];
    proxy.position.set(pivot[0] + (item?.offset[0] ?? 0), 0, pivot[1] + (item?.offset[1] ?? 0));
    proxy.rotation.set(0, (item?.yaw ?? 0) * degrees, 0);
    proxy.scale.setScalar(item?.scale ?? 1);
    if (transform.mode === 'rotate') transform.showX = transform.showZ = false;
    if (transform.mode === 'translate') transform.showY = false;
    transform.attach(proxy);
  }
  transform.setTranslationSnap($('#snap').checked ? .5 : null);
  transform.setRotationSnap($('#snap').checked ? 15 * degrees : null);
  transform.setScaleSnap($('#snap').checked ? .05 : null);
}

function featurePivot(id) {
  if (state.edits.transforms[id]) return state.edits.transforms[id].pivot;
  const root = scene.getObjectByName(id);
  if (root && (root.parent === scene || root.parent?.name === 'landscape-skeleton')) return [round(root.position.x), round(root.position.z)];
  const owned = state.baseMap.features.filter(f => f.id === id || f.id.startsWith(`${id}/`));
  const ring = owned.map(ringOf).find(Boolean);
  if (ring) return meanPoint(ring.slice(0, -1)).map(round);
  return [round(proxy.position.x), round(proxy.position.z)];
}

let moverDragStart = null;
transform.addEventListener('dragging-changed', event => {
  orbit.enabled = !event.value;
  if (event.value) {
    beginLive();
    if (state.selection?.type === 'mover') {
      setPlaying(false);
      moverDragStart = { root: transform.object.position.clone(), route: clone(findEditItem(state.selection).route) };
    }
  } else {
    moverDragStart = null;
    endLive();
  }
});

transform.addEventListener('objectChange', () => {
  const selection = state.selection, object = transform.object;
  if (!selection || !object) return;
  if (selection.type === 'object') {
    const item = findEditItem(selection);
    item.position = [round(object.position.x), round(object.position.z)];
    item.elevation = round(Math.max(-50, object.position.y));
    const euler = new T.Euler().setFromQuaternion(object.quaternion, 'YXZ');
    item.rotation = [euler.x, euler.y, euler.z].map(value => round(value / degrees));
    item.scale = [object.scale.x, object.scale.y, object.scale.z].map(value => round(Math.max(.01, value)));
  } else if (selection.type === 'mover' && moverDragStart) {
    const item = findEditItem(selection);
    const dx = object.position.x - moverDragStart.root.x, dz = object.position.z - moverDragStart.root.z;
    item.route = moverDragStart.route.map(([x, z]) => [round(x + dx), round(z + dz)]);
  } else if (selection.type === 'feature') {
    const pivot = featurePivot(selection.id);
    const previous = state.edits.transforms[selection.id]?.scale ?? 1;
    const scale = [object.scale.x, object.scale.y, object.scale.z].reduce((best, value) =>
      Math.abs(value - previous) > Math.abs(best - previous) ? value : best, previous);
    object.scale.setScalar(scale);
    state.edits.transforms[selection.id] = {
      pivot,
      offset: [round(object.position.x - pivot[0]), round(object.position.z - pivot[1])],
      yaw: round(object.rotation.y / degrees),
      scale: round(Math.max(.05, scale))
    };
  }
  layer.sync(state.edits);
  if (selection.type !== 'object') drawOverlay();
});

// ---- Chọn, đặt, vẽ bằng chuột ----

function pointerRay(event) {
  const rect = canvas.getBoundingClientRect();
  pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
}

function groundPoint(event) {
  pointerRay(event);
  const hit = raycaster.ray.intersectPlane(groundPlane, new T.Vector3());
  return hit ? [snap(hit.x), snap(hit.z)] : null;
}

function pickHandle(event) {
  pointerRay(event);
  const hit = raycaster.intersectObjects(overlay.children.filter(child => child.userData.handle !== undefined), false)[0];
  return hit ? hit.object.userData.handle : -1;
}

function sceneRoot(object) {
  let current = object, named = null;
  while (current && current !== scene) {
    if (current.userData.editId) return { edit: current };
    if (current.name && current.parent && (current.parent === scene || current.parent.name === 'landscape-skeleton')) named = current;
    current = current.parent;
  }
  return { named };
}

function pickFeatureAt([x, z]) {
  const polygons = state.baseMap.features
    .filter(feature => ['building', 'water', 'barrier', 'garden', 'plaza', 'parking'].includes(feature.kind))
    .map(feature => ({ feature, ring: ringOf(feature) }))
    .filter(({ ring }) => ring && inside([x, z], ring))
    .sort((a, b) => polygonArea(a.ring) - polygonArea(b.ring));
  if (polygons.length) return { type: 'feature', id: polygons[0].feature.id };
  let best = null;
  for (const feature of state.baseMap.features.filter(f => f.kind === 'road')) {
    const points = state.edits.roads[feature.id]?.points ?? feature.points;
    const limit = (Number.parseFloat(feature.width) || roadWidth(feature.highway)) / 2 + 1.5;
    for (let i = 1; i < points.length; i++) {
      const distance = segmentDistance([x, z], points[i - 1], points[i]);
      if (distance < limit && (!best || distance < best.distance)) best = { distance, id: feature.id };
    }
  }
  return best ? { type: 'road', id: best.id } : null;
}

function segmentDistance([x, z], [ax, az], [bx, bz]) {
  const dx = bx - ax, dz = bz - az, length = dx * dx + dz * dz;
  const t = length ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / length)) : 0;
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
}

function pickAt(event) {
  pointerRay(event);
  const targets = scene.children.filter(child => child !== overlay && child !== proxy && child !== transform.getHelper() && child !== state.ghost?.root);
  for (const hit of raycaster.intersectObjects(targets, true)) {
    if (!hit.object.visible) continue;
    const { edit, named } = sceneRoot(hit.object);
    if (edit) return { type: edit.userData.editKind, id: edit.userData.editId };
    if (named && (named.name.includes('/') || state.baseMap.features.some(f => f.id === named.name))) {
      return { type: 'feature', id: named.name };
    }
    const feature = pickFeatureAt([hit.point.x, hit.point.z]);
    if (feature) return feature;
    break;
  }
  const point = groundPoint(event);
  return point ? pickFeatureAt(point) : null;
}

function select(selection) {
  state.selection = selection;
  state.handle = -1;
  apply({ repaint: false });
}

let press = null;
canvas.addEventListener('pointerdown', event => {
  if (event.button !== 0 || transform.axis) return;
  press = { x: event.clientX, y: event.clientY, handle: -1 };
  if (state.tool === 'select') {
    const handle = pickHandle(event);
    if (handle >= 0) {
      press.handle = handle;
      state.handle = handle;
      orbit.enabled = false;
      beginLive();
      canvas.setPointerCapture(event.pointerId);
      drawOverlay();
    }
  }
});

canvas.addEventListener('pointermove', event => {
  if (press?.handle >= 0) {
    const point = groundPoint(event);
    const points = livePolyline();
    if (point && points) {
      points[press.handle] = point;
      layer.sync(state.edits);
      drawOverlay();
    }
    return;
  }
  if (state.tool === 'place' && state.ghost) {
    const point = groundPoint(event);
    if (point) state.ghost.root.position.set(point[0], 0, point[1]);
  }
  if (state.draft) {
    state.draft.cursor = groundPoint(event);
    drawOverlay();
  }
});

canvas.addEventListener('pointerup', event => {
  if (!press) return;
  const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y) > 5;
  const handle = press.handle;
  press = null;
  if (handle >= 0) {
    orbit.enabled = true;
    canvas.releasePointerCapture(event.pointerId);
    endLive();
    return;
  }
  if (moved || event.button !== 0) return;
  onClick(event);
});

canvas.addEventListener('dblclick', event => {
  if (state.draft) {
    event.preventDefault();
    finishDraft();
  }
});

// Lấy mảng điểm có thể sửa trực tiếp trong state.edits (tạo override cho đường gốc nếu cần).
function livePolyline() {
  const selection = state.selection;
  if (!selection) return null;
  if (selection.type === 'path') return findEditItem(selection)?.points;
  if (selection.type === 'mover') return findEditItem(selection)?.route;
  if (selection.type === 'road') {
    state.edits.roads[selection.id] ??= { points: clone(baseFeature(selection.id).points) };
    return state.edits.roads[selection.id].points;
  }
  return null;
}

function onClick(event) {
  const point = groundPoint(event);
  if (state.tool === 'place') return placeFromCatalog(point, event.shiftKey);
  if (state.draft) {
    if (point && !samePoint(point, state.draft.points.at(-1))) state.draft.points.push(point);
    drawOverlay();
    return;
  }
  if (event.shiftKey && point && selectedPolyline()) return insertPoint(point);
  select(pickAt(event));
}

function samePoint(a, b) {
  return !!a && !!b && Math.hypot(a[0] - b[0], a[1] - b[1]) < .05;
}

function insertPoint(point) {
  const points = selectedPolyline();
  let index = points.length, best = Infinity;
  for (let i = 1; i < points.length; i++) {
    const distance = segmentDistance(point, points[i - 1], points[i]);
    if (distance < best) { best = distance; index = i; }
  }
  commit(draft => {
    const target = polylineIn(draft);
    target.splice(index, 0, point);
  });
  state.handle = index;
  drawOverlay();
}

function polylineIn(draft) {
  const selection = state.selection;
  if (selection.type === 'path') return draft.paths.find(item => item.id === selection.id).points;
  if (selection.type === 'mover') return draft.movers.find(item => item.id === selection.id).route;
  draft.roads[selection.id] ??= { points: clone(baseFeature(selection.id).points) };
  return draft.roads[selection.id].points;
}

function removeHandle() {
  const points = selectedPolyline();
  if (!points || state.handle < 0) return false;
  if (points.length <= 2) {
    toast.warning('Đường cần ít nhất hai điểm. Muốn bỏ hẳn thì xóa cả đường nhé.');
    return true;
  }
  const index = state.handle;
  state.handle = -1;
  commit(draft => { polylineIn(draft).splice(index, 1); });
  return true;
}

// ---- Công cụ ----

function setToolHint() {
  const hints = {
    select: 'Bấm để chọn · kéo nút tròn để sửa điểm · Shift+bấm để chèn điểm · Delete xóa · W/E/R: dời/xoay/co giãn · chuột phải: kéo bản đồ',
    place: 'Bấm lên bản đồ để đặt · giữ Shift để đặt liên tục · Esc để thôi',
    path: 'Bấm từng điểm của lối đi · Enter hoặc bấm đúp để xong · Backspace xóa điểm cuối · Esc hủy',
    route: 'Bấm từng điểm của tuyến mới · Enter hoặc bấm đúp để xong · Esc hủy'
  };
  if (!state.building) setHint(state.draft?.target?.type === 'road' ? 'Vẽ lại đường gốc: bấm từng điểm · Enter để xong · Esc hủy' : hints[state.tool]);
}

function setTool(tool, options = {}) {
  if (state.ghost) {
    state.ghost.root.parent?.remove(state.ghost.root);
    state.ghost = null;
  }
  state.draft = null;
  state.tool = tool;
  if (tool === 'place') {
    try {
      state.ghost = { catalog: options.catalog, ...createCatalogInstance(options.catalog, state.assets) };
      state.ghost.root.traverse(object => {
        if (object.isMesh) object.castShadow = false;
      });
      scene.add(state.ghost.root);
    } catch (error) {
      toast.error(error.message);
      state.tool = 'select';
    }
  }
  if (tool === 'path') state.draft = { points: [], target: { type: 'path' } };
  if (tool === 'route') {
    if (state.selection?.type !== 'mover') {
      toast.info('Chọn một xe hoặc người trước, rồi vẽ tuyến cho bạn ấy nhé.');
      state.tool = 'select';
    } else {
      setPlaying(false);
      state.draft = { points: [], target: { type: 'mover', id: state.selection.id } };
    }
  }
  if (tool === 'road') {
    state.tool = 'path';
    state.draft = { points: [], target: { type: 'road', id: options.id } };
  }
  stage.classList.toggle('is-drawing', !!state.draft || state.tool === 'place');
  setToolHint();
  apply({ repaint: false });
}

function finishDraft() {
  const draft = state.draft;
  if (!draft) return;
  if (draft.points.length < 2) {
    toast.warning('Cần ít nhất hai điểm mới thành đường được.');
    return;
  }
  const points = draft.points;
  const target = draft.target;
  state.draft = null;
  if (target.type === 'path') {
    const id = nextEditId(state.edits, 'path');
    commit(next => {
      next.paths.push({ id, highway: 'footway', surface: 'paving_stones', width: 2, points });
    }, { select: { type: 'path', id } });
  } else if (target.type === 'mover') {
    commit(next => { next.movers.find(item => item.id === target.id).route = points; });
  } else if (target.type === 'road') {
    commit(next => {
      next.roads[target.id] = { ...next.roads[target.id], points };
    }, { select: { type: 'road', id: target.id } });
  }
  setTool('select');
}

function placeFromCatalog(point, keep) {
  if (!point || !state.ghost) return;
  const entry = catalogEntry(state.ghost.catalog);
  const size = measureCatalogInstance(state.ghost.root);
  if (entry.kind === 'static') {
    const id = nextEditId(state.edits, 'object');
    commit(next => {
      next.objects.push({
        id, catalog: entry.id, position: point, elevation: 0, rotation: [0, 0, 0], scale: [1, 1, 1],
        footprint: entry.footprint ?? size.footprint, height: size.height, collision: entry.collision !== false
      });
    }, { select: { type: 'object', id } });
  } else {
    const id = nextEditId(state.edits, 'mover');
    const length = entry.mover === 'vehicle' ? 14 : 8;
    commit(next => {
      next.movers.push({
        id, catalog: entry.id, kind: entry.mover, route: [point, [point[0] + length, point[1]]],
        speed: entry.speed, loop: 'pingpong', pause: entry.mover === 'vehicle' ? 2 : 1, offset: 0, scale: 1,
        footprint: size.footprint, height: size.height
      });
    }, { select: { type: 'mover', id } });
    toast.info('Đã thêm. Bấm “Vẽ tuyến” hoặc kéo các nút tròn để chỉnh đường đi.');
  }
  if (!keep) setTool('select');
}

// ---- Inspector ----

function field(label, control) {
  const wrapper = document.createElement('label');
  wrapper.className = 'field';
  const caption = document.createElement('span');
  caption.textContent = label;
  wrapper.append(caption, control);
  return wrapper;
}

function numberInput(value, onChange, { step = .1, min, max } = {}) {
  const input = document.createElement('input');
  input.type = 'number';
  input.step = String(step);
  if (min !== undefined) input.min = String(min);
  if (max !== undefined) input.max = String(max);
  input.value = String(value);
  input.addEventListener('change', () => {
    const next = Number.parseFloat(input.value);
    if (Number.isFinite(next)) onChange(next);
  });
  return input;
}

function vectorInputs(values, onChange, options) {
  const row = document.createElement('div');
  row.className = `field-row${values.length === 2 ? ' is-pair' : ''}`;
  values.forEach((value, index) => row.append(numberInput(value, next => {
    const copy = [...values];
    copy[index] = next;
    onChange(copy);
  }, options)));
  return row;
}

function textInput(value, onChange, placeholder = '') {
  const input = document.createElement('input');
  input.type = 'text';
  input.value = value ?? '';
  input.placeholder = placeholder;
  input.maxLength = 120;
  input.addEventListener('change', () => onChange(input.value.trim()));
  return input;
}

function selectInput(value, options, onChange) {
  const select = document.createElement('select');
  for (const [key, label] of Object.entries(options)) select.add(new Option(label, key, false, key === value));
  select.addEventListener('change', () => onChange(select.value));
  return select;
}

function checkbox(checked, onChange) {
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = checked;
  input.addEventListener('change', () => onChange(input.checked));
  return input;
}

function button(label, icon, onClick, variant = 'secondary') {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = `ui-button ui-button--${variant} ui-button--small`;
  element.innerHTML = `<svg><use href="#${icon}"/></svg><span></span>`;
  element.querySelector('span').textContent = label;
  element.addEventListener('click', onClick);
  return element;
}

function note(text, tone) {
  const element = document.createElement('p');
  element.className = tone ? `inspector-note inspector-note--${tone}` : 'inspector-note';
  element.textContent = text;
  return element;
}

const placeAnchorCache = new Map();
function isPlaceAnchor(id) {
  if (!placeAnchorCache.has(id)) {
    let linked = false;
    try {
      readPlaces({ ...state.baseMap, features: state.baseMap.features.filter(f => f.id !== id) });
    } catch {
      linked = true;
    }
    placeAnchorCache.set(id, linked);
  }
  return placeAnchorCache.get(id);
}

function updateItem(mutate) {
  const selection = state.selection;
  commit(draft => {
    const list = { object: draft.objects, mover: draft.movers, path: draft.paths }[selection.type];
    mutate(list.find(item => item.id === selection.id), draft);
  });
}

async function deleteSelection() {
  const selection = state.selection;
  if (!['object', 'mover', 'path'].includes(selection?.type)) return;
  if (!await toast.confirmDelete(`“${selectionLabel(selection)}”`)) return;
  commit(draft => {
    const key = { object: 'objects', mover: 'movers', path: 'paths' }[selection.type];
    draft[key] = draft[key].filter(item => item.id !== selection.id);
  }, { select: null });
}

function duplicateSelection() {
  const selection = state.selection, item = findEditItem(selection);
  if (!item) return;
  const id = nextEditId(state.edits, selection.type);
  const shift = points => points.map(([x, z]) => [x + 3, z + 3]);
  commit(draft => {
    const copy = { ...clone(item), id };
    if (selection.type === 'object') copy.position = [item.position[0] + 3, item.position[1] + 3];
    if (selection.type === 'path') copy.points = shift(item.points);
    if (selection.type === 'mover') copy.route = shift(item.route);
    ({ object: draft.objects, mover: draft.movers, path: draft.paths })[selection.type].push(copy);
  }, { select: { type: selection.type, id } });
}

function toggleHidden(id) {
  commit(draft => {
    draft.hidden = draft.hidden.includes(id) ? draft.hidden.filter(item => item !== id) : [...draft.hidden, id];
  });
}

function renderInspector() {
  inspector.replaceChildren();
  const selection = state.selection;
  if (!selection) {
    inspector.innerHTML = `<p class="inspector-empty">Chọn vật thể trên bản đồ hoặc lấy một mẫu trong Catalog.<br>
      <kbd>V</kbd> chọn · <kbd>L</kbd> vẽ lối đi · <kbd>W</kbd>/<kbd>E</kbd>/<kbd>R</kbd> dời/xoay/co giãn ·
      <kbd>G</kbd> bắt lưới · <kbd>Ctrl</kbd>+<kbd>D</kbd> nhân bản · <kbd>Space</kbd> chạy thử · <kbd>Ctrl</kbd>+<kbd>S</kbd> lưu.</p>`;
    return;
  }
  const meta = document.createElement('p');
  meta.className = 'inspector-meta';
  meta.textContent = selection.id;
  const item = findEditItem(selection);
  const actions = document.createElement('div');
  actions.className = 'inspector-actions';
  if (selection.type === 'object') {
    const entry = catalogEntry(item.catalog);
    inspector.append(meta,
      field('Mẫu', Object.assign(document.createElement('span'), { textContent: entry?.label ?? item.catalog })),
      field('Tên ghi chú', textInput(item.label, value => updateItem(target => { target.label = value || undefined; }), entry?.label)),
      field('Vị trí X/Z', vectorInputs(item.position, value => updateItem(target => { target.position = value; }), { step: .5 })),
      field('Nâng cao (m)', numberInput(item.elevation, value => updateItem(target => { target.elevation = value; }), { step: .1 })),
      field('Xoay X/Y/Z°', vectorInputs(item.rotation, value => updateItem(target => { target.rotation = value; }), { step: 15 })),
      field('Tỉ lệ X/Y/Z', vectorInputs(item.scale, value => updateItem(target => { target.scale = value; }), { step: .1, min: .01 })),
      field('Đều tay', numberInput(item.scale[0], value => updateItem(target => { target.scale = [value, value, value]; }), { step: .1, min: .01 })),
      field('Chắn lối', checkbox(item.collision, value => updateItem(target => { target.collision = value; }))));
    actions.append(
      button('Nhân bản', 'i-copy', duplicateSelection),
      button('Hạ xuống đất', 'i-ground', () => updateItem(target => { target.elevation = 0; target.rotation = [0, target.rotation[1], 0]; })),
      button('Xóa', 'i-trash', deleteSelection, 'danger'));
  } else if (selection.type === 'mover') {
    const entry = catalogEntry(item.catalog);
    const track = routeTrack(item.route, item.loop);
    inspector.append(meta,
      field('Mẫu', Object.assign(document.createElement('span'), { textContent: entry?.label ?? item.catalog })),
      field('Tên ghi chú', textInput(item.label, value => updateItem(target => { target.label = value || undefined; }), entry?.label)),
      field('Tốc độ (m/s)', numberInput(item.speed, value => updateItem(target => { target.speed = value; }), { step: .1, min: .1 })),
      field('Kiểu tuyến', selectInput(item.loop, loopLabels, value => updateItem(target => { target.loop = value; }))),
      field('Nghỉ đầu tuyến (s)', numberInput(item.pause, value => updateItem(target => { target.pause = value; }), { step: .5, min: 0 })),
      field('Lệch giờ (s)', numberInput(item.offset, value => updateItem(target => { target.offset = value; }), { step: 1, min: 0 })),
      field('Tỉ lệ', numberInput(item.scale, value => updateItem(target => { target.scale = value; }), { step: .1, min: .1 })),
      note(`Tuyến ${item.route.length} điểm · dài ${track.length.toFixed(1)} m · một lượt ${(track.length / item.speed).toFixed(1)} giây. Kéo nút tròn để sửa, Shift+bấm để chèn điểm.`));
    actions.append(
      button('Vẽ lại tuyến', 'i-route', () => setTool('route')),
      button('Đảo chiều', 'i-swap', () => updateItem(target => { target.route = target.route.toReversed(); })),
      button('Nhân bản', 'i-copy', duplicateSelection),
      button('Xóa', 'i-trash', deleteSelection, 'danger'));
  } else if (selection.type === 'path') {
    inspector.append(meta,
      field('Tên đường', textInput(item.label, value => updateItem(target => { target.label = value || undefined; }), 'Lối đi mới')),
      field('Loại đường', selectInput(item.highway, Object.fromEntries(pathHighways.map(key => [key, highwayLabels[key]])), value => updateItem(target => { target.highway = value; }))),
      field('Mặt đường', selectInput(item.surface, Object.fromEntries(pathSurfaces.map(key => [key, surfaceLabels[key]])), value => updateItem(target => { target.surface = value; }))),
      field('Rộng (m)', numberInput(item.width, value => updateItem(target => { target.width = value; }), { step: .5, min: .3 })),
      note(`${item.points.length} điểm. Đường loại “Lối đi bộ”, “Phố đi bộ”, “Đường mòn”, “Đường nội bộ”, “Đường làng” sẽ cho khách đi bộ.`));
    actions.append(
      button('Nhân bản', 'i-copy', duplicateSelection),
      button('Xóa', 'i-trash', deleteSelection, 'danger'));
  } else if (selection.type === 'road') {
    const feature = baseFeature(selection.id), override = state.edits.roads[selection.id];
    const hidden = state.edits.hidden.includes(selection.id);
    inspector.append(meta,
      field('Tên', Object.assign(document.createElement('span'), { textContent: feature?.name || highwayLabels[feature?.highway] || 'Đường OSM' })),
      field('Loại', Object.assign(document.createElement('span'), { textContent: feature?.highway ?? '' })),
      field('Rộng (m)', numberInput(override?.width ?? (Number.parseFloat(feature?.width) || roadWidth(feature?.highway)), value => commit(draft => {
        draft.roads[selection.id] = { points: clone(draft.roads[selection.id]?.points ?? feature.points), width: value };
      }), { step: .5, min: .3 })));
    if (override) inspector.append(note('Đường này đã được vẽ lại. Kéo nút tròn để chỉnh tiếp.'));
    actions.append(
      button('Vẽ lại từ đầu', 'i-path', () => setTool('road', { id: selection.id })),
      button(hidden ? 'Hiện lại' : 'Ẩn đường', hidden ? 'i-eye' : 'i-eye-off', () => toggleHidden(selection.id)));
    if (override) actions.append(button('Khôi phục gốc', 'i-reset', () => commit(draft => { delete draft.roads[selection.id]; })));
  } else if (selection.type === 'feature') {
    const feature = baseFeature(selection.id) ?? state.baseMap.features.find(f => f.id.startsWith(`${selection.id}/`));
    const hidden = state.edits.hidden.includes(selection.id);
    const moved = state.edits.transforms[selection.id];
    inspector.append(meta,
      field('Loại', Object.assign(document.createElement('span'), { textContent: kindLabels[feature?.kind] ?? 'Mô hình có sẵn' })));
    if (feature?.name) inspector.append(field('Tên', Object.assign(document.createElement('span'), { textContent: feature.name })));
    if (isPlaceAnchor(selection.id)) inspector.append(note('Đây là điểm đến trong tour, ẩn đi sẽ làm hỏng điểm đến nên không lưu được. Dời hoặc xoay thì vẫn ổn.', 'warning'));
        if (lockedTransforms.has(selection.id)) {
      inspector.append(note('Nhà này có lối vào trong nhà gắn với đường đi bộ nên không dời được. Muốn đổi, hãy ẩn rồi đặt nhà mới từ Catalog.'));
    } else {
      const current = moved ?? { offset: [0, 0], yaw: 0, scale: 1 };
      const setTransform = patch => commit(draft => {
        draft.transforms[selection.id] = { pivot: featurePivot(selection.id), ...current, ...patch };
      });
      inspector.append(
        field('Dời X/Z (m)', vectorInputs(current.offset, value => setTransform({ offset: value }), { step: .5 })),
        field('Xoay (°)', numberInput(current.yaw, value => setTransform({ yaw: value }), { step: 15 })),
        field('Tỉ lệ', numberInput(current.scale, value => setTransform({ scale: value }), { step: .05, min: .05 })));
    }
    actions.append(button(hidden ? 'Hiện lại' : 'Ẩn đi', hidden ? 'i-eye' : 'i-eye-off', () => toggleHidden(selection.id)));
    if (moved) actions.append(button('Bỏ dời', 'i-reset', () => commit(draft => { delete draft.transforms[selection.id]; })));
    if (featureKey(state.edits) !== state.builtKey) inspector.append(note('Nhà/vật dựng từ bản đồ chỉ đổi hẳn sau khi bấm “Dựng lại cảnh”. Viền đỏ là đã ẩn, viền vàng là vị trí mới.'));
  }
  inspector.append(actions);
}

// ---- Catalog ----

let activeGroup = 'Tất cả';
function renderCatalog() {
  const filters = $('#catalog-filters'), list = $('#catalog-list');
  filters.replaceChildren(...['Tất cả', ...catalogGroups].map(group => {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = 'ui-button ui-button--secondary ui-button--small';
    element.textContent = group;
    element.setAttribute('aria-pressed', String(group === activeGroup));
    element.addEventListener('click', () => { activeGroup = group; renderCatalog(); });
    return element;
  }));
  const query = $('#catalog-search').value.trim().toLocaleLowerCase('vi');
  const entries = sceneCatalog.filter(entry => (activeGroup === 'Tất cả' || entry.group === activeGroup)
    && (!query || `${entry.label} ${entry.group} ${entry.id}`.toLocaleLowerCase('vi').includes(query)));
  list.replaceChildren(...entries.map(entry => {
    const item = document.createElement('li');
    const element = document.createElement('button');
    element.type = 'button';
    element.className = 'ui-button ui-button--secondary ui-button--small catalog-item';
    element.innerHTML = `<svg><use href="#${entry.kind === 'mobile' ? 'i-route' : 'i-place'}"/></svg><span><strong></strong><small></small></span>`;
    element.querySelector('strong').textContent = entry.label;
    element.querySelector('small').textContent = entry.kind === 'mobile' ? `${entry.group} · có tuyến di chuyển` : entry.group;
    element.addEventListener('click', () => setTool('place', { catalog: entry.id }));
    item.append(element);
    return item;
  }));
  if (!entries.length) list.innerHTML = '<li class="inspector-empty">Không thấy mẫu nào. Thử từ khóa khác nhé.</li>';
}

// ---- Kiểm tra, xem diff và lưu ----

function runChecks() {
  const errors = [], warnings = [];
  let map;
  try {
    map = readMap(state.data, { edits: state.edits });
  } catch (error) {
    errors.push(error.message);
  }
  if (map) {
    for (const [label, check] of [
      ['điểm đến', () => readPlaces(map)],
      ['đường vào khu di tích', () => readArrival(map)],
      ...parkingSites.map((site, index) => [`tuyến xe bãi đỗ ${index + 1}`, () => readParkingPath(map, site)])
    ]) {
      try {
        check();
      } catch (error) {
        errors.push(`Hỏng ${label}: ${error.message}`);
      }
    }
    let walkways = null;
    try {
      walkways = readWalkways(map);
    } catch (error) {
      errors.push(`Hỏng lối đi bộ: ${error.message}`);
    }
    for (const mover of state.edits.movers) {
      const track = routeTrack(mover.route, mover.loop);
      const name = mover.label || catalogEntry(mover.catalog)?.label || mover.id;
      const samples = Math.max(2, Math.ceil(track.length));
      let blocked = 0;
      for (let i = 0; i <= samples; i++) {
        const { x, z } = track.at(track.length * i / samples);
        const free = mover.kind === 'person'
          ? walkways?.contains(x, z) || map.canWalk(x, z)
          : map.canOccupy({ x, z, radius: Math.max(.3, Math.min(...mover.footprint) * mover.scale / 2 - .2), bottom: .2, top: mover.height * mover.scale });
        if (!free) blocked++;
      }
      if (blocked) warnings.push(`${name}: ${Math.round(blocked / (samples + 1) * 100)}% tuyến đi xuyên vật cản hoặc ra ngoài lối đi.`);
    }
    for (const path of state.edits.paths) {
      const [x, z] = path.points[Math.floor(path.points.length / 2)];
      if (['footway', 'path', 'pedestrian'].includes(path.highway) && walkways && !walkways.contains(x, z)) {
        warnings.push(`${path.label || path.id}: đoạn giữa chưa đi bộ được (ngoài vùng đi bộ hoặc bị vật cản đè).`);
      }
    }
    for (const object of state.edits.objects) {
      const [x, z] = object.position;
      if (x < map.left || x > map.right || z < map.top || z > map.bottom) warnings.push(`${object.label || object.id}: nằm ngoài khung bản đồ.`);
    }
  }
  issuesList.replaceChildren();
  const items = [...errors.map(text => ['is-error', `Lỗi: ${text}`]), ...warnings.map(text => ['is-warning', text])];
  if (!items.length) items.push(['is-ok', 'Mọi thứ ổn, sẵn sàng lưu.']);
  for (const [tone, text] of items) {
    const item = document.createElement('li');
    item.className = tone;
    item.textContent = text;
    issuesList.append(item);
  }
  return { errors, warnings };
}

function lineDiff(before, after) {
  const a = before.split('\n'), b = after.split('\n');
  if (a.length * b.length > 4e6) return after;
  const table = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) {
    table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
  }
  const out = [];
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { out.push(['', a[i]]); i++; j++; }
    else if (i < a.length && (j >= b.length || table[i + 1][j] >= table[i][j + 1])) out.push(['del', a[i++]]);
    else out.push(['add', b[j++]]);
  }
  return out;
}

function showDiff() {
  let source;
  try {
    source = serializeSceneEdits(state.edits);
  } catch (error) {
    toast.error(error.message);
    return;
  }
  const body = $('#diff-body');
  body.replaceChildren();
  const diff = lineDiff(state.saved.source, source);
  let changed = 0;
  for (const [kind, text] of typeof diff === 'string' ? [['', diff]] : diff) {
    if (kind) changed++;
    const span = document.createElement('span');
    if (kind) span.className = `diff-${kind}`;
    span.textContent = `${kind === 'add' ? '+ ' : kind === 'del' ? '- ' : '  '}${text}\n`;
    body.append(span);
  }
  $('#diff-summary').textContent = changed ? `${changed} dòng thay đổi · ${summarizeSceneEdits(state.edits)}` : 'Chưa có gì khác bản trên đĩa.';
  $('#diff-dialog').showModal();
}

async function load() {
  const response = await fetch(api, { headers: { 'X-Vivu-Editor': '1' } });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error ?? `Không đọc được scene-edits (${response.status}).`);
  state.saved = { edits: body.edits, hash: body.hash, source: body.source };
  return body;
}

async function save() {
  if (same(state.edits, state.saved.edits)) return;
  const { errors, warnings } = runChecks();
  if (errors.length) {
    toast.error(`Chưa lưu được: ${errors[0]}`);
    return;
  }
  const message = `Ghi vào src/scene-edits.js: ${summarizeSceneEdits(state.edits)}.${warnings.length ? ` Còn ${warnings.length} cảnh báo, vẫn lưu nhé?` : ''}`;
  if (!await toast.confirm(message, { confirmLabel: 'Lưu vào source', tone: warnings.length ? 'warning' : 'info' })) return;
  const response = await fetch(api, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'X-Vivu-Editor': '1' },
    body: JSON.stringify({ edits: state.edits, baseHash: state.saved.hash })
  });
  const body = await response.json().catch(() => ({}));
  if (response.status === 409) {
    toast.error(body.error);
    if (await toast.confirm('Tải bản trên đĩa và bỏ các thay đổi chưa lưu ở đây?', { confirmLabel: 'Tải bản trên đĩa' })) {
      await load();
      state.edits = clone(state.saved.edits);
      state.undo = [];
      state.redo = [];
      state.selection = null;
      await buildScene();
    }
    return;
  }
  if (!response.ok) {
    toast.error(body.error ?? `Lưu thất bại (${response.status}).`);
    return;
  }
  state.saved = { edits: clone(state.edits), hash: body.hash, source: body.source };
  updateChrome();
  toast.success(`Đã ghi src/scene-edits.js (${body.summary}). Tab bản đồ đang mở sẽ tự tải lại.`);
}

// ---- Chạy thử ----

function setPlaying(value) {
  state.playing = value;
  const play = $('#play');
  play.querySelector('use').setAttribute('href', value ? '#i-pause' : '#i-play');
  play.querySelector('span').textContent = value ? 'Tạm dừng' : 'Chạy thử';
  play.setAttribute('aria-pressed', String(value));
  if (value) transform.detach();
  else attachTransform();
}

// ---- Bàn phím và nút ----

function bind() {
  for (const element of document.querySelectorAll('[data-tool]')) {
    element.addEventListener('click', () => setTool(element.dataset.tool));
  }
  $('#undo').addEventListener('click', () => travel(state.undo, state.redo));
  $('#redo').addEventListener('click', () => travel(state.redo, state.undo));
  $('#save').addEventListener('click', save);
  $('#check').addEventListener('click', () => {
    const { errors, warnings } = runChecks();
    if (errors.length) toast.error(`Có ${errors.length} lỗi cần sửa trước khi lưu.`);
    else if (warnings.length) toast.warning(`Có ${warnings.length} cảnh báo, xem cột bên phải nhé.`);
    else toast.success('Mọi thứ ổn!');
  });
  $('#diff').addEventListener('click', showDiff);
  $('#diff-close').addEventListener('click', () => $('#diff-dialog').close());
  $('#rebuild').addEventListener('click', () => buildScene());
  $('#play').addEventListener('click', () => setPlaying(!state.playing));
  $('#rewind').addEventListener('click', () => layer?.seek(0));
  $('#snap').addEventListener('change', attachTransform);
  $('#catalog-search').addEventListener('input', renderCatalog);
  addEventListener('beforeunload', event => {
    if (!same(state.edits, state.saved.edits)) event.preventDefault();
  });
  addEventListener('keydown', event => {
    if (event.target.closest?.('input, select, textarea, dialog') || document.querySelector('.toast-confirm-overlay')) return;
    const key = event.key.toLowerCase(), mod = event.ctrlKey || event.metaKey;
    if (mod && key === 's') { event.preventDefault(); save(); return; }
    if (mod && key === 'z' && !event.shiftKey) { event.preventDefault(); travel(state.undo, state.redo); return; }
    if (mod && (key === 'y' || key === 'z' && event.shiftKey)) { event.preventDefault(); travel(state.redo, state.undo); return; }
    if (mod && key === 'd') { event.preventDefault(); duplicateSelection(); return; }
    if (mod) return;
    if (state.draft) {
      if (key === 'enter') { event.preventDefault(); finishDraft(); }
      else if (key === 'backspace') { event.preventDefault(); state.draft.points.pop(); drawOverlay(); }
      else if (key === 'escape') setTool('select');
      return;
    }
    if (key === 'escape') {
      if (state.tool !== 'select') setTool('select');
      else select(null);
    } else if (key === 'delete' || key === 'backspace') {
      if (!removeHandle()) deleteSelection();
    } else if (key === 'v') setTool('select');
    else if (key === 'l') setTool('path');
    else if (key === 'm') setTool('route');
    else if (['w', 'e', 'r'].includes(key)) {
      transform.setMode({ w: 'translate', e: 'rotate', r: 'scale' }[key]);
      attachTransform();
    } else if (key === 'g') {
      $('#snap').checked = !$('#snap').checked;
      attachTransform();
    } else if (key === ' ') {
      event.preventDefault();
      setPlaying(!state.playing);
    } else if (key === 'f' && state.selection) focusSelection();
  });
}

function focusSelection() {
  const root = layer?.objectRoot(state.selection.id) ?? scene.getObjectByName(state.selection.id);
  const points = selectedPolyline();
  const target = root ? root.getWorldPosition(new T.Vector3())
    : points ? new T.Vector3(...[meanPoint(points)].map(([x, z]) => [x, 0, z])[0])
      : new T.Vector3(...[featurePivot(state.selection.id)].map(([x, z]) => [x, 0, z])[0]);
  camera.position.add(target.clone().sub(orbit.target));
  orbit.target.copy(target);
}

function resize() {
  const { clientWidth: width, clientHeight: height } = canvas;
  if (canvas.width !== Math.floor(width * renderer.getPixelRatio()) || canvas.height !== Math.floor(height * renderer.getPixelRatio())) {
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
}

async function start() {
  setHint('Đang tải bản đồ và mô hình…');
  const satellite = new Image();
  satellite.src = satelliteUrl;
  const [response] = await Promise.all([fetch(dataUrl), satellite.decode(), load()]);
  state.data = await response.json();
  state.satellite = satellite;
  state.baseMap = readMap(state.data);
  state.edits = clone(state.saved.edits);
  const { loadHeritageAssets } = await import('../heritage-assets.js');
  state.assets = await loadHeritageAssets(renderer, message => setHint(`Đang tải ${message.toLowerCase()}…`));
  renderCatalog();
  bind();
  let last = performance.now();
  renderer.setAnimationLoop(time => {
    const dt = Math.min(.1, (time - last) / 1000);
    last = time;
    resize();
    orbit.update();
    if (state.playing) layer?.update(dt);
    for (const child of overlay.children) {
      if (child.userData.dot) child.scale.setScalar(Math.max(.6, camera.position.distanceTo(child.position) * .012));
    }
    renderer.render(scene, camera);
  });
  await buildScene();
  if (import.meta.hot) {
    import.meta.hot.on('vite:beforeFullReload', () => {
      if (!same(state.edits, state.saved.edits)) toast.warning('Mã nguồn vừa đổi; trang sẽ tải lại và mất thay đổi chưa lưu.');
    });
  }
}

start().catch(error => {
  console.error(error);
  setHint(`Không mở được Live Editor: ${error.message}`);
  toast.error(`Không mở được Live Editor: ${error.message}`);
});
