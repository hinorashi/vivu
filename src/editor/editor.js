import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import dataUrl from '../../lang-sen.geo.json?url';
import satelliteUrl from '../../assets/sentinel.png';
import { inside, meanPoint, project, readMap, roadWidth, unproject } from '../map.js';
import { readPlaces } from '../places.js';
import { readArrival } from '../arrival.js';
import { readWalkways } from '../walkways.js';
import { readParkingPath } from '../parking.js';
import { parkingSites } from '../village-layout.js';
import { createLandscapeSkeleton, readLandscapeTrees } from '../landscape-skeleton.js';
import { catalogEntry, catalogGroups, createCatalogInstance, measureCatalogInstance, sceneCatalog } from '../scene-catalog.js';
import { createSceneEditsLayer } from '../scene-edits-runtime.js';
import {
  areaKinds, emptySceneEdits, landscapeTreeHideId, moverLoops, nextEditId, normalizeSceneEdits, orientedRect, pathHighways, pathSurfaces,
  ringArea, routeTrack, serializeSceneEdits, summarizeSceneEdits, transformPoint
} from '../scene-edits-domain.js';
import {
  convexHull, distanceToPolyline, groundContact, groundIssue, parseCoordinates, polylineRingCrossing, rankSearch,
  openRing, resizeRectangleCorner, resizeRingEdge, ringCentroid, ringSelfIntersection, rotateScaleRing,
  roundaboutShapes, sceneGroup, shapePrimitive, translateRing
} from './editor-helpers.js';
import { createMap2D, roadWidthOf } from './map2d.js';
import { toast } from '../toast.js';
import './editor.css';

const api = '/__vivu-editor/scene-edits';
const degrees = Math.PI / 180;
const $ = selector => document.querySelector(selector);
const canvas = $('#editor-scene'), stage = $('.editor-stage'), hint = $('#editor-hint'), statusBar = $('#editor-status');
const inspector = $('#inspector'), issuesList = $('#issues');
const map2dCanvas = $('#editor-map2d'), map2d = createMap2D(map2dCanvas);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const highwayLabels = { footway: 'Lối đi bộ', path: 'Đường mòn', pedestrian: 'Phố đi bộ', service: 'Đường nội bộ', residential: 'Đường làng', track: 'Đường đất' };
const surfaceLabels = { paving_stones: 'Đá lát', concrete: 'Bê tông', asphalt: 'Nhựa', ground: 'Đất', sett: 'Đá hộc' };
const loopLabels = { pingpong: 'Đi rồi quay lại', loop: 'Vòng khép kín', once: 'Đi một lần' };
const kindLabels = { building: 'Nhà', water: 'Mặt nước', barrier: 'Vật cản', garden: 'Vườn', lawn: 'Bãi cỏ', plaza: 'Sân', parking: 'Bãi xe', yard: 'Khuôn viên', road: 'Lối đi' };
const areaKindLabels = { garden: 'Bãi cỏ, vườn', water: 'Ao, hồ', plaza: 'Sân lát', parking: 'Bãi xe', yard: 'Khuôn viên' };
// Mẫu lối đi khi vẽ trên bản đồ 2D: loại lối quyết định mặt lối và bề rộng mặc định.
const roadPresets = {
  footway: { surface: 'paving_stones', width: 2 },
  path: { surface: 'ground', width: 1.5 },
  pedestrian: { surface: 'paving_stones', width: 4 },
  service: { surface: 'concrete', width: 4 },
  residential: { surface: 'asphalt', width: 6 },
  track: { surface: 'ground', width: 3 }
};
const planKinds = ['building', 'water', 'barrier', 'garden', 'plaza', 'parking', 'yard'];
// Ba chế độ tách biệt; mỗi chế độ có bộ công cụ riêng ở cột trái.
const modeTitles = { object: 'Vật thể', landscape: 'Cảnh quan', route: 'Tuyến đường' };
const treeVariantLabels = { round: 'Tán tròn', broad: 'Tán rộng', slim: 'Thon cao' };
const toolModes = { place: 'object', route: 'route', path: 'landscape', area: 'landscape', roundabout: 'landscape', road: 'landscape', tree: 'landscape' };
const treeSourceLabels = { osm: 'Cây OSM', canopy: 'Cây suy luận từ ảnh vệ tinh', edit: 'Cây trồng thêm' };
const editTypes = ['object', 'mover', 'path', 'area', 'tree'];

const clone = value => structuredClone(value);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const round = value => Math.round(value * 1000) / 1000 || 0;
const yieldFrame = () => new Promise(resolve => requestAnimationFrame(() => resolve()));
const ownsId = (owner, id) => id === owner || id.startsWith(`${owner}/`);

const state = {
  data: null, satellite: null, assets: null,
  saved: { edits: emptySceneEdits(), hash: '', source: '' },
  edits: emptySceneEdits(),
  baseMap: null, map: null,
  undo: [], redo: [],
  tool: 'select', mode: 'object', selection: null, handle: -1,
  draft: null, ghost: null, playing: false, pin: null,
  live: null, builtHidden: [], builtBase: '', building: false,
  view: '3d', flat: null, overlay: true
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
orbit.minDistance = 2;
orbit.maxDistance = 1600;
orbit.enableDamping = true;
orbit.zoomToCursor = true;
const transform = new TransformControls(camera, canvas);
transform.setSize(.8);
const overlay = new T.Group();
overlay.name = 'editor-overlay';
const proxy = new T.Object3D();
proxy.name = 'editor-proxy';
const groundMarker = createGroundMarker();
let scene = new T.Scene(), layer = null, landscape = null, buildToken = 0, rebuildTimer = 0;

const raycaster = new T.Raycaster(), pointer = new T.Vector2(), groundPlane = new T.Plane(new T.Vector3(0, 1, 0), 0);
const lineMaterials = {
  path: new T.LineBasicMaterial({ color: '#2f6fd1', depthTest: false, transparent: true }),
  road: new T.LineBasicMaterial({ color: '#d3742f', depthTest: false, transparent: true }),
  roadBase: new T.LineBasicMaterial({ color: '#8d8d80', depthTest: false, transparent: true, opacity: .7 }),
  route: new T.LineBasicMaterial({ color: '#9a3fb8', depthTest: false, transparent: true }),
  area: new T.LineBasicMaterial({ color: '#2f9e5b', depthTest: false, transparent: true }),
  hidden: new T.LineBasicMaterial({ color: '#d0342c', depthTest: false, transparent: true }),
  moved: new T.LineBasicMaterial({ color: '#e0a21c', depthTest: false, transparent: true }),
  draft: new T.LineBasicMaterial({ color: '#ffffff', depthTest: false, transparent: true }),
  pick: new T.LineBasicMaterial({ color: '#ffe066', depthTest: false, transparent: true }),
  pin: new T.LineBasicMaterial({ color: '#1f7ae0', depthTest: false, transparent: true })
};
const pinMaterial = new T.MeshBasicMaterial({ color: '#1f7ae0', depthTest: false });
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
  if (selection.type === 'tree') return treeSourceLabels[landscapeTree(selection.id)?.source] ?? 'Cây cảnh quan';
  const item = findEditItem(selection);
  if (item) return item.label || catalogEntry(item.catalog)?.label || areaKindLabels[item.kind] || selection.id;
  const feature = baseFeature(selection.id);
  if (feature?.landscapeShape && feature.kind === 'barrier') return landscapeFeatureLabel(feature);
  return feature?.name || selection.id;
}

function editList(edits, type) {
  return { object: edits.objects, mover: edits.movers, path: edits.paths, area: edits.areas, tree: edits.trees }[type];
}

function findEditItem(selection) {
  if (!selection) return null;
  return editList(state.edits, selection.type)?.find(item => item.id === selection.id) ?? null;
}

// Mục do editor thêm (có thể biến mất khi hoàn tác); cây OSM/tán suy luận và đối tượng gốc thì luôn còn.
function isEditSelection(selection) {
  return !!selection && editTypes.includes(selection.type) && (selection.type !== 'tree' || selection.id.startsWith('edit/'));
}

// ---- Cây cảnh quan (không quản lý như vật thể) ----

let treeCache = { key: '', list: [] };
const isTreeHide = id => id.startsWith(landscapeTreeHideId(''));

function landscapeTrees() {
  const map = state.map ?? state.baseMap;
  if (!map) return [];
  const key = JSON.stringify({ ...state.edits, movers: 0 });
  if (treeCache.key !== key) {
    try {
      treeCache = { key, list: readLandscapeTrees(map, readWalkways(map), { includeHidden: true }) };
    } catch {
      // Bản đồ đang sửa dở có thể làm hỏng lối đi bộ; giữ danh sách cây cũ.
    }
  }
  return treeCache.list;
}

function landscapeTree(id) {
  return landscapeTrees().find(tree => tree.id === id) ?? null;
}

const treeHidden = id => state.edits.hidden.includes(landscapeTreeHideId(id));

// Vùng hoặc nhà gốc chỉ sửa footprint 2D khi chưa bị dời/xoay, để không chồng hai phép biến đổi.
function shapeEditable(id) {
  const feature = baseFeature(id);
  return !!feature && (areaKinds.includes(feature.kind) || feature.kind === 'building' || feature.landscapeShape) && !!ringOf(feature)
    && !Object.keys(state.edits.transforms).some(owner => ownsId(owner, id))
    && !state.edits.hidden.some(owner => ownsId(owner, id));
}

function isRingSelection(selection) {
  return selection?.type === 'area' || selection?.type === 'feature';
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
    for (const [id, shape] of Object.entries(state.edits.shapes)) {
      const original = baseFeature(id);
      if (original && same(shape.points, openRing(ringOf(original)))) delete state.edits.shapes[id];
    }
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
  if (state.selection && !findEditItem(state.selection) && isEditSelection(state.selection)) {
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
  searchCache = null;
  drawOverlay();
  attachTransform();
  renderInspector();
  updateGround();
  updateChrome();
  if (needsRebuild()) scheduleRebuild();
}

// Nhà ẩn lúc dựng không có trong cảnh; bỏ ẩn thì phải dựng lại mới thấy. Còn lại đều xem trước trực tiếp.
function needsRebuild() {
  return state.builtHidden.some(id => !state.edits.hidden.includes(id));
}

// Mặt đất vẽ lại ngay, nhưng ao 3D và cây cảnh quan chỉ đổi khi dựng lại cảnh.
function baseSignature(edits = state.edits) {
  return JSON.stringify([edits.roads, edits.paths, edits.areas, edits.shapes, edits.trees, edits.hidden.filter(isTreeHide)]);
}

function baseStale() {
  return !!state.builtBase && state.builtBase !== baseSignature();
}

function scheduleRebuild() {
  clearTimeout(rebuildTimer);
  rebuildTimer = setTimeout(() => {
    if (needsRebuild() && !state.live && !state.building) buildScene();
  }, 350);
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
  $('#reset-edits').disabled = !dirty;
  $('#save').disabled = !dirty;
  $('#view-focus').disabled = !state.selection;
  for (const button of document.querySelectorAll('[data-mode]')) {
    button.setAttribute('aria-pressed', String(button.dataset.mode === state.mode));
  }
  const overlayButton = $('#map2d-overlay');
  overlayButton.setAttribute('aria-pressed', String(state.overlay));
  overlayButton.querySelector('use').setAttribute('href', state.overlay ? '#i-layers' : '#i-eye-off');
  overlayButton.title = state.overlay ? 'Ẩn lớp phủ Vi Vu để xem OSM gốc bên dưới' : 'Hiện lại lớp phủ Vi Vu đang vẽ';
  const routeView = $('#route-view');
  routeView.querySelector('use').setAttribute('href', state.view === '2d' ? '#i-cube' : '#i-map');
  routeView.querySelector('span').textContent = state.view === '2d' ? 'Xem 3D' : 'Xem 2D';
  const stale = needsRebuild(), oldBase = baseStale();
  $('#rebuild').classList.toggle('ui-button--primary', stale || oldBase);
  $('#rebuild').classList.toggle('ui-button--secondary', !stale && !oldBase);
  for (const button of document.querySelectorAll('[data-tool]')) {
    button.setAttribute('aria-pressed', String(button.dataset.tool === state.tool));
  }
  statusBar.innerHTML = '';
  const parts = [
    dirty ? '<b>● Chưa lưu</b>' : 'Đã đồng bộ với src/scene-edits.js',
    summarizeSceneEdits(state.edits),
    stale ? '<b>Đang dựng lại để hiện nhà vừa bỏ ẩn…</b>' : '',
    oldBase && state.view === '3d' && !state.building ? '<b>Lớp nền đã đổi: bấm “Dựng lại cảnh” để cập nhật ao và cây</b>' : '',
    state.view === '2d' && state.mode === 'landscape' && !state.overlay ? '<b>Đang xem OSM gốc (lớp phủ Vi Vu đang ẩn)</b>' : '',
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
    if (object === overlay || overlay.getObjectById(object.id) || object === groundMarker || groundMarker.getObjectById(object.id)) return;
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
  state.builtBase = baseSignature();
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
  next.add(overlay, groundMarker, transform.getHelper(), proxy);
  const previous = scene;
  scene = next;
  layer = nextLayer;
  landscape = nextLandscape;
  state.map = map;
  state.builtHidden = state.edits.hidden.filter(id =>
    state.baseMap.features.some(feature => feature.kind === 'building' && ownsId(id, feature.id)));
  if (state.ghost) scene.add(state.ghost.root);
  disposeScene(previous);
  apply({ repaint: false });
  const { completeLandscape } = await import('../landscape.js');
  await completeLandscape(next, map, state.assets, nextLandscape, {
    yieldFrame,
    separateBuildings: true,
    onRootsAdded: roots => { if (token === buildToken) nextLayer.applyExisting(roots); },
    onProgress: message => { if (token === buildToken) setHint(`Đang dựng ${message.toLowerCase()}…`); }
  });
  if (token !== buildToken) return;
  renderer.shadowMap.needsUpdate = true;
  state.building = false;
  state.flat = null;
  nextLayer.sync(state.edits);
  setToolHint();
  updateChrome();
  refresh2d();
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
  return polylineOf(state.selection);
}

function polylineOf(selection) {
  if (!selection) return null;
  if (selection.type === 'path') return findEditItem(selection)?.points ?? null;
  if (selection.type === 'mover') return findEditItem(selection)?.route ?? null;
  if (selection.type === 'area') return findEditItem(selection)?.points ?? null;
  if (selection.type === 'road') return state.edits.roads[selection.id]?.points ?? baseFeature(selection.id)?.points ?? null;
  if (selection.type === 'feature' && state.view === '2d' && shapeEditable(selection.id)) {
    return state.edits.shapes[selection.id]?.points ?? openRing(ringOf(baseFeature(selection.id)));
  }
  return null;
}

function ringHandles(points) {
  const ring = openRing(points), primitive = shapePrimitive(ring);
  if (ring.length < 3) return [];
  if (primitive.type === 'circle') {
    return [
      { kind: 'move', point: primitive.center },
      { kind: 'radius', point: [primitive.center[0] + primitive.radius, primitive.center[1]] }
    ];
  }
  const handles = [];
  ring.forEach((point, index) => handles.push({ kind: 'vertex', point: [...point], vertexIndex: index }));
  ring.forEach((point, index) => {
    const next = ring[(index + 1) % ring.length];
    handles.push({ kind: 'edge', point: [(point[0] + next[0]) / 2, (point[1] + next[1]) / 2], edgeIndex: index });
  });
  const center = primitive.center;
  handles.push({ kind: 'move', point: center });
  const zs = ring.map(point => point[1]);
  const gap = Math.max(6, 10 / Math.max(.25, map2d.view.scale));
  const scaleBase = ring.reduce((best, point) => {
    const distance = Math.hypot(point[0] - center[0], point[1] - center[1]);
    return distance > best.distance ? { point, distance } : best;
  }, { point: ring[0], distance: -1 }).point;
  handles.push(
    { kind: 'scale', point: [center[0] + (scaleBase[0] - center[0]) * 1.18, center[1] + (scaleBase[1] - center[1]) * 1.18] },
    { kind: 'rotate', point: [center[0], Math.min(...zs) - gap] }
  );
  return handles;
}

// Tay nắm có kiểu riêng để kéo cạnh, bán kính, dời/scale/rotate thay vì bắt buộc kéo từng góc.
function handleItems() {
  if (state.draft) return [];
  if (state.selection?.type === 'tree') {
    const tree = state.tool === 'select' && state.view === '2d' && findEditItem(state.selection);
    return tree ? [{ kind: 'move', point: tree.position, tree: true }] : [];
  }
  if (!(state.tool === 'select' || state.tool === 'route' && state.selection?.type === 'mover')) return [];
  const points = selectedPolyline();
  if (!points) return [];
  if (state.view === '2d' && isRingSelection(state.selection)) return ringHandles(points);
  return points.map((point, vertexIndex) => ({ kind: 'vertex', point, vertexIndex }));
}

function handlePoints() {
  const items = handleItems();
  return items.length ? items.map(item => item.point) : null;
}

function replaceLiveRing(next, closed) {
  const target = livePolyline();
  if (!target) return false;
  const points = next.map(point => point.map(round));
  target.splice(0, target.length, ...(closed ? [...points.slice(0, -1), [...points[0]]] : points));
  return true;
}

// Ghi điểm đang kéo vào state.edits. context giữ hình gốc để thao tác rotate/scale không tích luỹ sai.
function moveHandle(index, point, context) {
  if (state.selection?.type === 'tree') {
    const tree = findEditItem(state.selection);
    if (tree) tree.position = point;
    return !!tree;
  }
  const items = handleItems(), item = context?.item ?? items[index];
  const target = livePolyline();
  if (!item || !target) return false;
  const original = context?.original ?? target.map(value => [...value]);
  const closed = samePoint(original[0], original.at(-1));
  const ring = openRing(original), primitive = context?.primitive ?? shapePrimitive(ring);
  if (item.kind === 'vertex') {
    if (isRingSelection(state.selection) && primitive.type === 'rectangle') {
      return replaceLiveRing(resizeRectangleCorner(original, item.vertexIndex, point, { keepAspect: !!context?.shift }), closed);
    }
    target[item.vertexIndex] = point;
    return true;
  }
  if (!isRingSelection(state.selection)) return false;
  if (item.kind === 'edge') {
    return replaceLiveRing(resizeRingEdge(original, item.edgeIndex, point, { symmetric: !!context?.alt }), closed);
  }
  if (item.kind === 'move') {
    const start = context?.start ?? point;
    return replaceLiveRing(translateRing(original, [point[0] - start[0], point[1] - start[1]]), closed);
  }
  if (item.kind === 'radius') {
    const center = primitive.center, startRadius = context?.startRadius ?? Math.hypot(context.start[0] - center[0], context.start[1] - center[1]);
    const radius = Math.hypot(point[0] - center[0], point[1] - center[1]);
    return replaceLiveRing(rotateScaleRing(original, center, 0, Math.max(.5, radius / Math.max(.5, startRadius))), closed);
  }
  if (item.kind === 'scale') {
    const center = primitive.center, startRadius = context?.startRadius ?? Math.hypot(context.start[0] - center[0], context.start[1] - center[1]);
    const radius = Math.hypot(point[0] - center[0], point[1] - center[1]);
    return replaceLiveRing(rotateScaleRing(original, center, 0, Math.max(.1, radius / Math.max(.5, startRadius))), closed);
  }
  if (item.kind === 'rotate') {
    const center = primitive.center;
    const start = context?.start ?? point;
    const from = Math.atan2(start[1] - center[1], start[0] - center[0]);
    let angle = Math.atan2(point[1] - center[1], point[0] - center[0]) - from;
    if (context?.shift) angle = Math.round(angle / (Math.PI / 12)) * (Math.PI / 12);
    return replaceLiveRing(rotateScaleRing(original, center, angle, 1), closed);
  }
  return false;
}

function drawOverlay() {
  for (const child of [...overlay.children]) {
    overlay.remove(child);
    child.geometry?.dispose?.();
  }
  for (const path of state.edits.paths) overlay.add(line(path.points, lineMaterials.path));
  for (const area of state.edits.areas) overlay.add(line(area.points, lineMaterials.area, .3, true));
  for (const shape of Object.values(state.edits.shapes)) overlay.add(line(shape.points, lineMaterials.area, .3, true));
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
    const item = state.edits.transforms[state.selection.id];
    for (const feature of state.baseMap.features.filter(f => f.id === state.selection.id || f.id.startsWith(`${state.selection.id}/`))) {
      const ring = ringOf(feature);
      if (!ring) continue;
      if (item) overlay.add(line(ring, lineMaterials.roadBase, .3));
      overlay.add(line(item ? ring.map(point => transformPoint(point, item)) : ring, lineMaterials.pick, .5));
    }
  }
  if (state.selection?.type === 'road' && !state.edits.roads[state.selection.id]) {
    overlay.add(line(baseFeature(state.selection.id).points, lineMaterials.pick, .5));
  }
  if (state.selection?.type === 'area') {
    const area = findEditItem(state.selection);
    if (area) overlay.add(line(area.points, lineMaterials.pick, .5, true));
  }
  handlePoints()?.forEach(([x, z], index) => {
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
  if (state.pin) {
    const [x, z] = state.pin;
    const pole = new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(x, 0, z), new T.Vector3(x, 9, z)]), lineMaterials.pin);
    pole.renderOrder = 30;
    const head = new T.Mesh(handleGeometry, pinMaterial);
    head.position.set(x, 9, z);
    head.renderOrder = 31;
    head.userData.dot = true;
    overlay.add(pole, head, line(circlePoints([x, z], 1.6), lineMaterials.pin, .2));
  }
  updateSelectionStatus();
  refresh2d();
}

function circlePoints([x, z], radius, segments = 40) {
  return Array.from({ length: segments + 1 }, (_, i) => {
    const angle = i / segments * Math.PI * 2;
    return [x + Math.cos(angle) * radius, z + Math.sin(angle) * radius];
  });
}

// ---- Chạm đất: vòng dưới chân và vạch nối tới mặt đất ----

function createGroundMarker() {
  const group = new T.Group();
  group.name = 'editor-ground-marker';
  group.visible = false;
  const ringPoints = Array.from({ length: 49 }, (_, i) => {
    const angle = i / 48 * Math.PI * 2;
    return new T.Vector3(Math.cos(angle), 0, Math.sin(angle));
  });
  const material = new T.LineBasicMaterial({ color: '#2f9e5b', depthTest: false, transparent: true });
  const ring = new T.Line(new T.BufferGeometry().setFromPoints(ringPoints), material);
  const drop = new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3()]), material);
  const disc = new T.Mesh(new T.CircleGeometry(1, 40).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: '#2f9e5b', transparent: true, opacity: .22, depthTest: false, side: T.DoubleSide }));
  for (const part of [ring, drop, disc]) {
    part.renderOrder = 25;
    part.frustumCulled = false;
  }
  group.add(disc, ring, drop);
  group.userData = { material, disc, ring, drop };
  return group;
}

const groundColors = { ok: '#2f9e5b', float: '#e08a1c', sink: '#d0342c' };
const groundBox = new T.Box3();
let groundCheckedAt = 0;

const selectionStatus = $('#selection-status');
selectionStatus.innerHTML = `<span class="status-name"></span><span class="ground-status" hidden></span>
  <a class="ui-button ui-button--ghost ui-button--small" target="_blank" rel="noopener" title="Mở vị trí này trên Google Maps">
    <svg><use href="#i-map-pin"/></svg><span class="status-coords"></span></a>`;
const statusName = selectionStatus.querySelector('.status-name'), groundStatus = selectionStatus.querySelector('.ground-status');
const mapsLink = selectionStatus.querySelector('a'), coordsText = mapsLink.querySelector('.status-coords');

function groundTarget() {
  const selection = state.selection;
  if (!selection || !layer) return null;
  if (selection.type === 'object' || selection.type === 'mover') return layer.objectRoot(selection.id);
  if (selection.type === 'feature') {
    const root = scene.getObjectByName(selection.id);
    return root?.visible && root.parent && (root.parent === scene || root.parent.name === 'landscape-skeleton') ? root : null;
  }
  return null;
}

const meshBox = new T.Box3(), vertex = new T.Vector3(), instanceMatrix = new T.Matrix4();
function measureBottom(root, precise = true) {
  root.updateWorldMatrix(true, true);
  groundBox.makeEmpty();
  root.traverseVisible(object => {
    const position = object.isMesh && object.geometry?.attributes.position;
    if (!position) return;
    if (object.isInstancedMesh) {
      if (!object.geometry.boundingBox) object.geometry.computeBoundingBox();
      for (let i = 0; i < object.count; i++) {
        object.getMatrixAt(i, instanceMatrix);
        groundBox.union(meshBox.copy(object.geometry.boundingBox).applyMatrix4(instanceMatrix.premultiply(object.matrixWorld)));
      }
      return;
    }
    if (precise && position.count <= 20000) {
      for (let i = 0; i < position.count; i++) {
        object.getVertexPosition(i, vertex);
        groundBox.expandByPoint(vertex.applyMatrix4(object.matrixWorld));
      }
      return;
    }
    if (object.isSkinnedMesh) object.computeBoundingBox();
    else if (!object.geometry.boundingBox) object.geometry.computeBoundingBox();
    groundBox.union(meshBox.copy(object.isSkinnedMesh ? object.boundingBox : object.geometry.boundingBox).applyMatrix4(object.matrixWorld));
  });
  return groundBox.isEmpty() ? null : groundBox;
}

function inWater(map, point) {
  return map.features.some(feature => feature.kind === 'water'
    && inside(point, feature.points[0]) && !feature.points.slice(1).some(ring => inside(point, ring)));
}

// Mẫu `submerged` (giếng) so theo cao độ miệng; vật lún mà tâm nằm trong vùng nước là chìm có chủ đích.
function groundReading(root, { map = state.map, item = null, precise = true } = {}) {
  const box = measureBottom(root, precise);
  if (!box) return null;
  const center = box.getCenter(new T.Vector3()), point = [round(center.x), round(center.z)];
  if (item && catalogEntry(item.catalog)?.submerged) return { box, point, bottom: item.elevation ?? 0, submerged: false };
  return { box, point, bottom: box.min.y, submerged: box.min.y < 0 && !!map && inWater(map, point) };
}

function updateGround() {
  groundCheckedAt = performance.now();
  const root = groundTarget();
  const reading = root && groundReading(root, { item: findEditItem(state.selection), precise: state.selection.type !== 'feature' });
  const box = reading?.box;
  const contact = reading && (reading.submerged ? { tone: 'ok', text: 'Chìm trong nước' } : groundContact(reading.bottom));
  groundMarker.visible = !!contact;
  groundStatus.hidden = !contact;
  if (contact) {
    groundStatus.className = `ground-status is-${contact.tone}`;
    groundStatus.textContent = contact.text;
    groundStatus.title = 'Mặt đáy của vật so với mặt đất';
  }
  updateSelectionStatus();
  if (!contact) return;
  const { material, disc, ring, drop } = groundMarker.userData;
  material.color.set(groundColors[contact.tone]);
  disc.material.color.set(groundColors[contact.tone]);
  const center = box.getCenter(new T.Vector3()), size = box.getSize(new T.Vector3());
  const radius = Math.max(.35, Math.min(size.x, size.z) / 2);
  disc.position.set(center.x, .04, center.z);
  disc.scale.setScalar(radius);
  ring.position.set(center.x, .06, center.z);
  ring.scale.setScalar(radius * 1.12);
  const position = drop.geometry.attributes.position;
  position.setXYZ(0, center.x, 0, center.z);
  position.setXYZ(1, center.x, box.min.y, center.z);
  position.needsUpdate = true;
  drop.visible = contact.tone !== 'ok';
}

// Tọa độ đại diện: gốc vật thể/mover, tâm xoay của nhà gốc, hoặc tâm khung bao của đường.
function selectionPoint(selection) {
  const root = layer?.objectRoot(selection.id);
  if (root) return [root.position.x, root.position.z];
  if (selection.type === 'feature') {
    const shape = polylineOf(selection);
    if (shape?.length) return ringCentroid(shape);
    const pivot = featurePivot(selection.id), moved = state.edits.transforms[selection.id];
    return moved ? [pivot[0] + moved.offset[0], pivot[1] + moved.offset[1]] : pivot;
  }
  if (selection.type === 'tree') return landscapeTree(selection.id)?.position ?? null;
  const points = polylineOf(selection);
  if (!points?.length) return null;
  const xs = points.map(point => point[0]), zs = points.map(point => point[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
}

function updateSelectionStatus() {
  const selection = state.selection;
  const point = selection ? selectionPoint(selection) : state.pin;
  selectionStatus.hidden = !point;
  if (!point) return;
  statusName.textContent = selection ? selectionLabel(selection) : 'Ghim';
  statusName.title = selection?.id ?? '';
  if (!selection) groundStatus.hidden = true;
  const [lon, lat] = unproject(point);
  coordsText.textContent = `x ${point[0].toFixed(1)} · z ${point[1].toFixed(1)} · ${lat.toFixed(6)}, ${lon.toFixed(6)}`;
  mapsLink.href = `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lon.toFixed(6)}`;
}

// ---- Gizmo biến đổi ----

function attachTransform() {
  transform.detach();
  const selection = state.selection;
  if (!selection || state.tool !== 'select' || state.view === '2d' || state.building && !layer) return;
  if (selection.type === 'feature' && state.edits.shapes[selection.id]) return;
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
  } else if (selection.type === 'feature') {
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
  const owned = state.baseMap.features.filter(f => ownsId(id, f.id));
  const ring = owned.map(ringOf).find(Boolean);
  if (ring) return meanPoint(ring.slice(0, -1)).map(round);
  const root = scene.getObjectByName(id);
  if (root && (root.parent === scene || root.parent?.name === 'landscape-skeleton')) return [round(root.position.x), round(root.position.z)];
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
    const lifting = transform.mode === 'translate' && /Y/.test(transform.axis ?? '');
    if ($('#ground-snap').checked && !lifting) {
      if (catalogEntry(item.catalog)?.submerged) object.position.y = 0;
      else {
        const box = measureBottom(object);
        if (box) object.position.y -= box.min.y;
      }
    }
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
  updateGround();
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

// Id trên bản đồ → loại chọn trong editor. Vật cản/vùng/lối do editor thêm trỏ về mục tương ứng trong edits.
function planSelection(id, kind) {
  if (id.startsWith('edit/')) {
    for (const type of ['area', 'path', 'tree', 'object', 'mover']) {
      const item = editList(state.edits, type).find(entry => ownsId(entry.id, id));
      if (item) return { type, id: item.id };
    }
    return null;
  }
  return { type: kind === 'road' ? 'road' : 'feature', id };
}

// Lối đi nằm trên cùng nên xét trước, rồi tới vùng nhỏ nhất chứa điểm. Đối tượng đã ẩn vẫn chọn được để hiện lại.
function pickPlanAt(point, tolerance = 1.5, kinds = planKinds) {
  const pick = features => {
    let road = null;
    for (const feature of features) {
      if (feature.kind !== 'road') continue;
      const distance = distanceToPolyline(point, feature.points);
      if (distance <= roadWidthOf(feature) / 2 + tolerance && (!road || distance < road.distance)) road = { distance, feature };
    }
    if (road) return planSelection(road.feature.id, 'road');
    const polygon = features
      .filter(feature => kinds.includes(feature.kind))
      .map(feature => ({ feature, ring: ringOf(feature) }))
      .filter(({ ring }) => ring && inside(point, ring))
      .sort((a, b) => polygonArea(a.ring) - polygonArea(b.ring))[0];
    return polygon ? planSelection(polygon.feature.id, polygon.feature.kind) : null;
  };
  return pick(state.map.features)
    ?? pick(state.baseMap.features.filter(feature => state.edits.hidden.some(id => ownsId(id, feature.id))));
}

const objectRect = item => orientedRect(item.position, item.rotation[1] * degrees, item.footprint[0] * item.scale[0], item.footprint[1] * item.scale[2]);

// Tuyến xe/người gần điểm bấm nhất trên mặt bằng.
function pickMover(point, tolerance) {
  let best = null;
  for (const mover of state.edits.movers) {
    const distance = distanceToPolyline(point, mover.route);
    if (distance <= tolerance && (!best || distance < best.distance)) best = { distance, id: mover.id };
  }
  return best ? { type: 'mover', id: best.id } : null;
}

// Cảnh quan chọn cây, lối, vùng và footprint nhà; phần mô hình 3D của nhà vẫn thuộc chế độ Vật thể.
function pickLandscape(point, tolerance) {
  let tree = null;
  for (const item of landscapeTrees()) {
    if (!state.overlay && state.mode === 'landscape' && item.source !== 'osm') continue;
    const distance = Math.hypot(point[0] - item.position[0], point[1] - item.position[1]);
    const reach = Math.max(tolerance, Math.min(item.height * .34, 3));
    if (distance <= reach && (!tree || distance < tree.distance)) tree = { distance, id: item.id };
  }
  if (tree) return { type: 'tree', id: tree.id };
  const hit = pickPlanAt(point, tolerance, [...areaKinds, 'building', 'barrier', 'lawn']);
  return hit ?? null;
}

// ---- Chế độ: Vật thể · Cảnh quan · Tuyến đường ----

function isLandscapeFeature(id) {
  const feature = baseFeature(id);
  return [...areaKinds, 'building'].includes(feature?.kind) || !!feature?.landscapeShape;
}

function landscapeFeatureLabel(feature) {
  if (!feature) return 'Đối tượng cảnh quan';
  if (feature.id === 'model/cay-da') return 'Cây đa sân vận động';
  if (feature.id === 'model/courtyard-banyan') return 'Cây đa sân tưởng niệm';
  if (feature.id.includes('/tree/') || feature.id.includes('/trunk/')) return 'Cây cảnh quan cố định';
  if (feature.id.includes('-fence/') || feature.id.includes('/fence/')) return 'Hàng rào';
  if (feature.id.includes('parking/') && !feature.id.includes('/lawn/')) return 'Xe đang đỗ';
  if (feature.id === 'model/san-van-dong') return 'Sân vận động';
  if (feature.id.includes('lotus-rail/')) return 'Lan can hồ sen';
  return feature.name || 'Vật cản cảnh quan';
}

function fitsMode(selection, mode) {
  if (!selection) return true;
  const { type, id } = selection;
  if (mode === 'route') return type === 'mover';
  if (mode === 'landscape') return ['path', 'area', 'road', 'tree'].includes(type) || type === 'feature' && isLandscapeFeature(id);
  const kind = baseFeature(id)?.kind;
  return ['object', 'mover'].includes(type) || type === 'feature' && (kind === 'building' || !isLandscapeFeature(id));
}

function modeFor(selection) {
  if (fitsMode(selection, state.mode)) return state.mode;
  return ['object', 'landscape', 'route'].find(mode => fitsMode(selection, mode));
}

// Chỉ đổi khung (cột trái, góc nhìn); công cụ do setTool đặt.
function enterMode(mode) {
  if (state.ghost) {
    state.ghost.root.parent?.remove(state.ghost.root);
    state.ghost = null;
  }
  state.draft = null;
  state.mode = mode;
  document.body.dataset.mode = mode;
  for (const panel of document.querySelectorAll('[data-panel]')) panel.hidden = panel.dataset.panel !== mode;
  $('#panel-title').textContent = mode === 'object' ? 'Catalog' : modeTitles[mode];
  if (!fitsMode(state.selection, mode)) {
    state.selection = null;
    state.handle = -1;
  }
  if (mode === 'landscape') setView('2d', { quiet: true });
  if (mode === 'object') setView('3d', { quiet: true });
}

function setMode(mode) {
  setTool(mode === 'route' ? 'route' : 'select', { mode });
}

function segmentDistance([x, z], [ax, az], [bx, bz]) {
  const dx = bx - ax, dz = bz - az, length = dx * dx + dz * dz;
  const t = length ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / length)) : 0;
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
}

function pickAt(event) {
  pointerRay(event);
  const targets = scene.children.filter(child => child !== overlay && child !== proxy && child !== groundMarker
    && child !== transform.getHelper() && child !== state.ghost?.root);
  for (const hit of raycaster.intersectObjects(targets, true)) {
    if (!hit.object.visible) continue;
    const { edit, named } = sceneRoot(hit.object);
    if (edit) return { type: edit.userData.editKind, id: edit.userData.editId };
    if (named && (named.name.includes('/') || state.baseMap.features.some(f => f.id === named.name))) {
      return { type: 'feature', id: named.name };
    }
    const feature = pickPlanAt([hit.point.x, hit.point.z]);
    if (feature) return feature;
    break;
  }
  const point = groundPoint(event);
  return point ? pickPlanAt(point) : null;
}

function select(selection, { switchMode = false } = {}) {
  if (switchMode && selection && !fitsMode(selection, state.mode)) {
    const mode = modeFor(selection);
    enterMode(mode);
    state.tool = mode === 'route' ? 'route' : 'select';
    stage.classList.remove('is-drawing');
    setToolHint();
  }
  state.selection = selection;
  state.handle = -1;
  state.pin = null;
  apply({ repaint: false });
}

let press = null;
canvas.addEventListener('pointerdown', event => {
  if (event.button !== 0 || transform.axis) return;
  press = { x: event.clientX, y: event.clientY, handle: -1 };
  if (handlePoints()) {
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
    if (point && moveHandle(press.handle, point)) {
      layer.sync(state.edits);
      drawOverlay();
    }
    return;
  }
  if (state.tool === 'place' && state.ghost) {
    const point = groundPoint(event);
    if (point) state.ghost.root.position.set(point[0], $('#ground-snap').checked ? state.ghost.lift : 0, point[1]);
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
  event.preventDefault();
  if (state.draft) {
    finishDraft();
    return;
  }
  if (state.tool !== 'select') return;
  pointerRay(event);
  const targets = scene.children.filter(child => child !== overlay && child !== groundMarker && child !== transform.getHelper());
  const hit = raycaster.intersectObjects(targets, true).find(item => item.object.visible)?.point
    ?? raycaster.ray.intersectPlane(groundPlane, new T.Vector3());
  if (hit) flyTo(new T.Vector3(hit.x, 0, hit.z), { distance: Math.min(camera.position.distanceTo(orbit.target), 60) });
});

// ---- Bản đồ 2D (Cảnh quan, Tuyến đường) ----

const cornerPoint = new T.Vector3();

// Chiếu mọi mô hình không thuộc mặt bằng (cổng, giếng, cây GLB…) thành bóng lồi trên mặt đất.
function flattenScene() {
  const owned = name => state.map.features.some(feature => ownsId(feature.id, name));
  const skeleton = scene.getObjectByName('landscape-skeleton');
  const footprints = [];
  for (const root of [...scene.children, ...(skeleton?.children ?? [])]) {
    if (!root.name?.includes('/') || root.userData.editId || !root.visible || owned(root.name)) continue;
    root.updateWorldMatrix(true, true);
    const points = [];
    root.traverse(mesh => {
      if (!mesh.isMesh || !mesh.visible || !mesh.geometry) return;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const box = mesh.geometry.boundingBox;
      const count = mesh.isInstancedMesh ? Math.min(mesh.count, 64) : 1;
      for (let i = 0; i < count; i++) {
        if (mesh.isInstancedMesh) mesh.getMatrixAt(i, instanceMatrix).premultiply(mesh.matrixWorld);
        else instanceMatrix.copy(mesh.matrixWorld);
        for (let corner = 0; corner < 8; corner++) {
          cornerPoint.set(corner & 1 ? box.max.x : box.min.x, corner & 2 ? box.max.y : box.min.y, corner & 4 ? box.max.z : box.min.z)
            .applyMatrix4(instanceMatrix);
          points.push([cornerPoint.x, cornerPoint.z]);
        }
      }
    });
    const ring = points.length >= 3 ? convexHull(points) : null;
    if (ring?.length >= 3 && ringArea(ring) < 20000) footprints.push({ id: root.name, ring });
  }
  return { footprints };
}

const isOsmId = id => /^(node|way|relation)\//.test(id);

function refresh2d() {
  if (state.view !== '2d' || !state.map) return;
  state.flat ??= flattenScene();
  const selection = state.selection;
  const highlights = [];
  const ringHighlight = points => ({ points, closed: true, ring: points });
  const trees = landscapeTrees().filter(tree => state.overlay || state.mode !== 'landscape' || tree.source === 'osm');
  const selected = polylineOf(selection);
  if (selected) highlights.push(isRingSelection(selection) ? ringHighlight(selected) : { points: selected, closed: false });
  else if (selection?.type === 'tree') {
    const tree = landscapeTree(selection.id);
    if (tree) highlights.push(ringHighlight(circlePoints(tree.position, Math.max(1.2, tree.height * .34), 24)));
  } else if (selection?.type === 'feature') {
    for (const feature of state.map.features.filter(item => ownsId(selection.id, item.id))) {
      const ring = ringOf(feature);
      if (ring) highlights.push(ringHighlight(ring));
    }
    const model = state.flat.footprints.find(item => item.id === selection.id);
    if (model) highlights.push(ringHighlight(model.ring));
  } else if (selection?.type === 'object') {
    const item = findEditItem(selection);
    if (item) highlights.push(ringHighlight(objectRect(item)));
  } else if (selection?.type === 'road') {
    const road = state.map.features.find(item => item.id === selection.id);
    if (road) highlights.push({ points: road.points, closed: false });
  }
  const draft = state.draft;
  let draftModel = null;
  if (draft) {
    const center = draft.center;
    draftModel = {
      points: draft.points, cursor: draft.cursor, closed: draft.target.type === 'area',
      kind: draft.target.type === 'area' ? $('#area-kind').value : draft.target.type === 'mover' ? 'route' : 'road',
      circle: center && draft.cursor ? {
        center, width: roadPresets[roadPreset()].width,
        radius: Math.hypot(draft.cursor[0] - center[0], draft.cursor[1] - center[1])
      } : null
    };
    if (center) draftModel.points = [center];
  }
  // Tắt lớp phủ: chỉ còn dữ liệu OSM thô (không lối/vùng/cây Vi Vu thêm, không mô hình bố trí) để so với bản gốc.
  const overlayOn = state.overlay || state.mode !== 'landscape';
  const handles = handleItems().map(item => ({ ...item, point: [...item.point] }));
  const center = handles.find(item => item.kind === 'move')?.point;
  const controlLines = center ? handles.filter(item => ['rotate', 'scale', 'radius'].includes(item.kind))
    .map(item => [center, item.point]) : [];
  map2d.setModel({
    features: overlayOn ? state.map.features : state.baseMap.features.filter(feature => isOsmId(feature.id)),
    bounds: state.map,
    satellite: state.satellite,
    showSatellite: $('#map2d-satellite').checked,
    footprints: overlayOn ? state.flat.footprints.map(item => item.ring) : [],
    trees: trees.filter(tree => !tree.hidden || !overlayOn).map(tree => [...tree.position, Math.max(.8, tree.height * .34)]),
    hiddenTrees: overlayOn && state.mode === 'landscape'
      ? trees.filter(tree => tree.hidden).map(tree => [...tree.position, Math.max(.8, tree.height * .34)]) : [],
    looseObjects: overlayOn ? state.edits.objects.filter(item => !item.collision).map(objectRect) : [],
    overlay: {
      routes: overlayOn ? state.edits.movers.map(mover => ({ points: mover.route, closed: mover.loop === 'loop', active: mover.id === selection?.id })) : [],
      highlights,
      handles,
      controlLines,
      activeHandle: state.handle,
      hoverEdge: hover2dEdge,
      draft: draftModel,
      pin: state.pin
    }
  });
}

function setView(view, { quiet = false } = {}) {
  if (view === state.view) return;
  const offset = camera.position.clone().sub(orbit.target);
  if (view === '2d') {
    if (state.ghost) {
      state.ghost.root.parent?.remove(state.ghost.root);
      state.ghost = null;
      state.tool = 'select';
    }
    setPlaying(false);
    flight = null;
    transform.detach();
    state.view = '2d';
    stage.classList.add('is-2d');
    map2dCanvas.hidden = false;
    map2d.resize();
    map2d.centerOn([orbit.target.x, orbit.target.z], map2dCanvas.clientHeight / Math.max(20, offset.length()));
  } else {
    if (!['select', 'route'].includes(state.tool)) {
      state.tool = 'select';
      state.draft = null;
      stage.classList.remove('is-drawing');
    }
    state.view = '3d';
    stage.classList.remove('is-2d');
    map2dCanvas.hidden = true;
    const { x, z } = map2d.view;
    orbit.target.set(x, 0, z);
    camera.position.copy(orbit.target).add(offset);
  }
  if (!quiet) {
    setToolHint();
    apply({ repaint: false });
  }
  if (view === '3d' && baseStale() && !state.building) buildScene();
}

let press2d = null, hover2dEdge = null;

function map2dPoint(event) {
  const [x, z] = map2d.toWorld(event.clientX, event.clientY);
  return event.ctrlKey ? [round(x), round(z)] : [snap(x), snap(z)];
}

function nearestRingEdge(event) {
  if (state.tool !== 'select' || !isRingSelection(state.selection)) return -1;
  const points = openRing(selectedPolyline() ?? []);
  if (points.length < 3) return -1;
  const point = map2d.toWorld(event.clientX, event.clientY), tolerance = 9 / map2d.view.scale;
  let best = tolerance, index = -1;
  points.forEach((start, edgeIndex) => {
    const distance = segmentDistance(point, start, points[(edgeIndex + 1) % points.length]);
    if (distance <= best) { best = distance; index = edgeIndex; }
  });
  return index;
}

function setHoverEdge(event) {
  if (!event || press2d || state.draft || state.tool !== 'select' || !isRingSelection(state.selection)) {
    if (!hover2dEdge) return;
    hover2dEdge = null;
    map2dCanvas.style.cursor = '';
    refresh2d();
    return;
  }
  const index = nearestRingEdge(event), points = openRing(selectedPolyline() ?? []);
  const next = index >= 0 ? [points[index], points[(index + 1) % points.length]] : null;
  if ((!next && !hover2dEdge)
    || (samePoint(next?.[0], hover2dEdge?.[0]) && samePoint(next?.[1], hover2dEdge?.[1]))) return;
  hover2dEdge = next;
  map2dCanvas.style.cursor = next ? 'grab' : '';
  refresh2d();
}

function beginMap2dHandleDrag(event) {
  const items = handleItems();
  const rect = map2dCanvas.getBoundingClientRect();
  let best = 10, index = -1;
  items.forEach((item, itemIndex) => {
    const [sx, sy] = map2d.toScreen(item.point);
    const distance = Math.hypot(sx + rect.left - event.clientX, sy + rect.top - event.clientY);
    if (distance <= best) { best = distance; index = itemIndex; }
  });
  if (index < 0) {
    const edgeIndex = nearestRingEdge(event);
    if (edgeIndex >= 0) {
      index = items.findIndex(item => item.kind === 'edge' && item.edgeIndex === edgeIndex);
      if (index < 0) index = items.findIndex(item => item.kind === 'radius');
    }
  }
  if (index < 0) return false;
  const original = selectedPolyline()?.map(point => [...point]) ?? null;
  const start = map2d.toWorld(event.clientX, event.clientY);
  press2d.handle = index;
  press2d.drag = {
    item: { ...items[index], point: [...items[index].point] },
    original, start, primitive: original && isRingSelection(state.selection) ? shapePrimitive(openRing(original)) : null,
    startRadius: original ? Math.hypot(items[index].point[0] - ringCentroid(openRing(original))[0], items[index].point[1] - ringCentroid(openRing(original))[1]) : 0
  };
  state.handle = index;
  beginLive();
  refresh2d();
  return true;
}

map2dCanvas.addEventListener('pointerdown', event => {
  map2dCanvas.setPointerCapture(event.pointerId);
  press2d = { x: event.clientX, y: event.clientY, button: event.button, handle: -1, panning: event.button !== 0 };
  hover2dEdge = null;
  map2dCanvas.style.cursor = '';
  if (event.button === 0) beginMap2dHandleDrag(event);
});

map2dCanvas.addEventListener('pointermove', event => {
  if (press2d?.handle >= 0) {
    if (moveHandle(press2d.handle, map2dPoint(event), { ...press2d.drag, shift: event.shiftKey, alt: event.altKey, ctrl: event.ctrlKey })) {
      layer?.sync(state.edits);
      refresh2d();
    }
    return;
  }
  if (press2d) {
    if (!press2d.panning && Math.hypot(event.clientX - press2d.x, event.clientY - press2d.y) > 4) press2d.panning = true;
    if (press2d.panning) {
      map2d.panBy(event.movementX, event.movementY);
      map2dCanvas.classList.add('is-panning');
      return;
    }
  }
  if (state.draft) {
    state.draft.cursor = map2dPoint(event);
    refresh2d();
  } else setHoverEdge(event);
});

map2dCanvas.addEventListener('pointerup', event => {
  if (!press2d) return;
  const { handle, panning, button } = press2d;
  press2d = null;
  map2dCanvas.classList.remove('is-panning');
  map2dCanvas.style.cursor = '';
  if (map2dCanvas.hasPointerCapture(event.pointerId)) map2dCanvas.releasePointerCapture(event.pointerId);
  if (handle >= 0) return endLive();
  if (!panning && button === 0) onClick2d(event);
});

map2dCanvas.addEventListener('pointercancel', () => {
  if (press2d?.handle >= 0) endLive();
  press2d = null;
  map2dCanvas.classList.remove('is-panning');
  map2dCanvas.style.cursor = '';
});

map2dCanvas.addEventListener('pointerleave', () => setHoverEdge(null));

map2dCanvas.addEventListener('wheel', event => {
  event.preventDefault();
  map2d.zoomAt(Math.exp(-event.deltaY * .0015), event.clientX, event.clientY);
}, { passive: false });

map2dCanvas.addEventListener('dblclick', event => {
  event.preventDefault();
  if (state.draft && state.draft.target.type !== 'roundabout') finishDraft();
  else if (!state.draft) map2d.zoomAt(2, event.clientX, event.clientY);
});

map2dCanvas.addEventListener('contextmenu', event => event.preventDefault());

function onClick2d(event) {
  const point = map2dPoint(event);
  const draft = state.draft;
  if (draft) {
    if (draft.target.type === 'roundabout') {
      if (!draft.center) draft.center = point;
      else placeRoundabout(draft.center, point);
      refresh2d();
      return;
    }
    if (draft.target.type === 'area' && draft.points.length >= 3) {
      const [sx, sy] = map2d.toScreen(draft.points[0]);
      const rect = map2dCanvas.getBoundingClientRect();
      if (Math.hypot(sx + rect.left - event.clientX, sy + rect.top - event.clientY) <= 10) return finishDraft();
    }
    if (!samePoint(point, draft.points.at(-1))) draft.points.push(point);
    refresh2d();
    return;
  }
  if (event.shiftKey && handlePoints() && state.selection?.type !== 'tree') return insertPoint(point);
  const tolerance = 8 / map2d.view.scale;
  if (state.tool === 'tree') return plantTree(point);
  if (state.mode === 'route') return select(pickMover(point, tolerance));
  const hit = pickLandscape(point, tolerance);
  if (!hit) return select(null);
  if (fitsMode(hit, 'landscape')) return select(hit);
  const feature = baseFeature(hit.id);
  if (/^model\/tree-trunk\//.test(hit.id) || /\/block-\d+$/.test(hit.id)) {
    toast.info('Ô này chỉ là footprint va chạm nội bộ, không phải mô hình riêng. Cây OSM/điều khiển cổng được quản lý bằng đối tượng gốc ở bên trên.');
    return select(null);
  }
  select(hit, { switchMode: true });
}

function plantTree(point) {
  const id = nextEditId(state.edits, 'tree');
  const height = Number($('#tree-size').value) || 8;
  const variant = $('#tree-variant').value || 'round';
  commit(next => { next.trees.push({ id, position: point, height, variant }); }, { select: { type: 'tree', id } });
}

// Lấy mảng điểm có thể sửa trực tiếp trong state.edits (tạo override cho lối/vùng gốc nếu cần).
function livePolyline() {
  const selection = state.selection;
  if (!selection) return null;
  if (selection.type === 'path') return findEditItem(selection)?.points;
  if (selection.type === 'mover') return findEditItem(selection)?.route;
  if (selection.type === 'area') return findEditItem(selection)?.points;
  if (selection.type === 'road') {
    state.edits.roads[selection.id] ??= { points: clone(baseFeature(selection.id).points) };
    return state.edits.roads[selection.id].points;
  }
  if (selection.type === 'feature' && polylineOf(selection)) {
    state.edits.shapes[selection.id] ??= { points: clone(polylineOf(selection)) };
    return state.edits.shapes[selection.id].points;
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
  if (event.shiftKey && point && handlePoints()) return insertPoint(point);
  if (state.tool === 'route') {
    const hit = pickAt(event);
    return select(hit?.type === 'mover' ? hit : point && pickMover(point, 2));
  }
  const hit = pickAt(event);
  select(hit && fitsMode(hit, 'object') ? hit : null);
}

function samePoint(a, b) {
  return !!a && !!b && Math.hypot(a[0] - b[0], a[1] - b[1]) < .05;
}

// Chèn vào đoạn gần nhất; với vòng ranh giới có thêm cạnh khép từ điểm cuối về điểm đầu.
function insertPoint(point) {
  if (layoutPrimitiveSelection()) {
    toast.info('Footprint của mô hình sẵn giữ dạng hộp/tròn để mô hình và vùng chặn không lệch nhau. Kéo cạnh, góc, bán kính hoặc núm co giãn/xoay thay vì chèn điểm.');
    return;
  }
  const points = selectedPolyline();
  const ring = isRingSelection(state.selection);
  let index = points.length, best = ring ? segmentDistance(point, points.at(-1), points[0]) : Infinity;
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
  if (selection.type === 'area') return draft.areas.find(item => item.id === selection.id).points;
  if (selection.type === 'feature') {
    draft.shapes[selection.id] ??= { points: clone(polylineOf(selection)) };
    return draft.shapes[selection.id].points;
  }
  draft.roads[selection.id] ??= { points: clone(baseFeature(selection.id).points) };
  return draft.roads[selection.id].points;
}

function removeHandle() {
  const items = handleItems(), item = items[state.handle];
  const points = selectedPolyline();
  if (!points || !item || item.kind !== 'vertex' || state.selection.type === 'tree') return false;
  if (layoutPrimitiveSelection()) {
    toast.info('Shape của mô hình sẵn phải còn là hộp/tròn. Dùng Khôi phục footprint gốc nếu cần quay lại.');
    return true;
  }
  const ring = isRingSelection(state.selection);
  if (points.length <= (ring ? 3 : 2)) {
    toast.warning(ring ? 'Vùng cần ít nhất ba góc. Muốn bỏ hẳn thì xóa cả vùng nhé.'
      : state.selection.type === 'mover' ? 'Tuyến cần ít nhất hai điểm.' : 'Lối đi cần ít nhất hai điểm. Muốn bỏ hẳn thì xóa cả lối nhé.');
    return true;
  }

  function layoutPrimitiveSelection() {
    return state.selection?.type === 'feature' && !!baseFeature(state.selection.id)?.landscapeShape;
  }
  const index = item.vertexIndex;
  state.handle = -1;
  commit(draft => { polylineIn(draft).splice(index, 1); });
  return true;
}

// ---- Công cụ ----

function setToolHint() {
  if (state.building) return;
  if (state.view === '2d') {
    const hints2d = {
      select: state.mode === 'route'
        ? 'Tuyến đường: bấm tuyến tím để chọn · kéo nút tròn để sửa · Shift+bấm thêm điểm · kéo để dời bản đồ'
        : 'Bấm để chọn lối, vùng, nhà, cây · kéo cạnh để đổi kích thước · núm vuông dời, tròn xoay, kim cương co giãn · Ctrl chính xác hơn',
      path: 'Bấm từng điểm của lối đi · kéo để dời bản đồ · bấm đúp hoặc Enter để xong · Backspace xóa điểm cuối · Esc hủy',
      area: 'Bấm từng góc của vùng · bấm lại điểm đầu hoặc Enter để khép vùng · Backspace xóa điểm cuối · Esc hủy',
      roundabout: 'Bấm vào tâm bùng binh, rồi bấm lần nữa để chọn bán kính · Esc hủy',
      tree: 'Bấm lên bản đồ để trồng cây · đổi “Cỡ cây” ở cột trái · Esc để thôi',
      route: 'Tuyến đường: bấm tuyến tím để chọn · kéo nút tròn để sửa · Shift+bấm thêm điểm · 3 xem 3D'
    };
    const target = state.draft?.target?.type;
    setHint(target === 'road' ? 'Vẽ lại lối gốc: bấm từng điểm · Enter để xong · Esc hủy'
      : target === 'mover' ? 'Vẽ lại tuyến: bấm từng điểm · Enter hoặc bấm đúp để xong · Esc hủy'
        : hints2d[state.tool]);
    return;
  }
  const mouse = navScheme === 'map'
    ? 'kéo trái: dời bản đồ · kéo phải/Shift+kéo: xoay'
    : 'kéo trái: xoay · kéo phải: dời bản đồ';
  const hints = {
    select: `Bấm để chọn · ${mouse} · lăn: zoom theo con trỏ · bấm đúp: bay tới · mũi tên: dời, Shift+mũi tên: xoay · / tìm`,
    place: `Bấm lên bản đồ để đặt · giữ Shift để đặt liên tục · ${mouse} · Esc để thôi`,
    path: 'Bấm từng điểm · Enter hoặc bấm đúp để xong · Backspace xóa điểm cuối · Esc hủy',
    route: `Tuyến đường: bấm xe/người hoặc tuyến tím để chọn · kéo nút tròn để sửa · Shift+bấm thêm điểm · ${mouse}`
  };
  const target = state.draft?.target?.type;
  setHint(target === 'road' ? 'Vẽ lại lối gốc: bấm từng điểm · Enter để xong · Esc hủy'
    : target === 'mover' ? 'Vẽ lại tuyến: bấm từng điểm trên bản đồ · Enter hoặc bấm đúp để xong · Esc hủy'
      : hints[state.tool]);
}

function setTool(tool, options = {}) {
  const mode = options.mode ?? toolModes[tool] ?? state.mode;
  if (mode !== state.mode || options.mode) enterMode(mode);
  if (state.mode === 'route' && tool === 'select') tool = 'route';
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
      const submerged = catalogEntry(options.catalog)?.submerged;
      state.ghost.lift = submerged ? 0 : round(-(measureBottom(state.ghost.root)?.min.y ?? 0));
      state.ghost.root.position.y = $('#ground-snap').checked ? state.ghost.lift : 0;
      scene.add(state.ghost.root);
    } catch (error) {
      toast.error(error.message);
      state.tool = 'select';
    }
  }
  if (tool === 'path') state.draft = { points: [], target: { type: 'path' } };
  if (tool === 'area') state.draft = { points: [], target: { type: 'area' } };
  if (tool === 'roundabout') state.draft = { points: [], target: { type: 'roundabout' } };
  if (tool === 'route') {
    if (state.selection?.type !== 'mover') state.selection = null;
    setPlaying(false);
    if (options.redraw && state.selection) state.draft = { points: [], target: { type: 'mover', id: state.selection.id } };
  }
  if (tool === 'road') {
    state.tool = 'path';
    state.draft = { points: [], target: { type: 'road', id: options.id } };
  }
  stage.classList.toggle('is-drawing', !!state.draft || state.tool === 'place' || state.tool === 'tree');
  setToolHint();
  apply({ repaint: false });
}

function finishDraft() {
  const draft = state.draft;
  if (!draft) return;
  const target = draft.target;
  if (target.type === 'roundabout') return;
  const ring = target.type === 'area';
  if (draft.points.length < (ring ? 3 : 2)) {
    toast.warning(ring ? 'Vùng cần ít nhất ba góc nhé.' : 'Cần ít nhất hai điểm mới thành lối/tuyến được.');
    return;
  }
  const points = draft.points;
  state.draft = null;
  if (target.type === 'path') {
    const id = nextEditId(state.edits, 'path');
    const preset = roadPresets[roadPreset()];
    commit(next => {
      next.paths.push({ id, highway: roadPreset(), surface: preset.surface, width: preset.width, points });
    }, { select: { type: 'path', id } });
  } else if (target.type === 'area') {
    const id = nextEditId(state.edits, 'area');
    commit(next => {
      next.areas.push({ id, kind: $('#area-kind').value, points });
    }, { select: { type: 'area', id } });
  } else if (target.type === 'mover') {
    commit(next => { next.movers.find(item => item.id === target.id).route = points; });
  } else if (target.type === 'road') {
    commit(next => {
      next.roads[target.id] = { ...next.roads[target.id], points };
    }, { select: { type: 'road', id: target.id } });
  }
  setTool(target.type === 'mover' ? 'route' : 'select');
}

function roadPreset() {
  return roadPresets[$('#road-preset').value] ? $('#road-preset').value : 'footway';
}

// Bùng binh = một lối đi khép vòng + đảo cỏ ở giữa; hai mục tách rời để sửa riêng được.
function placeRoundabout(center, edge) {
  const radius = Math.hypot(edge[0] - center[0], edge[1] - center[1]);
  const preset = roadPresets[roadPreset()];
  if (radius < Math.max(2, preset.width)) {
    toast.warning('Bùng binh nhỏ quá, kéo bán kính rộng hơn bề rộng lối chút nhé.');
    return;
  }
  const { road, island } = roundaboutShapes(center, round(radius), preset.width);
  const pathId = nextEditId(state.edits, 'path'), areaId = nextEditId(state.edits, 'area');
  state.draft = null;
  commit(next => {
    next.paths.push({ id: pathId, label: 'Bùng binh', highway: roadPreset(), surface: preset.surface, width: preset.width, points: road });
    if (island) next.areas.push({ id: areaId, kind: 'garden', label: 'Đảo bùng binh', points: island });
  }, { select: { type: 'path', id: pathId } });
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
        id, catalog: entry.id, position: point, elevation: $('#ground-snap').checked ? state.ghost.lift : 0,
        rotation: [0, 0, 0], scale: [1, 1, 1],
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
    toast.info('Đã thêm, kèm một tuyến ngắn. Kéo nút tròn để chỉnh, hoặc mở “Tuyến đường” (M) để quản lý mọi tuyến.');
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
    mutate(editList(draft, selection.type).find(item => item.id === selection.id), draft);
  });
}

async function deleteSelection() {
  const selection = state.selection;
  if (selection?.type === 'tree' && !isEditSelection(selection)) {
    toggleHidden(landscapeTreeHideId(selection.id));
    return;
  }
  if (!editTypes.includes(selection?.type)) return;
  if (!await toast.confirmDelete(`“${selectionLabel(selection)}”`)) return;
  commit(draft => {
    const key = { object: 'objects', mover: 'movers', path: 'paths', area: 'areas', tree: 'trees' }[selection.type];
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
    if (selection.type === 'object' || selection.type === 'tree') copy.position = [item.position[0] + 3, item.position[1] + 3];
    if (selection.type === 'path' || selection.type === 'area') copy.points = shift(item.points);
    if (selection.type === 'mover') copy.route = shift(item.route);
    editList(draft, selection.type).push(copy);
  }, { select: { type: selection.type, id } });
}

function toggleHidden(id) {
  commit(draft => {
    draft.hidden = draft.hidden.includes(id) ? draft.hidden.filter(item => item !== id) : [...draft.hidden, id];
  });
}

function renderInspector() {
  inspector.replaceChildren();
  renderRoutePanel();
  renderLandscapeCount();
  const selection = state.selection;
  if (!selection) {
    const guides = {
      object: `<p>Chọn nhà, cây, xe, người trên cảnh 3D, gõ <kbd>/</kbd> để tìm, hoặc lấy một mẫu trong Catalog bên trái.</p>
        <ul class="inspector-shortcuts" aria-label="Phím tắt chế độ Vật thể">
          <li><kbd>W</kbd>/<kbd>E</kbd>/<kbd>R</kbd> dời/xoay/co giãn</li>
          <li><kbd>G</kbd> bắt lưới · <kbd>B</kbd> bám đất</li>
          <li><kbd>F</kbd> tới vật chọn · <kbd>T</kbd> nhìn từ trên · <kbd>N</kbd> hướng Bắc</li>
          <li><kbd>Ctrl</kbd>+<kbd>D</kbd> nhân bản · <kbd>Space</kbd> chạy thử</li>`,
      landscape: `<p>Bấm lối đi, bãi cỏ, ao hay cây cảnh quan để sửa, hoặc chọn công cụ vẽ ở cột trái.</p>
        <ul class="inspector-shortcuts" aria-label="Phím tắt chế độ Cảnh quan">
          <li><kbd>P</kbd> lối đi · <kbd>A</kbd> vùng · <kbd>O</kbd> bùng binh · <kbd>C</kbd> cây</li>
          <li>Shift+bấm thêm điểm · chọn điểm rồi <kbd>Delete</kbd> bỏ điểm</li>
          <li><kbd>Esc</kbd> về công cụ Chọn</li>`,
      route: `<p>Chọn một xe hoặc người trong danh sách bên trái, hay bấm tuyến tím trên bản đồ.</p>
        <ul class="inspector-shortcuts" aria-label="Phím tắt chế độ Tuyến đường">
          <li>Kéo nút tròn sửa tuyến · Shift+bấm chèn điểm</li>
          <li><kbd>2</kbd>/<kbd>3</kbd> xem tuyến trên bản đồ 2D/cảnh 3D</li>
          <li><kbd>Space</kbd> chạy thử</li>`
    };
    inspector.innerHTML = `<div class="inspector-empty inspector-guide">${guides[state.mode]}
        <li><kbd>V</kbd> vật thể · <kbd>L</kbd> cảnh quan · <kbd>M</kbd> tuyến đường</li>
        <li>Mũi tên dời bản đồ · <kbd>+</kbd>/<kbd>−</kbd> zoom · <kbd>Home</kbd> toàn khu</li>
        <li><kbd>Ctrl</kbd>+<kbd>S</kbd> lưu</li>
      </ul>
    </div>`;
    return;
  }
  const meta = document.createElement('p');
  meta.className = 'inspector-meta';
  const metaId = document.createElement('code');
  metaId.textContent = selection.id;
  const copy = button('Chép id', 'i-copy', () => copyText(selection.id, 'Đã chép id vào clipboard.'), 'ghost');
  copy.classList.add('ui-button--icon');
  copy.setAttribute('aria-label', `Chép id ${selection.id}`);
  copy.title = 'Chép id';
  copy.querySelector('span').remove();
  meta.append(metaId, copy);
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
      button('Hạ xuống đất', 'i-ground', dropToGround),
      button('Dựng thẳng', 'i-upright', () => updateItem(target => { target.rotation = [0, target.rotation[1], 0]; })),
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
      button('Vẽ lại tuyến', 'i-route', () => setTool('route', { redraw: true })),
      button('Đảo chiều', 'i-swap', () => updateItem(target => { target.route = target.route.toReversed(); })),
      button('Nhân bản', 'i-copy', duplicateSelection),
      button('Xóa', 'i-trash', deleteSelection, 'danger'));
  } else if (selection.type === 'path') {
    inspector.append(meta,
      field('Tên lối', textInput(item.label, value => updateItem(target => { target.label = value || undefined; }), 'Lối đi mới')),
      field('Loại lối', selectInput(item.highway, Object.fromEntries(pathHighways.map(key => [key, highwayLabels[key]])), value => updateItem(target => { target.highway = value; }))),
      field('Mặt lối', selectInput(item.surface, Object.fromEntries(pathSurfaces.map(key => [key, surfaceLabels[key]])), value => updateItem(target => { target.surface = value; }))),
      field('Rộng (m)', numberInput(item.width, value => updateItem(target => { target.width = value; }), { step: .5, min: .3 })),
      note(`${item.points.length} điểm. Lối loại “Lối đi bộ”, “Phố đi bộ”, “Đường mòn”, “Đường nội bộ”, “Đường làng” sẽ cho khách đi bộ.`));
    actions.append(
      button('Nhân bản', 'i-copy', duplicateSelection),
      button('Xóa', 'i-trash', deleteSelection, 'danger'));
  } else if (selection.type === 'area') {
    const primitive = shapePrimitive(item.points);
    const shapeDetail = primitive.type === 'circle' ? `Hình tròn · bán kính ${round(primitive.radius)} m`
      : primitive.type === 'rectangle' ? `Hình chữ nhật · ${round(primitive.width)} × ${round(primitive.depth)} m`
        : `Đa giác ${item.points.length} góc`;
    inspector.append(meta,
      field('Tên vùng', textInput(item.label, value => updateItem(target => { target.label = value || undefined; }), areaKindLabels[item.kind])),
      field('Loại vùng', selectInput(item.kind, areaKindLabels, value => updateItem(target => { target.kind = value; }))),
      field('Dạng hình', Object.assign(document.createElement('span'), { textContent: shapeDetail })),
      note(`${Math.round(ringArea(item.points)).toLocaleString('vi')} m². ${primitive.type === 'circle'
        ? 'Kéo núm xanh để đổi bán kính, kéo tâm để dời cả hình tròn.'
        : 'Kéo cạnh để rộng/hẹp · Shift+kéo đỉnh giữ tỉ lệ hộp · Alt+kéo cạnh đổi từ tâm · Shift+kéo núm xoay chụm 15°. Shift+bấm vẫn thêm góc cho đa giác.'}`));
    if (item.kind === 'water') inspector.append(note('Ao/hồ chặn lối đi bộ. Mặt nước 3D hiện ra sau khi “Dựng lại cảnh” (tự chạy khi về 3D).'));
    actions.append(
      button('Nhân bản', 'i-copy', duplicateSelection),
      button('Xóa', 'i-trash', deleteSelection, 'danger'));
  } else if (selection.type === 'road') {
    const feature = baseFeature(selection.id), override = state.edits.roads[selection.id];
    const hidden = state.edits.hidden.includes(selection.id);
    inspector.append(meta,
      field('Tên', Object.assign(document.createElement('span'), { textContent: feature?.name || highwayLabels[feature?.highway] || 'Lối đi OSM' })),
      field('Loại', Object.assign(document.createElement('span'), { textContent: feature?.highway ?? '' })),
      field('Rộng (m)', numberInput(override?.width ?? (Number.parseFloat(feature?.width) || roadWidth(feature?.highway)), value => commit(draft => {
        draft.roads[selection.id] = { points: clone(draft.roads[selection.id]?.points ?? feature.points), width: value };
      }), { step: .5, min: .3 })));
    if (override) inspector.append(note('Lối này đã được vẽ lại. Kéo nút tròn để chỉnh tiếp.'));
    actions.append(
      button('Vẽ lại từ đầu', 'i-path', () => setTool('road', { id: selection.id })),
      button(hidden ? 'Hiện lại' : 'Ẩn lối', hidden ? 'i-eye' : 'i-eye-off', () => toggleHidden(selection.id)));
    if (override) actions.append(button('Khôi phục gốc', 'i-reset', () => commit(draft => { delete draft.roads[selection.id]; })));
  } else if (selection.type === 'feature') {
    const feature = baseFeature(selection.id) ?? state.baseMap.features.find(f => f.id.startsWith(`${selection.id}/`));
    const hidden = state.edits.hidden.includes(selection.id);
    const moved = state.edits.transforms[selection.id];
    const shapeCapable = !!feature && (areaKinds.includes(feature.kind) || feature.kind === 'building' || feature.landscapeShape)
      && feature.id === selection.id;
    const shaped = state.edits.shapes[selection.id];
    inspector.append(meta,
      field('Loại', Object.assign(document.createElement('span'), {
        textContent: feature?.landscapeShape && feature.kind === 'barrier'
          ? landscapeFeatureLabel(feature)
          : kindLabels[feature?.kind] ?? 'Mô hình có sẵn'
      })));
    if (feature?.name) inspector.append(field('Tên', Object.assign(document.createElement('span'), { textContent: feature.name })));
    if (isPlaceAnchor(selection.id)) inspector.append(note('Đây là điểm đến trong tour, ẩn đi sẽ làm hỏng điểm đến nên không lưu được. Dời hoặc xoay thì vẫn ổn.', 'warning'));
    const current = moved ?? { offset: [0, 0], yaw: 0, scale: 1 };
    const setTransform = patch => {
      if (shaped) {
        toast.warning('Footprint đang được sửa trực tiếp. Bấm “Khôi phục footprint gốc” trước khi dời/xoay/co giãn mô hình.');
        return;
      }
      commit(draft => {
      draft.transforms[selection.id] = { pivot: featurePivot(selection.id), ...current, ...draft.transforms[selection.id], ...patch };
      });
    };
    if (state.view === '2d' && shapeCapable) {
      const primitive = shapePrimitive(polylineOf(selection) ?? openRing(ringOf(feature)));
      inspector.append(field('Dạng footprint', Object.assign(document.createElement('span'), {
        textContent: primitive.type === 'circle' ? `Hình tròn · bán kính ${round(primitive.radius)} m`
          : primitive.type === 'rectangle' ? `Hình chữ nhật · ${round(primitive.width)} × ${round(primitive.depth)} m`
            : 'Đa giác tự do'
      })));
    } else {
      inspector.append(
        field('Dời X/Z (m)', vectorInputs(current.offset, value => setTransform({ offset: value }), { step: .5 })),
        field('Xoay (°)', numberInput(current.yaw, value => setTransform({ yaw: value }), { step: 15 })),
        field('Tỉ lệ', numberInput(current.scale, value => setTransform({ scale: value }), { step: .05, min: .05 })));
    }
    if (state.baseMap.houseEntrances.some(house => ownsId(selection.id, house.id))) {
      inspector.append(note('Nhà có lối vào trong nhà: cửa, sàn và lối dẫn vào sẽ đi theo nhà. Nhớ “Kiểm tra” để chắc lối dẫn còn nối với đường đi bộ.'));
    }
    actions.append(button(hidden ? 'Hiện lại' : 'Ẩn đi', hidden ? 'i-eye' : 'i-eye-off', () => toggleHidden(selection.id)));
    if (moved) actions.append(button('Bỏ dời', 'i-reset', () => commit(draft => { delete draft.transforms[selection.id]; })));
    if (shapeCapable) {
      if (moved) inspector.append(note('Đối tượng đang được dời/xoay/co giãn. Bấm “Bỏ dời” trước nếu muốn sửa footprint trực tiếp.'));
      else if (state.view === '2d') inspector.append(note(
        'Kéo cạnh để rộng/hẹp · Shift+kéo đỉnh giữ tỉ lệ chữ nhật · Alt+kéo cạnh đổi từ tâm · Shift+kéo núm xoay chụm 15° · Ctrl bỏ bắt lưới. Hình tròn kéo núm bán kính; đa giác vẫn kéo từng góc.'));
      else inspector.append(note('Muốn sửa footprint trực tiếp? Mở “Cảnh quan” (L) để kéo cạnh, bán kính và núm xoay/co giãn.'));
      if (shaped) actions.append(button('Khôi phục footprint gốc', 'i-reset', () => commit(draft => { delete draft.shapes[selection.id]; })));
    }
  } else if (selection.type === 'tree') {
    renderTreeInspector(selection, meta, item, actions);
  }
  inspector.append(actions);
}

function renderTreeInspector(selection, meta, item, actions) {
  const tree = landscapeTree(selection.id);
  const text = value => Object.assign(document.createElement('span'), { textContent: value });
  if (item) {
    inspector.append(meta,
      field('Nguồn', text(treeSourceLabels.edit)),
      field('Vị trí X/Z', vectorInputs(item.position, value => updateItem(target => { target.position = value; }), { step: .5 })),
      field('Cao (m)', numberInput(item.height, value => updateItem(target => { target.height = value; }), { step: 1, min: 2, max: 30 })),
      field('Dáng tán', selectInput(item.variant, treeVariantLabels, value => updateItem(target => { target.variant = value; }))),
      note('Kéo nút tròn để dời cây. Cây 3D tự dựng lại khi về cảnh 3D.'));
    actions.append(
      button('Nhân bản', 'i-copy', duplicateSelection),
      button('Xóa', 'i-trash', deleteSelection, 'danger'));
    return;
  }
  const hidden = treeHidden(selection.id);
  inspector.append(meta,
    field('Nguồn', text(treeSourceLabels[tree?.source] ?? 'Cây cảnh quan')),
    field('Cao (m)', text(tree ? String(round(tree.height)) : '—')),
    ...(hidden || !tree ? [] : [
      field('Đổi loại cây', selectInput($('#tree-variant').value || 'round', treeVariantLabels, value => replaceLandscapeTree(selection.id, value)))
    ]),
    note(hidden
      ? 'Cây này đã được nhổ. Trồng lại để trả về như cũ.'
      : 'Cây sinh sẵn từ dữ liệu bản đồ nên không dời hoặc đổi dáng trực tiếp. Dời/đổi sẽ nhổ cây gốc và trồng một cây editable cùng chỗ để kéo hoặc chọn dáng.'));
  actions.append(button(hidden ? 'Trồng lại' : 'Nhổ cây', hidden ? 'i-eye' : 'i-eye-off', () => toggleHidden(landscapeTreeHideId(selection.id))));
  if (!hidden && tree) {
    actions.append(button('Dời cây này', 'i-swap', () => {
      replaceLandscapeTree(selection.id, $('#tree-variant').value || 'round');
    }));
  }
}

function replaceLandscapeTree(sourceId, variant) {
  const tree = landscapeTree(sourceId);
  if (!tree || treeHidden(sourceId)) return false;
  const id = nextEditId(state.edits, 'tree');
  return commit(draft => {
    draft.hidden.push(landscapeTreeHideId(sourceId));
    draft.trees.push({
      id,
      position: [round(tree.position[0]), round(tree.position[1])],
      height: Math.min(30, Math.max(2, round(tree.height))),
      variant
    });
  }, { select: { type: 'tree', id } });
}

function renderLandscapeCount() {
  const target = $('#landscape-count');
  if (state.mode !== 'landscape') return;
  const trees = landscapeTrees();
  const shown = trees.filter(tree => !tree.hidden);
  const planted = trees.filter(tree => tree.source === 'edit').length, removed = trees.length - shown.length;
  target.textContent = `${shown.length} cây cảnh quan · ${planted} trồng thêm · ${removed} đã nhổ. `
    + (state.overlay ? 'Vòng đỏ nét đứt là cây đã nhổ, bấm để trồng lại.' : 'Đang xem OSM gốc: chỉ còn dữ liệu OpenStreetMap thô.');
}

// Danh sách mọi xe/người có tuyến — cột trái của chế độ Tuyến đường.
function renderRoutePanel() {
  const panel = $('#route-panel');
  panel.replaceChildren();
  if (state.mode !== 'route') return;
  const heading = document.createElement('p');
  heading.className = 'panel-note';
  heading.textContent = `${state.edits.movers.length} xe/người có tuyến`;
  panel.append(heading);
  if (!state.edits.movers.length) {
    panel.append(note('Chưa có xe hay người nào. Vào “Vật thể” (V), lấy một mẫu “có tuyến di chuyển” trong Catalog, tuyến sẽ được tạo kèm.'));
    return;
  }
  const list = document.createElement('ul');
  list.className = 'route-list';
  for (const mover of state.edits.movers) {
    const selection = { type: 'mover', id: mover.id };
    const active = state.selection?.id === mover.id;
    const track = routeTrack(mover.route, mover.loop);
    const item = document.createElement('li');
    item.classList.toggle('is-active', active);
    const pick = button(selectionLabel(selection), mover.kind === 'vehicle' ? 'i-route' : 'i-path', () => {
      select(selection);
      focusSelection(selection);
    }, 'ghost');
    pick.classList.add('route-pick');
    pick.setAttribute('aria-pressed', String(active));
    const detail = document.createElement('small');
    detail.textContent = `${mover.kind === 'vehicle' ? 'Xe' : 'Người'} · ${track.length.toFixed(0)} m · ${loopLabels[mover.loop]}`;
    pick.querySelector('span').append(document.createElement('br'), detail);
    item.append(pick);
    if (active) {
      const tools = document.createElement('div');
      tools.className = 'inspector-actions';
      tools.append(
        button('Vẽ lại', 'i-route', () => setTool('route', { redraw: true })),
        button('Đảo chiều', 'i-swap', () => updateItem(target => { target.route = target.route.toReversed(); })));
      item.append(tools);
    }
    list.append(item);
  }
  panel.append(list,
    note('Kéo nút tròn để sửa tuyến đang chọn · Shift+bấm để chèn điểm · chọn điểm rồi Delete để bỏ. Tốc độ, kiểu tuyến ở cột phải.'));
}

async function copyText(text, message) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(message);
  } catch {
    toast.error('Trình duyệt chưa cho chép vào clipboard. Bạn bôi đen rồi Ctrl + C giúp nhé.');
  }
}

function dropToGround() {
  const item = findEditItem(state.selection ?? {});
  if (item && catalogEntry(item.catalog)?.submerged) {
    updateItem(target => { target.elevation = 0; });
    return;
  }
  const root = layer?.objectRoot(state.selection?.id);
  const box = root && measureBottom(root);
  if (!box) return;
  const bottom = box.min.y;
  updateItem(target => { target.elevation = round(target.elevation - bottom); });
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

function issueTarget(error, map) {
  const target = {};
  if (Array.isArray(error?.point)) target.point = error.point;
  const id = error?.placeId ?? /\b(?:way|node|relation)\/\d+|\bmodel\/[\w/-]+/.exec(error?.message ?? '')?.[0];
  const feature = id && (map ?? state.baseMap).features.find(f => f.id === id);
  if (feature) target.selection = { type: feature.kind === 'road' ? 'road' : 'feature', id };
  return target.point || target.selection ? target : null;
}

// Quét mặt đáy mọi mô hình trong cảnh, gồm cả vật/mover thêm mà chưa lưu.
function checkGround(map, errors, warnings) {
  if (!layer) return;
  const buildings = new Set(map.features.filter(feature => feature.kind === 'building').map(feature => feature.id));
  const names = new Map(map.features.filter(feature => feature.name).map(feature => [feature.id, feature.name]));
  const skeleton = scene.getObjectByName('landscape-skeleton');
  const targets = [];
  for (const root of [...scene.children, ...(skeleton?.children ?? [])]) {
    if (!root.name?.includes('/') || root.userData.editId || !root.visible) continue;
    targets.push({ root, label: names.get(root.name) ?? root.name, group: sceneGroup(root.name, buildings.has(root.name)),
      selection: { type: 'feature', id: root.name } });
  }
  for (const [type, items] of [['object', state.edits.objects], ['mover', state.edits.movers]]) {
    for (const item of items) {
      const entry = catalogEntry(item.catalog);
      const root = layer.objectRoot(item.id);
      if (root) targets.push({ root, item, label: item.label || entry?.label || item.id, group: entry?.group, selection: { type, id: item.id } });
    }
  }
  for (const { root, item, label, group, selection } of targets) {
    const reading = groundReading(root, { map, item });
    // Dáng đi/xóc của mover nhấc chân hoặc bánh vài cm theo hoạt cảnh.
    const tolerance = selection.type === 'mover' ? .1 : undefined;
    const issue = reading && groundIssue(reading.bottom, { group, submerged: reading.submerged, tolerance });
    if (!issue) continue;
    const target = { selection, point: reading.point };
    if (issue.tone === 'sink') errors.push({ text: `${label} (${group ?? 'Khác'}): ${issue.text.toLowerCase()} dưới mặt đất.`, target });
    else warnings.push({ text: `${label} (${group}): ${issue.text.toLowerCase()}, chưa chạm đất.`, target });
  }
  checkInstancedTrees(map, errors, warnings);
}

// Cây OSM/tán suy luận là một InstancedMesh thân + một InstancedMesh tán. Chỉ đo đáy từng thân:
// tán cố ý nằm cao nên không tính là lơ lửng.
function checkInstancedTrees(map, errors, warnings) {
  const trunks = scene.getObjectByName('tree-trunks');
  if (!trunks?.isInstancedMesh || !trunks.visible) return;
  trunks.updateWorldMatrix(true, false);
  if (!trunks.geometry.boundingBox) trunks.geometry.computeBoundingBox();
  const found = { sink: [], float: [] };
  const ids = trunks.userData.treeIds ?? [];
  for (let i = 0; i < trunks.count; i++) {
    trunks.getMatrixAt(i, instanceMatrix);
    meshBox.copy(trunks.geometry.boundingBox).applyMatrix4(instanceMatrix.premultiply(trunks.matrixWorld));
    const center = meshBox.getCenter(vertex), point = [round(center.x), round(center.z)];
    const bottom = meshBox.min.y;
    const issue = groundIssue(bottom, { group: 'Cây cối', submerged: bottom < 0 && inWater(map, point) });
    if (issue) found[issue.tone].push({ index: i + 1, id: ids[i], point, text: issue.text.toLowerCase() });
  }
  const limit = 10;
  for (const [tone, list, suffix] of [['sink', errors, 'dưới mặt đất'], ['float', warnings, 'chưa chạm đất']]) {
    for (const tree of found[tone].slice(0, limit)) {
      list.push({ text: `Cây cảnh quan ${tree.id ?? `#${tree.index}`} (Cây cối): ${tree.text}, ${suffix}.`,
        target: { point: tree.point, ...(tree.id ? { selection: { type: 'tree', id: tree.id } } : {}) } });
    }
    const more = found[tone].length - limit;
    if (more > 0) list.push({ text: `Còn ${more} cây cảnh quan khác cũng ${tone === 'sink' ? 'bị lún' : 'lơ lửng'}.`, target: { point: found[tone][limit].point } });
  }
}

function runChecks() {
  const errors = [], warnings = [];
  let map;
  try {
    map = readMap(state.data, { edits: state.edits });
  } catch (error) {
    errors.push({ text: error.message, target: issueTarget(error) });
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
        errors.push({ text: `Hỏng ${label}: ${error.message}`, target: issueTarget(error, map) });
      }
    }
    let walkways = null;
    try {
      walkways = readWalkways(map);
    } catch (error) {
      errors.push({ text: `Hỏng lối đi bộ: ${error.message}`, target: issueTarget(error, map) });
    }
    for (const mover of state.edits.movers) {
      const track = routeTrack(mover.route, mover.loop);
      const name = mover.label || catalogEntry(mover.catalog)?.label || mover.id;
      const samples = Math.max(2, Math.ceil(track.length));
      let blocked = 0, first = null;
      for (let i = 0; i <= samples; i++) {
        const { x, z } = track.at(track.length * i / samples);
        const free = mover.kind === 'person'
          ? walkways?.contains(x, z) || map.canWalk(x, z)
          : map.canOccupy({ x, z, radius: Math.max(.3, Math.min(...mover.footprint) * mover.scale / 2 - .2), bottom: .2, top: mover.height * mover.scale });
        if (!free) {
          blocked++;
          first ??= [round(x), round(z)];
        }
      }
      if (blocked) warnings.push({
        text: `${name}: ${Math.round(blocked / (samples + 1) * 100)}% tuyến đi xuyên vật cản hoặc ra ngoài lối đi.`,
        target: { selection: { type: 'mover', id: mover.id }, point: first }
      });
    }
    for (const path of state.edits.paths) {
      const [x, z] = path.points[Math.floor(path.points.length / 2)];
      if (['footway', 'path', 'pedestrian'].includes(path.highway) && walkways && !walkways.contains(x, z)) {
        warnings.push({
          text: `${path.label || path.id}: đoạn giữa chưa đi bộ được (ngoài vùng đi bộ hoặc bị vật cản đè).`,
          target: { selection: { type: 'path', id: path.id }, point: [x, z] }
        });
      }
    }
    for (const object of state.edits.objects) {
      const [x, z] = object.position;
      if (x < map.left || x > map.right || z < map.top || z > map.bottom) {
        warnings.push({ text: `${object.label || object.id}: nằm ngoài khung bản đồ.`, target: { selection: { type: 'object', id: object.id } } });
      }
    }
    checkBaseLayer(map, errors, warnings);
    checkGround(map, errors, warnings);
  }
  issuesList.replaceChildren();
  const items = [
    ...errors.map(issue => ({ ...issue, tone: 'is-error', text: `Lỗi: ${issue.text}` })),
    ...warnings.map(issue => ({ ...issue, tone: 'is-warning' }))
  ];
  if (!items.length) items.push({ tone: 'is-ok', text: 'Mọi thứ ổn, sẵn sàng lưu.' });
  for (const issue of items) {
    const item = document.createElement('li');
    item.className = issue.tone;
    if (issue.target) {
      const link = button(issue.text, 'i-target', () => goToIssue(issue.target), 'ghost');
      link.classList.add('issue-link');
      link.title = 'Bay tới chỗ này';
      item.append(link);
    } else {
      item.textContent = issue.text;
    }
    issuesList.append(item);
  }
  return { errors, warnings };
}

// Lớp nền đã sửa: ranh giới tự cắt, ao đè nhà, lối mới cắt qua nước/nhà, đầu lối còn cụt.
function checkBaseLayer(map, errors, warnings) {
  const at = point => point.map(round);
  const nameOf = feature => feature.name || (feature.kind === 'road' ? 'Lối đi' : kindLabels[feature.kind] ?? feature.id);
  const rings = [
    ...state.edits.areas.map(area => ({ points: area.points, label: area.label || areaKindLabels[area.kind], selection: { type: 'area', id: area.id } })),
    ...Object.entries(state.edits.shapes).map(([id, shape]) => ({ points: shape.points, label: baseFeature(id)?.name || id, selection: { type: 'feature', id } }))
  ];
  for (const { points, label, selection } of rings) {
    const hit = ringSelfIntersection(points);
    if (hit) errors.push({ text: `${label}: ranh giới tự cắt nhau, kéo lại các góc cho gọn nhé.`, target: { selection, point: at(hit) } });
  }
  const edited = feature => feature.id.startsWith('edit/') || !!state.edits.shapes[feature.id] || !!state.edits.roads[feature.id];
  const water = map.features.filter(feature => feature.kind === 'water');
  const buildings = map.features.filter(feature => feature.kind === 'building');
  for (const building of buildings.filter(item => state.edits.shapes[item.id])) {
    const selection = { type: 'feature', id: building.id };
    const ring = building.points[0];
    const entrance = map.houseEntrances?.find(item => ownsId(building.id, item.id));
    if (entrance && !inside(entrance.center, ring)) {
      errors.push({ text: `${building.name || 'Nhà'}: footprint mới không còn ôm tâm nhà/lối vào trong nhà.`, target: { selection, point: at(entrance.center) } });
    }
    for (const obstacle of water) {
      const hit = polylineRingCrossing(ring, obstacle.points[0], inside);
      if (hit) {
        errors.push({ text: `${building.name || 'Nhà'} mới đè lên mặt nước “${obstacle.name || obstacle.id}”.`, target: { selection, point: at(hit) } });
        break;
      }
    }
    for (const road of map.features.filter(feature => feature.kind === 'road')) {
      const hit = polylineRingCrossing(road.points, ring, inside);
      if (!hit) continue;
      warnings.push({ text: `${building.name || 'Nhà'} mới mở rộng qua lối “${road.name || road.id}”.`, target: { selection, point: at(hit) } });
      break;
    }
    const overlap = buildings.find(other => other.id !== building.id
      && (other.points[0].some(point => inside(point, ring))
        || ring.some(point => inside(point, other.points[0]))
        || polylineRingCrossing(other.points[0], ring, inside)));
    if (overlap) {
      errors.push({ text: `${building.name || 'Nhà'} mới chồng lên ${overlap.name || 'một nhà khác'}.`, target: { selection, point: at(polylineRingCrossing(overlap.points[0], ring, inside) ?? overlap.points[0][0]) } });
    }
  }
  for (const pond of water.filter(edited)) {
    const building = buildings.find(item => polylineRingCrossing(item.points[0], pond.points[0], inside));
    if (!building) continue;
    errors.push({
      text: `${nameOf(pond)} đè lên ${building.name || 'một ngôi nhà'}: nhà không đứng giữa ao được.`,
      target: { selection: planSelection(pond.id, pond.kind), point: at(polylineRingCrossing(building.points[0], pond.points[0], inside)) }
    });
  }
  const roads = map.features.filter(feature => feature.kind === 'road');
  for (const road of roads.filter(edited)) {
    for (const block of [...water, ...buildings]) {
      const hit = polylineRingCrossing(road.points, block.points[0], inside);
      if (!hit) continue;
      warnings.push({
        text: `${nameOf(road)}: lối cắt qua ${block.kind === 'water' ? 'mặt nước' : 'nhà'}${block.name ? ` “${block.name}”` : ''}, khách sẽ không đi qua được đoạn này.`,
        target: { selection: planSelection(road.id, 'road'), point: at(hit) }
      });
      break;
    }
  }
  const surfaces = map.features.filter(feature => feature.kind === 'plaza' || feature.kind === 'parking');
  for (const path of state.edits.paths) {
    const others = roads.filter(road => road.id !== path.id);
    const reach = road => roadWidthOf(road) / 2 + path.width / 2 + .5;
    const touches = point => others.some(road => distanceToPolyline(point, road.points) <= reach(road))
      || surfaces.some(surface => inside(point, surface.points[0]));
    const label = path.label || highwayLabels[path.highway] || path.id;
    const selection = { type: 'path', id: path.id };
    if (samePoint(path.points[0], path.points.at(-1))) {
      const linked = others.some(road => road.points.some(point => distanceToPolyline(point, path.points) <= reach(road))
        || polylineRingCrossing(road.points, path.points.slice(0, -1), () => false));
      if (!linked) warnings.push({ text: `${label}: vòng lối đi chưa nối với lối nào khác.`, target: { selection, point: at(path.points[0]) } });
      continue;
    }
    for (const end of [path.points[0], path.points.at(-1)]) {
      if (!touches(end)) warnings.push({ text: `${label}: đầu lối còn cụt, chưa nối vào lối hay sân nào.`, target: { selection, point: at(end) } });
    }
  }
}

function goToIssue({ selection, point }) {
  const exists = selection && (isEditSelection(selection) ? findEditItem(selection) : true);
  if (exists) select(selection, { switchMode: true });
  state.pin = point ?? null;
  drawOverlay();
  if (point) flyTo(new T.Vector3(point[0], 0, point[1]), { distance: 35 });
  else if (exists) focusSelection();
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

async function resetEdits() {
  if (same(state.edits, state.saved.edits)) return;
  const summary = summarizeSceneEdits(state.edits);
  if (!await toast.confirm(`Bỏ toàn bộ thay đổi chưa lưu và quay về bản hiện trong src/scene-edits.js?\n\nHiện có: ${summary}. Lỡ tay vẫn bấm Hoàn tác được.`, {
    confirmLabel: 'Reset',
    tone: 'warning'
  })) return;
  const before = clone(state.edits);
  if (state.ghost) state.ghost.root.parent?.remove(state.ghost.root);
  state.undo.push(before);
  if (state.undo.length > 200) state.undo.shift();
  state.redo = [];
  state.edits = clone(state.saved.edits);
  state.selection = null;
  state.handle = -1;
  state.draft = null;
  state.ghost = null;
  state.live = null;
  state.pin = null;
  state.flat = null;
  setPlaying(false);
  apply();
  if (needsRebuild() || baseStale()) await buildScene();
  toast.info('Đã quay về bản trong src/scene-edits.js. Bấm Hoàn tác nếu muốn lấy lại toàn bộ thay đổi vừa reset.');
}

async function save() {
  if (same(state.edits, state.saved.edits)) return;
  const { errors, warnings } = runChecks();
  if (errors.length) {
    toast.error(`Chưa lưu được: ${errors[0].text}`);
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
  for (const element of document.querySelectorAll('[data-mode]')) {
    element.addEventListener('click', () => setMode(element.dataset.mode));
  }
  $('#undo').addEventListener('click', () => travel(state.undo, state.redo));
  $('#redo').addEventListener('click', () => travel(state.redo, state.undo));
  $('#reset-edits').addEventListener('click', resetEdits);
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
  $('#ground-snap').addEventListener('change', () => {
    if (state.ghost) state.ghost.root.position.y = $('#ground-snap').checked ? state.ghost.lift : 0;
  });
  $('#nav-scheme').addEventListener('change', event => applyNavScheme(event.target.value));
  $('#view-top').addEventListener('click', viewTop);
  $('#view-north').addEventListener('click', viewNorth);
  $('#view-all').addEventListener('click', viewAll);
  $('#view-focus').addEventListener('click', () => focusSelection());
  $('#route-view').addEventListener('click', () => setView(state.view === '2d' ? '3d' : '2d'));
  $('#map2d-overlay').addEventListener('click', () => {
    state.overlay = !state.overlay;
    if (!state.overlay && state.selection && !isOsmId(state.selection.id)) select(null);
    else apply({ repaint: false });
  });
  $('#map2d-satellite').addEventListener('change', refresh2d);
  $('#road-preset').addEventListener('change', refresh2d);
  $('#area-kind').addEventListener('change', refresh2d);
  $('#catalog-search').addEventListener('input', renderCatalog);
  bindSearch();
  let savedScheme = 'map';
  try {
    savedScheme = localStorage.getItem('vivu-editor-nav') ?? 'map';
  } catch {
    // Không đọc được lựa chọn cũ thì dùng kiểu bản đồ.
  }
  applyNavScheme(savedScheme);
  addEventListener('beforeunload', event => {
    if (!same(state.edits, state.saved.edits)) event.preventDefault();
  });
  addEventListener('keydown', event => {
    if (event.target.closest?.('input, select, textarea, dialog') || document.querySelector('.toast-confirm-overlay')) return;
    const key = event.key.toLowerCase(), mod = event.ctrlKey || event.metaKey;
    if (mod && key === 's') { event.preventDefault(); save(); return; }
    if (mod && key === 'k') { event.preventDefault(); searchInput.focus(); searchInput.select(); return; }
    if (mod && key === 'z' && !event.shiftKey) { event.preventDefault(); travel(state.undo, state.redo); return; }
    if (mod && (key === 'y' || key === 'z' && event.shiftKey)) { event.preventDefault(); travel(state.redo, state.undo); return; }
    if (mod && key === 'd') { event.preventDefault(); duplicateSelection(); return; }
    if (mod) return;
    if (key.startsWith('arrow')) { event.preventDefault(); nudgeCamera(key, event.shiftKey); return; }
    if (key === '+' || key === '=') { zoomCamera(.8); return; }
    if (key === '-' || key === '_') { zoomCamera(1.25); return; }
    if (key === 'home') { event.preventDefault(); viewAll(); return; }
    if (key === '/') { event.preventDefault(); searchInput.focus(); searchInput.select(); return; }
    if (state.draft) {
      if (key === 'enter') { event.preventDefault(); finishDraft(); }
      else if (key === 'backspace') {
        event.preventDefault();
        if (state.draft.center) state.draft.center = null;
        else state.draft.points.pop();
        drawOverlay();
      }
      else if (key === 'escape') setTool(state.draft.target.type === 'mover' ? 'route' : 'select');
      return;
    }
    if (key === 'escape') {
      if (!['select', 'route'].includes(state.tool)) setTool('select');
      else if (state.pin) { state.pin = null; drawOverlay(); }
      else select(null);
    } else if (key === 'delete' || key === 'backspace') {
      if (!removeHandle()) deleteSelection();
    } else if (key === 'v') setMode('object');
    else if (key === 'l') setMode('landscape');
    else if (key === 'm') setMode('route');
    else if (state.mode === 'landscape' && ['p', 'a', 'o', 'c'].includes(key)) setTool({ p: 'path', a: 'area', o: 'roundabout', c: 'tree' }[key]);
    else if (key === '2') state.mode === 'route' ? setView('2d') : setMode('landscape');
    else if (key === '3') state.mode === 'route' ? setView('3d') : setMode('object');
    else if (state.view === '2d' && ['w', 'e', 'r', 't', 'n'].includes(key)) return;
    else if (['w', 'e', 'r'].includes(key)) {
      transform.setMode({ w: 'translate', e: 'rotate', r: 'scale' }[key]);
      attachTransform();
    } else if (key === 'g') {
      $('#snap').checked = !$('#snap').checked;
      attachTransform();
    } else if (key === 'b') {
      $('#ground-snap').checked = !$('#ground-snap').checked;
      $('#ground-snap').dispatchEvent(new Event('change'));
      toast.info($('#ground-snap').checked ? 'Bật bám đất: đáy vật thể luôn chạm mặt đất.' : 'Tắt bám đất: nâng hạ tự do.');
    } else if (key === 't') viewTop();
    else if (key === 'n') viewNorth();
    else if (key === ' ') {
      event.preventDefault();
      setPlaying(!state.playing);
    } else if (key === 'f' && state.selection) focusSelection();
  });
}

// ---- Điều hướng camera ----

let navScheme = 'map', flight = null;

function applyNavScheme(scheme) {
  navScheme = scheme === 'orbit' ? 'orbit' : 'map';
  try {
    localStorage.setItem('vivu-editor-nav', navScheme);
  } catch {
    // Trình duyệt chặn lưu trữ thì chỉ nhớ trong phiên này.
  }
  $('#nav-scheme').value = navScheme;
  // Kiểu bản đồ: kéo trái dời như Google Maps, kéo phải (hoặc Shift/Ctrl+kéo trái) xoay góc nhìn.
  orbit.mouseButtons = navScheme === 'map'
    ? { LEFT: T.MOUSE.PAN, MIDDLE: T.MOUSE.DOLLY, RIGHT: T.MOUSE.ROTATE }
    : { LEFT: T.MOUSE.ROTATE, MIDDLE: T.MOUSE.DOLLY, RIGHT: T.MOUSE.PAN };
  orbit.touches = navScheme === 'map'
    ? { ONE: T.TOUCH.PAN, TWO: T.TOUCH.DOLLY_ROTATE }
    : { ONE: T.TOUCH.ROTATE, TWO: T.TOUCH.DOLLY_PAN };
  orbit.screenSpacePanning = navScheme === 'orbit';
  setToolHint();
}

function flyTo(target, { distance, offset } = {}) {
  if (state.view === '2d') {
    flight = null;
    orbit.target.set(target.x, 0, target.z);
    map2d.centerOn([target.x, target.z], distance ? map2dCanvas.clientHeight / (distance * 1.4) : map2d.view.scale);
    return;
  }
  const direction = (offset ?? camera.position.clone().sub(orbit.target)).clone();
  if (distance) direction.setLength(Math.min(orbit.maxDistance, Math.max(orbit.minDistance, distance)));
  const toPosition = target.clone().add(direction);
  if (reducedMotion.matches) {
    orbit.target.copy(target);
    camera.position.copy(toPosition);
    flight = null;
    return;
  }
  flight = {
    fromTarget: orbit.target.clone(), fromPosition: camera.position.clone(),
    toTarget: target.clone(), toPosition, start: performance.now(), duration: 600
  };
}

function stepFlight(now) {
  if (!flight) return;
  const t = Math.min(1, (now - flight.start) / flight.duration);
  const eased = t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
  orbit.target.lerpVectors(flight.fromTarget, flight.toTarget, eased);
  camera.position.lerpVectors(flight.fromPosition, flight.toPosition, eased);
  if (t === 1) flight = null;
}

function viewTop() {
  const distance = camera.position.distanceTo(orbit.target);
  flyTo(orbit.target.clone(), { offset: new T.Vector3(0, distance, distance * .002) });
}

function viewNorth() {
  const spherical = new T.Spherical().setFromVector3(camera.position.clone().sub(orbit.target));
  spherical.theta = 0;
  flyTo(orbit.target.clone(), { offset: new T.Vector3().setFromSpherical(spherical) });
}

function viewAll() {
  if (state.view === '2d') return map2d.fit(state.baseMap);
  const { left, right, top, bottom } = state.baseMap;
  const center = new T.Vector3((left + right) / 2, 0, (top + bottom) / 2);
  flyTo(center, { offset: new T.Vector3().setFromSpherical(new T.Spherical(Math.max(right - left, bottom - top) * .85, .75, 0)) });
}

function nudgeCamera(key, rotate) {
  flight = null;
  if (state.view === '2d') {
    const step = 120;
    map2d.panBy(...{ arrowup: [0, step], arrowdown: [0, -step], arrowleft: [step, 0], arrowright: [-step, 0] }[key]);
    return;
  }
  const offset = camera.position.clone().sub(orbit.target);
  if (rotate) {
    const spherical = new T.Spherical().setFromVector3(offset);
    if (key === 'arrowleft') spherical.theta -= 15 * degrees;
    if (key === 'arrowright') spherical.theta += 15 * degrees;
    if (key === 'arrowup') spherical.phi = Math.max(.02, spherical.phi - 8 * degrees);
    if (key === 'arrowdown') spherical.phi = Math.min(orbit.maxPolarAngle, spherical.phi + 8 * degrees);
    camera.position.copy(orbit.target).add(offset.setFromSpherical(spherical));
    return;
  }
  // Hướng "lên" của màn hình chiếu xuống mặt đất, để mũi tên lên luôn đi về phía trên màn hình.
  const forward = new T.Vector3(0, 1, 0).applyQuaternion(camera.quaternion).setY(0);
  if (forward.lengthSq() < 1e-6) camera.getWorldDirection(forward).setY(0);
  forward.normalize();
  const right = new T.Vector3(-forward.z, 0, forward.x);
  const step = Math.max(2, offset.length() * .12);
  const move = { arrowup: forward, arrowdown: forward.clone().negate(), arrowleft: right.clone().negate(), arrowright: right }[key];
  move.multiplyScalar(step);
  orbit.target.add(move);
  camera.position.add(move);
}

function zoomCamera(factor) {
  flight = null;
  if (state.view === '2d') {
    const rect = map2dCanvas.getBoundingClientRect();
    map2d.zoomAt(1 / factor, rect.left + rect.width / 2, rect.top + rect.height / 2);
    return;
  }
  const offset = camera.position.clone().sub(orbit.target);
  offset.setLength(Math.min(orbit.maxDistance, Math.max(orbit.minDistance, offset.length() * factor)));
  camera.position.copy(orbit.target).add(offset);
}

orbit.addEventListener('start', () => { flight = null; });

function selectionBounds(selection) {
  const box = new T.Box3();
  if (selection.type === 'tree') {
    const tree = landscapeTree(selection.id);
    if (!tree) return null;
    const [x, z] = tree.position, r = Math.max(1.5, tree.height * .34);
    return box.set(new T.Vector3(x - r, 0, z - r), new T.Vector3(x + r, tree.height, z + r));
  }
  const root = layer?.objectRoot(selection.id);
  const measured = root && measureBottom(root, false);
  if (measured) return box.copy(measured);
  const points = polylineOf(selection);
  if (points?.length) return box.setFromPoints(points.map(([x, z]) => new T.Vector3(x, 0, z)));
  if (selection.type !== 'feature') return null;
  const named = scene.getObjectByName(selection.id);
  const tree = named?.parent && (named.parent === scene || named.parent.name === 'landscape-skeleton') && measureBottom(named, false);
  if (tree) return box.copy(tree);
  const moved = state.edits.transforms[selection.id];
  const rings = state.baseMap.features.filter(feature => ownsId(selection.id, feature.id)).map(ringOf).filter(Boolean);
  if (!rings.length) return null;
  return box.setFromPoints(rings.flat().map(point => moved ? transformPoint(point, moved) : point).map(([x, z]) => new T.Vector3(x, 0, z)));
}

function focusSelection(selection = state.selection) {
  const box = selection && selectionBounds(selection);
  if (!box) return;
  const center = box.getCenter(new T.Vector3());
  flyTo(new T.Vector3(center.x, center.y * .4, center.z), { distance: Math.max(14, box.getSize(new T.Vector3()).length() * 1.6) });
}

// ---- Tìm kiếm tăng dần: vật thể, điểm đến, mô hình bố trí và tọa độ ----

let searchCache = null, searchResults = [], searchActive = -1;
const searchInput = $('#scene-search'), searchList = $('#scene-search-results');

function searchEntries() {
  if (searchCache) return searchCache;
  const entries = [], seen = new Set();
  const add = entry => {
    if (seen.has(entry.key)) return;
    seen.add(entry.key);
    entries.push(entry);
  };
  for (const item of state.edits.objects) add({ key: `object:${item.id}`, id: item.id,
    label: item.label || catalogEntry(item.catalog)?.label || item.id, detail: `Vật thể thêm · ${item.catalog}`, selection: { type: 'object', id: item.id } });
  for (const item of state.edits.movers) add({ key: `mover:${item.id}`, id: item.id,
    label: item.label || catalogEntry(item.catalog)?.label || item.id, detail: `${item.kind === 'vehicle' ? 'Xe' : 'Người'} có tuyến · ${item.catalog}`, selection: { type: 'mover', id: item.id } });
  for (const item of state.edits.paths) add({ key: `path:${item.id}`, id: item.id,
    label: item.label || 'Lối đi mới', detail: 'Lối đi vẽ thêm', selection: { type: 'path', id: item.id } });
  for (const item of state.edits.areas) add({ key: `area:${item.id}`, id: item.id,
    label: item.label || areaKindLabels[item.kind], detail: `Vùng cảnh quan vẽ thêm · ${areaKindLabels[item.kind]}`, selection: { type: 'area', id: item.id } });
  for (const item of state.edits.trees) add({ key: `tree:${item.id}`, id: item.id,
    label: `Cây trồng thêm · ${item.height} m`, detail: 'Cây cảnh quan', selection: { type: 'tree', id: item.id } });
  let places = [];
  for (const map of [state.map, state.baseMap]) {
    try {
      places = readPlaces(map);
      break;
    } catch {
      // Bản đồ đang sửa có thể làm hỏng điểm đến; thử lại với bản gốc.
    }
  }
  for (const place of places) {
    const feature = state.baseMap.features.find(item => item.id === place.id);
    add({ key: `place:${place.id}`, id: place.id, label: place.name, detail: 'Điểm đến tour', point: place.anchor,
      selection: feature ? { type: feature.kind === 'road' ? 'road' : 'feature', id: feature.id } : null });
  }
  for (const feature of state.baseMap.features) {
    if (/\/tree-trunk\//.test(feature.id) || seen.has(`place:${feature.id}`)) continue;
    const road = feature.kind === 'road';
    add({ key: `feature:${feature.id}`, id: feature.id,
      label: feature.name || (feature.landscapeShape && feature.kind === 'barrier' ? landscapeFeatureLabel(feature)
        : road ? highwayLabels[feature.highway] : kindLabels[feature.kind]) || feature.id,
      detail: road ? `Lối đi ${feature.highway ?? ''}`.trim()
        : feature.landscapeShape && feature.kind === 'barrier' ? 'Mô hình cảnh quan có footprint sửa được'
          : kindLabels[feature.kind] ?? feature.kind,
      selection: { type: road ? 'road' : 'feature', id: feature.id } });
  }
  const skeleton = scene.getObjectByName('landscape-skeleton');
  for (const root of [...scene.children, ...(skeleton?.children ?? [])]) {
    if (!root.name?.includes('/') || root.userData.editId || seen.has(`place:${root.name}`)) continue;
    add({ key: `feature:${root.name}`, id: root.name, label: root.name.split('/').slice(1).join(' / ') || root.name,
      detail: 'Mô hình bố trí sẵn', selection: { type: 'feature', id: root.name } });
  }
  return (searchCache = entries);
}

function renderSearch() {
  const query = searchInput.value;
  const coordinate = parseCoordinates(query);
  searchResults = [];
  if (coordinate) {
    const point = coordinate.kind === 'lonlat' ? project(coordinate.lonLat).map(round) : coordinate.point;
    searchResults.push({
      key: 'coordinate', id: `${point[0]}, ${point[1]}`, point,
      label: coordinate.kind === 'lonlat' ? `Tọa độ GPS → x ${point[0]}, z ${point[1]} m` : `Tọa độ x ${point[0]}, z ${point[1]} m`,
      detail: 'Bay tới và cắm ghim'
    });
  }
  if (state.baseMap) searchResults.push(...rankSearch(searchEntries(), query, coordinate ? 8 : 14));
  searchActive = searchResults.length ? 0 : -1;
  drawSearchList();
}

function drawSearchList() {
  const open = !!searchInput.value.trim() && document.activeElement === searchInput;
  searchList.hidden = !open;
  searchInput.setAttribute('aria-expanded', String(open));
  if (!open) return;
  searchList.replaceChildren(...searchResults.map((entry, index) => {
    const item = document.createElement('li');
    item.id = `search-option-${index}`;
    item.setAttribute('role', 'option');
    const title = document.createElement('span');
    title.textContent = entry.label;
    const detail = document.createElement('small');
    detail.textContent = entry.key === 'coordinate' ? entry.detail : `${entry.detail} · ${entry.id}`;
    item.append(title, detail);
    item.addEventListener('pointerdown', event => event.preventDefault());
    item.addEventListener('click', () => chooseSearch(entry));
    item.addEventListener('pointerenter', () => { searchActive = index; markSearch(); });
    return item;
  }));
  if (!searchResults.length) {
    const empty = document.createElement('li');
    empty.className = 'is-empty';
    empty.textContent = 'Chưa thấy gì. Thử tên khác, id như “model/…” hoặc tọa độ “x, z”.';
    searchList.append(empty);
  }
  markSearch();
}

function markSearch(scroll = false) {
  [...searchList.querySelectorAll('[role="option"]')].forEach((item, index) => item.setAttribute('aria-selected', String(index === searchActive)));
  if (searchActive >= 0) searchInput.setAttribute('aria-activedescendant', `search-option-${searchActive}`);
  else searchInput.removeAttribute('aria-activedescendant');
  if (scroll) searchList.children[searchActive]?.scrollIntoView({ block: 'nearest' });
}

function selectable(selection) {
  return !!selection && (!isEditSelection(selection) || !!findEditItem(selection));
}

// Lướt bằng ↑/↓: camera bay tới kết quả nhưng chưa đổi vật đang chọn.
function previewSearch(entry) {
  const box = selectable(entry.selection) ? selectionBounds(entry.selection) : null;
  const point = box ? box.getCenter(new T.Vector3()).setY(0) : entry.point && new T.Vector3(entry.point[0], 0, entry.point[1]);
  if (point) flyTo(point);
}

function chooseSearch(entry) {
  searchInput.blur();
  if (selectable(entry.selection)) {
    select(entry.selection, { switchMode: true });
    focusSelection();
  } else if (entry.point) {
    state.pin = entry.point;
    drawOverlay();
    flyTo(new T.Vector3(entry.point[0], 0, entry.point[1]), { distance: 45 });
  }
}

function bindSearch() {
  searchInput.addEventListener('input', renderSearch);
  searchInput.addEventListener('focus', () => { searchCache = null; renderSearch(); });
  searchInput.addEventListener('blur', drawSearchList);
  searchInput.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!searchResults.length) return;
      searchActive = (searchActive + (event.key === 'ArrowDown' ? 1 : -1) + searchResults.length) % searchResults.length;
      markSearch(true);
      previewSearch(searchResults[searchActive]);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const entry = searchResults[Math.max(0, searchActive)];
      if (entry) chooseSearch(entry);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      if (searchInput.value) {
        searchInput.value = '';
        renderSearch();
      } else {
        searchInput.blur();
      }
    }
  });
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
  document.body.dataset.mode = state.mode;
  let last = performance.now();
  renderer.setAnimationLoop(time => {
    const dt = Math.min(.1, (time - last) / 1000);
    last = time;
    if (state.playing) layer?.update(dt);
    if (state.view === '2d') {
      map2d.frame();
      return;
    }
    resize();
    stepFlight(time);
    orbit.update();
    if (state.selection && time - groundCheckedAt > (state.playing ? 150 : 600)) updateGround();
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
