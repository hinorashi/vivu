import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { readTreeSites, roadWidth, selectCanopy } from './map.js';
import canopy from '../assets/canopy.json';
import { paintArrival } from './arrival.js';
import { drawHeritage, drawVillageStages } from './heritage.js';
import { createGroundGeometry } from './models/water.js';
import { readWalkways } from './walkways.js';
import { entranceGarden, fountainSite, gardenPlants, lotusSite, memorialGarden, stadiumSite } from './village-layout.js';

function randomSource(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}
function paintMap(canvas, map, satellite, arrival) {
  const { left, right, top, bottom, features } = map;
  const c = canvas.getContext('2d');
  c.setTransform(canvas.width / (right - left), 0, 0, canvas.height / (bottom - top), 0, 0);
  c.translate(-left, -top);
  c.fillStyle = '#b7c493';
  c.fillRect(left, top, right - left, bottom - top);
  if (satellite) {
    c.imageSmoothingQuality = 'high';
    c.drawImage(satellite, left, top, right - left, bottom - top);
  }
  const rand = randomSource(19);
  c.lineCap = c.lineJoin = 'round';
  function path(points) {
    points.forEach(([x, z], i) => i ? c.lineTo(x, z) : c.moveTo(x, z));
  }
  function flecks(count, bounds, color, size) {
    const [x, z, w, h] = bounds;
    c.fillStyle = color;
    for (let i = 0; i < count; i++) c.fillRect(x + rand() * w, z + rand() * h, size * (.3 + rand()), .28);
  }
  if (!satellite) flecks(85000, [left, top, right - left, bottom - top], '#9fb382', 1.4);
  const fills = { yard: '#c4bf99', plaza: '#e7d5ac', parking: '#c8c3ad', garden: '#9ab47c', water: '#78aba2' };
  for (const [kind, color] of Object.entries(fills)) {
    for (const f of features.filter(f => f.kind === kind)) {
      c.beginPath();
      for (const ring of f.points) { path(ring); c.closePath(); }
      c.globalAlpha = satellite ? ({ garden: .12, water: .55, yard: .16, plaza: .72, parking: .55 })[kind] : 1;
      c.fillStyle = color;
      c.fill('evenodd');
      if (kind === 'water' || kind === 'garden') {
        c.save(); c.clip('evenodd');
        c.strokeStyle = kind === 'water' ? '#b7cba3' : '#89a271';
        c.lineWidth = kind === 'water' ? 2 : .8;
        c.stroke();
        const xs = f.points[0].map(p => p[0]), zs = f.points[0].map(p => p[1]);
        const x = Math.min(...xs), z = Math.min(...zs), w = Math.max(...xs) - x, h = Math.max(...zs) - z;
        flecks(Math.round(w * h / 4), [x, z, w, h], kind === 'water' ? '#a4c7b9' : '#87a372', kind === 'water' ? 2.6 : 1);
        c.restore();
      }
    }
  }
  c.globalAlpha = satellite ? .82 : 1;
  const roads = features.filter(f => f.kind === 'road');
  for (const outline of [true, false]) for (const f of roads) {
    const foot = ['footway', 'track'].includes(f.highway);
    c.beginPath(); path(f.points);
    c.strokeStyle = outline ? '#aaa990' : foot ? '#e5d6b3' : '#e3ddc9';
    c.lineWidth = roadWidth(f.highway) + (outline ? .7 : 0);
    c.stroke();
  }
  for (const f of features.filter(f => f.kind === 'building')) {
    c.beginPath(); path(f.points[0]); c.fillStyle = '#a48262'; c.fill();
  }
  c.globalAlpha = 1;
  paintArrival(c, arrival);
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

function createLandscapeSurface(scene, renderer, map, satellite, arrival) {
  const { left, right, top, bottom, features } = map;
  if (map.bbox.some((value, i) => value !== canopy.bbox[i])
    || satellite.naturalWidth !== canopy.rgbSize[0] || satellite.naturalHeight !== canopy.rgbSize[1]) {
    throw new Error('Ảnh vệ tinh và bản đồ không cùng phạm vi hoặc kích thước đã đăng ký.');
  }
  const canvas = document.createElement('canvas');
  const scale = Math.min(4096, renderer.capabilities.maxTextureSize) / Math.max(right - left, bottom - top);
  canvas.width = Math.round((right - left) * scale);
  canvas.height = Math.round((bottom - top) * scale);
  paintMap(canvas, map, satellite, arrival);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const ground = new T.Mesh(createGroundGeometry(map,features.filter(f=>f.excavation).map(f=>f.points[0])),
    new T.MeshLambertMaterial({ map: texture }));
  ground.receiveShadow = true;
  scene.add(ground);
  return {canvas,texture};
}

function drawSkeletonBuildings(scene,features) {
  const group=new T.Group();
  group.name='landscape-skeleton';
  for(const f of features.filter(f=>f.kind==='building')){
    const xs=f.points[0].map(p=>p[0]),zs=f.points[0].map(p=>p[1]);
    const width=Math.max(...xs)-Math.min(...xs),depth=Math.max(...zs)-Math.min(...zs);
    const mesh=new T.Mesh(new T.BoxGeometry(Math.max(.1,width),3,Math.max(.1,depth)),
      new T.MeshLambertMaterial({color:'#bca786'}));
    mesh.name=f.id;
    mesh.position.set((Math.max(...xs)+Math.min(...xs))/2,1.5,(Math.max(...zs)+Math.min(...zs))/2);
    mesh.castShadow=mesh.receiveShadow=true;
    group.add(mesh);
  }
  scene.add(group);
  return group;
}

function drawTrees(scene,map,walkways,rand) {
  const {features}=map;
  const trees=readTreeSites(features).map(tree=>[...tree.position,tree.height]);
  const mappedTrees=trees.concat(gardenPlants.map(p=>[...p.position,p.height]));
  const fountainTrees=fountainSite.trees.concat(entranceGarden.trees,memorialGarden.trees,lotusSite.trees)
    .map(tree=>[...tree.position,tree.height]);
  fountainTrees.push([...stadiumSite.banyan,16]);
  trees.push(...selectCanopy({...map,canWalk:(x,z)=>map.canWalk(x,z)&&!walkways.contains(x,z)},
    canopy.crowns, mappedTrees.concat(fountainTrees)));
  const trunks = new T.InstancedMesh(new T.CylinderGeometry(.13, .22, 1, 6), new T.MeshLambertMaterial({ color: '#846b4e' }), trees.length);
  const leaves = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), new T.MeshLambertMaterial({ flatShading: true }), trees.length * 2);
  const obj = new T.Object3D(), greens = ['#76965e', '#87a361', '#648b66', '#a2ad6b'];
  trees.forEach(([x, z, h], i) => {
    obj.position.set(x, h * .25, z); obj.scale.set(1, h * .5, 1); obj.updateMatrix(); trunks.setMatrixAt(i, obj.matrix);
    for (let k = 0; k < 2; k++) {
      obj.position.set(x + (k ? h * .15 : 0), h * (k ? .8 : .59), z);
      obj.rotation.y = rand() * Math.PI;
      obj.scale.set(h * (k ? .24 : .34), h * (k ? .22 : .32), h * .3); obj.updateMatrix();
      leaves.setMatrixAt(i * 2 + k, obj.matrix); leaves.setColorAt(i * 2 + k, new T.Color(greens[Math.floor(rand() * greens.length)]));
    }
  });
  leaves.castShadow = trunks.castShadow = true;
  scene.add(trunks, leaves);
}

export function createLandscapeSkeleton(scene, renderer, map, satellite, arrival) {
  const {features}=map,{canvas,texture}=createLandscapeSurface(scene,renderer,map,satellite,arrival);
  const skeleton=drawSkeletonBuildings(scene,features);
  drawTrees(scene,map,readWalkways(map),randomSource(91));
  return {
    canvas,
    skeleton,
    ready:false,
    setSatellite(enabled) {
      paintMap(canvas,map,enabled?satellite:null,arrival);
      texture.needsUpdate=true;
    }
  };
}

export async function completeLandscape(scene,map,heritageAssets,landscape,{yieldFrame,onProgress=()=>{}}={}) {
  const {features}=map,groups=new Map(),rand=randomSource(91);
  function group(color, g) {
    if (!groups.has(color)) groups.set(color, []);
    g.deleteAttribute('uv');
    groups.get(color).push(g);
  }
  for (const f of features.filter(f => f.kind === 'building')) {
    if (drawHeritage(f, scene, heritageAssets)) {
      const placeholder=landscape.skeleton.getObjectByName(f.id);
      if(placeholder){
        placeholder.geometry.dispose();
        landscape.skeleton.remove(placeholder);
      }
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
    stage=village.next();
    if(!stage.done){
      onProgress(stage.value);
      if(yieldFrame) await yieldFrame();
    }
  } while(!stage.done);
  for (const [color, geometries] of groups) {
    const mesh = new T.Mesh(mergeGeometries(geometries), new T.MeshLambertMaterial({ color, side: T.DoubleSide }));
    mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
    geometries.forEach(g => g.dispose());
  }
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
