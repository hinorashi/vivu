// Scene metres; these placements illustrate the site, not a surveyed inventory.
export const wellSite = { id:'model/gieng-coc', center:[-85,-12], radius:4.5, eye:[-82,3] };

// Main axis of the memorial complex, from the Bái đường (north-east) out to the gate (south-west),
// fitted to OSM footprints and VR360 ground nodes 9, 60, 62 and 54. `yaw` faces the gate outward.
const axisOrigin=[-18.75,-67], axis=[-.555,.832], across=[.832,.555];
export const onAxis=(t,s=0)=>[0,1].map(i=>+(axisOrigin[i]+t*axis[i]+s*across[i]).toFixed(2));
const axisYaw=Math.atan2(axis[0],axis[1]);
export const centerSite = {
  gate:{id:'model/cong-tam-quan',center:onAxis(90),yaw:axisYaw,eye:onAxis(102)},
  flowerBed:{id:'model/bon-hoa',center:onAxis(43),yaw:axisYaw,width:9,depth:4.5,eye:onAxis(52)},
  bonsai:[12,18,24,30].flatMap(t=>[onAxis(t,-8),onAxis(t,8)])
};

// Thatched house of Nguyễn Sinh Sắc near VR360 interior node27; the yard is not mapped in OSM.
export const sacHouse = { id:'model/nha-cu-sac', center:[-160,-143], width:14, depth:7, yaw:0 };

export const shopSites = [
  {id:'way/428165584',label:'QUÀ LƯU NIỆM'},
  {id:'way/428165589',label:'NÓN LÁ · QUÀ QUÊ'},
  {id:'way/428165588',label:'NƯỚC MÁT'},
  {id:'way/428165594',label:'SÁCH QUÊ BÁC'},
  {id:'way/428165590',label:'ĐẶC SẢN XỨ NGHỆ'}
];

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
