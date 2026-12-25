// Bản đồ 2D phẳng của Live Editor: vẽ lớp nền (vùng cảnh quan, lối đi) và bóng chiếu của mọi vật thể
// bằng Canvas 2D. Chỉ lo khung nhìn và việc vẽ; thao tác chỉnh sửa do editor.js điều khiển.
import { roadWidth } from '../map.js';

const areaStyles = {
  yard: { fill: '#ebe6d2', stroke: '#d3ccb2' },
  plaza: { fill: '#f1e6c9', stroke: '#d9c89c' },
  parking: { fill: '#e0ddd2', stroke: '#c3beb0' },
  garden: { fill: '#c5e3ab', stroke: '#9cc684' },
  lawn: { fill: '#b8d79b', stroke: '#91b975' },
  water: { fill: '#a9d3ef', stroke: '#79b2dc' }
};
const areaOrder = ['yard', 'plaza', 'parking', 'garden', 'lawn', 'water'];
const majorRoads = new Set(['trunk', 'primary', 'secondary', 'tertiary']);
const footRoads = new Set(['footway', 'path', 'pedestrian', 'track', 'steps']);

export const roadWidthOf = feature => Number.parseFloat(feature.width) || roadWidth(feature.highway);

export function createMap2D(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { x: 0, z: 0, scale: 2 };
  let model = null, dirty = true, width = 1, height = 1, ratio = 1;

  function resize() {
    const nextRatio = Math.min(devicePixelRatio || 1, 2);
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
    if (w === width && h === height && nextRatio === ratio && canvas.width === Math.round(w * nextRatio)) return;
    width = w;
    height = h;
    ratio = nextRatio;
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    dirty = true;
  }

  const toScreen = ([x, z]) => [(x - view.x) * view.scale + width / 2, (z - view.z) * view.scale + height / 2];

  function toWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return [view.x + (clientX - rect.left - width / 2) / view.scale, view.z + (clientY - rect.top - height / 2) / view.scale];
  }

  function clampScale(scale) {
    return Math.min(60, Math.max(.25, scale));
  }

  function panBy(dx, dy) {
    view.x -= dx / view.scale;
    view.z -= dy / view.scale;
    dirty = true;
  }

  function zoomAt(factor, clientX, clientY) {
    const before = toWorld(clientX, clientY);
    view.scale = clampScale(view.scale * factor);
    const after = toWorld(clientX, clientY);
    view.x += before[0] - after[0];
    view.z += before[1] - after[1];
    dirty = true;
  }

  function centerOn([x, z], scale = view.scale) {
    view.x = x;
    view.z = z;
    view.scale = clampScale(scale);
    dirty = true;
  }

  function fit({ left, right, top, bottom }, padding = 40) {
    resize();
    const scale = Math.min((width - padding * 2) / Math.max(1, right - left), (height - padding * 2) / Math.max(1, bottom - top));
    centerOn([(left + right) / 2, (top + bottom) / 2], Math.max(.25, scale));
  }

  function trace(points, closed = false) {
    points.forEach((point, i) => {
      const [sx, sy] = toScreen(point);
      if (i) ctx.lineTo(sx, sy);
      else ctx.moveTo(sx, sy);
    });
    if (closed) ctx.closePath();
  }

  function fillRings(rings, fill, stroke, lineWidth = 1) {
    ctx.beginPath();
    for (const ring of rings) trace(ring, true);
    ctx.fillStyle = fill;
    ctx.fill('evenodd');
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  }

  function strokeLine(points, color, lineWidth, { closed = false, dash = null, cap = 'round' } = {}) {
    ctx.beginPath();
    trace(points, closed);
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = cap;
    ctx.lineJoin = 'round';
    ctx.setLineDash(dash ?? []);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function dot(point, radius, fill, stroke = '#294636', lineWidth = 1.5) {
    const [sx, sy] = toScreen(point);
    ctx.beginPath();
    ctx.arc(sx, sy, radius, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  }

  const labelBoxes = [];
  function label(text, point, { angle = 0, size = 11, color = '#3d4f41' } = {}) {
    const [sx, sy] = toScreen(point);
    if (sx < -50 || sy < -20 || sx > width + 50 || sy > height + 20) return;
    ctx.font = `600 ${size}px system-ui, sans-serif`;
    const w = ctx.measureText(text).width, box = [sx - w / 2 - 3, sy - size / 2 - 3, sx + w / 2 + 3, sy + size / 2 + 3];
    if (labelBoxes.some(b => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) return;
    labelBoxes.push(box);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(angle);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffffffe6';
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = color;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  function drawScaleBar() {
    const target = 120 / view.scale;
    const step = [1, 2, 5, 10, 20, 50, 100, 200, 500].find(value => value >= target * .5) ?? 500;
    const px = step * view.scale, x = 14, y = height - 18;
    ctx.fillStyle = '#ffffffcc';
    ctx.fillRect(x - 6, y - 16, px + 52, 24);
    ctx.strokeStyle = '#294636';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y - 5); ctx.lineTo(x, y); ctx.lineTo(x + px, y); ctx.lineTo(x + px, y - 5);
    ctx.stroke();
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillStyle = '#294636';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(`${step} m`, x + px + 6, y);
    ctx.textAlign = 'center';
    ctx.fillText('B ↑', width - 24, 22);
  }

  function draw() {
    dirty = false;
    labelBoxes.length = 0;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = '#f3f1e8';
    ctx.fillRect(0, 0, width, height);
    if (!model) return;
    const { features, bounds, satellite, showSatellite, footprints = [], trees = [], overlay = {} } = model;
    const [left, top] = toScreen([bounds.left, bounds.top]), [right, bottom] = toScreen([bounds.right, bounds.bottom]);
    ctx.fillStyle = '#eeeee3';
    ctx.fillRect(left, top, right - left, bottom - top);
    if (showSatellite && satellite) {
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(satellite, left, top, right - left, bottom - top);
    }
    ctx.globalAlpha = showSatellite ? .6 : 1;
    for (const kind of areaOrder) {
      const style = areaStyles[kind];
      for (const feature of features) if (feature.kind === kind) fillRings(feature.points, style.fill, style.stroke, kind === 'water' ? 1.5 : 1);
    }
    for (const feature of features) {
      if (feature.kind === 'barrier' && !feature.editor) fillRings([(feature.blocking ?? feature.points)[0]], '#d4c8b4', null);
    }
    ctx.globalAlpha = 1;
    const roads = features.filter(feature => feature.kind === 'road').sort((a, b) => roadWidthOf(a) - roadWidthOf(b));
    for (const casing of [true, false]) for (const road of roads) {
      const size = Math.max(casing ? 2.4 : 1.2, roadWidthOf(road) * view.scale + (casing ? 2 : 0));
      const fill = majorRoads.has(road.highway) ? '#ffe39a' : footRoads.has(road.highway) ? '#fbf4e2' : '#ffffff';
      strokeLine(road.points, casing ? (majorRoads.has(road.highway) ? '#e0b85a' : '#c7bea6') : fill, size);
    }
    ctx.globalAlpha = .85;
    for (const ring of footprints) fillRings([ring], '#e4d8c4', '#c6b79e', .8);
    ctx.globalAlpha = 1;
    for (const feature of features) {
      if (feature.kind === 'building') fillRings([feature.points[0]], '#dccfb9', '#ae9b7d', 1);
    }
    for (const feature of features) {
      if (feature.kind === 'barrier' && feature.editor && !feature.tree) fillRings([feature.points[0]], '#f0b27a', '#c06d2b', 1.2);
    }
    for (const ring of model.looseObjects ?? []) fillRings([ring], '#f6d2ae', '#c06d2b', 1);
    ctx.fillStyle = '#5f9e55a6';
    for (const [x, z, crown = 2] of trees) {
      const [sx, sy] = toScreen([x, z]);
      if (sx < -10 || sy < -10 || sx > width + 10 || sy > height + 10) continue;
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(1.6, crown * view.scale), 0, Math.PI * 2);
      ctx.fill();
    }
    // Cây cảnh quan đã nhổ: vòng đỏ nét đứt để còn bấm trồng lại.
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = '#c0392b';
    ctx.lineWidth = 1.4;
    for (const [x, z, crown = 2] of model.hiddenTrees ?? []) {
      const [sx, sy] = toScreen([x, z]);
      if (sx < -10 || sy < -10 || sx > width + 10 || sy > height + 10) continue;
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(2.4, crown * view.scale), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    for (const route of overlay.routes ?? []) {
      strokeLine(route.points, route.active ? '#7c2d99' : '#9a3fb8b0', route.active ? 3 : 2, { closed: route.closed, dash: [7, 5] });
      dot(route.points[0], route.active ? 5 : 4, '#9a3fb8', '#fff', 1.5);
    }
    if (view.scale >= 1.2) {
      for (const feature of features) {
        if (!feature.name) continue;
        if (feature.kind === 'road' && view.scale >= 1.8 && feature.points.length > 1) {
          const i = Math.max(1, Math.floor(feature.points.length / 2));
          const a = feature.points[i - 1], b = feature.points[i];
          let angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
          if (angle > Math.PI / 2) angle -= Math.PI;
          if (angle < -Math.PI / 2) angle += Math.PI;
          label(feature.name, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], { angle, size: 10, color: '#59523f' });
        } else if (Array.isArray(feature.points?.[0]?.[0])) {
          const ring = feature.points[0];
          const center = [0, 1].map(k => ring.reduce((sum, p) => sum + p[k], 0) / ring.length);
          label(feature.name, center, { color: feature.kind === 'water' ? '#2f6f9f' : feature.kind === 'garden' ? '#3f6f35' : '#4b4232' });
        }
      }
    }
    for (const highlight of overlay.highlights ?? []) {
      if (highlight.ring) {
        ctx.globalAlpha = .18;
        fillRings([highlight.ring], '#ffd23f', null);
        ctx.globalAlpha = 1;
      }
      strokeLine(highlight.points, '#1d2b22', 5, { closed: highlight.closed });
      strokeLine(highlight.points, '#ffd23f', 3, { closed: highlight.closed });
    }
    if (overlay.hoverEdge) {
      strokeLine(overlay.hoverEdge, '#1f7ae0', 7, { cap: 'round' });
      strokeLine(overlay.hoverEdge, '#ffffff', 3, { cap: 'round' });
    }
    for (const line of overlay.controlLines ?? []) {
      strokeLine(line, '#647968', 1.2, { dash: [3, 4] });
    }
    for (const [index, handle] of (overlay.handles ?? []).entries()) {
      const point = Array.isArray(handle) ? handle : handle.point, kind = Array.isArray(handle) ? 'vertex' : handle.kind;
      const active = index === overlay.activeHandle, fill = active ? '#ffcf3a'
        : kind === 'edge' ? '#dff2ff' : kind === 'scale' ? '#dff5d9' : kind === 'radius' ? '#ccecff'
          : kind === 'rotate' ? '#f3d5ff' : '#ffffff';
      if (['edge', 'scale'].includes(kind)) {
        const [sx, sy] = toScreen(point), size = active ? 7 : 5.5;
        ctx.beginPath();
        ctx.moveTo(sx, sy - size); ctx.lineTo(sx + size, sy); ctx.lineTo(sx, sy + size); ctx.lineTo(sx - size, sy); ctx.closePath();
        ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = '#294636'; ctx.lineWidth = 1.5; ctx.stroke();
      } else if (kind === 'move') {
        const [sx, sy] = toScreen(point), size = active ? 7 : 5;
        ctx.fillStyle = fill; ctx.fillRect(sx - size, sy - size, size * 2, size * 2);
        ctx.strokeStyle = '#294636'; ctx.lineWidth = 1.5; ctx.strokeRect(sx - size, sy - size, size * 2, size * 2);
      } else {
        dot(point, active ? 6.5 : kind === 'rotate' ? 6 : 5, fill);
      }
    }
    const draft = overlay.draft;
    if (draft) {
      const preview = draft.cursor ? [...draft.points, draft.cursor] : draft.points;
      if (draft.closed && preview.length > 2) {
        ctx.globalAlpha = .25;
        fillRings([preview], areaStyles[draft.kind]?.fill ?? '#ffffff', null);
        ctx.globalAlpha = 1;
      }
      if (draft.circle) {
        const [sx, sy] = toScreen(draft.circle.center);
        ctx.beginPath();
        ctx.arc(sx, sy, draft.circle.radius * view.scale, 0, Math.PI * 2);
        ctx.strokeStyle = '#1d2b22';
        ctx.lineWidth = Math.max(3, draft.circle.width * view.scale);
        ctx.globalAlpha = .45;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (preview.length > 1) {
        strokeLine(preview, '#1d2b22', 4, { closed: draft.closed });
        strokeLine(preview, '#ffffff', 2, { closed: draft.closed, dash: [6, 4] });
      }
      for (const point of draft.points) dot(point, 4.5, '#ffcf3a');
    }
    if (overlay.pin) {
      const [sx, sy] = toScreen(overlay.pin);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.arc(sx, sy - 16, 7, Math.PI * .75, Math.PI * .25);
      ctx.closePath();
      ctx.fillStyle = '#1f7ae0';
      ctx.fill();
      dot(overlay.pin, 3, '#fff', null);
    }
    drawScaleBar();
  }

  return {
    view, resize, toScreen, toWorld, panBy, zoomAt, centerOn, fit,
    setModel(next) { model = next; dirty = true; },
    invalidate() { dirty = true; },
    frame() {
      resize();
      if (dirty) draw();
    }
  };
}
