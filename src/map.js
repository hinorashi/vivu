import { centerSite, courtyardBanyan, entranceGarden, fountainSite, gardenPlants, lotusSite, memorialGarden, neighborhoodGardens, parkingSites, sacHouse, stadiumSite, villageHouses, wellSite } from './village-layout.js';
import { gardenBorderDepth, memorialFenceDepth, memorialGateBlocks } from './models/memorial-garden.js';
import { entrancePropSizes } from './models/entrance-garden.js';
import { courtyardDetailSizes } from './models/courtyard-details.js';
import { villageFenceDepth, villageSignSizes } from './models/village-garden.js';
import { litterBinSize, pondRailDepth } from './models/pond-garden.js';
import { vehicleSizes } from './models/vehicles.js';
import { inside } from './polygon.js';
import { editHouseEntrances, houseEntrances, houseHeightAt, housePoint } from './house-access.js';
import { applySceneEditsToFeatures, normalizeSceneEdits } from './scene-edits-domain.js';
export { inside } from './polygon.js';

// East is +X, south is +Z. One scene unit is one metre.
export const origin = [105.5554976, 18.6747468];
const metres = Math.PI * 6371008.8 / 180;
const east = metres * Math.cos(origin[1] * Math.PI / 180);
export const project = ([lon, lat]) => [(lon - origin[0]) * east, (origin[1] - lat) * metres];
export const unproject = ([x, z]) => [origin[0] + x / east, origin[1] - z / metres];
const roadWidths = { trunk: 11, secondary: 8, tertiary: 6.5, residential: 4.5, service: 3.2, footway: 1.8, path: 1.8, pedestrian: 3.2, track: 2.8 };
export const roadWidth = highway => roadWidths[highway] ?? 4;
export const heritagePins = { dinh: [105.555890, 18.675357], nhatho: [105.554022, 18.677194] };
export const meanPoint = points => [0, 1].map(i => points.reduce((sum, p) => sum + p[i], 0) / points.length);

export function readTreeSites(features) {
  const trees=[];
  for(const f of features) {
    if(f.kind==='tree')trees.push({id:f.id,position:f.points,height:f.height});
    if(f.kind==='trees')for(let i=1;i<f.points.length;i++) {
      const a=f.points[i-1],b=f.points[i],count=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/5));
      for(let j=0;j<count;j++)trees.push({id:`${f.id}/${i}/${j}`,height:f.height,
        position:a.map((v,k)=>v+(b[k]-v)*j/count)});
    }
  }
  return trees;
}

// `edits` là dữ liệu Live Editor (src/scene-edits.js); bỏ qua để đọc bản đồ gốc.
export function readMap(data, { edits } = {}) {
  const [west, south, east, north] = data.bbox;
  const [left, top] = project([west, north]), [right, bottom] = project([east, south]);
  let features = data.features.map(({ id, properties, geometry }) => ({
    id, ...properties,
    points: geometry.type === 'Polygon' ? geometry.coordinates.map(r => r.map(project))
      : geometry.type === 'LineString' ? geometry.coordinates.map(project) : project(geometry.coordinates)
  }));
  const yard = features.find(f => f.id === 'way/446762236');
  if (!yard) throw new Error('Thiếu khuôn viên Nhà văn hóa Kim Liên trên bản đồ.');
  const fountainPond = features.find(f => f.id === fountainSite.pond && f.kind === 'water');
  if (!fountainPond || fountainPond.points[0].length !== 5) throw new Error('Thiếu mặt bằng hồ phun nước.');
  fountainPond.excavation = true;
  const yardCenter = meanPoint(yard.points[0].slice(0, -1));
  function rect([x,z],yaw,w,d,[lx,lz]=[0,0]) {
    const c=Math.cos(yaw), s=Math.sin(yaw), cx=x+lx*c+lz*s, cz=z-lx*s+lz*c;
    return [[-1,1],[1,1],[1,-1],[-1,-1],[-1,1]].map(([a,b]) =>
      [cx+a*w/2*c+b*d/2*s,cz-a*w/2*s+b*d/2*c]);
  }
  for (const [kind,w,d,yaw,center] of [
    ['dinh',15,7,-1.9,project(heritagePins.dinh)],
    ['nhatho',13,6,.64,project(heritagePins.nhatho)],
    ['vanhoa',24,12,-Math.PI/2,yardCenter],
    ['nha-cu-sac',sacHouse.width,sacHouse.depth,sacHouse.yaw,sacHouse.center]
  ]) features.push({id:`model/${kind}`, kind:'building', points:[rect(center,yaw,w,d)]});
  for (const h of villageHouses) features.push({id:h.id,kind:'building',points:[rect(h.center,h.yaw,h.width,h.depth)]});
  for(const h of houseEntrances) {
    const feature=features.find(f=>f.id===h.id),w=h.width/2,d=h.depth/2,a=h.doorWidth/2;
    feature.blocking=[[
      [-w,d],[-a,d],[-a,h.back],[a,h.back],[a,d],[w,d],[w,-d],[-w,-d],[-w,d]
    ].map(([x,z])=>housePoint(h,x,z))];
  }
  for(const tree of readTreeSites(features)) {
    features.push({id:`model/tree-trunk/${tree.id}`,kind:'barrier',
      collisionHeight:tree.height,points:[rect(tree.position,0,.44,.44)]});
  }
  for(const [i,plant] of gardenPlants.entries()) {
    const diameter=plant.kind==='bamboo'?1.2:.44;
    features.push({id:`model/garden-trunk/${i}`,kind:'barrier',landscapeShape:'rect',
      collisionHeight:plant.height,points:[rect(plant.position,0,diameter,diameter)]});
  }
  for (const tree of fountainSite.trees.concat(entranceGarden.trees,memorialGarden.trees,lotusSite.trees)) {
    const diameter=.9*tree.height/8;
    features.push({id:tree.id,kind:'barrier',collisionHeight:tree.height,landscapeShape:'rect',
      points:[rect(tree.position,0,diameter,diameter)]});
  }
  for (const prop of entranceGarden.props) {
    const [width,depth]=entrancePropSizes[prop.kind];
    features.push({id:prop.id,kind:'barrier',points:[rect(prop.center,prop.yaw,width,depth)]});
  }
  for(const site of parkingSites){
    for(const lawn of site.lawns) {
      features.push({id:lawn.id,kind:'garden',landscapeShape:'rect',
        points:[rect(lawn.center,lawn.yaw,lawn.width,lawn.depth)]});
    }
    for(const vehicle of site.parked) {
      const [width,depth]=vehicleSizes[vehicle.variant];
      features.push({id:vehicle.id,kind:'barrier',landscapeShape:'rect',
        points:[rect(vehicle.center,vehicle.yaw,width+.8,depth+.4)]});
    }
    for(const tree of site.trees) {
      features.push({id:tree.id,kind:'barrier',collisionHeight:tree.height,landscapeShape:'rect',
        points:[rect(tree.position,0,.9,.9)]});
    }
  }
  for(const lawn of lotusSite.lawns) {
    features.push({id:lawn.id,kind:'lawn',landscapeShape:'rect',
      points:[rect(lawn.center,lawn.yaw,lawn.width,lawn.depth)]});
  }
  for(const prop of lotusSite.props){
    const [width,depth]=prop.kind==='bin'?litterBinSize:entrancePropSizes[prop.kind];
    features.push({id:prop.id,kind:'barrier',points:[rect(prop.center,prop.yaw,width,depth)]});
  }
  for(const garden of neighborhoodGardens){
    for(const fence of garden.fences){
      features.push({id:fence.id,kind:'barrier',landscapeShape:'rect',points:[
        rect(fence.center,fence.yaw,fence.length+.2,villageFenceDepth[fence.style])
      ]});
    }
    for(const sign of garden.signs){
      features.push({id:sign.id,kind:'barrier',points:[
        rect(sign.center,sign.yaw,...villageSignSizes[sign.kind])
      ]});
    }
    for(const tree of garden.trees){
      const diameter=tree.kind==='bamboo'?1.25:.9*tree.height/8;
      features.push({id:tree.id,kind:'barrier',collisionHeight:tree.height,landscapeShape:'rect',points:[
        rect(tree.position,0,diameter,diameter)
      ]});
    }
  }
  const lotusPond=features.find(f=>f.id===lotusSite.id&&f.kind==='water');
  if(!lotusPond)throw new Error('Thiếu mặt bằng hồ sen node57.');
  for(const [i,a] of lotusPond.points[0].slice(0,-1).entries()){
    const b=lotusPond.points[0][i+1],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const center=[(a[0]+b[0])/2,(a[1]+b[1])/2],yaw=Math.atan2(a[1]-b[1],b[0]-a[0]);
    features.push({id:`model/lotus-rail/${i}`,kind:'barrier',length,center,yaw,landscapeShape:'rect',
      points:[rect(center,yaw,length+.18,pondRailDepth)]});
  }
  for (const prop of memorialGarden.props) {
    const [width,depth]=prop.kind==='lamp'?[.55,.55]:entrancePropSizes[prop.kind];
    features.push({id:prop.id,kind:'barrier',points:[rect(prop.center,prop.yaw,width,depth)]});
  }
  for (const planter of memorialGarden.planters) {
    features.push({id:planter.id,kind:'barrier',points:[rect(planter.center,0,2.1*planter.scale,2.1*planter.scale)]});
  }
  for (const detail of memorialGarden.details) {
    const [width,depth]=courtyardDetailSizes[detail.kind];
    features.push({id:detail.id,kind:'barrier',points:[rect(detail.center,detail.yaw,width,depth)]});
  }
  for (const fence of memorialGarden.fences) {
    features.push({id:fence.id,kind:'barrier',landscapeShape:'rect',points:[rect(fence.center,fence.yaw,fence.length,memorialFenceDepth)]});
  }
  for (const id of memorialGarden.beds) {
    const bed=features.find(f=>f.id===id);
    if (!bed) throw new Error(`Thiếu bồn cây sân chính ${id}.`);
    if (id===courtyardBanyan.bedId) {
      features.push({id:courtyardBanyan.id,kind:'barrier',landscapeShape:'rect',
        points:[rect(courtyardBanyan.center,courtyardBanyan.yaw,courtyardBanyan.size,courtyardBanyan.size)]});
      continue;
    }
    const ring=bed.points[0];
    for (let i=1;i<ring.length;i++) {
      const [a,b]=[ring[i-1],ring[i]], length=Math.hypot(b[0]-a[0],b[1]-a[1]);
      const center=[(a[0]+b[0])/2,(a[1]+b[1])/2],yaw=Math.atan2(a[1]-b[1],b[0]-a[0]);
      features.push({id:`model/court-border/${id}/${i}`,kind:'barrier',length,center,yaw,
        points:[rect(center,yaw,length,gardenBorderDepth)]});
    }
  }
  const banyanRing=Array.from({length:65},(_,i)=>{
    const a=i*Math.PI/32;
    return [stadiumSite.banyan[0]+Math.cos(a)*stadiumSite.banyanRadius,
      stadiumSite.banyan[1]+Math.sin(a)*stadiumSite.banyanRadius];
  });
  features.push({id:'model/cay-da',kind:'barrier',collisionHeight:16,landscapeShape:'circle',points:[banyanRing]});
  const pitch=stadiumSite.pitch;
  features.push({id:pitch.id,kind:'plaza',landscapeShape:'rect',
    points:[rect(pitch.center,pitch.yaw,pitch.length,pitch.width)]});
  const {gate,flowerBed}=centerSite;
  memorialGateBlocks.forEach(([x,z,w,d],i)=>features.push({id:`${gate.id}/block-${i}`,kind:'barrier',points:[rect(gate.center,gate.yaw,w,d,[x,z])]}));
  features.push({id:flowerBed.id,kind:'barrier',points:[rect(flowerBed.center,flowerBed.yaw,flowerBed.width,flowerBed.depth)]});
  const wellRing=Array.from({length:49},(_,i)=>{
    const angle=i*Math.PI*2/48, radius=wellSite.radius+.35;
    return [wellSite.center[0]+radius*Math.cos(angle),wellSite.center[1]+radius*Math.sin(angle)];
  });
  features.push({id:wellSite.id,kind:'water',excavation:true,points:[wellRing]});
  const normalized = edits ? normalizeSceneEdits(edits) : null;
  if (normalized) features = applySceneEditsToFeatures(features, normalized);
  const entrances = editHouseEntrances(houseEntrances, normalized);
  const obstacles = features.filter(f => ['building', 'water', 'barrier'].includes(f.kind));
  const collisionTop=f=>Number.isFinite(f.collisionHeight)?f.collisionHeight
    :Number.isFinite(f.height)?f.height
    :f.kind==='building'?10:f.kind==='water'?.2:2.8;
  function circleHitsRing(x,z,radius,ring) {
    if(radius<=0)return inside([x,z],ring);
    if(inside([x,z],ring))return true;
    for(let i=1;i<ring.length;i++){
      const [ax,az]=ring[i-1],[bx,bz]=ring[i],dx=bx-ax,dz=bz-az;
      const lengthSquared=dx*dx+dz*dz;
      const t=lengthSquared?Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/lengthSquared)):0;
      const nearX=ax+t*dx,nearZ=az+t*dz;
      if(Math.hypot(x-nearX,z-nearZ)<radius)return true;
    }
    return false;
  }
  function canWalk(x, z) {
    return x >= left + 1 && x <= right - 1 && z >= top + 1 && z <= bottom - 1
      && !obstacles.some(f => inside([x, z], (f.blocking??f.points)[0]));
  }
  function canOccupy(body) {
    if(!body||![body.x,body.z,body.radius,body.bottom,body.top].every(Number.isFinite)
      ||body.radius<0||body.bottom>=body.top)throw new TypeError('Thể collision phải có vị trí, bán kính và chiều cao hợp lệ.');
    if(body.x<left+1+body.radius||body.x>right-1-body.radius
      ||body.z<top+1+body.radius||body.z>bottom-1-body.radius)return false;
    return !obstacles.some(feature=>{
      const top=collisionTop(feature);
      if(body.bottom>=top||body.top<=0)return false;
      return circleHitsRing(body.x,body.z,body.radius,(feature.blocking??feature.points)[0]);
    });
  }
  const heightAt=(x,z)=>Math.max(0,...entrances.map(h=>houseHeightAt(h,x,z)));
  return { bbox: data.bbox, left, right, top, bottom, features, canWalk, canOccupy, heightAt, houseEntrances: entrances, edits: normalized };
}

// Keep OSM trees; do not place a second inferred trunk there or in a mapped obstacle.
export function selectCanopy(map, candidates, mappedTrees) {
  return selectCanopyIndices(map, candidates, mappedTrees).map(i => [...project(candidates[i]), candidates[i][2]]);
}

// Chỉ số ứng viên tán được giữ: là id ổn định của cây tán suy luận (Live Editor nhổ/trồng lại theo id này).
export function selectCanopyIndices(map, candidates, mappedTrees) {
  const hardscape = map.features.filter(f => ['parking', 'plaza'].includes(f.kind));
  const segments = map.features.filter(f => f.kind === 'road').flatMap(f =>
    f.points.slice(1).map(([x, z], i) => {
      const [a, b] = f.points[i], dx = x - a, dz = z - b;
      return { a, b, dx, dz, len2: dx * dx + dz * dz, radius: (Number.parseFloat(f.width) || roadWidth(f.highway)) / 2 + .5 };
    }));
  const trees = [];
  for (const [index, [lon, lat]] of candidates.entries()) {
    const p = project([lon, lat]), [x, z] = p;
    if (!map.canWalk(x, z) || hardscape.some(f => inside(p, f.points[0]) && !f.points.slice(1).some(r => inside(p, r)))) continue;
    if (mappedTrees.some(([a, b]) => (x - a)**2 + (z - b)**2 < 9)) continue;
    if (segments.some(({ a, b, dx, dz, len2, radius }) => {
      const t = len2 ? Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / len2)) : 0;
      return (x - a - t * dx)**2 + (z - b - t * dz)**2 < radius**2;
    })) continue;
    trees.push(index);
  }
  return trees;
}

