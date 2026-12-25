import * as T from 'three';
import { roadWidth } from './map.js';
import { readLandscapeTrees as readTreeList } from './landscape-trees.js';
import canopy from '../assets/canopy.json';
import { paintArrival } from './arrival.js';
import { readWalkways } from './walkways.js';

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
    c.lineWidth = (Number.parseFloat(f.width) || roadWidth(f.highway)) + (outline ? .7 : 0);
    c.stroke();
  }
  for (const f of features.filter(f => f.kind === 'building')) {
    c.beginPath(); path(f.points[0]); c.fillStyle = '#a48262'; c.fill();
  }
  c.globalAlpha = 1;
  paintArrival(c, arrival);
}

function createGroundGeometry(bounds, holes) {
  const {left,right,top,bottom}=bounds;
  const shape=new T.Shape([[left,top],[right,top],[right,bottom],[left,bottom]].map(([x,z])=>new T.Vector2(x,-z)));
  shape.holes=holes.map(ring=>new T.Path(ring.map(([x,z])=>new T.Vector2(x,-z))));
  const geometry=new T.ShapeGeometry(shape).rotateX(-Math.PI/2);
  const position=geometry.attributes.position,uv=geometry.attributes.uv;
  for(let i=0;i<position.count;i++)
    uv.setXY(i,(position.getX(i)-left)/(right-left),(bottom-position.getZ(i))/(bottom-top));
  return geometry;
}

function createLandscapeSurface(scene, renderer, map, satellite, arrival) {
  const {left,right,top,bottom,features}=map;
  if(map.bbox.some((value,i)=>value!==canopy.bbox[i])
    ||satellite.naturalWidth!==canopy.rgbSize[0]||satellite.naturalHeight!==canopy.rgbSize[1]){
    throw new Error('Ảnh vệ tinh và bản đồ không cùng phạm vi hoặc kích thước đã đăng ký.');
  }
  const canvas=document.createElement('canvas');
  const scale=Math.min(4096,renderer.capabilities.maxTextureSize)/Math.max(right-left,bottom-top);
  canvas.width=Math.round((right-left)*scale);
  canvas.height=Math.round((bottom-top)*scale);
  paintMap(canvas,map,satellite,arrival);
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  const ground=new T.Mesh(createGroundGeometry(map,features.filter(f=>f.excavation).map(f=>f.points[0])),
    new T.MeshLambertMaterial({map:texture}));
  ground.receiveShadow=true;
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

// Cây cảnh quan chung (không phải vật thể bố trí): cây OSM, tán suy luận từ ảnh vệ tinh và cây Live Editor trồng thêm.
// Cây OSM/tán có id ổn định để Live Editor nhổ (ẩn `landscapeTreeHideId(id)`) mà không xáo trộn cây khác.
export function readLandscapeTrees(map,walkways=readWalkways(map),{includeHidden=false}={}) {
  return readTreeList(map,canopy.crowns,{walkways,includeHidden});
}

function drawTrees(scene,map,walkways,rand) {
  const sites=readLandscapeTrees(map,walkways),trees=sites.map(tree=>[...tree.position,tree.height]);
  const trunks=new T.InstancedMesh(new T.CylinderGeometry(.13,.22,1,6),
    new T.MeshLambertMaterial({color:'#846b4e'}),trees.length);
  const leaves=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),
    new T.MeshLambertMaterial({flatShading:true}),trees.length*2);
  const object=new T.Object3D(),greens=['#76965e','#87a361','#648b66','#a2ad6b'];
  trees.forEach(([x,z,h],i)=>{
    object.position.set(x,h*.25,z);object.scale.set(1,h*.5,1);object.updateMatrix();trunks.setMatrixAt(i,object.matrix);
    const variant=sites[i].variant??'round';
    for(let k=0;k<2;k++){
      if(variant==='broad'){
        object.position.set(x+(k?h*.2:-h*.18),h*(k?.61:.56),z);
        object.scale.set(h*(k?.4:.43),h*.22,h*(k?.28:.32));
      }else if(variant==='slim'){
        object.position.set(x+(k?h*.05:0),h*(k?.76:.53),z);
        object.scale.set(h*(k?.17:.2),h*(k?.3:.38),h*(k?.17:.2));
      }else{
        object.position.set(x+(k?h*.15:0),h*(k?.8:.59),z);
        object.scale.set(h*(k?.24:.34),h*(k?.22:.32),h*.3);
      }
      object.rotation.y=rand()*Math.PI;
      object.updateMatrix();
      leaves.setMatrixAt(i*2+k,object.matrix);
      leaves.setColorAt(i*2+k,new T.Color(greens[Math.floor(rand()*greens.length)]));
    }
  });
  leaves.castShadow=trunks.castShadow=true;
  trunks.name='tree-trunks';leaves.name='tree-crowns';
  trunks.userData.treeIds=sites.map(tree=>tree.id);
  scene.add(trunks,leaves);
}

export function createLandscapeSkeleton(scene,renderer,map,satellite,arrival) {
  const {features}=map,{canvas,texture}=createLandscapeSurface(scene,renderer,map,satellite,arrival);
  const skeleton=drawSkeletonBuildings(scene,features);
  drawTrees(scene,map,readWalkways(map),randomSource(91));
  return {
    canvas,
    skeleton,
    ready:false,
    setSatellite(enabled){
      paintMap(canvas,map,enabled?satellite:null,arrival);
      texture.needsUpdate=true;
    },
    // Live Editor vẽ lại nền khi đường/lối đi thay đổi mà không dựng lại cả cảnh.
    repaint(nextMap,nextArrival=arrival,enabled=true){
      paintMap(canvas,nextMap,enabled?satellite:null,nextArrival);
      texture.needsUpdate=true;
    }
  };
}
