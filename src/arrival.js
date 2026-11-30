import { project } from './map.js';

const same = (a, b) => a[0] === b[0] && a[1] === b[1];

// Join real road vertices, never draw a shortcut between disconnected ways.
function itinerary(ways, start, end) {
  const result = [];
  let entry = start;
  for (const [i, way] of ways.entries()) {
    const points = way.points;
    const exit = i + 1 === ways.length ? end : points.find(p => ways[i + 1].points.some(q => same(p, q)));
    if (!exit) throw new Error(`Đường ${way.id} không nối với đường kế tiếp.`);
    const a = points.findIndex(p => same(p, entry)), b = points.findIndex(p => same(p, exit));
    if (a < 0 || b < 0 || a === b) throw new Error(`Thiếu nút giao trên đường ${way.id}.`);
    let slice;
    if (a < b) slice = points.slice(a, b + 1);
    else if (way.junction === 'roundabout') slice = points.slice(a, -1).concat(points.slice(0, b + 1));
    else if (way.oneway === 'yes') throw new Error(`Tuyến ngược chiều đường ${way.id}.`);
    else slice = points.slice(b, a + 1).reverse();
    result.push(...(i ? slice.slice(1) : slice));
    entry = exit;
  }
  return makePath(result);
}

export function makePath(points) {
  const ends = [0];
  for (let i = 1; i < points.length; i++) {
    ends.push(ends[i - 1] + Math.hypot(points[i][0] - points[i-1][0], points[i][1] - points[i-1][1]));
  }
  return { points, ends, length: ends.at(-1) };
}

export function onPath(path, distance) {
  const d = Math.max(0, Math.min(distance, path.length));
  const i = Math.max(1, path.ends.findIndex(v => v >= d));
  const [x,z] = path.points[i-1], [xx,zz] = path.points[i], len = path.ends[i] - path.ends[i-1];
  const dx = (xx-x)/len, dz = (zz-z)/len, t = d-path.ends[i-1];
  return { x: x+dx*t, z: z+dz*t, dx, dz };
}

export function readArrival(map) {
  const lookup = id => {
    const f = map.features.find(f => f.id === `way/${id}`);
    if (!f) throw new Error(`Thiếu đường OSM ${id}.`);
    return f;
  };
  const highway = lookup(52674269), access = lookup(426084616), slip = lookup(426084757),
    circle = lookup(426084993), village = lookup(428166405), parking = lookup(428481157), cross = lookup(428166815);
  const route = itinerary([highway,access,slip,circle,village,parking], project([105.5675925,18.68506]), parking.points[0]);
  const loop = itinerary([access,slip,circle,village,cross], cross.points[0], cross.points[0]);
  // Schematic visitor area around the Làng Sen stops, not a cadastral boundary.
  const zone = [[-226,57],[-182,-97],[-87,-134],[28,-129],[86,-96],[98,-41],[71,24],[24,96],[-95,137],[-207,106]];
  const labels = [
    { text: highway.name, point: highway.points[18] },
    { text: 'Đường vào khu di tích', point: access.points[9] },
    { text: 'Đường vòng Làng Sen', point: village.points[24] },
    { text: 'Bãi xe · cụm Làng Sen', point: route.points.at(-1) }
  ];
  return { route, loop, zone, labels };
}

export function paintArrival(c, arrival) {
  const {route, zone, labels} = arrival;
  c.save();
  function line(points) {
    c.beginPath(); points.forEach(([x,z],i) => i ? c.lineTo(x,z) : c.moveTo(x,z));
  }
  line(zone); c.closePath();
  c.fillStyle = 'rgba(255,215,95,.12)'; c.fill();
  c.strokeStyle = '#fff2b0'; c.lineWidth = 3.4; c.stroke();
  c.setLineDash([6,3]); c.strokeStyle = '#906c23'; c.lineWidth = 1.8; c.stroke(); c.setLineDash([]);
  line(route.points); c.strokeStyle = '#fff0bd'; c.lineWidth = 5; c.stroke();
  c.strokeStyle = '#d35e30'; c.lineWidth = 3.2; c.stroke();
  for (let d = 24; d < route.length; d += 54) {
    const {x,z,dx,dz} = onPath(route,d);
    line([[x-dx*2-dz,z-dz*2+dx],[x,z],[x-dx*2+dz,z-dz*2-dx]]);
    c.lineWidth = .9; c.strokeStyle = '#fff5cb'; c.stroke();
  }
  for (const {text, point:[x,z]} of labels) {
    c.font = 'bold 5px sans-serif'; c.textAlign = 'center';
    c.lineWidth = 1.4; c.strokeStyle = '#fffbe9'; c.strokeText(text,x,z-6);
    c.fillStyle = '#443728'; c.fillText(text,x,z-6);
  }
  c.restore();
}
