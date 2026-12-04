function finite(value) {
  return Number.isFinite(Number(value));
}

export function minimapFitSpan(bounds, width, height, { padding = 0 } = {}) {
  const innerWidth = width - padding * 2;
  const innerHeight = height - padding * 2;
  if (
    !bounds || !finite(innerWidth) || !finite(innerHeight)
    || innerWidth <= 0 || innerHeight <= 0
  ) {
    throw new RangeError('Kích thước sơ đồ phải hợp lệ.');
  }
  const worldWidth = bounds.right - bounds.left;
  const worldHeight = bounds.bottom - bounds.top;
  if (!finite(worldWidth) || !finite(worldHeight) || worldWidth <= 0 || worldHeight <= 0) {
    throw new RangeError('Giới hạn sơ đồ phải có diện tích.');
  }
  return Math.max(worldWidth, worldHeight * innerWidth / innerHeight);
}

export function createMinimapView(bounds, width, height, {
  center = null,
  span = null,
  padding = 0
} = {}) {
  if (
    !bounds
    || !['left', 'right', 'top', 'bottom'].every(key => finite(bounds[key]))
    || !finite(width) || !finite(height) || width <= 0 || height <= 0
  ) {
    throw new TypeError('Kích thước và giới hạn sơ đồ phải hợp lệ.');
  }
  const innerWidth = width - padding * 2;
  const innerHeight = height - padding * 2;
  if (innerWidth <= 0 || innerHeight <= 0) throw new RangeError('Sơ đồ quá hẹp so với lề.');
  const worldWidth = bounds.right - bounds.left;
  const worldHeight = bounds.bottom - bounds.top;
  if (worldWidth <= 0 || worldHeight <= 0) throw new RangeError('Giới hạn sơ đồ phải có diện tích.');

  if (span !== null) {
    if (!finite(span) || span <= 0 || !center || !finite(center.x) || !finite(center.z)) {
      throw new TypeError('Tâm và khoảng nhìn của sơ đồ phải hợp lệ.');
    }
    const scale = innerWidth / span;
    const visibleHeight = innerHeight / scale;
    const left = center.x - span / 2;
    const top = center.z - visibleHeight / 2;
    return {
      left,
      right: left + span,
      top,
      bottom: top + visibleHeight,
      scale,
      offsetX: padding - left * scale,
      offsetY: padding - top * scale
    };
  }

  const scale = Math.min(innerWidth / worldWidth, innerHeight / worldHeight);
  const drawnWidth = worldWidth * scale;
  const drawnHeight = worldHeight * scale;
  return {
    left: bounds.left,
    right: bounds.right,
    top: bounds.top,
    bottom: bounds.bottom,
    scale,
    offsetX: (width - drawnWidth) / 2 - bounds.left * scale,
    offsetY: (height - drawnHeight) / 2 - bounds.top * scale
  };
}

export function worldToMinimap(view, position) {
  if (!view || !finite(position?.x) || !finite(position?.z)) {
    throw new TypeError('Vị trí trên sơ đồ không hợp lệ.');
  }
  return {
    x: position.x * view.scale + view.offsetX,
    y: position.z * view.scale + view.offsetY
  };
}

export function minimapToWorld(view, position) {
  if (
    !view || !finite(view.scale) || view.scale <= 0
    || !finite(position?.x) || !finite(position?.y)
  ) {
    throw new TypeError('Điểm bấm trên sơ đồ không hợp lệ.');
  }
  return {
    x: (position.x - view.offsetX) / view.scale,
    z: (position.y - view.offsetY) / view.scale
  };
}

export function minimapContains(view, position) {
  const point = worldToMinimap(view, position);
  const worldWidth = (view.right - view.left) * view.scale;
  const worldHeight = (view.bottom - view.top) * view.scale;
  const left = view.left * view.scale + view.offsetX;
  const top = view.top * view.scale + view.offsetY;
  return point.x >= left && point.x <= left + worldWidth
    && point.y >= top && point.y <= top + worldHeight;
}

export function minimapPointContains(view, point) {
  if (!view || !finite(point?.x) || !finite(point?.y)) return false;
  const left = view.left * view.scale + view.offsetX;
  const top = view.top * view.scale + view.offsetY;
  const right = view.right * view.scale + view.offsetX;
  const bottom = view.bottom * view.scale + view.offsetY;
  return point.x >= left && point.x <= right && point.y >= top && point.y <= bottom;
}

export function projectMinimapMarker(view, position, { inset = 0 } = {}) {
  const point = worldToMinimap(view, position);
  const left = view.left * view.scale + view.offsetX;
  const top = view.top * view.scale + view.offsetY;
  const right = view.right * view.scale + view.offsetX;
  const bottom = view.bottom * view.scale + view.offsetY;
  const edge = point.x < left || point.x > right || point.y < top || point.y > bottom;
  if (!edge) return { point, edge: false, angle: 0 };
  const projected = {
    x: Math.min(right - inset, Math.max(left + inset, point.x)),
    y: Math.min(bottom - inset, Math.max(top + inset, point.y))
  };
  return {
    point: projected,
    edge: true,
    angle: Math.atan2(point.y - (top + bottom) / 2, point.x - (left + right) / 2)
  };
}

function drawPersonMarker(context, point, participant, options) {
  const { density, showName, edge = false, angle = 0, theme } = options;
  const radius = 4.5 * density;
  context.save();
  context.translate(point.x, point.y);
  if (edge) {
    context.rotate(angle);
    context.fillStyle = theme.edge;
    context.beginPath();
    context.moveTo(7 * density, 0);
    context.lineTo(-2 * density, -4 * density);
    context.lineTo(-1 * density, 0);
    context.lineTo(-2 * density, 4 * density);
    context.closePath();
    context.fill();
    context.strokeStyle = theme.paper;
    context.lineWidth = 1.5 * density;
    context.stroke();
    context.rotate(-angle);
  }
  if (participant.mode === 'fly') {
    context.rotate(Math.PI / 4);
    context.fillStyle = theme.fly;
    context.fillRect(-radius, -radius, radius * 2, radius * 2);
  } else {
    context.fillStyle = theme.walk;
    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();

  context.strokeStyle = theme.paper;
  context.lineWidth = 2 * density;
  context.save();
  context.translate(point.x, point.y);
  if (participant.mode === 'fly') {
    context.rotate(Math.PI / 4);
    context.strokeRect(-radius, -radius, radius * 2, radius * 2);
  } else {
    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
    context.stroke();
  }
  context.restore();

  if (edge || !showName || !participant.name) return;
  const name = participant.name;
  const text = name.length > 22 ? `${name.slice(0, 21)}…` : name;
  context.font = `700 ${11 * density}px system-ui, sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'top';
  context.lineWidth = 4 * density;
  context.strokeStyle = theme.paper;
  context.fillStyle = theme.ink;
  context.strokeText(text, point.x, point.y + radius + 3 * density);
  context.fillText(text, point.x, point.y + radius + 3 * density);
}

function drawHeading(context, point, heading, density, theme) {
  context.save();
  context.translate(point.x, point.y);
  context.rotate(heading);
  context.beginPath();
  context.moveTo(0, -11 * density);
  context.lineTo(7 * density, 7 * density);
  context.lineTo(0, 4 * density);
  context.lineTo(-7 * density, 7 * density);
  context.closePath();
  context.fillStyle = theme.self;
  context.fill();
  context.strokeStyle = theme.paper;
  context.lineWidth = 1.8 * density;
  context.stroke();
  context.restore();
}

export function drawMinimap(context, {
  background,
  bounds,
  width,
  height,
  center,
  heading = 0,
  participants = [],
  span = null,
  padding = 8,
  density = 1,
  showNames = false,
  theme = {}
}) {
  const palette = {
    self: '#294636',
    walk: '#c66b37',
    fly: '#397a99',
    edge: '#8a9686',
    paper: '#fffdf5',
    ink: '#263f31',
    ...theme
  };
  const view = createMinimapView(bounds, width, height, { center, span, padding });
  context.save();
  context.clearRect(0, 0, width, height);
  context.fillStyle = '#e9ead9';
  context.fillRect(0, 0, width, height);
  context.beginPath();
  context.rect(padding, padding, width - padding * 2, height - padding * 2);
  context.clip();
  context.setTransform(view.scale, 0, 0, view.scale, view.offsetX, view.offsetY);
  context.drawImage(
    background,
    bounds.left,
    bounds.top,
    bounds.right - bounds.left,
    bounds.bottom - bounds.top
  );
  context.restore();

  context.save();
  context.beginPath();
  context.rect(padding, padding, width - padding * 2, height - padding * 2);
  context.clip();
  for (const participant of participants) {
  if (!participant?.position || participant.self) continue;
  const marker = projectMinimapMarker(view, participant.position, {
    inset: 8 * density
  });
    drawPersonMarker(
      context,
    marker.point,
      participant,
    {
      density,
      showName: showNames,
      edge: marker.edge,
      angle: marker.angle,
      theme: palette
    }
    );
  }
  const ownParticipant = participants.find(participant => participant.self);
  const headingPosition = ownParticipant?.position ?? center;
  if (headingPosition && minimapContains(view, headingPosition)) {
  drawHeading(context, worldToMinimap(view, headingPosition), heading, density, palette);
  }
  context.restore();
  return view;
}
