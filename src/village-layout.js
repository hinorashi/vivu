// Scene metres; these placements illustrate the site, not a surveyed inventory.
// Giếng Cốc beside the pond south-west of the Sắc house (VR360 nodes 4–5, StarGlobal map point 2).
export const wellSite = { id:'model/gieng-coc', center:[-115,-80], radius:4.5, eye:[-118,-92] };

// Two OSM ponds beside VR360 ground node57. Rail appearance is observed; all props,
// grass patches, species, dimensions and planting density are estimated/illustrative.
export const lotusSite={
  id:'way/428481681',ponds:['way/428481681','way/428481677'],
  center:[-120,-49],eye:[-153.52,-22.1],
  lawns:[
    [-185,-66,14,49],[-168,-85,20,10],[-80,-50,8,14],
    [-173,4,10,31],[-115,10,9,25],[-137,-82,10,7],
    [-149,-45,8,22],[-147,-28,13,5],[-135.2,-57,34,4,.903]
  ].map(([x,z,width,depth,yaw=0],i)=>({id:`model/lotus-lawn/${i}`,center:[x,z],width,depth,yaw,seed:57+i})),
  trees:[
    ['bang',-181,-48,11.2],['phuong',-182,-78,10.6],['cau',-174,-86,10.8],['dai',-162,-83,5.3],
    ['bang',-147,-81,9.3],['cau',-134,-81,12.5],['dai',-91,-79,4.6],['phuong',-83,-60,10.7],
    ['bang',-110,-7,11],['dai',-117,12,4.8],['cau',-117,24,10.6],['bang',-173,4,11.6],
    ['phuong',-174,26,10.2],['cau',-170,-10,11.8],['dai',-153,40,5.4],['phuong',-128,39,9.8]
  ].map(([species,x,z,height],i)=>({
    id:`model/lotus-tree/${i}`,species,position:[x,z],height,seed:17+i%3,yaw:i*2.39996
  })),
  props:[
    ...[[-149,-46,1.5],[-145,-26,.6],[-131,-79,.35],[-168,7,1.7],[-119,11,-Math.PI/2],[-140,41,Math.PI]]
      .map(([x,z,yaw])=>({kind:'bench',center:[x,z],yaw})),
    ...[[-158,-15],[-151,-48],[-120,16],[-169,23]].map(center=>({kind:'bin',center,yaw:Math.PI})),
    {kind:'direction',center:[-153,-15],yaw:Math.PI,label:'HỒ SEN\nKhông hái hoa · giữ vệ sinh'}
  ].map((prop,i)=>({...prop,id:`model/lotus-prop/${i}`}))
};

// Main axis of the memorial complex, from the Bái đường (north-east) out to the gate (south-west),
// fitted to OSM footprints and VR360 ground nodes 9, 60, 62 and 54. `yaw` faces the gate outward.
const axisOrigin=[-18.75,-67], axis=[-.555,.832], across=[.832,.555];
export const onAxis=(t,s=0)=>[0,1].map(i=>+(axisOrigin[i]+t*axis[i]+s*across[i]).toFixed(2));
const axisYaw=Math.atan2(axis[0],axis[1]);
// OSM way/428166825 and VR360 node62; dimensions, roots and ornaments are estimated.
export const courtyardBanyan={
  id:'model/courtyard-banyan',bedId:'way/428166825',center:onAxis(59.85,-1),yaw:axisYaw,size:18,seed:62
};
export const centerSite = {
  gate:{id:'model/cong-tam-quan',center:onAxis(90),yaw:axisYaw,eye:onAxis(102)},
  flowerBed:{id:'model/bon-hoa',center:onAxis(43),yaw:axisYaw,width:9,depth:4.5,eye:onAxis(50)},
  bonsai:[12,18,24,30].flatMap(t=>[onAxis(t,-8),onAxis(t,8)])
};

function memorialLine(a,b,id) {
  return {id,center:[(a[0]+b[0])/2,(a[1]+b[1])/2],
    length:Math.hypot(b[0]-a[0],b[1]-a[1]),yaw:Math.atan2(a[1]-b[1],b[0]-a[0])};
}
const gardenLine=(a,b,id,style)=>({...memorialLine(a,b,id),style});

// Node54 supplies the front-wall appearance, node60 the courtyard furnishings.
// Side/rear returns follow the OSM plaza envelope approximately, not a legal boundary.
export const memorialGarden={
  fences:[
    [onAxis(90,-33),onAxis(90,-13.1)],[onAxis(90,13.1),onAxis(90,33)],
    [onAxis(90,-33),onAxis(80,-33)],[onAxis(74,-33),onAxis(-46,-33)],
    [onAxis(90,33),onAxis(80,33)],[onAxis(74,33),onAxis(39,33)],
    [onAxis(29,33),onAxis(-46,33)],
    [onAxis(-46,-33),onAxis(-46,-3)],[onAxis(-46,3),onAxis(-46,33)]
  ].map(([a,b],i)=>memorialLine(a,b,`model/memorial-fence/${i}`)),
  openings:[
    {center:onAxis(77,-33),yaw:axisYaw},{center:onAxis(77,33),yaw:axisYaw},
    {center:onAxis(34,33),yaw:axisYaw},
    {center:onAxis(-46),yaw:axisYaw+Math.PI/2}
  ],
  // Separate slabs leave all four mapped garden beds and the hall footprints uncovered.
  paving:[
    [8,35.5,0,28],[35.5,70,-12.35,4.1],[35.5,70,11.1,3.4],
    [47.4,50.3,-.75,18.3],[69.5,84.1,0,9],[84.1,90,0,40]
  ].map(([a,b,s,width],i)=>({
    id:`model/court-paving/${i}`,center:onAxis((a+b)/2,s),yaw:axisYaw,length:b-a,width
  })),
  beds:['way/428166825','way/428166832','way/428166834','way/428166835'],
  planters:[
    ...centerSite.bonsai.map((center,i)=>({
      id:`center/bonsai-${i}`,kind:'bonsai',center,scale:(2+(i%3)*.4)/2.58,yaw:i*.9
    })),
    ...[-15.6,15.6].map((s,i)=>({
      id:`center/lotus-pot-${i}`,kind:'lotus',center:onAxis(10.8,s),scale:1,yaw:axisYaw
    }))
  ],
  props:[
    ...[-11.3,11.3].map(s=>({kind:'bench',center:onAxis(34.4,s),yaw:axisYaw+Math.PI})),
    ...[[26,-12.2],[26,12.2],[46,-28],[46,27],[77,-27],[77,27]]
      .map(([t,s])=>({kind:'lamp',center:onAxis(t,s),yaw:axisYaw}))
  ].map((prop,i)=>({...prop,id:`model/court-prop/${i}`})),
  trees:[
    ['phuong',50,-20,10.2],['bang',68,-19,9.5],
    ['dai',51,18,5.4],['phuong',69,17.5,10.7],['cau',82,-27,11.4],['cau',82,27,9.5],
    ['dai',4,-27,4.6],['dai',5,27,4.2],['cau',-12,-29,10.5],['cau',-25,-28.5,9.3],
    ['cau',-13,28.5,10.2],['cau',-29,28,10],['tung',42,-20,4.8],['tung',45,17.2,4.3],
    ['dai',60,-21,5],['dai',64,17,4.4],['giay',72,-27.5,4.9],['giay',57,27.5,4.5],
    ['cau',14,-29,10.8],['cau',22,29,9.8]
  ].map(([species,t,s,height],i)=>({
    id:`model/court-tree/${i+1}`,species,position:onAxis(t,s),height,seed:17+(i+1)%3,yaw:(i+1)*2.39996
  })),
  // Positions estimated inside the OSM plaza, looks from VR360 nodes 60/62.
  // Incense burner and extra side stair flights are speculative, not surveyed furnishings.
  details:[
    ...[-10.8,10.8].map(s=>({kind:'steps',center:onAxis(8.7,s)})),
    {kind:'incense',center:onAxis(16,-4.8),confidence:'speculative'},
    ...[[-35,-29],[-34,28],[-4,-29],[-2,29],[59,-29],[61,29]]
      .map(([t,s])=>({kind:'lamp',center:onAxis(t,s)})),
    ...[['dai',11,-20,3.6],['dai',11,20,3.2],['giay',85.5,-18.5,3.1],['tung',85.5,18.5,3.6]]
      .map(([species,t,s,height],i)=>({kind:'planter',species,center:onAxis(t,s),height,seed:71+i}))
  ].map((detail,i)=>({id:`model/court-detail/${i}`,yaw:axisYaw,confidence:'estimated',...detail}))
};

const orientedPoint=([cx,cz],yaw,[x,z])=>{
  const dx=x-cx,dz=z-cz,c=Math.cos(yaw),s=Math.sin(yaw);
  return [cx+dx*c+dz*s,cz-dx*s+dz*c];
};
const orientedGarden=(garden,center,yaw)=>({
  fences:garden.fences.map(fence=>({
    ...fence,center:orientedPoint(center,yaw,fence.center),yaw:fence.yaw+yaw
  })),
  trees:garden.trees.map(tree=>({...tree,position:orientedPoint(center,yaw,tree.position)})),
  signs:garden.signs.map(sign=>sign.fixed
    ? sign
    : {...sign,center:orientedPoint(center,yaw,sign.center),yaw:(sign.yaw??0)+yaw})
});

// The user-supplied aerial view and the geotagged courtyard panoramas show a
// diagonal east-west group rather than three north-facing houses.
export const sacHouse = {
  id:'model/nha-cu-sac',center:[-160,-143],width:14,depth:7,yaw:Math.atan2(3.79,2.52),
  eye:[-147.51,-134.69]
};
const danhKhaiHouse = {
  id:'model/nha-ong-danh-khai',style:'thatch-open',center:[-157,-97],width:10,depth:5,
  yaw:Math.atan2(3.62,7.94),eye:[-153.38,-89.06]
};
const hoangMyHouse = {
  id:'model/nha-ong-hoang-my',style:'thatch-open',center:[-161,-67],width:10,depth:5,
  yaw:Math.atan2(4.37,8.17),eye:[-156.63,-58.83]
};

// The route from pond 10 to house 6 follows VR360 nodes 4–5 and 24–27 and
// StarGlobal's Nguyễn Sinh Sắc views 1/2/6. Footprints are estimated; the
// bamboo/hedge edges, areca palms and signs are an illustrative reconstruction.
const sacGardenBase = {
  fences:[
    gardenLine([-171,-131],[-163,-131],'model/sac-garden/fence/front-west','hedge'),
    gardenLine([-157,-131],[-149,-131],'model/sac-garden/fence/front-east','hedge'),
    gardenLine([-171,-131],[-171,-151],'model/sac-garden/fence/west','woven'),
    gardenLine([-149,-131],[-149,-151],'model/sac-garden/fence/east','hedge'),
    gardenLine([-171,-151],[-149,-151],'model/sac-garden/fence/rear','woven'),
    gardenLine([-115.2,-93.1],[-122.9,-113.3],'model/sac-garden/fence/approach-south','hedge'),
    gardenLine([-124.1,-114.8],[-141.4,-125.6],'model/sac-garden/fence/approach-yard','hedge')
  ],
  trees:[
    {kind:'bamboo',position:[-176,-147],height:6.8},
    {kind:'bamboo',position:[-177,-132],height:6.2},
    {kind:'bamboo',position:[-142,-151],height:7.1},
    {kind:'bamboo',position:[-142,-136],height:6.6},
    {kind:'bamboo',position:[-103,-109],height:6.4},
    {kind:'tree',species:'cau',position:[-129,-126],height:10.8},
    {kind:'tree',species:'cau',position:[-179,-117],height:11.5},
    {kind:'tree',species:'cau',position:[-132,-143],height:9.8},
    {kind:'tree',species:'bang',position:[-184,-142],height:9.6},
    {kind:'tree',species:'dai',position:[-120,-132],height:5.2}
  ].map((tree,i)=>({...tree,id:`model/sac-garden/tree/${i}`,seed:610+i,yaw:i*2.39996,confidence:'estimated'})),
  signs:[
    {
      id:'model/sac-garden/sign/wayfinding',kind:'wayfinding',center:[-114,-96],yaw:0,
      label:'← GIẾNG CỐC\nNHÀ CỤ NGUYỄN SINH SẮC →',fixed:true
    },
    {
      id:'model/sac-garden/sign/house',kind:'interpretive',center:[-145,-126.5],yaw:0,
      label:'NHÀ CỤ NGUYỄN SINH SẮC\nKhông gian nhà vườn · phỏng dựng'
    }
  ].map(sign=>({...sign,confidence:'estimated'}))
};
export const sacGarden=orientedGarden(sacGardenBase,sacHouse.center,sacHouse.yaw);

// VR360 node23 and StarGlobal Nguyễn Danh Khai views 1/2 show a narrow
// brick-and-earth lane, bamboo on both sides and a gate in front of the house.
const danhKhaiGardenBase = {
  fences:[
    gardenLine([-168,-88.3],[-162,-88.3],'model/danh-khai-garden/fence/front-west','hedge'),
    gardenLine([-154,-88.3],[-143,-88.3],'model/danh-khai-garden/fence/front-east','woven'),
    gardenLine([-143,-88.3],[-143,-104],'model/danh-khai-garden/fence/east','hedge'),
    gardenLine([-168,-88.3],[-169,-104],'model/danh-khai-garden/fence/west','woven')
  ],
  trees:[
    {kind:'bamboo',position:[-170,-96],height:6.8},
    {kind:'bamboo',position:[-171,-84],height:6.4},
    {kind:'bamboo',position:[-138,-97],height:7.1},
    {kind:'bamboo',position:[-135,-86],height:6.2},
    {kind:'tree',species:'cau',position:[-174,-108],height:10.6},
    {kind:'tree',species:'cau',position:[-132,-99],height:9.8},
    {kind:'tree',species:'bang',position:[-145,-110],height:9.1}
  ].map((tree,i)=>({...tree,id:`model/danh-khai-garden/tree/${i}`,seed:640+i,yaw:i*2.39996,confidence:'estimated'})),
  signs:[
    {
      id:'model/danh-khai-garden/sign/house',kind:'interpretive',center:[-166,-84],yaw:0,
      label:'NHÀ ÔNG NGUYỄN DANH KHAI\nLối tham quan · phỏng dựng'
    }
  ].map(sign=>({...sign,confidence:'estimated'}))
};
export const danhKhaiGarden=orientedGarden(
  danhKhaiGardenBase,danhKhaiHouse.center,danhKhaiHouse.yaw);

// VR360 node32 and StarGlobal Vương Hoàng Mỹ views 1/3 show the house beyond a
// narrow lane edged with bamboo, planted hedges and a waist-high wooden rail.
const hoangMyGardenBase = {
  fences:[
    gardenLine([-170,-56.5],[-165,-56.5],'model/hoang-my-garden/fence/front-west','woven'),
    gardenLine([-157,-56.5],[-149,-56.5],'model/hoang-my-garden/fence/front-east','hedge'),
    gardenLine([-170,-56.5],[-170,-70],'model/hoang-my-garden/fence/west','woven'),
    gardenLine([-149,-56.5],[-148,-70],'model/hoang-my-garden/fence/east','hedge'),
    gardenLine([-181,-32],[-172,-49],'model/hoang-my-garden/fence/approach-west','hedge'),
    gardenLine([-165,-34],[-158,-50],'model/hoang-my-garden/fence/approach-east','woven')
  ],
  trees:[
    {kind:'bamboo',position:[-176,-49],height:6.7},
    {kind:'bamboo',position:[-176,-34],height:6.3},
    {kind:'bamboo',position:[-164,-43],height:7},
    {kind:'bamboo',position:[-145,-63],height:6.6},
    {kind:'tree',species:'cau',position:[-176,-66],height:11.2},
    {kind:'tree',species:'cau',position:[-147,-73],height:10.4},
    {kind:'tree',species:'bang',position:[-180,-59],height:9.7},
    {kind:'tree',species:'dai',position:[-151,-76],height:5.1}
  ].map((tree,i)=>({...tree,id:`model/hoang-my-garden/tree/${i}`,seed:670+i,yaw:i*2.39996,confidence:'estimated'})),
  signs:[
    {
      id:'model/hoang-my-garden/sign/house',kind:'interpretive',center:[-142,-58],
      yaw:hoangMyHouse.yaw,label:'NHÀ ÔNG VƯƠNG HOÀNG MỸ\nNgõ vườn · phỏng dựng',fixed:true
    }
  ].map(sign=>({...sign,confidence:'estimated'}))
};
export const hoangMyGarden=orientedGarden(
  hoangMyGardenBase,hoangMyHouse.center,hoangMyHouse.yaw);

export const neighborhoodGardens=[sacGarden,danhKhaiGarden,hoangMyGarden];

// Unmapped houses placed from geotagged VR360 ground nodes and the StarGlobal cluster map.
// Footprints, sizes and orientation are reconstructions ("phỏng dựng"), not surveys.
export const villageHouses = [
  {id:'model/nha-ong-tieng',style:'thatch-open',center:[-86,-155],width:10,depth:5,yaw:0,eye:[-86,-140]},
  {id:'model/bep-ong-tieng',style:'kitchen',center:[-72,-142],width:5,depth:3.6,yaw:Math.PI/2,eye:[-80,-140]},
  danhKhaiHouse,
  {id:'model/bep-ong-danh-khai',style:'kitchen',
    center:orientedPoint(danhKhaiHouse.center,danhKhaiHouse.yaw,[-143,-99]),
    width:5,depth:3.6,yaw:danhKhaiHouse.yaw,eye:[-148,-88]},
  hoangMyHouse,
  {id:'model/bep-ong-hoang-my',style:'kitchen',
    center:orientedPoint(hoangMyHouse.center,hoangMyHouse.yaw,[-176,-62]),
    width:5,depth:3.6,yaw:hoangMyHouse.yaw,eye:[-171,-53]},
  {id:'model/lo-ren-co-dien',style:'loren',center:[-63,-110],width:4.5,depth:3.4,yaw:0,eye:[-63,-100]},
  {id:'model/nha-cu-nham',style:'ngoi-tre',center:[38,-162],width:11,depth:5.5,yaw:0,eye:[34,-150]},
  {id:'model/nha-thay-vuong-thuc-quy',style:'nha-go',center:[-312,-54],width:11,depth:5.5,yaw:0,eye:[-311,-38]},
  {id:'model/den-lang-sen',style:'den',center:[-230,-389],width:6,depth:5,yaw:0,eye:[-230,-370]}
];

// Stadium, banyan and plaza fountain (VR360 nodes 176–177 and 158); illustrative.
export const stadiumSite = { banyan:[-266,-323], banyanRadius:5.4,
  pitch:{id:'model/san-van-dong',center:[-300,-360],yaw:0,length:56,width:34} };
// Pond perimeter from OSM; its flower-shaped fountain is visible in VR360 nodes 66 and 158.
export const fountainSite = {
  id:'model/ho-phun-nuoc', pond:'way/428166830', center:[-112.35,72], eye:[-122,86],
  // Irregular, fixed-seed planting near the pond, shops and entrance paths; not a tree survey.
  trees:[
    ['phuong',-82.84,94.58,10.2],['bang',-120.23,33.46,8.7],
    ['cau',-129.42,54.22,10.8],['dai',-72.81,94.13,4.6],
    ['dai',-110.64,92.04,3.8],['bang',-136.24,94.68,11.3],
    ['phuong',-152.8,47.03,9.1],['cau',-72.52,105.07,8.4],
    ['phuong',-96.09,109.49,7.3],['bang',-138.49,72.33,9.6],
    ['cau',-118.73,47.52,11.9],['bang',-103.41,123.58,8.2],
    ['dai',-90.31,93.31,5.1],['phuong',-87,73.68,11.5],
    ['cau',-144.89,107.09,9.6],['dai',-146.91,91.34,4.2],
    ['bang',-94.83,78.37,7.9],['dai',-105.73,101.9,4.8],
    ['phuong',-73.59,123.28,8.6],['bang',-138.37,42.06,10.4],
    ['cau',-117.47,111.83,12.2],['phuong',-109.87,34.33,9.4]
  ].map(([species,x,z,height],i)=>({
    id:`model/fountain-tree/${i}`,species,position:[x,z],height,seed:17+i%3,yaw:i*2.39996
  }))
};

// OSM way/428165938 from the pond to VR360 node54. Paving, red exhibition stands
// and shade canopy follow that view; individual props, text and species are illustrative.
const entranceAt=(distance,side)=>[
  +(-105.7+.5876*distance+.8091*side).toFixed(2),
  +(60-.8091*distance+.5876*side).toFixed(2)
];
const entranceYaw=Math.atan2(.8091,.5876);
export const entranceGarden={
  path:[[-105.7,60],[-102.1,54.6],[-73.6,15.8],[-71.9,15.2],centerSite.gate.center],
  width:3.2,
  trees:[
    ['bang',7,-7,9.2],['phuong',19,-8,11.4],['dai',31,-7,5.1],
    ['bang',50,-8,10.5],['phuong',29,8,10.1],['cau',42,8,11.8]
  ].map(([species,t,s,height],i)=>({
    id:`model/entrance-tree/${i}`,species,position:entranceAt(t,s),height,seed:17+i%3,yaw:i*2.15
  })),
  props:[
    ...[
      [12,'LÀNG SEN QUÊ BÁC\nKhông gian di sản · minh họa'],
      [21,'NẾP NHÀ XỨ NGHỆ\nMái tranh · hàng cau · vườn quê'],
      [30,'SẮC SEN QUÊ HƯƠNG\nGiữ gìn cảnh quan · không hái hoa'],
      [39,'THAM QUAN VĂN MINH\nĐi nhẹ · nói khẽ · giữ vệ sinh']
    ].map(([t,label])=>({kind:'exhibit',center:entranceAt(t,-3.6),yaw:entranceYaw,label})),
    ...[[6,-3.1],[9,3.8],[25,-3.2],[32,3.8],[45,-3.2],[47,4]]
      .map(([t,s])=>({kind:'planter',center:entranceAt(t,s),yaw:entranceYaw})),
    ...[[25,5],[40,5]].map(([t,s])=>({kind:'bench',center:entranceAt(t,s),yaw:entranceYaw+Math.PI})),
    {kind:'direction',center:entranceAt(3,-4.5),yaw:Math.atan2(-.5876,.8091),
      label:'↑ CỔNG TAM QUAN\nKhu tưởng niệm · minh họa'},
    {kind:'direction',center:entranceAt(49,4.2),yaw:Math.atan2(.5876,-.8091),
      label:'↑ HỒ PHUN NƯỚC\nLối tham quan · minh họa'}
  ].map((prop,i)=>({...prop,id:`model/entrance-prop/${i}`}))
};

export const shopSites = [
  {id:'way/428165584',label:'QUÀ LƯU NIỆM'},
  {id:'way/428165589',label:'NÓN LÁ · QUÀ QUÊ'},
  {id:'way/428165588',label:'NƯỚC MÁT'},
  {id:'way/428165594',label:'SÁCH QUÊ BÁC'},
  {id:'way/428165590',label:'ĐẶC SẢN XỨ NGHỆ'}
];

const parkingStrip=(prefix,id,a,b,width,offset,seed)=> {
  const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
  return {
    id:`model/${prefix}-parking/lawn/${id}`,
    center:[(a[0]+b[0])/2-dz/length*offset,(a[1]+b[1])/2+dx/length*offset],
    width,depth:length,yaw:Math.atan2(dx,dz),seed
  };
};
// OSM way/428480338 fixes the slab. The StarGlobal aerial view shows two
// central planted medians parallel to OSM way/428481082, one broad and dense,
// one narrow and sparse, with the moving lane kept clear between them.
const parkingLane=[[-204.76,67.9],[-166.08,93.88]];
const parkingTreeLine=(prefix,count,offset,spread,species)=>Array.from({length:count},(_,i)=>{
  const t=.11+i*.78/(count-1),[a,b]=parkingLane,dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
  const side=offset+(spread?((i%2?1:-1)*spread):0);
  return {
    id:`model/west-parking/tree/${prefix}-${i}`,
    species:species[i%species.length],
    position:[
      a[0]+t*dx-dz/length*side,
      a[1]+t*dz+dx/length*side
    ],
    height:8.2+(i%3)*.55,seed:581+(prefix*10)+i,yaw:i*2.39996
  };
});
const parkingTrees=parkingTreeLine(0,4,-9,0,['bang'])
  .concat(parkingTreeLine(1,7,9,1.25,['bang','dai']));
export const westParkingSite={
  id:'way/428480338',
  center:[-193,77],
  eye:[-160,112],
  bayYaw:.98,
  parked:[
    {id:'model/west-parking/coach-29-a',variant:'coach-29-a',center:[-210,90]},
    {id:'model/west-parking/coach-29-b',variant:'coach-29-b',center:[-195,100]},
    {id:'model/west-parking/minibus-9-a',variant:'minibus-9-a',center:[-215,75]},
    {id:'model/west-parking/car-sedan',variant:'car-sedan',center:[-210,45]},
    {id:'model/west-parking/car-hatchback',variant:'car-hatchback',center:[-170,95]},
    {id:'model/west-parking/car-suv',variant:'car-suv',center:[-165,115]}
  ].map(vehicle=>({...vehicle,yaw:.98,confidence:'estimated'})),
  lawns:[
    parkingStrip('west',0,parkingLane[0],parkingLane[1],2.8,-9,581),
    parkingStrip('west',1,parkingLane[0],parkingLane[1],5.8,9,582)
  ],
  trees:parkingTrees,
  traffic:{
    roadIds:['way/428481030','way/428481341','way/428481082','way/428480895'],
    clearance:3,
    obstacleClearance:.6,
    // Đường dẫn vào/ra trùng một làn (kể cả chỗ quay đầu): mỗi lúc chỉ một xe đi qua.
    singleLane:[{from:.79,to:.21}],
    reference: 'https://sanpham.starglobal3d.com/smart-heritage-3d/kdt-kim-lien/?startscene=scene_khu-vuc-cong-ra-vao-view_(3)&startactions=lookat(143.54,6.35,120,0,0);',
    vehicles:[
      {id:'model/west-parking/coach-29-c',variant:'coach-29-c',phase:.04,speed:4.8,lane:0},
      {id:'model/west-parking/minibus-9-b',variant:'minibus-9-b',phase:.37,speed:5.5,lane:0},
      {id:'model/west-parking/car-pickup',variant:'car-pickup',phase:.72,speed:6.4,lane:0}
    ]
  }
};

// OSM way/428480343 fixes the Lang Sen parking footprint. Two long medians,
// short outer islands and parked rows follow the north-east/south-west axis
// visible in StarGlobal scene 4 and the supplied aerial/ground references.
const langSenParkingAxis=[[-62.6,139.8],[-19.4,170.2]];
const langSenParkingPoint=(t,offset)=>{
  const [a,b]=langSenParkingAxis,dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
  return [a[0]+dx*t-dz/length*offset,a[1]+dz*t+dx/length*offset];
};
const langSenParkingTreeLine=(prefix,count,offset,width,species)=>Array.from({length:count},(_,i)=>{
  const progresses=prefix===0?[.22,.32,.42,.7,.82,.94]:null;
  const t=progresses?progresses[i]:.08+i*.84/(count-1);
  const spread=(i%2?1:-1)*width/2;
  return {
    id:`model/lang-sen-parking/tree/${prefix}-${i}`,species:species[i%species.length],
    position:langSenParkingPoint(t,offset+spread),height:6.8+(i%3)*.45,
    seed:904+prefix*20+i,yaw:i*2.39996,confidence:'estimated'
  };
});
const langSenParkingTrees=langSenParkingTreeLine(0,6,-10,1.8,['bang','phuong','dai'])
  .concat(langSenParkingTreeLine(1,6,11,1.8,['phuong','bang']));
export const langSenParkingSite={
  id:'way/428480343',
  placeId:'bai-xe',
  center:[-42,160],
  eye:[-82,160],
  target:[-42,160],
  parked:[
    {id:'model/lang-sen-parking/vehicle/0',variant:'coach-29-a',center:[-65,155]},
    {id:'model/lang-sen-parking/vehicle/1',variant:'coach-29-b',center:[-25,175]},
    {id:'model/lang-sen-parking/vehicle/2',variant:'minibus-9-a',center:[-70,130]},
    {id:'model/lang-sen-parking/vehicle/3',variant:'minibus-9-b',center:[-20,155]},
    {id:'model/lang-sen-parking/vehicle/4',variant:'car-sedan',center:[-50,135]},
    {id:'model/lang-sen-parking/vehicle/5',variant:'car-suv',center:[-40,165]},
    {id:'model/lang-sen-parking/vehicle/6',variant:'car-hatchback',center:[-10,160]},
    {id:'model/lang-sen-parking/vehicle/7',variant:'car-sedan',center:[0,175]},
    {id:'model/lang-sen-parking/vehicle/8',variant:'car-suv',center:[5,170]}
  ].map(vehicle=>({...vehicle,yaw:Math.atan2(54,38),confidence:'estimated'})),
  lawns:[
    parkingStrip('lang-sen',0,
      langSenParkingPoint(.2,0),langSenParkingPoint(.45,0),3,-10,904),
    parkingStrip('lang-sen',1,
      langSenParkingAxis[0],langSenParkingAxis[1],3,11,905),
    parkingStrip('lang-sen',2,
      langSenParkingPoint(.65,0),langSenParkingAxis[1],3,-10,906)
  ],
  trees:langSenParkingTrees,
  traffic:{
    rootName:'lang-sen-parking-traffic',
    path:[
      [-7.6899,202.8532],[-13.5047,187.2303],[-6.2572,181.6928],
      [-69.546,139.7722],
      [-77.2675,151.4255],[-22.88,187.4527],[-13.5047,187.2303]
    ],
    clearance:3,
    obstacleClearance:.6,
    reference:'https://sanpham.starglobal3d.com/smart-heritage-3d/kdt-kim-lien/?startscene=scene_khu-vuc-cong-ra-vao-view_(4)&startactions=lookat(337.35,13.12,120,0,0);',
    vehicles:[
      {id:'model/lang-sen-parking/coach-29-c',variant:'coach-29-c',phase:.08,speed:4.5,lane:0},
      {id:'model/lang-sen-parking/minibus-9-moving',variant:'minibus-9-b',phase:.4,speed:5.3,lane:0},
      {id:'model/lang-sen-parking/car-pickup-moving',variant:'car-pickup',phase:.625,speed:6.2,lane:0}
    ]
  }
};

export const parkingSites=[westParkingSite,langSenParkingSite];

export function shopPlacement(feature) {
  const corners=feature.points[0].slice(0,4);
  if (Math.hypot(corners[1][0]-corners[0][0],corners[1][1]-corners[0][1])
    < Math.hypot(corners[2][0]-corners[1][0],corners[2][1]-corners[1][1])) corners.push(corners.shift());
  const [a,b,c,d]=corners;
  const center=[(a[0]+b[0]+c[0]+d[0])/4,(a[1]+b[1]+c[1]+d[1])/4];
  const width=Math.hypot(b[0]-a[0],b[1]-a[1]),depth=Math.hypot(c[0]-b[0],c[1]-b[1]);
  let yaw=Math.atan2(a[1]-b[1],b[0]-a[0]);
  if ((-163-center[0])*Math.sin(yaw)+(85-center[1])*Math.cos(yaw)<0) yaw+=Math.PI;
  return {center,width,depth,yaw};
}

export const gardenPlants = [
  {kind:'palm',position:[-44,-84],height:8},
  {kind:'palm',position:[-56,-82],height:9},
  {kind:'palm',position:[-60,-72],height:7},
  {kind:'palm',position:[-65,-30],height:8},
  {kind:'bamboo',position:[-98,-12],height:6},
  {kind:'bamboo',position:[-90,-2],height:7},
  {kind:'bamboo',position:[-82,-22],height:6},
  {kind:'palm',position:[-135,90],height:7},
  {kind:'palm',position:[-104,94],height:8}
];
