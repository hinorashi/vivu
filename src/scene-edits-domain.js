// Dữ liệu Live Editor: thuần JavaScript, không phụ thuộc Three.js/DOM để dùng được ở trình duyệt,
// plugin Vite (Node) và test. Đơn vị là mét theo hệ trục của map.js (đông +X, nam +Z).
export const sceneEditsVersion = 1;
export const pathHighways = Object.freeze(['footway', 'path', 'pedestrian', 'service', 'residential', 'track']);
export const pathSurfaces = Object.freeze(['paving_stones', 'concrete', 'asphalt', 'ground', 'sett']);
export const moverLoops = Object.freeze(['loop', 'pingpong', 'once']);
export const moverKinds = Object.freeze(['person', 'vehicle']);
export const landscapeTreeVariants = Object.freeze(['round', 'broad', 'slim']);
// Vùng cảnh quan của lớp nền (bãi cỏ, ao, sân, bãi xe, khuôn viên); cùng kind với map.js.
export const areaKinds = Object.freeze(['garden', 'water', 'plaza', 'parking', 'yard']);
export const editIdPrefixes = Object.freeze({ object: 'edit/object/', path: 'edit/path/', mover: 'edit/mover/', area: 'edit/area/', tree: 'edit/tree/' });
// Cây cảnh quan sinh sẵn (OSM, tán suy luận) được nhổ bằng cách ẩn id thân cây này; trùng id vật cản thân cây OSM trong map.js.
export const landscapeTreeHideId = id => `model/tree-trunk/${id}`;

const sourceMarker = /export const sceneEdits\s*=\s*([\s\S]*?);\s*export default sceneEdits;?\s*$/;

export function emptySceneEdits() {
  return { version: sceneEditsVersion, hidden: [], transforms: {}, roads: {}, shapes: {}, paths: [], areas: [], trees: [], objects: [], movers: [] };
}

const round = value => Math.round(value * 1000) / 1000 || 0;

function fail(where, message) {
  throw new Error(`Dữ liệu Live Editor không hợp lệ ở ${where}: ${message}`);
}

function number(value, where, { min = -Infinity, max = Infinity, exclusiveMin = false } = {}) {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(where, 'phải là số hữu hạn.');
  if (exclusiveMin ? value <= min : value < min) fail(where, `phải ${exclusiveMin ? 'lớn hơn' : 'từ'} ${min}${exclusiveMin ? '' : ' trở lên'}.`);
  if (value > max) fail(where, `không được vượt quá ${max}.`);
  return round(value);
}

function text(value, where, { optional = false, max = 120 } = {}) {
  if (optional && (value === undefined || value === '')) return undefined;
  if (typeof value !== 'string' || !value.trim()) fail(where, 'phải là chuỗi không rỗng.');
  if (value.length > max) fail(where, `dài quá ${max} ký tự.`);
  return value.trim();
}

function oneOf(value, list, where) {
  if (!list.includes(value)) fail(where, `phải là một trong ${list.join(', ')}.`);
  return value;
}

function vector(value, length, where, options) {
  if (!Array.isArray(value) || value.length !== length) fail(where, `phải là mảng ${length} số.`);
  return value.map((item, i) => number(item, `${where}[${i}]`, options));
}

const coordinateLimit = { min: -5000, max: 5000 };

function polyline(value, where, minPoints = 2) {
  if (!Array.isArray(value) || value.length < minPoints) fail(where, `cần ít nhất ${minPoints} điểm.`);
  const points = value.map((point, i) => vector(point, 2, `${where}[${i}]`, coordinateLimit));
  points.slice(1).forEach((point, i) => {
    if (Math.hypot(point[0] - points[i][0], point[1] - points[i][1]) < .05) fail(`${where}[${i + 1}]`, 'trùng điểm liền trước.');
  });
  return points;
}

export function ringArea(ring) {
  return Math.abs(ring.reduce((sum, [x, z], i) => {
    const [nx, nz] = ring[(i + 1) % ring.length];
    return sum + x * nz - nx * z;
  }, 0) / 2);
}

// Vòng ranh giới lưu dạng mở (không lặp điểm đầu ở cuối); vòng đóng sẵn được bỏ điểm cuối.
function ring(value, where) {
  const closed = Array.isArray(value) && value.length > 3 && [value[0], value.at(-1)].every(point => Array.isArray(point) && point.length === 2)
    && Math.hypot(value[0][0] - value.at(-1)[0], value[0][1] - value.at(-1)[1]) < .05;
  const points = polyline(closed ? value.slice(0, -1) : value, where, 3);
  if (ringArea(points) < 1) fail(where, 'vùng quá nhỏ (dưới 1 m²).');
  return points;
}

function editId(value, prefix, where, seen) {
  const id = text(value, where);
  if (!id.startsWith(prefix) || !/^[\w/-]+$/u.test(id)) fail(where, `phải bắt đầu bằng "${prefix}" và chỉ gồm chữ, số, -, _, /.`);
  if (seen.has(id)) fail(where, `trùng id "${id}".`);
  seen.add(id);
  return id;
}

function featureId(value, where) {
  const id = text(value, where, { max: 200 });
  if (id.startsWith('edit/')) fail(where, 'chỉ dùng cho đối tượng gốc, không dùng cho đối tượng Live Editor.');
  return id;
}

export function normalizeSceneEdits(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) fail('gốc', 'phải là object.');
  if (raw.version !== sceneEditsVersion) fail('version', `chỉ hỗ trợ phiên bản ${sceneEditsVersion}.`);
  const seen = new Set();
  const list = (value, where) => {
    if (value === undefined) return [];
    if (!Array.isArray(value)) fail(where, 'phải là mảng.');
    return value;
  };
  const record = (value, where) => {
    if (value === undefined) return {};
    if (!value || typeof value !== 'object' || Array.isArray(value)) fail(where, 'phải là object.');
    return value;
  };
  const hidden = [...new Set(list(raw.hidden, 'hidden').map((id, i) => featureId(id, `hidden[${i}]`)))].sort();
  const transforms = Object.fromEntries(Object.entries(record(raw.transforms, 'transforms')).sort(([a], [b]) => a.localeCompare(b)).map(([id, value]) => {
    const where = `transforms["${id}"]`;
    featureId(id, where);
    return [id, {
      pivot: vector(value.pivot, 2, `${where}.pivot`, coordinateLimit),
      offset: vector(value.offset ?? [0, 0], 2, `${where}.offset`, { min: -500, max: 500 }),
      yaw: number(value.yaw ?? 0, `${where}.yaw`, { min: -360, max: 360 }),
      scale: number(value.scale ?? 1, `${where}.scale`, { min: .05, max: 20 })
    }];
  }));
  const roads = Object.fromEntries(Object.entries(record(raw.roads, 'roads')).sort(([a], [b]) => a.localeCompare(b)).map(([id, value]) => {
    const where = `roads["${id}"]`;
    featureId(id, where);
    const road = { points: polyline(value.points, `${where}.points`) };
    if (value.width !== undefined) road.width = number(value.width, `${where}.width`, { min: .3, max: 30 });
    return [id, road];
  }));
  const shapes = Object.fromEntries(Object.entries(record(raw.shapes, 'shapes')).sort(([a], [b]) => a.localeCompare(b)).map(([id, value]) => {
    const where = `shapes["${id}"]`;
    featureId(id, where);
    return [id, { points: ring(value?.points, `${where}.points`) }];
  }));
  const paths = list(raw.paths, 'paths').map((path, i) => {
    const where = `paths[${i}]`;
    return {
      id: editId(path.id, editIdPrefixes.path, `${where}.id`, seen),
      ...(path.label ? { label: text(path.label, `${where}.label`) } : {}),
      highway: oneOf(path.highway, pathHighways, `${where}.highway`),
      surface: oneOf(path.surface, pathSurfaces, `${where}.surface`),
      width: number(path.width, `${where}.width`, { min: .3, max: 30 }),
      points: polyline(path.points, `${where}.points`)
    };
  });
  const areas = list(raw.areas, 'areas').map((area, i) => {
    const where = `areas[${i}]`;
    return {
      id: editId(area.id, editIdPrefixes.area, `${where}.id`, seen),
      kind: oneOf(area.kind, areaKinds, `${where}.kind`),
      ...(area.label ? { label: text(area.label, `${where}.label`) } : {}),
      points: ring(area.points, `${where}.points`)
    };
  });
  const trees = list(raw.trees, 'trees').map((tree, i) => {
    const where = `trees[${i}]`;
    return {
      id: editId(tree.id, editIdPrefixes.tree, `${where}.id`, seen),
      position: vector(tree.position, 2, `${where}.position`, coordinateLimit),
      height: number(tree.height, `${where}.height`, { min: 2, max: 30 }),
      variant: oneOf(tree.variant ?? 'round', landscapeTreeVariants, `${where}.variant`)
    };
  });
  const objects = list(raw.objects, 'objects').map((object, i) => {
    const where = `objects[${i}]`;
    return {
      id: editId(object.id, editIdPrefixes.object, `${where}.id`, seen),
      catalog: text(object.catalog, `${where}.catalog`),
      ...(object.label ? { label: text(object.label, `${where}.label`) } : {}),
      position: vector(object.position, 2, `${where}.position`, coordinateLimit),
      elevation: number(object.elevation ?? 0, `${where}.elevation`, { min: -50, max: 200 }),
      rotation: vector(object.rotation ?? [0, 0, 0], 3, `${where}.rotation`, { min: -360, max: 360 }),
      scale: vector(object.scale ?? [1, 1, 1], 3, `${where}.scale`, { min: .01, max: 100 }),
      footprint: vector(object.footprint, 2, `${where}.footprint`, { min: 0, max: 500 }),
      height: number(object.height, `${where}.height`, { min: 0, max: 500 }),
      collision: object.collision !== false
    };
  });
  const movers = list(raw.movers, 'movers').map((mover, i) => {
    const where = `movers[${i}]`;
    return {
      id: editId(mover.id, editIdPrefixes.mover, `${where}.id`, seen),
      catalog: text(mover.catalog, `${where}.catalog`),
      kind: oneOf(mover.kind, moverKinds, `${where}.kind`),
      ...(mover.label ? { label: text(mover.label, `${where}.label`) } : {}),
      route: polyline(mover.route, `${where}.route`),
      speed: number(mover.speed, `${where}.speed`, { min: 0, max: 40, exclusiveMin: true }),
      loop: oneOf(mover.loop ?? 'pingpong', moverLoops, `${where}.loop`),
      pause: number(mover.pause ?? 0, `${where}.pause`, { min: 0, max: 600 }),
      offset: number(mover.offset ?? 0, `${where}.offset`, { min: 0, max: 3600 }),
      scale: number(mover.scale ?? 1, `${where}.scale`, { min: .1, max: 10 }),
      footprint: vector(mover.footprint, 2, `${where}.footprint`, { min: 0, max: 50 }),
      height: number(mover.height, `${where}.height`, { min: 0, max: 50 })
    };
  });
  return { version: sceneEditsVersion, hidden, transforms, roads, shapes, paths, areas, trees, objects, movers };
}

export function isSceneEditsEmpty(edits) {
  return !edits.hidden.length && !Object.keys(edits.transforms).length && !Object.keys(edits.roads).length
    && !Object.keys(edits.shapes ?? {}).length && !edits.paths.length && !(edits.areas ?? []).length
    && !(edits.trees ?? []).length && !edits.objects.length && !edits.movers.length;
}

export function nextEditId(edits, kind) {
  const prefix = editIdPrefixes[kind];
  if (!prefix) throw new Error(`Loại đối tượng Live Editor không hợp lệ: ${kind}.`);
  const used = [...edits.paths, ...(edits.areas ?? []), ...(edits.trees ?? []), ...edits.objects, ...edits.movers].map(item => item.id)
    .filter(id => id.startsWith(prefix))
    .map(id => Number.parseInt(id.slice(prefix.length), 10))
    .filter(Number.isFinite);
  return `${prefix}${Math.max(0, ...used) + 1}`;
}

// Hình chữ nhật xoay theo cùng quy ước rotation.y của Three.js và rect() trong map.js.
export function orientedRect([x, z], yaw, width, depth) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [[-1, 1], [1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) =>
    [x + a * width / 2 * c + b * depth / 2 * s, z - a * width / 2 * s + b * depth / 2 * c]);
}

export function transformPoint([x, z], { pivot, offset, yaw, scale }) {
  const angle = yaw * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
  const dx = (x - pivot[0]) * scale, dz = (z - pivot[1]) * scale;
  return [pivot[0] + offset[0] + dx * c + dz * s, pivot[1] + offset[1] - dx * s + dz * c];
}

export function inverseTransformPoint([x, z], { pivot, offset, yaw, scale }) {
  const angle = yaw * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
  const dx = x - pivot[0] - offset[0], dz = z - pivot[1] - offset[1];
  return [pivot[0] + (dx * c - dz * s) / scale, pivot[1] + (dx * s + dz * c) / scale];
}

// Dời một root đã dựng theo `baked` sang `current` (cả hai có thể thiếu = giữ nguyên).
export function retransformPose({ position, yaw = 0, scale = 1 }, baked, current) {
  const origin = baked ? inverseTransformPoint(position, baked) : position;
  return {
    position: current ? transformPoint(origin, current) : origin,
    yaw: yaw + ((current?.yaw ?? 0) - (baked?.yaw ?? 0)) * Math.PI / 180,
    scale: scale * (current?.scale ?? 1) / (baked?.scale ?? 1)
  };
}

const ownsId = (owner, id) => id === owner || id.startsWith(`${owner}/`);

function transformGeometry(points, transform) {
  if (typeof points[0] === 'number') return transformPoint(points, transform);
  return points.map(item => transformGeometry(item, transform));
}

export const closeRing = points => [...points.map(point => [...point]), [...points[0]]];

export function ringCentroid(points) {
  const ring = points.length > 1 && Math.hypot(points[0][0] - points.at(-1)[0], points[0][1] - points.at(-1)[1]) < .05
    ? points.slice(0, -1) : points;
  if (!ring.length) return [0, 0];
  return ring.reduce((sum, point) => [sum[0] + point[0] / ring.length, sum[1] + point[1] / ring.length], [0, 0]);
}

export function readRingRectangle(points) {
  const ring = points.length > 4 && Math.hypot(points[0][0] - points.at(-1)[0], points[0][1] - points.at(-1)[1]) < .05
    ? points.slice(0, -1) : points;
  if (ring.length !== 4) return null;
  const [a, b, c] = ring, width = Math.hypot(b[0] - a[0], b[1] - a[1]), depth = Math.hypot(c[0] - b[0], c[1] - b[1]);
  if (width <= 0 || depth <= 0) return null;
  return { center: ringCentroid(ring), width, depth, yaw: Math.atan2(a[1] - b[1], b[0] - a[0]) };
}

export function readRingCircle(points) {
  const center = ringCentroid(points);
  const closed = points.length > 1 && Math.hypot(points[0][0] - points.at(-1)[0], points[0][1] - points.at(-1)[1]) < .05;
  const ring = closed ? points.slice(0, -1) : points;
  if (ring.length < 12) return null;
  const radii = ring.map(point => Math.hypot(point[0] - center[0], point[1] - center[1]));
  const radius = radii.reduce((sum, value) => sum + value, 0) / radii.length;
  const spread = Math.max(...radii) - Math.min(...radii);
  return radius > 0 && spread / radius < .08 ? { center, radius } : null;
}

// Áp thay đổi lên danh sách feature đã chiếu sang mét. Trả về mảng mới; feature được sửa là bản sao.
export function applySceneEditsToFeatures(features, edits) {
  if (!edits || isSceneEditsEmpty(edits)) return features;
  const transforms = Object.entries(edits.transforms);
  const result = [];
  for (const feature of features) {
    if (edits.hidden.some(id => ownsId(id, feature.id))) continue;
    let next = feature;
    const road = edits.roads[feature.id];
    if (road && feature.kind === 'road') {
      next = { ...next, points: road.points.map(point => [...point]) };
      if (road.width !== undefined) next.width = road.width;
    }
    const shape = edits.shapes?.[feature.id];
    if (shape && Array.isArray(feature.points?.[0]?.[0])) {
      next = { ...next, points: [closeRing(shape.points), ...feature.points.slice(1)] };
    }
    const transform = transforms.find(([id]) => ownsId(id, feature.id))?.[1];
    if (transform) {
      next = { ...next, points: transformGeometry(next.points, transform) };
      if (feature.blocking) next.blocking = transformGeometry(feature.blocking, transform);
      if (Number.isFinite(feature.yaw)) next.yaw = feature.yaw + transform.yaw * Math.PI / 180;
      if (feature.center) next.center = transformPoint(feature.center, transform);
    }
    result.push(next);
  }
  for (const area of edits.areas ?? []) {
    result.push({ id: area.id, kind: area.kind, name: area.label, editor: true, points: [closeRing(area.points)] });
  }
  for (const path of edits.paths) {
    result.push({
      id: path.id, kind: 'road', highway: path.highway, surface: path.surface, width: path.width,
      name: path.label, editor: true, points: path.points.map(point => [...point])
    });
  }
  for (const tree of edits.trees ?? []) {
    result.push({
      id: tree.id, kind: 'barrier', editor: true, tree: true, collisionHeight: tree.height,
      points: [orientedRect(tree.position, 0, .44, .44)]
    });
  }
  for (const object of edits.objects) {
    if (!object.collision || object.footprint[0] * object.scale[0] <= 0 || object.footprint[1] * object.scale[2] <= 0) continue;
    result.push({
      id: object.id, kind: 'barrier', editor: true,
      collisionHeight: object.elevation + object.height * object.scale[1],
      points: [orientedRect(object.position, object.rotation[1] * Math.PI / 180,
        object.footprint[0] * object.scale[0], object.footprint[1] * object.scale[2])]
    });
  }
  return result;
}

export function routeTrack(route, loop = 'pingpong') {
  const points = loop === 'loop' && route.length > 2 ? [...route, route[0]] : route;
  const segments = [];
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1], [bx, bz] = points[i], size = Math.hypot(bx - ax, bz - az);
    if (size < 1e-6) continue;
    segments.push({ ax, az, dx: bx - ax, dz: bz - az, size, start: length });
    length += size;
  }
  if (!segments.length) throw new Error('Tuyến di chuyển cần ít nhất hai điểm khác nhau.');
  return {
    length,
    at(distance) {
      const d = Math.max(0, Math.min(length, distance));
      const segment = segments.find(item => d <= item.start + item.size) ?? segments.at(-1);
      const t = (d - segment.start) / segment.size;
      return { x: segment.ax + segment.dx * t, z: segment.az + segment.dz * t, yaw: Math.atan2(segment.dx, segment.dz) };
    }
  };
}

// Vị trí theo thời gian: dừng `pause` giây ở mỗi đầu tuyến; pingpong quay đầu ở cuối tuyến.
export function moverPose(mover, time, track = routeTrack(mover.route, mover.loop)) {
  const travel = track.length / mover.speed, pause = mover.pause;
  const t = Math.max(0, time + mover.offset);
  if (mover.loop === 'once') {
    const moving = t < travel;
    return { ...track.at(Math.min(t, travel) * mover.speed), moving };
  }
  if (mover.loop === 'loop') {
    const cycle = travel + pause, local = t % cycle;
    return { ...track.at(Math.min(local, travel) * mover.speed), moving: local < travel };
  }
  const cycle = 2 * (travel + pause), local = t % cycle;
  if (local < travel) return { ...track.at(local * mover.speed), moving: true };
  if (local < travel + pause) return { ...track.at(track.length), moving: false };
  const back = local - travel - pause;
  if (back < travel) {
    const pose = track.at(track.length - back * mover.speed);
    return { ...pose, yaw: pose.yaw + Math.PI, moving: true };
  }
  const start = track.at(0);
  return { ...start, yaw: start.yaw + Math.PI, moving: false };
}

function formatValue(value, indent) {
  if (Array.isArray(value)) {
    if (value.every(item => typeof item === 'number')) return `[${value.join(', ')}]`;
    if (value.every(item => Array.isArray(item) && item.every(n => typeof n === 'number'))) {
      const inner = value.map(item => formatValue(item, indent)).join(', ');
      if (inner.length <= 96) return `[${inner}]`;
    }
    if (!value.length) return '[]';
    const pad = '  '.repeat(indent + 1);
    return `[\n${value.map(item => pad + formatValue(item, indent + 1)).join(',\n')}\n${'  '.repeat(indent)}]`;
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).filter(([, item]) => item !== undefined);
    if (!entries.length) return '{}';
    const pad = '  '.repeat(indent + 1);
    return `{\n${entries.map(([key, item]) => `${pad}${JSON.stringify(key)}: ${formatValue(item, indent + 1)}`).join(',\n')}\n${'  '.repeat(indent)}}`;
  }
  return JSON.stringify(value);
}

// Mã nguồn dùng cú pháp JSON hợp lệ bên trong module để đọc lại không cần eval.
export function serializeSceneEdits(edits) {
  const normalized = normalizeSceneEdits(edits);
  return `// Tệp do Live Editor (npm run editor) sinh ra và được đóng gói cùng mã nguồn.\n`
    + `// Có thể sửa tay nhưng phần giá trị phải giữ đúng cú pháp JSON. Xem README mục “Live Editor”.\n`
    + `export const sceneEdits = ${formatValue(normalized, 0)};\n\nexport default sceneEdits;\n`;
}

export function parseSceneEditsSource(source) {
  const match = sourceMarker.exec(source);
  if (!match) throw new Error('Không tìm thấy khối "export const sceneEdits = …; export default sceneEdits;" trong scene-edits.js.');
  let raw;
  try {
    raw = JSON.parse(match[1]);
  } catch (error) {
    throw new Error('Giá trị sceneEdits phải giữ cú pháp JSON để Live Editor đọc lại được.', { cause: error });
  }
  return normalizeSceneEdits(raw);
}

export function summarizeSceneEdits(edits) {
  const treeHides = edits.hidden.filter(id => id.startsWith(landscapeTreeHideId(''))).length;
  return [
    [(edits.trees ?? []).length, 'cây cảnh quan trồng thêm'],
    [treeHides, 'cây cảnh quan nhổ bớt'],
    [edits.objects.length, 'vật thể'],
    [edits.movers.length, 'xe/người di chuyển'],
    [edits.paths.length, 'lối đi mới'],
    [(edits.areas ?? []).length, 'vùng cảnh quan mới'],
    [Object.keys(edits.roads).length, 'lối gốc vẽ lại'],
    [Object.keys(edits.shapes ?? {}).length, 'footprint gốc vẽ lại'],
    [Object.keys(edits.transforms).length, 'vật thể gốc dời'],
    [edits.hidden.length - treeHides, 'đối tượng gốc ẩn']
  ].filter(([count]) => count).map(([count, label]) => `${count} ${label}`).join(' · ') || 'chưa có thay đổi';
}
