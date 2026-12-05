import * as T from 'three';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';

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

export function selectWalkingAnimation(animations) {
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
  const clip=animations.find(candidate=>/(?:^|\|)walk$/i.test(candidate.name));
  if(!clip)throw new Error('Mẫu nhân vật GLB thiếu clip Walk.');
  return clip;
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
  const clip = selectWalkingAnimation(animations);
  const action = mixer.clipAction(clip);
  action.play();
  action.paused = true;
  return { root, mixer, action };
}
