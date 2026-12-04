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

export function targetMarkerKind(mode, distance) {
  if (!['walk', 'fly'].includes(mode) || !Number.isFinite(distance) || distance < 0) {
    throw new Error('Chế độ hoặc khoảng cách tới đích không hợp lệ.');
  }
  return mode === 'fly' || distance > 30 ? 'floating' : 'ground';
}

export function advanceToTarget(position, target, distance, canOccupy = () => true) {
  if (![distance, target.x, target.z, position.x, position.z].every(Number.isFinite) || distance < 0) {
    throw new Error('Điểm đến và quãng đường phải là số hữu hạn.');
  }
  const dx = target.x - position.x, dz = target.z - position.z;
  const remaining = Math.hypot(dx, dz);
  if (remaining === 0) return { arrived: true, moved: 0 };
  const ratio = Math.min(1, distance / remaining);
  const x = position.x + dx * ratio, z = position.z + dz * ratio;
  const previousX = position.x, previousZ = position.z;
  if (canOccupy(x, position.z)) position.x = x;
  if (canOccupy(position.x, z)) position.z = z;
  return {
    arrived: Math.hypot(target.x - position.x, target.z - position.z) < .08,
    moved: Math.hypot(position.x - previousX, position.z - previousZ)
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
