import { roadWidth } from './map.js';
import { inside } from './polygon.js';
import { entranceGarden, lotusSite, memorialGarden, onAxis } from './village-layout.js';
import { houseEntrances, housePoint } from './house-access.js';

// OSM anchors and VR360 ground views 4, 14, 24, 32, 54, 57, 60, 176.
// Widths, missing approaches and sidewalk extent are illustrative, not surveyed.
const extent = [[-420,-460],[430,-460],[430,460],[-420,460],[-420,-460]];
export const walkwayApproaches = [
  ['parking-gate',3.2,[[-68,145],[-98,125],[-114,89]]],
  ['pond-junction',3,[[-105.7,60],[-111,43],[-112,23],[-110.6,-20.8]]],
  ['well',2.4,[[-110.6,-20.8],[-99,-44],[-91,-65],[-99,-76],[-105,-88],[-118,-92]]],
  ['sac-house',2,[[-118,-92],[-125.69,-112.23],[-137,-126],[-147.51,-134.69],[-154.59,-139.4]]],
  ['danh-khai',2,[[-118,-92],[-135,-91],[-147,-89],[-153.38,-89.06]]],
  ['hoang-my',1.9,[[-173.2,-27.7],[-169,-44],[-160,-53],[-156.63,-58.83],[-156.63,-63]]],
  ['tieng',2,[[-87,-76],[-79,-118],[-86,-140]]],
  ['forge',2,[[-79,-118],[-63,-100]]],
  ['nham',2.4,[[6.3,-206],[20,-184],[20,-150],[34,-150]]],
  ['ancestral-hall',2.4,[[-145.7,-225.2],[-144,-257]]],
  ['teacher',2.4,[[-304.5,-23.2],[-311,-38]]],
  ['banyan',2.8,[[-249,-346.3],[-257,-324],[-262,-312]]],
  ['temple',2.4,[[-246.3,-366.4],[-230,-370]]],
  ['memorial-west',2.4,[[-95.3,-45.1],onAxis(34,-33),onAxis(34,-12)]],
  ['memorial-east',2.4,[onAxis(77,12),onAxis(77,33),[22.8,45]]],
  ['memorial-rear',2.4,[[6.3,-206],onAxis(-46),onAxis(-34)]],
  ['lao-house',2.4,[[13.6,73.3],[5,85],[5,95]]],
  ['dinh',2.4,[[22.1,2.6],[29,-30],[29,-72]]],
  ['eastern-pond',2.4,[[22.1,2.6],[40,-2],[44,-20]]],
  ['village-pin',2.4,[[2.38,25.21],[0,16]]],
  ['cultural-hall',3,[[400.7,454.1],[405,422],[396,397],[373,395]]],
  ['west-services',2,[[-199,45.5],[-199,43],[-198,39.5],[-194,36.5],[-190.5,36.5],[-184.5,44]]],
  ['west-restroom',2,[[-199,45.5],[-199,42.5],[-196,34.5]]],
  ['east-entry-building',2,[[-66.5,123],[-66.5,113.5]]],
  ['fountain-near-kiosk',2,[[-78.5,94.5],[-78.5,104.5],[-79.5,106.5]]],
  ['east-restroom',2,[[-55.5,130],[-55.5,124]]],
  ['fountain-bank-kiosk',2,[[-89,87.5],[-89,93.5],[-92,98]]],
  ['lao-annex',2,[[-3.5,155.5],[16.5,155.5],[25,145]]],
  ['entry-services',2,[[-24,151],[-24,145]]]
].map(([id,width,points])=>({id:`approach/${id}`,width,points}));

export function pathRings(points,width,offset=0) {
  if (!Number.isFinite(width)||width<=0||!Number.isFinite(offset)||points.length<2
    ||points.some(p=>p.length!==2||!p.every(Number.isFinite))) throw new Error('Mặt bằng đường không hợp lệ.');
  const normals=points.slice(1).map(([x,z],i)=>{
    const dx=x-points[i][0],dz=z-points[i][1],length=Math.hypot(dx,dz);
    if(length<.01)throw new Error('Đường có đoạn trùng điểm.');
    return [dz/length,-dx/length];
  });
  const closed=points[0].every((v,i)=>v===points.at(-1)[i]);
  const edges=points.map(([x,z],i)=>{
    const next=normals[closed?i%normals.length:Math.min(i,normals.length-1)];
    const prev=normals[closed?(i+normals.length-1)%normals.length:Math.max(0,i-1)];
    const nx=next[0]+prev[0],nz=next[1]+prev[1],dot=nx*next[0]+nz*next[1];
    if(dot<.1)throw new Error('Đường có góc gấp ngược.');
    const cap=closed?0:i===0?-width/2:i===points.length-1?width/2:0;
    return [-width/2+offset,width/2+offset].map(d=>[
      x+nx*d/dot-next[1]*cap,z+nz*d/dot+next[0]*cap]);
  });
  return edges.slice(1).map((edge,i)=>[edges[i][0],edges[i][1],edge[1],edge[0],edges[i][0]]);
}

const bounds = ring => [Math.min(...ring.map(p=>p[0])),Math.min(...ring.map(p=>p[1])),
  Math.max(...ring.map(p=>p[0])),Math.max(...ring.map(p=>p[1]))];
const inBounds = ([x,z],[a,b,c,d]) => x>=a&&x<=c&&z>=b&&z<=d;
const covers = (p,rings) => inside(p,rings[0])&&!rings.slice(1).some(r=>inside(p,r));

export function readWalkways(map) {
  const surfaces=[],exclusions=[],lawns=[];
  function add(id,style,rings,cutsLawn=false) { surfaces.push({id,style,rings,cutsLawn,bounds:bounds(rings[0])}); }
  function path(id,style,points,width,offset=0,cutsLawn=false) {
    pathRings(points,width,offset).forEach((ring,i)=>add(`${id}/${i}`,style,[ring],cutsLawn));
  }
  for(const f of map.features) {
    if(['building','water','barrier','garden'].includes(f.kind))exclusions.push(f.blocking??f.points);
    if(['plaza','parking'].includes(f.kind)||f.id==='way/446762236') {
      add(f.id,f.kind==='plaza'?'ivory':f.kind==='parking'?'smooth-concrete':'concrete',f.points);
    }
    if(f.kind!=='road')continue;
    const b=bounds(f.points);
    if(b[2]<extent[0][0]||b[0]>extent[1][0]||b[3]<extent[0][1]||b[1]>extent[2][1])continue;
    if(['no','private'].includes(f.foot)
      ||(['no','private'].includes(f.access)&&!['yes','designated','permissive'].includes(f.foot)))continue;
    if(!['service','footway','pedestrian','path','residential','unclassified','secondary','tertiary'].includes(f.highway))continue;
    const width=Number.parseFloat(f.width)||roadWidth(f.highway);
    const style=['paving_stones','sett','tiles'].includes(f.surface)?'ivory':f.surface==='asphalt'?'asphalt':
      ['concrete','concrete:plates'].includes(f.surface)?'concrete':f.surface==='ground'?'earth':
      ['footway','pedestrian'].includes(f.highway)?'ivory':
      ['secondary','tertiary','unclassified'].includes(f.highway)?'asphalt':'concrete';
    path(f.id,style,f.points,width);
    if(f.sidewalk!=='no'&&['way/428166405','way/428166815','way/426084993','way/426084757'].includes(f.id)) {
      for(const side of [-1,1])path(`${f.id}/sidewalk/${side}`,'ivory',f.points,1.5,side*(width/2+.75));
    }
  }
  path('entrance','ivory',entranceGarden.path,entranceGarden.width);
  for(const p of memorialGarden.paving) {
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
    const points=[-1,1].map(k=>[p.center[0]+k*p.length/2*s,p.center[1]+k*p.length/2*c]);
    path(p.id,'ivory',points,p.width);
  }
  for(const p of walkwayApproaches)path(p.id,p.id.includes('memorial')?'ivory':
    ['approach/sac-house','approach/danh-khai','approach/hoang-my','approach/well'].includes(p.id)?'earth':'concrete',
    p.points,p.width);
  for(const h of map.houseEntrances??houseEntrances)path(`${h.id}/entry`,'concrete',
    [h.eye,housePoint(h,0,h.depth/2+1.5),housePoint(h,0,h.facade-.35)],h.doorWidth);
  const ponds=map.features.filter(f=>lotusSite.ponds.includes(f.id));
  for(const pond of ponds) {
    const ring=pond.points[0],area=ring.slice(1).reduce((s,b,i)=>s+ring[i][0]*b[1]-b[0]*ring[i][1],0);
    path(`${pond.id}/bank`,'concrete',ring,2.2,Math.sign(area)*1.55,true);
  }
  if(ponds.length)path('lotus/south-entry','concrete',[[-145,-20.4],[-144.5,-16.7]],2.4,0,true);
  for(const prop of lotusSite.props.filter(p=>p.kind==='bench')) {
    const front=[prop.center[0]+Math.sin(prop.yaw),prop.center[1]+Math.cos(prop.yaw)];
    let nearest=null,distance=Infinity;
    for(const pond of ponds)for(let i=1;i<pond.points[0].length;i++) {
      const a=pond.points[0][i-1],b=pond.points[0][i],dx=b[0]-a[0],dz=b[1]-a[1],length2=dx*dx+dz*dz;
      const t=Math.max(0,Math.min(1,((front[0]-a[0])*dx+(front[1]-a[1])*dz)/length2));
      const q=[a[0]+t*dx,a[1]+t*dz],d=Math.hypot(q[0]-front[0],q[1]-front[1]);
      if(d<distance) {
        distance=d;nearest=q.map((v,k)=>v+(front[k]-v)/d*1.55);
      }
    }
    if(nearest) {
      path(`${prop.id}/rest-pad`,'ivory',[prop.center,front],3.6,0,true);
      path(`${prop.id}/rest-link`,'ivory',[front,nearest],2.2,0,true);
    }
  }
  for(const lawn of lotusSite.lawns) {
    const edited=map.features.find(feature=>feature.id===lawn.id)?.points;
    const c=Math.cos(lawn.yaw),s=Math.sin(lawn.yaw);
    lawns.push(edited ?? [[[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]].map(([x,z])=>[
      lawn.center[0]+x*lawn.width/2*c+z*lawn.depth/2*s,
      lawn.center[1]-x*lawn.width/2*s+z*lawn.depth/2*c])]);
  }
  const cells=new Map(),cellSize=24;
  for(const [kind,entries] of [
    ['surfaces',surfaces],['exclusions',exclusions.map(rings=>({rings,bounds:bounds(rings[0])}))],
    ['lawns',lawns.map(rings=>({rings,bounds:bounds(rings[0])}))]
  ])for(const entry of entries) {
    const [a,b,c,d]=entry.bounds;
    for(let x=Math.floor(Math.max(a,extent[0][0])/cellSize);x<=Math.floor(Math.min(c,extent[1][0])/cellSize);x++)
      for(let z=Math.floor(Math.max(b,extent[0][1])/cellSize);z<=Math.floor(Math.min(d,extent[2][1])/cellSize);z++) {
        const key=`${x},${z}`;
        if(!cells.has(key))cells.set(key,{surfaces:[],exclusions:[],lawns:[]});
        cells.get(key)[kind].push(entry);
      }
  }
  function contains(x,z) {
    const p=[x,z],cell=cells.get(`${Math.floor(x/cellSize)},${Math.floor(z/cellSize)}`);
    return !!cell&&inside(p,extent)&&cell.surfaces.some(s=>inBounds(p,s.bounds)&&covers(p,s.rings)
      &&(s.cutsLawn||!cell.lawns.some(l=>inBounds(p,l.bounds)&&covers(p,l.rings))))
      &&!cell.exclusions.some(s=>inBounds(p,s.bounds)&&covers(p,s.rings));
  }
  return {surfaces,exclusions,lawns,extent,contains};
}
