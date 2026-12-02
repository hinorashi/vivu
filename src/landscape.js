import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { drawVillageStages } from './heritage.js';
import { createLandscapeSkeleton } from './landscape-skeleton.js';
import { drawLandscapeBuilding } from './landscape-buildings.js';

function randomSource(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}

export async function completeLandscape(scene,map,heritageAssets,landscape,{
  yieldFrame,
  onProgress=()=>{},
  onRootsAdded=()=>{}
}={}) {
  const {features}=map,groups=new Map(),rand=randomSource(91);
  function group(color, g) {
    if (!groups.has(color)) groups.set(color, []);
    g.deleteAttribute('uv');
    groups.get(color).push(g);
  }
  for (const f of features.filter(f => f.kind === 'building')) {
    const roots=drawLandscapeBuilding(f,scene,heritageAssets,landscape,{
      group,
      roofHeight:2.9+rand()*1.5
    });
    if(roots.length){
      onRootsAdded(roots);
      if(yieldFrame) await yieldFrame();
    }
  }
  const village=drawVillageStages(scene,map,heritageAssets);
  let stage;
  do {
    const existing=scene.children.length;
    stage=village.next();
    if(!stage.done){
      onRootsAdded(scene.children.slice(existing));
      onProgress(stage.value);
      if(yieldFrame) await yieldFrame();
    }
  } while(!stage.done);
  for (const [color, geometries] of groups) {
    const mesh = new T.Mesh(mergeGeometries(geometries), new T.MeshLambertMaterial({ color, side: T.DoubleSide }));
    mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
    geometries.forEach(g => g.dispose());
  }
  onRootsAdded(scene.children.filter(object=>object.isMesh&&!object.parent?.isGroup));
  landscape.ready=true;
  return landscape;
}

export function buildLandscape(scene,renderer,map,satellite,arrival,heritageAssets) {
  const landscape=createLandscapeSkeleton(scene,renderer,map,satellite,arrival);
  const completion=completeLandscape(scene,map,heritageAssets,landscape);
  if(!landscape.ready) throw new Error('Bản dựng đồng bộ chưa hoàn tất.');
  completion.catch(error=>console.error(error));
  return landscape;
}
