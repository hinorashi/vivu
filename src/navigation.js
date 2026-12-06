import { MathUtils } from 'three';

export function northUpOffset(offset) {
  if (![offset?.x, offset?.y, offset?.z].every(Number.isFinite)) {
    throw new TypeError('Độ lệch camera phải hợp lệ.');
  }
  return { x: 0, y: offset.y, z: Math.hypot(offset.x, offset.z) };
}

export function overviewAutoRotateDelay(rawSeconds) {
  if (rawSeconds === undefined || rawSeconds === null || String(rawSeconds).trim() === '') return 10000;
  const seconds = Number(rawSeconds);
  if (!Number.isFinite(seconds) || seconds <= 0) {
    throw new Error('VITE_OVERVIEW_AUTO_ROTATE_IDLE_SECONDS phải là số giây lớn hơn 0.');
  }
  return seconds * 1000;
}

export function movementSpeed(mode, fast) {
  return (mode === 'fly' ? 27 : 3.3) * (fast ? 2 : 1);
}

export function locomotionState({ mode = 'walk', moving = false, fast = false,
  forward = 0, sideways = 0 } = {}) {
  if(mode !== 'walk' || !moving)return 'idle';
  if(!fast)return 'walk';
  if(Math.abs(sideways)>Math.abs(forward)) {
    return sideways < 0 ? 'run-left' : 'run-right';
  }
  return forward < 0 ? 'run-back' : 'run';
}

export function travelerHeading(previousYaw, movementYaw, dx, dz) {
  if (![previousYaw, movementYaw, dx, dz].every(Number.isFinite)) {
    throw new TypeError('Hướng và độ dịch chuyển của nhân vật phải hợp lệ.');
  }
  return Math.hypot(dx, dz) > .0001 ? movementYaw : previousYaw;
}

export function travelerCameraZoom(zoom, deltaPixels) {
  if (![zoom, deltaPixels].every(Number.isFinite) || zoom < 1 || zoom > 4) {
    throw new TypeError('Mức thu phóng và độ cuộn camera phải hợp lệ.');
  }
  return MathUtils.clamp(zoom * Math.exp(deltaPixels * .0015), 1, 4);
}

export function travelerCameraPosition(position, mode, perspective, yaw, zoom = 1) {
  if (
    !['walk', 'fly'].includes(mode)
    || !['first', 'third'].includes(perspective)
    || ![position?.x, position?.y, position?.z, yaw, zoom].every(Number.isFinite)
    || zoom < 1 || zoom > 4
  ) {
    throw new TypeError('Vị trí, chế độ, góc nhìn hoặc hướng camera không hợp lệ.');
  }
  const distance = perspective === 'third' ? (mode === 'walk' ? 5.4 : 8) * zoom : 0;
  const lift = mode === 'walk' ? 1.65 : 0;
  return {
    x: position.x + Math.sin(yaw) * distance,
    y: position.y + lift + (perspective === 'third' ? (mode === 'walk' ? 2.1 : 2.8) * zoom : 0),
    z: position.z + Math.cos(yaw) * distance
  };
}

export function targetMarkerKind(mode, distance) {
  if (!['walk', 'fly'].includes(mode) || !Number.isFinite(distance) || distance < 0) {
    throw new Error('Chế độ hoặc khoảng cách tới đích không hợp lệ.');
  }
  return mode === 'fly' || distance > 30 ? 'floating' : 'ground';
}

export function advanceBody(position, delta, canOccupy = () => true, {
  maxStep = .25,
  resolveY = (x, z, y = 0) => y
} = {}) {
  const values = [
    position.x, position.y ?? 0, position.z,
    delta.x, delta.y ?? 0, delta.z,
    maxStep
  ];
  if (!values.every(Number.isFinite) || maxStep <= 0) {
    throw new TypeError('Vị trí, vector chuyển động và bước collision phải hợp lệ.');
  }
  const previous = { x: position.x, y: position.y, z: position.z };
  for (const axis of ['x', 'z', 'y']) {
    const amount = delta[axis] ?? 0;
    if (amount === 0) continue;
    const steps = Math.max(1, Math.ceil(Math.abs(amount) / maxStep));
    for (let index = 0; index < steps; index++) {
      const candidate = { ...position };
      candidate[axis] += amount / steps;
      candidate.y = axis === 'y'
        ? candidate.y
        : resolveY(candidate.x, candidate.z, candidate.y);
      if (!canOccupy(candidate.x, candidate.z, candidate.y, candidate)) break;
      Object.assign(position, candidate);
    }
  }
  return Math.hypot(
    position.x - previous.x,
    (position.y ?? 0) - (previous.y ?? 0),
    position.z - previous.z
  );
}

export function advanceToTarget(position, target, distance, canOccupy = () => true, options = {}) {
  if (![distance, target.x, target.z, position.x, position.z].every(Number.isFinite) || distance < 0) {
    throw new Error('Điểm đến và quãng đường phải là số hữu hạn.');
  }
  const dx = target.x - position.x, dz = target.z - position.z;
  const remaining = Math.hypot(dx, dz);
  if (remaining === 0) return { arrived: true, moved: 0 };
  const ratio = Math.min(1, distance / remaining);
  const moved = advanceBody(
    position,
    { x: dx * ratio, y: 0, z: dz * ratio },
    canOccupy,
    options
  );
  return {
    arrived: Math.hypot(target.x - position.x, target.z - position.z) < .08,
    moved
  };
}

export function panOverview(camera, orbit, bounds, forward, sideways, dt, fast) {
  const speed = MathUtils.clamp(camera.position.distanceTo(orbit.target) * .35, 18, 500) * (fast ? 2 : 1);
  const d = speed * dt / Math.max(1, Math.hypot(forward, sideways)), yaw = camera.rotation.y;
  const x = MathUtils.clamp(orbit.target.x + d * (sideways * Math.cos(yaw) - forward * Math.sin(yaw)), bounds.left + 1, bounds.right - 1);
  const z = MathUtils.clamp(orbit.target.z + d * (-sideways * Math.sin(yaw) - forward * Math.cos(yaw)), bounds.top + 1, bounds.bottom - 1);
  camera.position.x += x - orbit.target.x; camera.position.z += z - orbit.target.z;
  orbit.target.x = x; orbit.target.z = z;
  orbit.update();
}
