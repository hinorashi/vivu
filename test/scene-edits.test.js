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
  applySceneEditsToFeatures, emptySceneEdits, moverPose, nextEditId, normalizeSceneEdits,
  parseSceneEditsSource, routeTrack, serializeSceneEdits, transformPoint
} from '../src/scene-edits-domain.js';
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

test('transformPoint xoay cùng chiều rotation.y của Three.js', () => {
  assert.deepEqual(transformPoint([1, 0], { pivot: [0, 0], offset: [0, 0], yaw: 90, scale: 1 }).map(v => Math.round(v)), [0, -1]);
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
