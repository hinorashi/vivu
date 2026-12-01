import { MathUtils } from 'three';

export function panOverview(camera, orbit, bounds, forward, sideways, dt, fast) {
  const speed = MathUtils.clamp(camera.position.distanceTo(orbit.target) * .35, 18, 500) * (fast ? 2 : 1);
  const d = speed * dt / Math.max(1, Math.hypot(forward, sideways)), yaw = camera.rotation.y;
  const x = MathUtils.clamp(orbit.target.x + d * (sideways * Math.cos(yaw) - forward * Math.sin(yaw)), bounds.left + 1, bounds.right - 1);
  const z = MathUtils.clamp(orbit.target.z + d * (-sideways * Math.sin(yaw) - forward * Math.cos(yaw)), bounds.top + 1, bounds.bottom - 1);
  camera.position.x += x - orbit.target.x; camera.position.z += z - orbit.target.z;
  orbit.target.x = x; orbit.target.z = z;
  orbit.update();
}
