import * as T from 'three';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';

const locomotionClipPatterns = Object.freeze({
  idle: /(?:^|\|)idle$/i,
  walk: /(?:^|\|)walk$/i,
  run: /(?:^|\|)run$/i,
  'run-back': /(?:^|\|)run_back$/i,
  'run-left': /(?:^|\|)run_left$/i,
  'run-right': /(?:^|\|)run_right$/i
});
export const importedLocomotionStates = Object.freeze(
  ['idle', 'walk', 'run', 'run-back', 'run-left', 'run-right']
);

function fitOnGround(template, target, clone) {
  const root = new T.Group();
  const model = clone(template);
  model.updateMatrixWorld(true);
  const bounds = new T.Box3().setFromObject(model);
  const size = bounds.getSize(new T.Vector3());
  const scales = [
    target.width / size.x,
    target.height / size.y,
    target.depth / size.z
  ].filter(Number.isFinite);
  const scale = Math.min(...scales);
  if (!(scale > 0)) throw new Error('Kích thước mẫu GLB không hợp lệ.');
  model.scale.multiplyScalar(scale);
  model.updateMatrixWorld(true);
  const scaled = new T.Box3().setFromObject(model);
  model.position.x -= (scaled.min.x + scaled.max.x) / 2;
  model.position.y -= scaled.min.y;
  model.position.z -= (scaled.min.z + scaled.max.z) / 2;
  root.add(model);
  return { root, model };
}

export function selectLocomotionAnimations(animations) {
  if(!animations?.length)throw new Error('Mẫu nhân vật GLB thiếu hoạt cảnh.');
  for(const clip of animations){
    for(const track of clip.tracks){
      if(!/(?:^|[|:.])(?:body|hips|root|pelvis)\.position$/i.test(track.name))continue;
      const first=new T.Vector3(...track.values.slice(0,3)),sample=new T.Vector3();
      let travel=0;
      for(let i=0;i<track.values.length;i+=3){
        sample.fromArray(track.values,i);
        travel=Math.max(travel,sample.distanceTo(first));
      }
      if(travel>.05)throw new Error(
        `Clip "${clip.name}" có chuyển động gốc ${travel.toFixed(2)} m, không thể dùng trên tuyến.`
      );
    }
  }
  const selected=Object.fromEntries(importedLocomotionStates.map(state=>[
    state,
    animations.find(candidate=>locomotionClipPatterns[state].test(candidate.name))
  ]));
  if(!selected.walk)throw new Error('Mẫu nhân vật GLB thiếu clip Walk.');
  return selected;
}

export function selectWalkingAnimation(animations) {
  return selectLocomotionAnimations(animations).walk;
}

export function createImportedVehicle(template, target) {
  const { root } = fitOnGround(template, target, source => source.clone(true));
  root.traverse(object => {
    if (!object.isMesh) return;
    object.castShadow = object.receiveShadow = true;
  });
  return root;
}

export function createImportedStaticPerson(template, height = 1.75) {
  const { root, model } = fitOnGround(
    template,
    { width: .72, height, depth: .72 },
    source => source.clone(true)
  );
  model.traverse(object => {
    if (!object.isMesh) return;
    object.castShadow = false;
    object.receiveShadow = true;
  });
  return { root, mixer: null, action: null };
}

export function createImportedPerson(template, animations, height = 1.75) {
  const { root, model } = fitOnGround(
    template,
    { width: .72, height, depth: .72 },
    source => cloneSkeleton(source)
  );
  model.traverse(object => {
    if (!object.isMesh) return;
    object.castShadow = false;
    object.receiveShadow = true;
  });
  const mixer = new T.AnimationMixer(model);
  const clips = selectLocomotionAnimations(animations);
  const actions = Object.fromEntries(Object.entries(clips)
    .filter(([,clip])=>clip)
    .map(([state,clip])=>[state,mixer.clipAction(clip)]));
  let locomotion = null;
  let action = actions.walk;
  action.play();
  action.paused = true;
  function setLocomotion(requested, fadeDuration = .18) {
    const normalized = importedLocomotionStates.includes(requested) ? requested : 'idle';
    if(normalized === locomotion)return action;
    const next = actions[normalized]
      ?? (normalized === 'idle' ? actions.walk : actions.walk);
    next.reset().play();
    next.paused = normalized === 'idle' && !actions.idle;
    if(next !== action) {
      action.paused = false;
      if(fadeDuration > 0) {
        next.fadeIn(fadeDuration);
        action.fadeOut(fadeDuration);
      } else {
        next.setEffectiveWeight(1);
        action.enabled = false;
      }
    } else {
      next.setEffectiveWeight(1);
    }
    action = next;
    locomotion = normalized;
    return action;
  }
  return {
    root,
    mixer,
    actions,
    get action() { return action; },
    get locomotion() { return locomotion; },
    setLocomotion,
    update(dt, state) {
      setLocomotion(state);
      mixer.update(dt);
    }
  };
}
