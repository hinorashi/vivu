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
  onRootsAdded=()=>{},
  // Live Editor cần mỗi nhà thường là một root riêng (tên = id feature) để chọn và xem trước khi dời.
  separateBuildings=false
}={}) {
  const {features}=map,groups=new Map(),rand=randomSource(91),materials=new Map();
  function group(color, g) {
    if (!groups.has(color)) groups.set(color, []);
    g.deleteAttribute('uv');
    groups.get(color).push(g);
  }
  function material(color) {
    if (!materials.has(color)) materials.set(color,new T.MeshLambertMaterial({ color, side: T.DoubleSide }));
    return materials.get(color);
  }
  for (const f of features.filter(f => f.kind === 'building')) {
    let own=null;
    const roots=drawLandscapeBuilding(f,scene,heritageAssets,landscape,{
      group:separateBuildings?(color,g)=>{
        if(!own){ own=new T.Group(); own.name=f.id; }
        g.deleteAttribute('uv');
        const mesh=new T.Mesh(g,material(color));
        mesh.castShadow=mesh.receiveShadow=true;
        own.add(mesh);
      }:group,
      roofHeight:2.9+rand()*1.5
    });
    if(own){ scene.add(own); roots.push(own); }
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
