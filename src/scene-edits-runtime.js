import * as T from 'three';
import { createCatalogInstance } from './scene-catalog.js';
import { moverPose, retransformPose, routeTrack } from './scene-edits-domain.js';

const degrees = Math.PI / 180;

export function placeEditedObject(root, object) {
  root.position.set(object.position[0], object.elevation, object.position[1]);
  root.rotation.set(object.rotation[0] * degrees, object.rotation[1] * degrees, object.rotation[2] * degrees, 'YXZ');
  root.scale.set(...object.scale);
}

// Lớp vật thể Live Editor. Lỗi một mẫu chỉ bỏ qua mẫu đó để trang chính vẫn mở được.
// `featureDriven(name)` trả true cho root dựng từ feature đã được readMap dời sẵn (nhà): root chỉ nhận
// phần chênh giữa transform hiện tại và `bakedTransforms` lúc dựng, nên Live Editor xem trước được ngay.
export function createSceneEditsLayer(scene, {
  assets, edits, featureDriven = () => false, bakedTransforms = structuredClone(edits.transforms),
  onError = (message, error) => console.warn(message, error)
}) {
  const group = new T.Group();
  group.name = 'scene-edits';
  scene.add(group);
  const objects = new Map(), movers = new Map();
  const originals = new Map();
  let clock = 0;

  function build(item, kind) {
    try {
      const instance = createCatalogInstance(item.catalog, assets);
      instance.root.name = item.id;
      instance.root.userData.editId = item.id;
      instance.root.userData.editKind = kind;
      group.add(instance.root);
      return instance;
    } catch (error) {
      onError(`Không dựng được ${item.id} (${item.catalog}).`, error);
      return null;
    }
  }

  function poseMover(entry, time) {
    const { mover, instance, track } = entry;
    const pose = moverPose(mover, time, track);
    instance.root.position.set(pose.x, 0, pose.z);
    instance.root.rotation.set(0, pose.yaw, 0);
    instance.root.scale.setScalar(mover.scale);
    entry.current = {
      x: pose.x, y: 0, z: pose.z, yaw: pose.yaw, bottom: 0, top: mover.height * mover.scale,
      radius: Math.max(.22, Math.min(mover.footprint[0], mover.footprint[1]) * mover.scale / 2)
    };
    return pose;
  }

  function sync(next) {
    edits = next;
    for (const [id, entry] of objects) {
      if (!next.objects.some(item => item.id === id && item.catalog === entry.object.catalog)) {
        group.remove(entry.instance.root);
        objects.delete(id);
      }
    }
    for (const object of next.objects) {
      let entry = objects.get(object.id);
      if (!entry) {
        const instance = build(object, 'object');
        if (!instance) continue;
        entry = { instance };
        objects.set(object.id, entry);
      }
      entry.object = object;
      placeEditedObject(entry.instance.root, object);
    }
    for (const [id, entry] of movers) {
      if (!next.movers.some(item => item.id === id && item.catalog === entry.mover.catalog)) {
        group.remove(entry.instance.root);
        movers.delete(id);
      }
    }
    for (const mover of next.movers) {
      let entry = movers.get(mover.id);
      if (!entry) {
        const instance = build(mover, 'mover');
        if (!instance) continue;
        entry = { instance };
        movers.set(mover.id, entry);
      }
      entry.mover = mover;
      entry.track = routeTrack(mover.route, mover.loop);
      poseMover(entry, clock);
    }
    applyExisting(scene.children);
  }

  // Ẩn hoặc dời vật thể gốc theo tên root (id feature/layout) khi chúng được thêm vào cảnh.
  function applyExisting(roots) {
    const hidden = new Set(edits.hidden);
    const visit = object => {
      if (object === group || !object.name) return;
      const name = object.name;
      const baked = featureDriven(name) ? bakedTransforms[name] : undefined;
      if (!originals.has(object) && (hidden.has(name) || edits.transforms[name] || baked)) {
        originals.set(object, {
          visible: object.visible, position: object.position.clone(), rotation: object.rotation.y, scale: object.scale.clone()
        });
      }
      const original = originals.get(object);
      if (!original) return;
      object.visible = original.visible && !hidden.has(name);
      const pose = retransformPose({ position: [original.position.x, original.position.z], yaw: original.rotation },
        baked, edits.transforms[name]);
      object.position.set(pose.position[0], original.position.y, pose.position[1]);
      object.rotation.y = pose.yaw;
      object.scale.copy(original.scale).multiplyScalar(pose.scale);
    };
    for (const root of roots) {
      visit(root);
      if (root.isGroup && root.name === 'landscape-skeleton') root.children.forEach(visit);
    }
  }

  sync(edits);
  return {
    group,
    sync,
    applyExisting,
    objectRoot: id => objects.get(id)?.instance.root ?? movers.get(id)?.instance.root ?? null,
    get time() { return clock; },
    seek(time) {
      clock = Math.max(0, time);
      for (const entry of movers.values()) {
        const pose = poseMover(entry, clock);
        entry.instance.animate?.(0, pose.moving, entry.mover.speed);
      }
    },
    update(dt) {
      if (!Number.isFinite(dt) || dt <= 0) return;
      clock += dt;
      for (const entry of movers.values()) {
        const pose = poseMover(entry, clock);
        entry.instance.animate?.(dt, pose.moving, entry.mover.speed);
      }
    },
    collisionActors: () => [...movers.values()].map(entry => entry.current).filter(Boolean)
  };
}
