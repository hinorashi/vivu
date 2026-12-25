import { createBuilding, createFootprintBuilding } from './models/buildings.js';
import { createBamboo, createKiosk, createPalm, createPitch, createSign, createVillageWell } from './models/scenery.js';
import { createBanyanV2 } from './models/banyan-v2.js';
import { createCourtyardBanyan } from './models/courtyard-banyan.js';
import { createCourtLamp, createCourtPlanter, createGardenBorder, createMemorialFence, createMemorialFlowerBed, createMemorialGate, memorialFenceDepth } from './models/memorial-garden.js';
import { createFountainGarden } from './models/fountain-garden.js';
import { createGardenTree } from './models/garden-trees.js';
import { createEntranceProp } from './models/entrance-garden.js';
import { createCourtyardDetail } from './models/courtyard-details.js';
import { createPond } from './models/water.js';
import { createLitterBin, createPondLawn, createPondRail } from './models/pond-garden.js';
import { createVillageFence, createVillageSign, villageFenceDepth } from './models/village-garden.js';
import { createWalkwayPaving } from './models/paving.js';
import { createVehicle, vehicleSizes } from './models/vehicles.js';
import { readWalkways } from './walkways.js';
import { inside } from './polygon.js';
import { readRingCircle, readRingRectangle } from './scene-edits-domain.js';
import { centerSite, courtyardBanyan, entranceGarden, fountainSite, gardenPlants, lotusSite, memorialGarden, neighborhoodGardens, onAxis, parkingSites, sacHouse, shopPlacement, shopSites, stadiumSite, villageHouses, wellSite } from './village-layout.js';

// [style, eyeX, eyeZ]: the facade turns toward the eye point.
const court=onAxis(23);
const halls = {
  'model/dinh':['dinh',29,-72],
  'model/nhatho':['nhatho',-144,-257],
  'model/vanhoa':['vanhoa',373,395],
  'model/nha-cu-sac':['thatch',...sacHouse.eye],
  'way/428165580':['memorial-v2',-1,-63],
  'way/241936043':['baiduong',...court],
  'way/428165586':['trungbay',...court],
  'way/428165582':['trungbay',...court],
  // Lao memorial house (StarGlobal map point 9, VR360 nodes 164–173); faces the plaza path.
  'way/428165593':['lao',5,95],
  ...Object.fromEntries(villageHouses.map(h=>[h.id,[h.style,...h.eye]]))
};
// Mặt bằng OSM là nguồn vị trí. Kiến trúc được phỏng dựng từ VR360: node55–56
// cho phòng tiếp khách và hội trường, node80 cho khu đăng ký, node67 cho dịch vụ bãi xe và
// node164–173 cho cụm lưu niệm. Mặt tiền, kích thước chi tiết và bố trí bên trong
// chưa được đo đạc; các quầy không có tên hoặc công năng chứng minh được chỉ là minh họa.
const footprintHalls={
  'way/428165577':'reception-hall',
  'way/428165576':'memorial-annex',
  'way/428165579':'registration-hall',
  'way/428165592':'service-house',
  'way/428165595':'parking-office',
  'way/428165581':'service-kiosk',
  'way/428165583':'service-kiosk',
  'way/428165585':'service-kiosk',
  'way/428165587':'service-kiosk',
  'way/428165591':'service-kiosk'
};

function place(model,id,scene,x,z,yaw=0) {
  model.traverse(object=>{if(object.name) object.name=`${id}/${object.name}`;});
  model.name=id; model.position.set(x,0,z); model.rotation.y=yaw;
  scene.add(model);
}

function featureRect(map,id,fallback) {
  const feature=map.features.find(item=>item.id===id);
  return feature ? readRingRectangle(feature.points[0]) ?? fallback : fallback;
}

function treeRect(map,tree,fallbackDiameter) {
  const fallback={center:tree.position,width:fallbackDiameter,depth:fallbackDiameter,yaw:0};
  return featureRect(map,tree.id,fallback);
}

function placeTree(model,map,tree,diameter,scene) {
  const rect=treeRect(map,tree,diameter),factor=(rect.width+rect.depth)/2/diameter;
  model.scale.x*=factor;
  model.scale.z*=factor;
  place(model,tree.id,scene,...rect.center,tree.yaw??rect.yaw);
}

export function drawHeritage(f, scene, assets) {
  const shop=shopSites.find(s=>s.id===f.id), hall=halls[f.id];
  const footprintStyle=footprintHalls[f.id];
  if(footprintStyle){
    const ring=f.points[0],center=ring.slice(0,-1).reduce(
      (sum,p)=>[sum[0]+p[0]/(ring.length-1),sum[1]+p[1]/(ring.length-1)],[0,0]
    );
    const local=ring.map(([x,z])=>[x-center[0],z-center[1]]);
    place(createFootprintBuilding(footprintStyle,local,assets),f.id,scene,...center);
    return true;
  }
  if (!shop && !hall) return false;
  if (shop) {
    const {center:[cx,cz],width,depth,yaw}=shopPlacement(f);
    place(createKiosk(width,depth,shop.label,assets),f.id,scene,cx,cz,yaw);
    return true;
  }
  const corners=f.points[0].slice(0,4);
  const [a,b,c,d]=corners;
  const cx=(a[0]+b[0]+c[0]+d[0])/4, cz=(a[1]+b[1]+c[1]+d[1])/4;
  const width=Math.hypot(b[0]-a[0],b[1]-a[1]), depth=Math.hypot(c[0]-b[0],c[1]-b[1]);
  const [eyeX,eyeZ]=hall.slice(1);
  let yaw=Math.atan2(a[1]-b[1],b[0]-a[0]);
  if ((eyeX-cx)*Math.sin(yaw)+(eyeZ-cz)*Math.cos(yaw)<0) yaw+=Math.PI;
  const model=createBuilding(hall[0],width,depth,assets);
  place(model,f.id,scene,cx,cz,yaw);
  return true;
}

export function* drawVillageStages(scene,map,assets) {
  const walkways=readWalkways(map);
  scene.add(createWalkwayPaving(walkways));
  for(const [siteIndex,site] of parkingSites.entries()){
    for(const lawn of site.lawns) {
      const rect=featureRect(map,lawn.id,lawn);
      place(createPondLawn(rect.width,rect.depth,lawn.seed),lawn.id,scene,...rect.center,rect.yaw);
    }
    for(const tree of site.trees) {
      placeTree(createGardenTree(tree.species,tree.height,tree.seed),map,tree,.9,scene);
    }
    for(const vehicle of site.parked) {
      const fallback={center:vehicle.center,yaw:vehicle.yaw,
        width:vehicleSizes[vehicle.variant][0]+.8,depth:vehicleSizes[vehicle.variant][1]+.4};
      const rect=featureRect(map,vehicle.id,fallback),model=createVehicle(vehicle.variant,assets);
      model.scale.x*=Math.max(.1,(rect.width-.8)/vehicleSizes[vehicle.variant][0]);
      model.scale.z*=Math.max(.1,(rect.depth-.4)/vehicleSizes[vehicle.variant][1]);
      place(model,vehicle.id,scene,...rect.center,rect.yaw);
    }
    if(siteIndex===0)yield 'Bãi gửi xe phía tây, xe đỗ và thảm cỏ';
    else yield 'Bãi xe Làng Sen, hàng cây và các ô đỗ';
  }
  const {gate,flowerBed}=centerSite;
  place(createMemorialGate(),gate.id,scene,...gate.center,gate.yaw);
  place(createMemorialFlowerBed(flowerBed.width,flowerBed.depth),flowerBed.id,scene,...flowerBed.center,flowerBed.yaw);
  const courtyardRect=featureRect(map,courtyardBanyan.id,{...courtyardBanyan,width:courtyardBanyan.size,depth:courtyardBanyan.size});
  const courtyardModel=createCourtyardBanyan((courtyardRect.width+courtyardRect.depth)/2,courtyardBanyan.seed);
  place(courtyardModel,courtyardBanyan.id,scene,...courtyardRect.center,courtyardRect.yaw);
  yield 'Cổng, sân tưởng niệm và cây đa';
  for (const fence of memorialGarden.fences) {
    const rect=featureRect(map,fence.id,{...fence,width:fence.length,depth:memorialFenceDepth});
    place(createMemorialFence(rect.width),fence.id,scene,...rect.center,rect.yaw);
  }
  for (const border of map.features.filter(f=>f.id.startsWith('model/court-border/'))) {
    place(createGardenBorder(border.length),border.id,scene,...border.center,border.yaw);
  }
  const planterModels=new Map();
  for (const planter of memorialGarden.planters) {
    if (!planterModels.has(planter.kind)) planterModels.set(planter.kind,createCourtPlanter(planter.kind));
    const model=planterModels.get(planter.kind).clone(true); model.scale.setScalar(planter.scale);
    place(model,planter.id,scene,...planter.center,planter.yaw);
  }
  for (const prop of memorialGarden.props) {
    place(prop.kind==='lamp'?createCourtLamp():createEntranceProp(prop.kind),
      prop.id,scene,...prop.center,prop.yaw);
  }
  yield 'Tường rào, bồn cây và đèn sân';
  const detailModels=new Map();
  for (const detail of memorialGarden.details) {
    const key=`${detail.kind}/${detail.species||''}/${detail.height||''}/${detail.seed||''}`;
    if (!detailModels.has(key)) detailModels.set(key,createCourtyardDetail(detail.kind,detail));
    place(detailModels.get(key).clone(true),detail.id,scene,...detail.center,detail.yaw);
  }
  yield 'Chi tiết cảnh quan sân chính';
  for (const f of map.features.filter(f=>f.kind==='water'&&!f.excavation)) {
    const ring=f.points[0], cx=ring.reduce((s,p)=>s+p[0]/ring.length,0), cz=ring.reduce((s,p)=>s+p[1]/ring.length,0);
    const rings=f.points.map(r=>r.map(([x,z])=>[x-cx,z-cz]));
    const meadow=lotusSite.ponds.includes(f.id),lotus=meadow||['way/428166830','way/428166826'].includes(f.id);
    place(createPond(rings,{lotus,lotusStyle:meadow?'meadow':lotus?'detailed':'classic'}),`${f.id}/pond`,scene,cx,cz);
  }
  for(const rail of map.features.filter(f=>f.id.startsWith('model/lotus-rail/'))){
    const rect=readRingRectangle(rail.points[0]);
    place(createPondRail(Math.max(.1,(rect?.width??rail.length)-.18)),rail.id,scene,
      ...(rect?.center??rail.center),rect?.yaw??rail.yaw);
  }
  for(const lawn of lotusSite.lawns) {
    const rect=featureRect(map,lawn.id,lawn),c=Math.cos(rect.yaw),s=Math.sin(rect.yaw);
    const canPlant=(x,z)=>!walkways.contains(rect.center[0]+x*c+z*s,rect.center[1]-x*s+z*c);
    place(createPondLawn(rect.width,rect.depth,lawn.seed,canPlant),lawn.id,scene,...rect.center,rect.yaw);
  }
  const pondProps=new Map();
  for(const prop of lotusSite.props){
    const key=`${prop.kind}/${prop.label||''}`;
    if(!pondProps.has(key))pondProps.set(key,prop.kind==='bin'?createLitterBin():createEntranceProp(prop.kind,prop.label));
    place(pondProps.get(key).clone(true),prop.id,scene,...prop.center,prop.yaw);
  }
  yield 'Ao sen, lan can và bãi cỏ';
  place(createVillageWell(wellSite.radius),wellSite.id,scene,...wellSite.center);
  place(createSign('GIẾNG CỐC\nPhỏng dựng · vị trí ước tính'),`${wellSite.id}/board`,scene,
    wellSite.center[0]-4,wellSite.center[1]-5.5);
  for(const [gardenIndex,garden] of neighborhoodGardens.entries()){
    for(const [index,fence] of garden.fences.entries()){
      const rect=featureRect(map,fence.id,{
        ...fence,width:fence.length+.2,depth:villageFenceDepth[fence.style]
      });
      const model=createVillageFence(Math.max(.2,rect.width-.2),fence.style,31+gardenIndex*100+index);
      place(model,fence.id,scene,...rect.center,rect.yaw);
    }
    for(const sign of garden.signs){
      place(createVillageSign(sign.kind,sign.label),sign.id,scene,...sign.center,sign.yaw);
    }
    for(const tree of garden.trees){
      const model=tree.kind==='bamboo'?createBamboo(tree.height):createGardenTree(tree.species,tree.height,tree.seed);
      model.userData.confidence=tree.confidence;
      placeTree(model,map,tree,tree.kind==='bamboo'?1.25:.9*tree.height/8,scene);
    }
  }
  yield 'Lối Giếng Cốc tới nhà cụ Nguyễn Sinh Sắc';
  const banyan=map.features.find(feature=>feature.id==='model/cay-da'),circle=readRingCircle(banyan?.points[0]??[]);
  const banyanModel=createBanyanV2(),banyanScale=(circle?.radius??stadiumSite.banyanRadius)/stadiumSite.banyanRadius;
  banyanModel.scale.set(banyanScale,1,banyanScale);
  place(banyanModel,'model/cay-da',scene,...(circle?.center??stadiumSite.banyan),.35);
  const {pitch}=stadiumSite;
  const pitchRect=featureRect(map,pitch.id,{...pitch,width:pitch.length,depth:pitch.width});
  place(createPitch(pitchRect.width,pitchRect.depth),pitch.id,scene,...pitchRect.center,pitchRect.yaw);
  const pond=map.features.find(f=>f.id===fountainSite.pond), [a,b,c,d]=pond.points[0];
  const width=Math.hypot(b[0]-a[0],b[1]-a[1]), depth=Math.hypot(c[0]-b[0],c[1]-b[1]);
  const center=[(a[0]+b[0]+c[0]+d[0])/4,(a[1]+b[1]+c[1]+d[1])/4];
  place(createFountainGarden(width,depth,{planting:'lotus-v2',paving:'ivory'}),fountainSite.id,scene,...center,Math.atan2(a[1]-b[1],b[0]-a[0]));
  yield 'Giếng Cốc, sân vận động và đài phun nước';
  for (const prop of entranceGarden.props) {
    place(createEntranceProp(prop.kind,prop.label),prop.id,scene,...prop.center,prop.yaw);
  }
  const treeModels=new Map();
  for (const tree of fountainSite.trees.concat(entranceGarden.trees,memorialGarden.trees,lotusSite.trees)) {
    const key=`${tree.species}/${tree.seed}`;
    if (!treeModels.has(key)) treeModels.set(key,createGardenTree(tree.species,8,tree.seed));
    const model=treeModels.get(key).clone(true);
    model.scale.multiplyScalar(tree.height/8);
    placeTree(model,map,tree,.9*tree.height/8,scene);
  }
  yield 'Biển dẫn và cây cảnh lối vào';
  for (const [i,plant] of gardenPlants.entries()) {
    const id=`model/garden-trunk/${i}`,feature=map.features.find(item=>item.id===id),rect=feature&&readRingRectangle(feature.points[0]);
    const position=rect?.center??plant.position;
    if (map.features.some(f=>['building','water','barrier'].includes(f.kind)
      &&f.id!==id&&inside(position,f.points[0]))) {
      throw new Error(`Cây minh họa ${i} nằm trong nhà, ao hoặc vật cản khác.`);
    }
    const model=plant.kind==='palm'?createPalm(plant.height):createBamboo(plant.height);
    if(rect) {
      const base=plant.kind==='bamboo'?1.2:.44,factor=(rect.width+rect.depth)/2/base;
      model.scale.x*=factor;model.scale.z*=factor;
    }
    place(model,id,scene,...position,i*1.7);
  }
  place(createSign('LÀNG SEN\nLối tham quan · minh họa',2.4),'village/wayfinding',scene,-36,125,-Math.PI/2);
  return walkways;
}

export function drawVillage(scene,map,assets) {
  const stages=drawVillageStages(scene,map,assets);
  let next;
  do next=stages.next(); while(!next.done);
  return next.value;
}
