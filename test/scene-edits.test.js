import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { readMap } from '../src/map.js';
import { readWalkways } from '../src/walkways.js';
import { readPlaces } from '../src/places.js';
import { readArrival } from '../src/arrival.js';
import {
  applySceneEditsToFeatures, emptySceneEdits, inverseTransformPoint, landscapeTreeHideId, moverPose, nextEditId, normalizeSceneEdits,
  parseSceneEditsSource, readRingCircle, readRingRectangle, retransformPose, routeTrack, serializeSceneEdits, transformPoint
} from '../src/scene-edits-domain.js';
import { readLandscapeTrees } from '../src/landscape-trees.js';
import * as T from 'three';
import { createSceneEditsLayer } from '../src/scene-edits-runtime.js';
import { editHouseEntrances, houseEntrances, housePoint } from '../src/house-access.js';
import {
  convexHull, foldText, groundContact, groundIssue, parseCoordinates, polylineRingCrossing, rankSearch, ringSelfIntersection,
  resizeRectangleCorner, resizeRingEdge, roundaboutShapes, rotateScaleRing, sceneGroup, segmentIntersection, shapePrimitive
} from '../src/editor/editor-helpers.js';
import { sceneEdits } from '../src/scene-edits.js';
import { handleSceneEditsRequest, sourceHash } from '../scripts/vite-scene-editor.mjs';

const data = JSON.parse(readFileSync(new URL('../lang-sen.geo.json', import.meta.url)));
const sample = () => ({
  ...emptySceneEdits(),
  hidden: ['way/241936043'],
  paths: [{ id: 'edit/path/1', highway: 'footway', surface: 'paving_stones', width: 2.5, points: [[-20, 60], [-20, 80]] }],
  objects: [{
    id: 'edit/object/1', catalog: 'decor/bench', position: [10, 20], elevation: 0, rotation: [0, 90, 0],
    scale: [1, 1, 1], footprint: [2, 1], height: 1, collision: true
  }],
  movers: [{
    id: 'edit/mover/1', catalog: 'person/classic', kind: 'person', route: [[0, 0], [10, 0]],
    speed: 2, loop: 'pingpong', pause: 1, offset: 0, scale: 1, footprint: [.6, .4], height: 1.7
  }]
});

test('bản scene-edits.js đi kèm mã nguồn luôn hợp lệ', () => {
  assert.deepEqual(normalizeSceneEdits(sceneEdits), normalizeSceneEdits(sceneEdits));
  const source = readFileSync(new URL('../src/scene-edits.js', import.meta.url), 'utf8');
  assert.deepEqual(parseSceneEditsSource(source), normalizeSceneEdits(sceneEdits));
});

test('normalizeSceneEdits báo lỗi tiếng Việt và chặn id sai tiền tố', () => {
  assert.throws(() => normalizeSceneEdits({ version: 2 }), /version/);
  const bad = sample();
  bad.objects[0].id = 'way/1';
  assert.throws(() => normalizeSceneEdits(bad), /edit\/object\//);
  const duplicate = sample();
  duplicate.paths[0].points = [[0, 0], [0, 0]];
  assert.throws(() => normalizeSceneEdits(duplicate), /trùng điểm/);
  assert.throws(() => normalizeSceneEdits({ ...emptySceneEdits(), hidden: ['edit/object/1'] }), /đối tượng gốc/);
});

test('serialize rồi parse giữ nguyên dữ liệu và làm tròn 3 chữ số', () => {
  const edits = sample();
  edits.objects[0].position = [10.123456, 20.98765];
  const source = serializeSceneEdits(edits);
  assert.match(source, /^\/\/ Tệp do Live Editor/);
  assert.match(source, /"position": \[10\.123, 20\.988\]/);
  assert.deepEqual(parseSceneEditsSource(source), normalizeSceneEdits(edits));
  assert.throws(() => parseSceneEditsSource('export const sceneEdits = {version: 1};\nexport default sceneEdits;'), /JSON/);
});

test('nextEditId tăng theo số lớn nhất của từng loại', () => {
  const edits = normalizeSceneEdits(sample());
  assert.equal(nextEditId(edits, 'object'), 'edit/object/2');
  assert.equal(nextEditId(emptySceneEdits(), 'path'), 'edit/path/1');
});

test('cây cảnh quan: trồng thêm thành vật cản, nhổ cây gốc bằng id ẩn', () => {
  assert.throws(() => normalizeSceneEdits({ ...emptySceneEdits(), trees: [{ id: 'edit/tree/1', position: [0, 0], height: 99 }] }), /trees\[0\]\.height/);
  const edits = normalizeSceneEdits({ ...emptySceneEdits(), trees: [{ id: 'edit/tree/2', position: [5, 5], height: 12, variant: 'broad' }] });
  assert.equal(edits.trees[0].variant, 'broad');
  assert.equal(normalizeSceneEdits({ ...emptySceneEdits(), trees: [{ id: 'edit/tree/3', position: [0, 0], height: 8 }] }).trees[0].variant, 'round');
  assert.throws(() => normalizeSceneEdits({ ...emptySceneEdits(), trees: [{ id: 'edit/tree/4', position: [0, 0], height: 8, variant: 'palm' }] }), /variant/);
  assert.equal(nextEditId(edits, 'tree'), 'edit/tree/3');
  const barrier = applySceneEditsToFeatures([], edits).find(feature => feature.id === 'edit/tree/2');
  assert.equal(barrier.kind, 'barrier');
  assert.ok(barrier.tree);

  const crowns = JSON.parse(readFileSync(new URL('../assets/canopy.json', import.meta.url))).crowns;
  const all = readLandscapeTrees(readMap(data), crowns, { includeHidden: true });
  const osm = all.find(tree => tree.source === 'osm');
  assert.ok(osm && all.some(tree => tree.source === 'canopy'));
  const hiddenMap = readMap(data, { edits: { ...emptySceneEdits(), hidden: [landscapeTreeHideId(osm.id)], trees: edits.trees } });
  const visible = readLandscapeTrees(hiddenMap, crowns);
  assert.ok(!visible.some(tree => tree.id === osm.id));
  assert.ok(visible.some(tree => tree.id === 'edit/tree/2' && tree.source === 'edit'));
  assert.ok(readLandscapeTrees(hiddenMap, crowns, { includeHidden: true }).find(tree => tree.id === osm.id).hidden);
});

test('applySceneEditsToFeatures ẩn, dời, vẽ lại đường và thêm vật cản', () => {
  const features = [
    { id: 'way/1', kind: 'building', points: [[[0, 0], [2, 0], [2, 2], [0, 2], [0, 0]]] },
    { id: 'model/a', kind: 'barrier', points: [[[5, 5], [6, 5], [6, 6], [5, 5]]] },
    { id: 'model/a/part', kind: 'barrier', points: [[[7, 7], [8, 7], [8, 8], [7, 7]]] },
    { id: 'way/2', kind: 'road', highway: 'footway', points: [[0, 0], [10, 0]] }
  ];
  const edits = normalizeSceneEdits({
    ...sample(),
    hidden: ['model/a'],
    transforms: { 'way/1': { pivot: [1, 1], offset: [10, 0], yaw: 90, scale: 1 } },
    roads: { 'way/2': { points: [[0, 0], [5, 5], [10, 0]], width: 3 } }
  });
  const result = applySceneEditsToFeatures(features, edits);
  assert.equal(result.some(feature => feature.id.startsWith('model/a')), false);
  assert.deepEqual(result.find(f => f.id === 'way/1').points[0][0].map(Math.round), [10, 2]);
  assert.equal(features[0].points[0][0][0], 0, 'không sửa mảng gốc');
  assert.deepEqual(result.find(f => f.id === 'way/2'), { id: 'way/2', kind: 'road', highway: 'footway', width: 3, points: [[0, 0], [5, 5], [10, 0]] });
  assert.equal(result.find(f => f.id === 'edit/path/1').kind, 'road');
  const barrier = result.find(f => f.id === 'edit/object/1');
  assert.equal(barrier.kind, 'barrier');
  assert.equal(barrier.collisionHeight, 1);
  const xs = barrier.points[0].map(p => p[0]);
  assert.ok(Math.max(...xs) - Math.min(...xs) < 1.01, 'ghế xoay 90° nên bề ngang theo X còn 1 m');
});

test('vùng cảnh quan và ranh giới vẽ lại: chuẩn hóa vòng rồi áp vào bản đồ', () => {
  const square = [[0, 0], [10, 0], [10, 10], [0, 10]];
  const edits = normalizeSceneEdits({
    ...emptySceneEdits(),
    areas: [{ id: 'edit/area/1', kind: 'water', label: 'Ao cá', points: [...square, [0, 0]] }],
    shapes: {
      'way/9': { points: [[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]] },
      'way/10': { points: [[10, 10], [16, 10], [16, 16], [10, 16]] }
    }
  });
  assert.deepEqual(edits.areas[0].points, square, 'bỏ điểm khép vòng trùng điểm đầu');
  assert.deepEqual(edits.shapes['way/9'].points, [[0, 0], [4, 0], [4, 4], [0, 4]]);
  assert.equal(nextEditId(edits, 'area'), 'edit/area/2');
  const area = points => ({ ...emptySceneEdits(), areas: [{ id: 'edit/area/1', kind: 'garden', points }] });
  assert.throws(() => normalizeSceneEdits(area([[0, 0], [.5, 0], [.5, .5]])), /quá nhỏ/);
  assert.throws(() => normalizeSceneEdits({ ...area(square), areas: [{ id: 'edit/area/1', kind: 'lava', points: square }] }));
  assert.throws(() => normalizeSceneEdits({ ...emptySceneEdits(), shapes: { 'edit/area/1': { points: square } } }));
  const result = applySceneEditsToFeatures([
    { id: 'way/9', kind: 'garden', points: [[[0, 0], [2, 0], [2, 2], [0, 0]], [[.5, .5], [1, .5], [1, 1], [.5, .5]]] },
    { id: 'way/10', kind: 'building', points: [[[10, 10], [14, 10], [14, 14], [10, 10]]] }
  ], edits);
  const garden = result.find(feature => feature.id === 'way/9');
  assert.deepEqual(garden.points[0], [[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]], 'ranh giới mới khép vòng');
  assert.equal(garden.points.length, 2, 'giữ các lỗ bên trong');
  assert.deepEqual(result.find(feature => feature.id === 'edit/area/1'),
    { id: 'edit/area/1', kind: 'water', name: 'Ao cá', editor: true, points: [[...square, [0, 0]]] });
  assert.deepEqual(result.find(feature => feature.id === 'way/10').points[0],
    [[10, 10], [16, 10], [16, 16], [10, 16], [10, 10]], 'nhà OSM cũng sửa footprint qua shapes');
});

test('hình học của bản đồ 2D: giao cắt, tự cắt, bùng binh và bao lồi', () => {
  const contains = (point, ring) => point[0] > Math.min(...ring.map(p => p[0])) && point[0] < Math.max(...ring.map(p => p[0]))
    && point[1] > Math.min(...ring.map(p => p[1])) && point[1] < Math.max(...ring.map(p => p[1]));
  assert.deepEqual(segmentIntersection([0, 0], [10, 10], [0, 10], [10, 0]), [5, 5]);
  assert.equal(segmentIntersection([0, 0], [1, 0], [0, 1], [1, 1]), null);
  assert.ok(ringSelfIntersection([[0, 0], [10, 10], [10, 0], [0, 10]]), 'hình nơ tự cắt');
  assert.equal(ringSelfIntersection([[0, 0], [10, 0], [10, 10], [0, 10]]), null);
  const box = [[0, 0], [10, 0], [10, 10], [0, 10]];
  const crossing = polylineRingCrossing([[-5, 5], [15, 5]], box, contains);
  assert.ok(crossing && [0, 10].includes(crossing[0]) && crossing[1] === 5);
  assert.equal(polylineRingCrossing([[-5, -5], [-5, 15]], box, contains), null);
  const { road, island } = roundaboutShapes([0, 0], 8, 4);
  assert.deepEqual(road[0], road.at(-1), 'lối bùng binh khép vòng');
  assert.ok(Math.abs(Math.hypot(...island[0]) - 5.7) < 1e-6, 'đảo cách mép trong của lối .3 m');
  assert.equal(roundaboutShapes([0, 0], 3, 4).island, null);
  const hull = convexHull([[0, 0], [4, 0], [2, 1], [4, 4], [0, 4], [2, 2]]);
  assert.equal(hull.length, 4);
  assert.deepEqual([...hull].sort(), [[0, 0], [0, 4], [4, 0], [4, 4]]);
});

test('nhận hình và kéo cạnh/đỉnh giữ footprint hộp hoặc tròn có thể đoán được', () => {
  const rectangle = [[0, 0], [10, 0], [10, 5], [0, 5]];
  assert.equal(shapePrimitive(rectangle).type, 'rectangle');
  assert.deepEqual(resizeRingEdge(rectangle, 0, [5, -2]), [[0, -2], [10, -2], [10, 5], [0, 5]]);
  assert.deepEqual(resizeRingEdge(rectangle, 0, [5, -2], { symmetric: true }), [[0, -2], [10, -2], [10, 7], [0, 7]]);
  assert.deepEqual(resizeRectangleCorner(rectangle, 2, [15, 7.5], { keepAspect: true }), [[0, 0], [15, 0], [15, 7.5], [0, 7.5]]);
  const circle = Array.from({ length: 24 }, (_, i) => {
    const angle = i / 24 * Math.PI * 2;
    return [5 + Math.cos(angle) * 4, 3 + Math.sin(angle) * 4];
  });
  assert.equal(shapePrimitive(circle).type, 'circle');
  const scaled = rotateScaleRing(circle, [5, 3], Math.PI / 2, 1.5);
  assert.ok(Math.abs(scaled[0][0] - 5) < 1e-6);
  assert.ok(Math.abs(scaled[0][1] - 9) < 1e-6);
});

test('readMap đánh dấu đúng các layout root editable trong Cảnh quan', () => {
  const map = readMap(data);
  const expected = [
    ['model/lotus-lawn/0', 'lawn', 'rect'],
    ['model/west-parking/coach-29-a', 'barrier', 'rect'],
    ['model/sac-garden/fence/front-west', 'barrier', 'rect'],
    ['model/cay-da', 'barrier', 'circle'],
    ['model/san-van-dong', 'plaza', 'rect']
  ];
  for (const [id, kind, shape] of expected) {
    const feature = map.features.find(item => item.id === id);
    assert.ok(feature, `thiếu layout feature ${id}`);
    assert.equal(feature.kind, kind);
    assert.equal(feature.landscapeShape, shape);
  }
  assert.equal(readRingRectangle(map.features.find(feature => feature.id === 'model/san-van-dong').points[0]).width, 56);
  assert.ok(Math.abs(readRingCircle(map.features.find(feature => feature.id === 'model/cay-da').points[0]).radius - 5.4) < 1e-6);
});

test('shapes sửa footprint layout root trước khi dựng lại mô hình', () => {
  const lawnId = 'model/lotus-lawn/0', vehicleId = 'model/west-parking/coach-29-a';
  const lawn = readMap(data).features.find(feature => feature.id === lawnId);
  const original = structuredClone(lawn.points);
  const newLawn = [[-190, -80], [-170, -80], [-170, -40], [-190, -40]];
  const edits = { ...emptySceneEdits(), shapes: {
    [lawnId]: { points: newLawn },
    [vehicleId]: { points: [[0, 0], [4, 0], [4, 10], [0, 10]] }
  } };
  const edited = readMap(data, { edits });
  assert.deepEqual(edited.features.find(feature => feature.id === lawnId).points[0].slice(0, -1), newLawn);
  assert.deepEqual(readRingRectangle(edited.features.find(feature => feature.id === vehicleId).points[0]), {
    center: [2, 5], width: 4, depth: 10, yaw: 0
  });
  assert.deepEqual(lawn.points, original, 'bản đồ gốc không bị biến đổi');
});

test('transformPoint xoay cùng chiều rotation.y của Three.js', () => {
  assert.deepEqual(transformPoint([1, 0], { pivot: [0, 0], offset: [0, 0], yaw: 90, scale: 1 }).map(v => Math.round(v)), [0, -1]);
});

test('retransformPose đưa root đã dựng theo transform cũ sang transform mới', () => {
  const baked = { pivot: [3, 4], offset: [5, -2], yaw: 30, scale: 1.5 };
  const current = { pivot: [3, 4], offset: [-1, 7], yaw: -45, scale: .8 };
  const close = (a, b) => a.every((value, i) => Math.abs(value - b[i]) < 1e-9);
  assert.ok(close(inverseTransformPoint(transformPoint([10, -6], baked), baked), [10, -6]));
  const built = transformPoint([10, -6], baked);
  const pose = retransformPose({ position: built, yaw: .2, scale: 2 }, baked, current);
  assert.ok(close(pose.position, transformPoint([10, -6], current)));
  assert.ok(Math.abs(pose.yaw - (.2 - 75 * Math.PI / 180)) < 1e-9);
  assert.ok(Math.abs(pose.scale - 2 * .8 / 1.5) < 1e-9);
  assert.deepEqual(retransformPose({ position: built, yaw: .2, scale: 2 }, baked, baked).position.map(v => Math.round(v * 1e6) / 1e6),
    built.map(v => Math.round(v * 1e6) / 1e6), 'transform không đổi thì giữ nguyên');
});

test('Live Editor xem trước ngay khi dời nhà đã được readMap dời sẵn', () => {
  const scene = new T.Scene();
  const baked = { pivot: [0, 0], offset: [10, 0], yaw: 0, scale: 1 };
  const house = new T.Group();
  house.name = 'way/1';
  house.position.set(12, 0, 0);
  const tree = new T.Group();
  tree.name = 'tree/1';
  tree.position.set(5, 0, 5);
  scene.add(house, tree);
  const edits = { ...emptySceneEdits(), transforms: { 'way/1': baked } };
  const layer = createSceneEditsLayer(scene, { assets: {}, edits, featureDriven: name => name === 'way/1' });
  assert.deepEqual(house.position.toArray(), [12, 0, 0], 'bản dựng sẵn không bị dời hai lần');
  layer.sync({ ...edits, transforms: { 'way/1': { ...baked, offset: [10, 4], yaw: 90 }, 'tree/1': { pivot: [5, 5], offset: [1, 0], yaw: 0, scale: 2 } } });
  assert.deepEqual(house.position.toArray().map(Math.round), [10, 0, 2]);
  assert.ok(Math.abs(house.rotation.y - Math.PI / 2) < 1e-9);
  assert.deepEqual([tree.position.x, tree.scale.x], [6, 2]);
  layer.sync(emptySceneEdits());
  assert.deepEqual(house.position.toArray().map(Math.round), [2, 0, 0], 'bỏ dời thì về vị trí gốc trên bản đồ');
  assert.deepEqual(tree.position.toArray(), [5, 0, 5]);
});

test('lối vào nhà cửa mở đi theo nhà khi dời hoặc ẩn', () => {
  const [house] = houseEntrances;
  const transform = { pivot: house.center, offset: [3, -2], yaw: 90, scale: 1 };
  const moved = readMap(data, { edits: { ...emptySceneEdits(), transforms: { [house.id]: transform } } });
  const entrance = moved.houseEntrances.find(item => item.id === house.id);
  assert.deepEqual(entrance.center.map(v => Math.round(v * 1000)), transformPoint(house.center, transform).map(v => Math.round(v * 1000)));
  assert.ok(Math.abs(entrance.yaw - house.yaw - Math.PI / 2) < 1e-9);
  const door = housePoint(entrance, 0, entrance.facade - .35);
  assert.equal(moved.heightAt(...door), house.floor);
  assert.equal(readMap(data).heightAt(...door) === house.floor, false, 'sàn cũ không còn ở chỗ mới');
  assert.equal(readWalkways(moved).contains(...door), true, 'lối dẫn vào nhà đi theo cửa mới');
  const hidden = readMap(data, { edits: { ...emptySceneEdits(), hidden: [house.id] } });
  assert.equal(hidden.houseEntrances.some(item => item.id === house.id), false);
  assert.deepEqual(editHouseEntrances(houseEntrances, null), houseEntrances);
});

test('lỗi điểm đứng của điểm đến kèm tọa độ để Live Editor bay tới', () => {
  const base = readMap(data);
  const error = (() => {
    try {
      readPlaces({ ...base, canWalk: () => false });
    } catch (caught) {
      return caught;
    }
  })();
  assert.match(error.message, /không nằm trên đất trống/);
  assert.equal(error.point.length, 2);
  assert.ok(error.placeId);
});

test('tìm kiếm Live Editor bỏ dấu, ưu tiên id và đọc tọa độ', () => {
  const entries = [
    { id: 'model/nha-thay-vuong-thuc-quy', label: 'Nhà thầy Vương Thúc Quý', detail: 'Nhà' },
    { id: 'way/1', label: 'Nhà trưng bày số 1', detail: 'Nhà' },
    { id: 'model/dinh', label: 'Đình Kim Liên', detail: 'Nhà' }
  ];
  assert.equal(rankSearch(entries, 'model/nha-thay')[0].id, 'model/nha-thay-vuong-thuc-quy');
  assert.equal(rankSearch(entries, 'vuong quy')[0].id, 'model/nha-thay-vuong-thuc-quy');
  assert.deepEqual(rankSearch(entries, 'dinh').map(entry => entry.id), ['model/dinh']);
  assert.deepEqual(rankSearch(entries, '  '), []);
  assert.equal(foldText('Đình Kim Liên'), 'dinh kim lien');
  assert.deepEqual(parseCoordinates('12.5, -40'), { kind: 'metres', point: [12.5, -40] });
  assert.deepEqual(parseCoordinates('18.6731 105.5553'), { kind: 'lonlat', lonLat: [105.5553, 18.6731] });
  assert.deepEqual(parseCoordinates('105.5553; 18.6731'), { kind: 'lonlat', lonLat: [105.5553, 18.6731] });
  assert.equal(parseCoordinates('nhà 1'), null);
});

test('groundContact phân biệt chạm đất, lơ lửng và lún', () => {
  assert.equal(groundContact(.02).tone, 'ok');
  assert.deepEqual(groundContact(.5), { tone: 'float', text: 'Lơ lửng 0.50 m' });
  assert.equal(groundContact(-.2).tone, 'sink');
  assert.equal(groundContact(Number.NaN), null);
});

test('groundIssue báo lún mọi nhóm trừ vật chìm nước, lơ lửng chỉ với nhà/cây/xe/người', () => {
  assert.equal(groundIssue(-.3, { group: 'Trang trí' }).tone, 'sink');
  assert.equal(groundIssue(-3.8, { group: 'Trang trí', submerged: true }), null);
  assert.equal(groundIssue(1, { group: 'Trang trí' }), null);
  assert.equal(groundIssue(1, { group: 'Cây cối' }).tone, 'float');
  assert.equal(groundIssue(.05, { group: 'Con người', tolerance: .1 }), null);
  assert.equal(sceneGroup('way/428165582', true), 'Nhà cửa');
  assert.equal(sceneGroup('model/nha-cu-sac'), 'Nhà cửa');
  assert.equal(sceneGroup('model/lotus-tree/10'), 'Cây cối');
  assert.equal(sceneGroup('model/west-parking/coach-29-a'), 'Xe cộ');
  assert.equal(sceneGroup('model/court-prop/2'), 'Trang trí');
});

test('moverPose chạy pingpong, loop và once theo thời gian', () => {
  const mover = normalizeSceneEdits(sample()).movers[0];
  assert.deepEqual([moverPose(mover, 0).x, moverPose(mover, 0).moving], [0, true]);
  assert.equal(moverPose(mover, 2.5).x, 5);
  assert.deepEqual([moverPose(mover, 5.5).x, moverPose(mover, 5.5).moving], [10, false]);
  const back = moverPose(mover, 8.5);
  assert.equal(back.x, 5);
  assert.ok(Math.abs(Math.abs(back.yaw - moverPose(mover, 1).yaw) - Math.PI) < 1e-9, 'quay đầu khi về');
  assert.equal(moverPose({ ...mover, loop: 'once' }, 100).moving, false);
  assert.equal(moverPose({ ...mover, loop: 'once' }, 100).x, 10);
  const square = { ...mover, loop: 'loop', pause: 0, route: [[0, 0], [10, 0], [10, 10]] };
  const track = routeTrack(square.route, 'loop');
  assert.ok(Math.abs(track.length - (20 + Math.hypot(10, 10))) < 1e-9);
  const half = moverPose(square, 7.5);
  assert.deepEqual([half.x, half.z], [10, 5]);
  assert.ok(moverPose(square, (track.length - 1) / 2).z < 10, 'đoạn cuối quay về điểm đầu');
});

test('readMap áp dụng lối đi mới, vật cản và vẫn giữ các tuyến bắt buộc', () => {
  const base = readMap(data);
  const walkways = readWalkways(base);
  let free = null;
  for (let x = -100; x <= 100 && !free; x += 2) for (let z = -100; z <= 100 && !free; z += 2) {
    if (base.canWalk(x, z) && !walkways.contains(x, z) && base.canWalk(x + 6, z) && !walkways.contains(x + 6, z)) free = [x, z];
  }
  assert.ok(free, 'cần một khoảng đất trống để thử');
  const edits = {
    ...emptySceneEdits(),
    paths: [{ id: 'edit/path/1', highway: 'footway', surface: 'concrete', width: 2, points: [free, [free[0] + 6, free[1]]] }],
    objects: [{
      id: 'edit/object/1', catalog: 'decor/bench', position: [free[0] + 3, free[1]], elevation: 0, rotation: [0, 0, 0],
      scale: [1, 1, 1], footprint: [1, 1], height: 1, collision: true
    }]
  };
  const edited = readMap(data, { edits });
  const editedWalkways = readWalkways(edited);
  assert.equal(editedWalkways.contains(free[0] + 1, free[1]), true);
  assert.equal(editedWalkways.contains(free[0] + 3, free[1]), false, 'vật cản cắt lối đi');
  assert.equal(edited.canWalk(free[0] + 3, free[1]), false);
  assert.ok(readPlaces(edited).length);
  assert.ok(readArrival(edited));
  const hidden = readMap(data, { edits: { ...emptySceneEdits(), hidden: ['way/241936043'] } });
  assert.equal(hidden.features.some(feature => feature.id === 'way/241936043'), false);
});

function request(method, body, headers = {}, remoteAddress = '127.0.0.1') {
  const req = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]);
  Object.assign(req, { method, headers, socket: { remoteAddress } });
  return req;
}

function response() {
  return {
    headers: {}, statusCode: 200, body: '',
    setHeader(key, value) { this.headers[key] = value; },
    end(text) { this.body = text; },
    get json() { return JSON.parse(this.body); }
  };
}

test('API Live Editor chỉ nhận loopback, kiểm tra hash và ghi đúng scene-edits.js', async () => {
  const root = await mkdtemp(join(tmpdir(), 'vivu-editor-'));
  try {
    await mkdir(join(root, 'src'));
    const file = join(root, 'src', 'scene-edits.js');
    const initial = serializeSceneEdits(emptySceneEdits());
    await writeFile(file, initial);
    const headers = { origin: 'http://127.0.0.1:5173', 'content-type': 'application/json', 'x-vivu-editor': '1' };

    const remote = response();
    await handleSceneEditsRequest(request('GET', undefined, {}, '10.0.0.5'), remote, { root });
    assert.equal(remote.statusCode, 403);
    const foreign = response();
    await handleSceneEditsRequest(request('PUT', {}, { ...headers, origin: 'https://evil.example' }), foreign, { root });
    assert.equal(foreign.statusCode, 403);

    const read = response();
    await handleSceneEditsRequest(request('GET'), read, { root });
    assert.equal(read.json.hash, sourceHash(initial));

    const stale = response();
    await handleSceneEditsRequest(request('PUT', { edits: sample(), baseHash: 'old' }, headers), stale, { root });
    assert.equal(stale.statusCode, 409);

    const invalid = response();
    await handleSceneEditsRequest(request('PUT', { edits: { version: 9 }, baseHash: read.json.hash }, headers), invalid, { root });
    assert.equal(invalid.statusCode, 400);
    assert.equal(await readFile(file, 'utf8'), initial);

    const saved = response();
    await handleSceneEditsRequest(request('PUT', { edits: sample(), baseHash: read.json.hash }, headers), saved, { root });
    assert.equal(saved.statusCode, 200);
    const written = await readFile(file, 'utf8');
    assert.equal(saved.json.hash, sourceHash(written));
    assert.deepEqual(parseSceneEditsSource(written), normalizeSceneEdits(sample()));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
