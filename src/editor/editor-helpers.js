// Hàm thuần cho Live Editor: tìm kiếm tăng dần, đọc tọa độ và trạng thái chạm đất.

export function foldText(text) {
  return String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
}

const number = '(-?\\d+(?:\\.\\d+)?)';
const pair = new RegExp(`^\\s*${number}\\s*(?:[,;]\\s*|\\s+)${number}\\s*$`);

// "x, z" theo mét; "vĩ độ, kinh độ" hoặc "kinh độ, vĩ độ" quanh Nghệ An được nhận là WGS84.
export function parseCoordinates(query) {
  const match = pair.exec(query ?? '');
  if (!match) return null;
  const [a, b] = [Number(match[1]), Number(match[2])];
  const lat = value => value >= 17 && value <= 20, lon = value => value >= 104 && value <= 108;
  if (lat(a) && lon(b)) return { kind: 'lonlat', lonLat: [b, a] };
  if (lon(a) && lat(b)) return { kind: 'lonlat', lonLat: [a, b] };
  return { kind: 'metres', point: [a, b] };
}

// Mọi từ khóa phải khớp; ưu tiên khớp đúng id, đầu id, đầu tên rồi đầu từ.
export function rankSearch(entries, query, limit = 12) {
  const needle = foldText(query).trim();
  const tokens = needle.split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  const ranked = [];
  for (const entry of entries) {
    const id = foldText(entry.id), label = foldText(entry.label);
    const haystack = `${label} ${id} ${foldText(entry.detail)}`;
    if (!tokens.every(token => haystack.includes(token))) continue;
    const score = id === needle ? 0 : id.startsWith(needle) ? 1 : label.startsWith(needle) ? 2
      : label.split(/[\s/-]+/).some(word => word.startsWith(tokens[0])) ? 3 : 4;
    ranked.push({ entry, score });
  }
  ranked.sort((a, b) => a.score - b.score || a.entry.label.length - b.entry.label.length || a.entry.label.localeCompare(b.entry.label, 'vi'));
  return ranked.slice(0, limit).map(item => item.entry);
}

export function groundContact(bottom, tolerance = .03) {
  if (!Number.isFinite(bottom)) return null;
  if (Math.abs(bottom) <= tolerance) return { tone: 'ok', text: 'Chạm đất' };
  return bottom > 0
    ? { tone: 'float', text: `Lơ lửng ${bottom.toFixed(2)} m` }
    : { tone: 'sink', text: `Lún ${(-bottom).toFixed(2)} m` };
}

const groundedGroups = new Set(['Nhà cửa', 'Cây cối', 'Xe cộ', 'Con người']);

// Nhóm catalog của mô hình bố trí sẵn, đoán theo id; vật thêm từ Catalog dùng nhóm của mẫu.
export function sceneGroup(id, building = false) {
  if (building || /\/(nha|bep|cong|den|dinh)-/.test(id)) return 'Nhà cửa';
  if (/tree|banyan|cay-da|palm|bamboo|bonsai/.test(id)) return 'Cây cối';
  if (/coach|minibus|\/car-|vehicle/.test(id)) return 'Xe cộ';
  if (/person|people|visitor|walker/.test(id)) return 'Con người';
  return 'Trang trí';
}

// Lún luôn bị báo, trừ vật chìm trong nước; lơ lửng chỉ báo với nhà, cây, xe, người
// vì đồ trang trí có thể được treo hoặc đặt trên cao.
export function groundIssue(bottom, { group, submerged = false, tolerance } = {}) {
  const contact = groundContact(bottom, tolerance);
  if (!contact || contact.tone === 'ok') return null;
  if (contact.tone === 'sink') return submerged ? null : contact;
  return groundedGroups.has(group) ? contact : null;
}

// ---- Hình học 2D cho lớp nền (đơn vị mét, điểm [x, z]) ----

// Giao điểm thật sự của hai đoạn thẳng (không tính chạm ở đầu mút).
export function segmentIntersection([ax, az], [bx, bz], [cx, cz], [dx, dz]) {
  const rx = bx - ax, rz = bz - az, sx = dx - cx, sz = dz - cz;
  const cross = rx * sz - rz * sx;
  if (Math.abs(cross) < 1e-9) return null;
  const t = ((cx - ax) * sz - (cz - az) * sx) / cross, u = ((cx - ax) * rz - (cz - az) * rx) / cross;
  const e = 1e-6;
  return t > e && t < 1 - e && u > e && u < 1 - e ? [ax + t * rx, az + t * rz] : null;
}

const ringEdges = ring => ring.map((point, i) => [point, ring[(i + 1) % ring.length]])
  .filter(([a, b]) => Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-9);

// Vòng mở hoặc đóng đều được; trả về điểm tự cắt đầu tiên.
export function ringSelfIntersection(ring) {
  const edges = ringEdges(ring);
  for (let i = 0; i < edges.length; i++) for (let j = i + 2; j < edges.length; j++) {
    if (i === 0 && j === edges.length - 1) continue;
    const hit = segmentIntersection(...edges[i], ...edges[j]);
    if (hit) return hit;
  }
  return null;
}

// Điểm đầu tiên mà đường gấp khúc cắt qua cạnh vòng, hoặc điểm nằm trong vòng.
export function polylineRingCrossing(points, ring, contains) {
  const inner = points.find(point => contains(point, ring));
  if (inner) return inner;
  const edges = ringEdges(ring);
  for (let i = 1; i < points.length; i++) for (const edge of edges) {
    const hit = segmentIntersection(points[i - 1], points[i], ...edge);
    if (hit) return hit;
  }
  return null;
}

export function distanceToSegment([x, z], [ax, az], [bx, bz]) {
  const dx = bx - ax, dz = bz - az, length = dx * dx + dz * dz;
  const t = length ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / length)) : 0;
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
}

export function distanceToPolyline(point, points) {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) best = Math.min(best, distanceToSegment(point, points[i - 1], points[i]));
  return points.length === 1 ? Math.hypot(point[0] - points[0][0], point[1] - points[0][1]) : best;
}

const samePoint = (a, b) => !!a && !!b && Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const normalize = value => {
  const length = Math.hypot(...value);
  return length > 1e-9 ? [value[0] / length, value[1] / length] : [1, 0];
};
const subtract = (a, b) => [a[0] - b[0], a[1] - b[1]];
const localPoint = (point, center, u, v) => {
  const delta = subtract(point, center);
  return [dot(delta, u), dot(delta, v)];
};
const worldPoint = ([x, z], center, u, v) => [center[0] + u[0] * x + v[0] * z, center[1] + u[1] * x + v[1] * z];

export function openRing(points) {
  if (!Array.isArray(points)) return [];
  return points.length > 1 && samePoint(points[0], points.at(-1)) ? points.slice(0, -1) : points;
}

export function ringCentroid(points) {
  const ring = openRing(points);
  if (!ring.length) return [0, 0];
  return ring.reduce((sum, point) => [sum[0] + point[0] / ring.length, sum[1] + point[1] / ring.length], [0, 0]);
}

// Nhận diện hình nguyên thuỷ chỉ để quyết định handle; không đổi dữ liệu đang lưu.
export function shapePrimitive(points) {
  const ring = openRing(points);
  const center = ringCentroid(ring);
  if (ring.length >= 12) {
    const radii = ring.map(point => Math.hypot(point[0] - center[0], point[1] - center[1]));
    const radius = radii.reduce((sum, value) => sum + value, 0) / radii.length;
    const spread = Math.max(...radii) - Math.min(...radii);
    if (radius > .5 && spread / radius < .08) return { type: 'circle', center, radius };
  }
  if (ring.length === 4) {
    const edges = ring.map((point, i) => subtract(ring[(i + 1) % 4], point));
    const lengths = edges.map(edge => Math.hypot(...edge));
    if (lengths.every(length => length > .1)
      && Math.abs(dot(edges[0], edges[1])) <= lengths[0] * lengths[1] * .03
      && Math.abs(lengths[0] - lengths[2]) / Math.max(lengths[0], lengths[2]) < .05
      && Math.abs(lengths[1] - lengths[3]) / Math.max(lengths[1], lengths[3]) < .05) {
      const u = normalize(edges[0]), v = normalize(edges[1]);
      return { type: 'rectangle', center, u, v, width: (lengths[0] + lengths[2]) / 2, depth: (lengths[1] + lengths[3]) / 2 };
    }
  }
  return { type: 'polygon', center };
}

export function translateRing(points, [dx, dz]) {
  const ring = openRing(points);
  const moved = ring.map(([x, z]) => [x + dx, z + dz]);
  return samePoint(points[0], points.at(-1)) ? [...moved, [...moved[0]]] : moved;
}

export function rotateScaleRing(points, pivot, angle = 0, scale = 1) {
  const ring = openRing(points);
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const transformed = ring.map(([x, z]) => {
    const dx = (x - pivot[0]) * scale, dz = (z - pivot[1]) * scale;
    return [pivot[0] + dx * cos - dz * sin, pivot[1] + dx * sin + dz * cos];
  });
  return samePoint(points[0], points.at(-1)) ? [...transformed, [...transformed[0]]] : transformed;
}

// Kéo cạnh chữ nhật song song cạnh gốc; Alt làm đối xứng quanh tâm. Đa giác chỉ dời hai đỉnh của cạnh.
export function resizeRingEdge(points, edgeIndex, target, { symmetric = false } = {}) {
  const ring = openRing(points);
  const primitive = shapePrimitive(ring);
  const closed = ring.length + 1 === points.length;
  if (primitive.type !== 'rectangle') {
    const result = ring.map(point => [...point]);
    const a = edgeIndex % ring.length, b = (a + 1) % ring.length;
    const midpoint = [(ring[a][0] + ring[b][0]) / 2, (ring[a][1] + ring[b][1]) / 2];
    result[a] = [result[a][0] + target[0] - midpoint[0], result[a][1] + target[1] - midpoint[1]];
    result[b] = [result[b][0] + target[0] - midpoint[0], result[b][1] + target[1] - midpoint[1]];
    return closed ? [...result, [...result[0]]] : result;
  }
  const { center, u, v } = primitive;
  const locals = ring.map(point => localPoint(point, center, u, v));
  const a = edgeIndex % 4, b = (a + 1) % 4;
  const horizontal = Math.abs(locals[a][0] - locals[b][0]) > Math.abs(locals[a][1] - locals[b][1]);
  const axis = horizontal ? 1 : 0;
  const side = locals[a][axis];
  const targetLocal = localPoint(target, center, u, v)[axis];
  if (Math.abs(targetLocal) < .25) return [...points.map(point => [...point])];
  const values = locals.map(point => point[axis]);
  const min = Math.min(...values), max = Math.max(...values);
  const nextMin = side < 0 ? targetLocal : min;
  const nextMax = side > 0 ? targetLocal : max;
  const extent = Math.abs(targetLocal);
  const fixed = symmetric
    ? { min: -extent, max: extent }
    : { min: nextMin, max: nextMax };
  if (fixed.max - fixed.min < .5) return [...points.map(point => [...point])];
  const next = locals.map(point => {
    const value = point.map(item => item);
    value[axis] = point[axis] < 0 ? fixed.min : fixed.max;
    return worldPoint(value, center, u, v);
  });
  return closed ? [...next, [...next[0]]] : next;
}

// Kéo đỉnh chữ nhật giữ bốn góc vuông; Shift giữ tỉ lệ cạnh ban đầu.
export function resizeRectangleCorner(points, cornerIndex, target, { keepAspect = false } = {}) {
  const ring = openRing(points);
  const primitive = shapePrimitive(ring);
  if (primitive.type !== 'rectangle') {
    const next = ring.map(point => [...point]);
    next[cornerIndex % ring.length] = [...target];
    return samePoint(points[0], points.at(-1)) ? [...next, [...next[0]]] : next;
  }
  const { center, u, v, width, depth } = primitive;
  const selected = localPoint(ring[cornerIndex % 4], center, u, v);
  const anchor = localPoint(ring[(cornerIndex + 2) % 4], center, u, v);
  let end = localPoint(target, center, u, v);
  const signX = Math.sign(end[0] - anchor[0]) || Math.sign(selected[0] - anchor[0]) || 1;
  const signZ = Math.sign(end[1] - anchor[1]) || Math.sign(selected[1] - anchor[1]) || 1;
  if (keepAspect) {
    const factor = Math.max(Math.abs(end[0] - anchor[0]) / width, Math.abs(end[1] - anchor[1]) / depth);
    end = [anchor[0] + signX * width * factor, anchor[1] + signZ * depth * factor];
  }
  if (Math.abs(end[0] - anchor[0]) < .5 || Math.abs(end[1] - anchor[1]) < .5) return points.map(point => [...point]);
  const next = ring.map(point => {
    const local = localPoint(point, center, u, v);
    const x = Math.abs(local[0] - selected[0]) < 1e-6 ? end[0] : anchor[0];
    const z = Math.abs(local[1] - selected[1]) < 1e-6 ? end[1] : anchor[1];
    return worldPoint([x, z], center, u, v);
  });
  return samePoint(points[0], points.at(-1)) ? [...next, [...next[0]]] : next;
}

// Bao lồi (monotone chain) của tập điểm, trả về vòng mở.
export function convexHull(points) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (sorted.length < 3) return sorted;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = list => {
    const out = [];
    for (const point of list) {
      while (out.length >= 2 && cross(out.at(-2), out.at(-1), point) <= 0) out.pop();
      out.push(point);
    }
    out.pop();
    return out;
  };
  return [...half(sorted), ...half(sorted.toReversed())];
}

// Bùng binh: vòng lối đi (khép kín) và đảo cỏ ở giữa, cùng tâm.
export function roundaboutShapes(center, radius, roadWidth, segments = 24) {
  const circle = r => Array.from({ length: segments }, (_, i) => {
    const angle = i / segments * Math.PI * 2;
    return [Math.round((center[0] + Math.cos(angle) * r) * 1000) / 1000, Math.round((center[1] + Math.sin(angle) * r) * 1000) / 1000];
  });
  const road = circle(radius);
  const island = radius - roadWidth / 2 - .3;
  return { road: [...road, [...road[0]]], island: island >= 1 ? circle(island) : null };
}
