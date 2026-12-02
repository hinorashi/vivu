import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { drawHeritage, drawVillageStages } from './heritage.js';
import { createLandscapeSkeleton } from './landscape-skeleton.js';

function randomSource(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}
function roofOf(ring, height) {
  const corners = ring.slice(0, -1);
  if (corners.length !== 4) return null;
  const len = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  if (len(corners[0], corners[1]) < len(corners[1], corners[2])) corners.push(corners.shift());
  const cx = corners.reduce((s, p) => s + p[0] / 4, 0), cz = corners.reduce((s, p) => s + p[1] / 4, 0);
  const [a, b, c, d] = corners.map(([x, z]) => [cx + (x - cx) * 1.1, height, cz + (z - cz) * 1.1]);
  const ridgeY = height + Math.min(3.2, len(corners[1], corners[2]) * .32);
  function ridge(p, q) { return [(p[0] + q[0]) * .41 + cx * .18, ridgeY, (p[2] + q[2]) * .41 + cz * .18]; }
  const l = ridge(a, d), r = ridge(b, c);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([a,b,r, a,r,l, b,c,r, c,d,l, c,l,r, d,a,l].flat(), 3));
  g.computeVertexNormals();
  return g;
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
    const existing=scene.children.length;
    if (drawHeritage(f, scene, heritageAssets)) {
      const placeholder=landscape.skeleton.getObjectByName(f.id);
      if(placeholder){
        placeholder.geometry.dispose();
        landscape.skeleton.remove(placeholder);
      }
      onRootsAdded(scene.children.slice(existing));
      if(yieldFrame) await yieldFrame();
      continue;
    }
    if(landscape.skeleton.getObjectByName(f.id)) continue;
    const ring = f.points[0], height = 2.9 + rand() * 1.5;
    const shape = new T.Shape(ring.slice(0, -1).map(([x, z]) => new T.Vector2(x, -z)));
    const wall = new T.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false }).rotateX(-Math.PI / 2);
    group('#e5cda6', wall);
    const roof = roofOf(ring, height);
    if (roof) group(f.id === 'way/241936043' ? '#a78550' : rand() > .5 ? '#b38561' : '#b59672', roof);
    else group('#aa896e', new T.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, height + .02, 0));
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
