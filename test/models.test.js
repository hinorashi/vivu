import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { createBuilding } from '../src/models/buildings.js';
import { createBanyan, createBonsai, createFlowerBed, createFountain, createGate, createKiosk, createPitch, createVillageWell, gateBlocks, starPoints } from '../src/models/scenery.js';
import { tourOpener } from '../src/tour-link.js';
import { createGroundGeometry, createPond } from '../src/models/water.js';
import { createFountainGarden } from '../src/models/fountain-garden.js';
import { createGardenTree, gardenTreeSpecies } from '../src/models/garden-trees.js';
import { wind } from '../src/models/scenery.js';
import { inside, readMap, selectCanopy, unproject } from '../src/map.js';
import { readPlaces } from '../src/places.js';
import { drawHeritage, drawVillage } from '../src/heritage.js';
import { fountainSite, gardenPlants, shopSites, stadiumSite, villageHouses, wellSite } from '../src/village-layout.js';

const map=readMap(JSON.parse(readFileSync(new URL('../lang-sen.geo.json',import.meta.url))));
function assets() {
  const material=new T.MeshLambertMaterial(), panel=new T.Group(), pot=new T.Group();
  panel.add(new T.Mesh(new T.BoxGeometry(),material));
  pot.add(new T.Mesh(new T.BoxGeometry(),material));
  return {panel,pot,thatch:material,bamboo:material,tile:material};
}

test('building factories can be placed independently while sharing imported model geometry',()=>{
  const resources=assets();
  const first=createBuilding('thatch',14,7,resources), second=createBuilding('thatch',14,7,resources);
  const before=new T.Box3().setFromObject(second);
  first.position.set(80,0,-40); first.rotation.y=Math.PI/3;
  assert.ok(new T.Box3().setFromObject(second).equals(before));
  assert.ok(new T.Box3().setFromObject(first).min.x>60);
  assert.equal(first.getObjectByName('bamboo-screen').children[0].geometry,resources.panel.children[0].geometry);
  assert.equal(second.getObjectByName('bamboo-screen').children[0].geometry,resources.panel.children[0].geometry);
  assert.equal(resources.panel.position.length(),0);
  const small=new T.Box3().setFromObject(createBuilding('kitchen',9,5,resources));
  assert.ok(small.max.x-small.min.x<11 && small.max.z-small.min.z<7);
  assert.throws(()=>createBuilding('unknown',14,7,resources),/không hợp lệ/);
});

test('well is a sunken bowl, and the same footprint cuts the ground and blocks walking',()=>{
  const feature=map.features.find(f=>f.id===wellSite.id);
  const ground=new T.Mesh(createGroundGeometry(map,[feature.points[0]]),new T.MeshBasicMaterial({side:T.DoubleSide}));
  const ray=new T.Raycaster(new T.Vector3(wellSite.center[0],10,wellSite.center[1]),new T.Vector3(0,-1,0));
  assert.equal(ray.intersectObject(ground).length,0);
  ray.ray.origin.x+=wellSite.radius+1;
  assert.ok(ray.intersectObject(ground).length>0);
  assert.equal(map.canWalk(...wellSite.center),false);
  assert.ok(map.canWalk(...wellSite.eye));
  const bounds=new T.Box3().setFromObject(createVillageWell(wellSite.radius));
  assert.ok(bounds.min.y< -3 && bounds.max.y<.1);
  assert.match(readPlaces(map).find(p=>p.id===wellSite.id).note,/ước tính/);
});

test('excavated ground preserves the registered north-up map UVs',()=>{
  const hole=map.features.find(f=>f.id===wellSite.id).points[0];
  const g=createGroundGeometry(map,[hole]), position=g.attributes.position, uv=g.attributes.uv;
  for (let i=0;i<position.count;i++) {
    assert.ok(Math.abs(uv.getX(i)-(position.getX(i)-map.left)/(map.right-map.left))<1e-6);
    assert.ok(Math.abs(uv.getY(i)-(map.bottom-position.getZ(i))/(map.bottom-map.top))<1e-6);
  }
});

test('fountain pond is excavated, walk-blocked and has a visible animated surface and spray',()=>{
  const feature=map.features.find(f=>f.id===fountainSite.pond);
  assert.equal(feature.excavation,true);
  const ground=new T.Mesh(createGroundGeometry(map,map.features.filter(f=>f.excavation).map(f=>f.points[0])),
    new T.MeshBasicMaterial({side:T.DoubleSide}));
  const ray=new T.Raycaster(new T.Vector3(...[fountainSite.center[0],10,fountainSite.center[1]]),new T.Vector3(0,-1,0));
  assert.equal(ray.intersectObject(ground).length,0);
  assert.equal(map.canWalk(...fountainSite.center),false);
  assert.ok(map.canWalk(...fountainSite.eye));
  const garden=createFountainGarden(17.5,18);
  assert.ok(new T.Box3().setFromObject(garden).min.y<-.9);
  const water=garden.getObjectByName('water'), jets=garden.getObjectByName('jets');
  assert.ok(water && jets.isPoints);
  assert.equal(jets.material.uniforms.uFountainTime,wind);
  assert.ok(jets.geometry.getAttribute('phase').count>300);
  const shader={uniforms:{},vertexShader:'#include <common>\n#include <begin_vertex>',
    fragmentShader:'#include <common>\n#include <color_fragment>'};
  water.material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.uFountainTime,wind);
  assert.match(shader.vertexShader,/uFountainTime/);
  assert.throws(()=>createFountainGarden(0,18),/không hợp lệ/);
});

test('lush fountain planting is dense, reproducible and leaves the ornamental basins clear',()=>{
  const garden=createFountainGarden(17.5,18,{planting:'lush'});
  const leaves=garden.getObjectByName('lotus-leaves'), flowers=garden.getObjectByName('lotus-flowers');
  const leafCount=leaves.children.reduce((sum,m)=>sum+m.geometry.attributes.position.count/30,0);
  const centres=flowers.children.find(m=>m.material.color.getHexString()==='e3bd5a');
  assert.ok(leafCount>=600 && centres.geometry.attributes.position.count/60>=180);
  const same=createFountainGarden(17.5,18,{planting:'lush'});
  const different=createFountainGarden(17.5,18,{planting:'lush',seed:714});
  assert.deepEqual(leaves.children[0].geometry.attributes.position.array,
    same.getObjectByName('lotus-leaves').children[0].geometry.attributes.position.array);
  assert.notDeepEqual(leaves.children[0].geometry.attributes.position.array,
    different.getObjectByName('lotus-leaves').children[0].geometry.attributes.position.array);
  const outer=8.75*.78, inner=outer*.26;
  for (const mesh of leaves.children) {
    const p=mesh.geometry.attributes.position;
    for (let i=0;i<p.count;i++) {
      const x=Math.abs(p.getX(i)), z=Math.abs(p.getZ(i)), t=(Math.max(x,z)-inner)/(outer-inner);
      assert.ok(x<8.75-.25 && z<9-.25);
      assert.ok(Math.hypot(x,z)>inner);
      if (t>=0 && t<=1) assert.ok(Math.min(x,z)>outer*.32*Math.sin(Math.PI*t));
    }
  }
});

test('species tree factories render at varied heights and their reused placements avoid paths and obstacles',()=>{
  for (const species of gardenTreeSpecies) {
    for (const height of [4,11]) {
      const tree=createGardenTree(species,height);
      const bounds=new T.Box3().setFromObject(tree);
      assert.ok(Math.abs(bounds.min.y)<1e-6 && Math.abs(bounds.max.y-height)<1e-6,species);
      assert.ok(bounds.max.x-bounds.min.x>height*.4,species);
    }
  }
  assert.throws(()=>createGardenTree('unknown'),/không hợp lệ/);
  assert.throws(()=>createGardenTree('bang',NaN),/không hợp lệ/);
  const ids=new Set(fountainSite.trees.map(t=>t.id));
  const obstacles=map.features.filter(f=>['building','water','barrier'].includes(f.kind)&&!ids.has(f.id));
  const plantingMap={...map,canWalk:(x,z)=>!obstacles.some(f=>inside([x,z],f.points[0]))};
  const candidates=fountainSite.trees.map(t=>[...unproject(t.position),t.height]);
  assert.equal(selectCanopy(plantingMap,candidates,gardenPlants.map(p=>[...p.position,p.height])).length,candidates.length);
  const radii=fountainSite.trees.map(t=>Math.hypot(t.position[0]-fountainSite.center[0],t.position[1]-fountainSite.center[1]));
  assert.ok(Math.max(...radii)-Math.min(...radii)>15);
  const heights=fountainSite.trees.map(t=>t.height);
  assert.ok(Math.max(...heights)-Math.min(...heights)>6);
  for (const tree of fountainSite.trees) {
    assert.equal(map.canWalk(...tree.position),false,tree.id);
    const footprint=map.features.find(f=>f.id===tree.id).points[0];
    for (const corner of footprint) {
      assert.ok(!obstacles.some(f=>inside(corner,f.points[0])),tree.id);
    }
  }
  const oldDocument=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){}})})};
  try {
    const scene=new T.Scene();
    drawVillage(scene,map,assets());
    for (const tree of fountainSite.trees) {
      const model=scene.getObjectByName(tree.id);
      assert.ok(model,tree.id);
      assert.ok(Math.abs(new T.Box3().setFromObject(model).max.y-tree.height)<1e-5,tree.id);
    }
    const first=fountainSite.trees[0], reused=fountainSite.trees.find((t,i)=>i>0&&t.species===first.species&&t.seed===first.seed);
    assert.equal(scene.getObjectByName(first.id).children[0].geometry,scene.getObjectByName(reused.id).children[0].geometry);
  } finally {
    if (oldDocument===undefined) delete globalThis.document;
    else globalThis.document=oldDocument;
  }
});

test('pond factories retain islands and keep lotus geometry inside a non-origin shoreline',()=>{
  const rings=[
    [[22,32],[38,32],[38,48],[22,48],[22,32]],
    [[28,38],[32,38],[32,42],[28,42],[28,38]]
  ];
  const pond=createPond(rings,{lotus:true});
  const ray=new T.Raycaster(new T.Vector3(30,10,40),new T.Vector3(0,-1,0));
  assert.equal(ray.intersectObject(pond,true).length,0);
  let vertices=0;
  pond.traverse(object=>{
    if (!object.isMesh) return;
    const p=object.geometry.attributes.position;
    vertices+=p.count;
    for (let i=0;i<p.count;i++) {
      const x=p.getX(i), z=p.getZ(i);
      assert.ok(x>=22-1e-5 && x<=38+1e-5 && z>=32-1e-5 && z<=48+1e-5);
      assert.ok(!(x>28+1e-5 && x<32-1e-5 && z>38+1e-5 && z<42-1e-5));
    }
  });
  assert.ok(vertices>100);
});

test('memorial-complex modules: new variants keep old styles, gate opens in the middle', () => {
  const oldDocument=globalThis.document, labels=[];
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(text){labels.push(text);},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){}})})};
  try {
    const resources=assets();
    for (const style of ['memorial','memorial-v2','baiduong','trungbay','thatch','kitchen']) {
      assert.ok(new T.Box3().setFromObject(createBuilding(style,20,12,resources)).max.y>4,style);
    }
    const v2=new T.Box3().setFromObject(createBuilding('memorial-v2',21,14,resources));
    assert.ok(v2.max.y>new T.Box3().setFromObject(createBuilding('memorial',21,14,resources)).max.y);
    const gate=createGate(resources), box=new T.Box3().setFromObject(gate);
    assert.ok(box.max.x-box.min.x>24 && box.max.y>7);
    assert.ok(gate.getObjectByName('gate-roof') && gate.getObjectByName('side-roof'));
    assert.ok(Math.min(...gateBlocks.map(([x,,w])=>Math.abs(x)-w/2))>1.9);
    createFlowerBed(); createBonsai(resources);
    const bed=createFlowerBed(), flag=bed.getObjectByName('flag'), size=new T.Box3().setFromObject(flag).getSize(new T.Vector3());
    assert.ok(Math.abs(size.y/size.x-2/3)<1e-6 && bed.getObjectByName('sign').rotation.x===-1);
    for (const text of ['KHÔNG CÓ GÌ QUÝ HƠN','LÀNG SEN QUÊ BÁC','NHÀ TƯỞNG NIỆM','NHÀ TRƯNG BÀY']) assert.ok(labels.includes(text),text);
    assert.throws(()=>createGate({}),/Thiếu/);
    assert.throws(()=>createBonsai({}),/Thiếu/);
  } finally {
    if (oldDocument===undefined) delete globalThis.document;
    else globalThis.document=oldDocument;
  }
});

test('Làng Sen cluster: VR360-placed houses render on their own footprints, clear of each other and the eye points', () => {
  const oldDocument=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})};
  try {
    const resources=assets(), scene=new T.Scene();
    for (const style of ['ngoi-tre','nha-go','loren','lao','den']) {
      assert.ok(new T.Box3().setFromObject(createBuilding(style,10,5,resources)).max.y>3,style);
      assert.throws(()=>createBuilding(style,10,5),/Thiếu/);
    }
    for (const h of villageHouses) {
      const f=map.features.find(f=>f.id===h.id);
      assert.ok(drawHeritage(f,scene,resources),h.id);
      assert.ok(!map.canWalk(...h.center) && map.canWalk(...h.eye),h.id);
    }
    assert.ok(drawHeritage(map.features.find(f=>f.id==='way/428165593'),scene,resources));
    const boxes=villageHouses.map(h=>new T.Box3().setFromObject(scene.getObjectByName(h.id)));
    boxes.forEach((a,i)=>boxes.slice(i+1).forEach((b,j)=>assert.ok(!a.intersectsBox(b),`${villageHouses[i].id} / ${villageHouses[i+j+1].id}`)));
    assert.ok(!map.canWalk(...stadiumSite.banyan) && new T.Box3().setFromObject(createBanyan()).max.y>10);
    const pitch=new T.Box3().setFromObject(createPitch(56,34)).getSize(new T.Vector3());
    assert.ok(Math.abs(pitch.x-56)<.2 && pitch.y<3);
    const jet=createFountain(5,false), basin=createFountain(5);
    assert.ok(basin.children.length>jet.children.length);
  } finally {
    if (oldDocument===undefined) delete globalThis.document;
    else globalThis.document=oldDocument;
  }
});

test('kiosk modules render on the mapped shops, with distinct signs and a clear destination',()=>{
  const oldDocument=globalThis.document, labels=[];
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(text){labels.push(text);}})})};
  try {
    const resources=assets(), scene=new T.Scene();
    for (const shop of shopSites) {
      const f=map.features.find(f=>f.id===shop.id);
      assert.ok(drawHeritage(f,scene,resources));
      assert.ok(scene.getObjectByName(`${shop.id}/kiosk-roof`));
      assert.ok(labels.includes(shop.label));
    }
    const stop=readPlaces(map).find(p=>p.id==='way/428165589');
    assert.equal(map.canWalk(...stop.anchor),false);
    assert.ok(map.canWalk(...stop.eye));
    assert.throws(()=>createKiosk(7,5,'shop',{}),/Thiếu/);
  } finally {
    if (oldDocument===undefined) delete globalThis.document;
    else globalThis.document=oldDocument;
  }
});

test('Vietnamese flag star: centred, tip radius = 1/5 flag length, one tip straight up',()=>{
  const points=starPoints(384,256,768/5), tips=points.filter((_,i)=>i%2===0);
  for (const [x,y] of tips) assert.ok(Math.abs(Math.hypot(x-384,y-256)-153.6)<1e-9);
  assert.ok(Math.abs(points[0][0]-384)<1e-9 && points[0][1]<256);
  const inner=Math.hypot(points[1][0]-384,points[1][1]-256)/153.6;
  assert.ok(Math.abs(inner-.381966)<1e-5);
});

test('VR360 opener reuses one tab and always sends a new hash so the tour jumps',()=>{
  const tab={closed:false,location:{href:''},focus(){}}, calls=[];
  const open=tourOpener((url,name)=>{calls.push([url,name]);return tab;});
  const base='https://vr360.com.vn/projects/ditich-langkimlien-vr360/';
  open(base+'#node60'); open(base+'#node60'); open(base+'#node9');
  assert.deepEqual(calls,[[base+'#node60','vivu-vr360']]);
  assert.equal(tab.location.href,base+'#node9,vivu2');
  tab.closed=true; open(base+'#node47');
  assert.equal(calls.length,2);
});