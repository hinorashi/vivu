import { footprintsOverlap } from './avoidance.js';

export function collisionBody(mode, position) {
  const { x, y = 0, z } = position;
  if (!['walk', 'fly'].includes(mode) || ![x, y, z].every(Number.isFinite)) {
    throw new TypeError('Chế độ hoặc vị trí collision không hợp lệ.');
  }
  return mode === 'fly'
    ? { x, y, z, yaw: 0, radius: 1.38, bottom: y - .15, top: y + .8 }
    : { x, y, z, yaw: 0, radius: .3, bottom: y, top: y + 1.85 };
}

export function bodyClearOfActors(candidate, actors, current = null, clearance = 0) {
  const distance = (first, second) => Math.hypot(
    first.x - second.x,
    (first.y ?? 0) - (second.y ?? 0),
    first.z - second.z
  );
  return (actors ?? []).every(actor => {
    const blocked = footprintsOverlap(candidate, actor, clearance);
    if (!blocked || !current) return !blocked;
    return footprintsOverlap(current, actor, clearance)
      && distance(candidate, actor) > distance(current, actor) + 1e-9;
  });
}
