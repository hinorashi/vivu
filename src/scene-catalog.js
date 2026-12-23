import * as T from 'three';
import { createBuilding } from './models/buildings.js';
import { createGardenTree } from './models/garden-trees.js';
import { createBamboo, createBonsai, createFlowerBed, createFountain, createKiosk, createPalm, createSign, createVillageWell } from './models/scenery.js';
import { createEntranceProp } from './models/entrance-garden.js';
import { createLitterBin } from './models/pond-garden.js';
import { createCourtLamp, createCourtPlanter } from './models/memorial-garden.js';
import { createVillageFence, createVillageSign } from './models/village-garden.js';
import { createCourtyardDetail } from './models/courtyard-details.js';
import { createParkingBay } from './models/parking-bay.js';
import { createBanyanV2 } from './models/banyan-v2.js';
import { createVehicle, vehicleVariants } from './models/vehicles.js';
import { createPerson, posePerson } from './models/people.js';
import { createImportedPerson } from './models/imported-assets.js';

// Catalog dùng lại factory mô hình sẵn có; `kind: 'mobile'` tạo xe/người có tuyến di chuyển.
// `footprint` ghi đè vùng chắn đo từ bounding box (cây chỉ chắn ở thân, không chắn cả tán).
// `submerged`: mẫu có phần chìm dưới đất/nước (giếng), chỉ báo lún khi bị hạ thấp hơn cao độ 0.
const staticEntry = (id, group, label, build, extra = {}) => ({ id, group, label, kind: 'static', build, ...extra });
const mobileEntry = (id, group, label, mover, speed, build) => ({ id, group, label, kind: 'mobile', mover, speed, build });

const houses = [
  ['thatch', 'Nhà tranh', 9, 5],
  ['thatch-open', 'Nhà tranh mở', 10, 5],
  ['kitchen', 'Bếp tranh', 5, 4],
  ['ngoi-tre', 'Nhà ngói vách tre', 9, 5.5],
  ['nha-go', 'Nhà gỗ', 9, 6],
  ['loren', 'Nhà lò rèn', 7, 5],
  ['den', 'Đền nhỏ', 7, 6],
  ['dinh', 'Đình làng', 15, 7]
];
const vehicleLabels = {
  'coach-29-a': 'Xe khách 29 chỗ (xanh)', 'coach-29-b': 'Xe khách 29 chỗ (cao)', 'coach-29-c': 'Xe khách 29 chỗ (đỏ)',
  'minibus-9-a': 'Xe 9 chỗ (trắng)', 'minibus-9-b': 'Xe 9 chỗ (be)', 'car-sedan': 'Sedan', 'car-hatchback': 'Hatchback',
  'car-suv': 'SUV', 'car-pickup': 'Bán tải', 'car-sports': 'Xe thể thao', 'car-racing': 'Xe đua', 'car-taxi': 'Taxi'
};
const personLabels = {
  classic: 'Khách tham quan', 'ao-dai': 'Cô gái áo dài', 'boy-cap': 'Bé trai đội mũ', 'girl-pigtails': 'Bé gái tóc tết',
  'young-man-casual': 'Thanh niên đeo tai nghe', 'young-woman-jeans': 'Cô gái quần jean', 'elder-man': 'Cụ ông',
  'elder-woman': 'Cụ bà', farmer: 'Bác nông dân', soldier: 'Chú bộ đội', security: 'Bảo vệ'
};
const importedPeople = [
  ['people/entrance/0', 'Nhà thám hiểm (GLB)'],
  ['people/patrol/0', 'Nhân viên an ninh (GLB)'],
  ['people/entrance/1', 'Doanh nhân (GLB)'],
  ['people/forecourt/0', 'Phù thủy hóa trang (GLB)']
];

function proceduralPerson(role, variant) {
  return () => {
    const model = createPerson(role, variant);
    let gait = 0;
    return {
      model,
      animate(dt, moving, speed = 1) {
        if (moving) gait += dt * speed * 7;
        posePerson(model, role, moving ? gait : 0);
      }
    };
  };
}

export const sceneCatalog = Object.freeze([
  ...houses.map(([style, label, width, depth]) => staticEntry(`house/${style}`, 'Nhà cửa', label,
    assets => createBuilding(style, width, depth, assets), { needsAssets: true })),
  staticEntry('house/kiosk', 'Nhà cửa', 'Quầy hàng', assets => createKiosk(4, 3, 'Quầy lưu niệm', assets), { needsAssets: true }),
  ...['bang', 'phuong', 'dai', 'cau', 'tung', 'giay'].map((species, i) => staticEntry(`tree/${species}`, 'Cây cối',
    { bang: 'Cây bàng', phuong: 'Cây phượng', dai: 'Cây đại', cau: 'Cây cau', tung: 'Cây tùng', giay: 'Hoa giấy' }[species],
    () => createGardenTree(species, species === 'giay' ? 3.2 : 8, 17 + i), { footprint: [.8, .8] })),
  staticEntry('tree/palm', 'Cây cối', 'Cây dừa', () => createPalm(8), { footprint: [.7, .7] }),
  staticEntry('tree/bamboo', 'Cây cối', 'Bụi tre', () => createBamboo(6), { footprint: [1.6, 1.6] }),
  staticEntry('tree/banyan', 'Cây cối', 'Cây đa lớn', () => createBanyanV2(176), { footprint: [3, 3] }),
  staticEntry('tree/bonsai', 'Cây cối', 'Chậu bonsai', assets => createBonsai(assets, 2.4), { needsAssets: true }),
  staticEntry('tree/flower-bed', 'Cây cối', 'Bồn hoa', () => createFlowerBed(6, 3)),
  staticEntry('decor/bench', 'Trang trí', 'Ghế đá', () => createEntranceProp('bench')),
  staticEntry('decor/planter', 'Trang trí', 'Bồn cây thấp', () => createEntranceProp('planter')),
  staticEntry('decor/exhibit', 'Trang trí', 'Bảng trưng bày', () => createEntranceProp('exhibit', 'Làng Sen quê Bác')),
  staticEntry('decor/sign', 'Trang trí', 'Biển chỉ dẫn', () => createSign('Lối vào Làng Sen', 3)),
  staticEntry('decor/village-sign', 'Trang trí', 'Biển thông tin làng', () => createVillageSign('interpretive', 'Chào mừng\nđến Làng Sen')),
  staticEntry('decor/lamp', 'Trang trí', 'Đèn sân', () => createCourtLamp()),
  staticEntry('decor/court-planter', 'Trang trí', 'Chậu sen', () => createCourtPlanter('lotus', 31)),
  staticEntry('decor/incense', 'Trang trí', 'Lư hương', () => createCourtyardDetail('incense')),
  staticEntry('decor/bin', 'Trang trí', 'Thùng rác', () => createLitterBin()),
  staticEntry('decor/fence-woven', 'Trang trí', 'Hàng rào tre 6 m', () => createVillageFence(6, 'woven')),
  staticEntry('decor/fence-hedge', 'Trang trí', 'Hàng rào cây 6 m', () => createVillageFence(6, 'hedge')),
  staticEntry('decor/well', 'Trang trí', 'Giếng làng', () => createVillageWell(1.6), { submerged: true }),
  staticEntry('decor/fountain', 'Trang trí', 'Đài phun nước', () => createFountain(3)),
  staticEntry('decor/parking-bay', 'Trang trí', 'Ô đỗ xe', () => createParkingBay(), { collision: false }),
  ...vehicleVariants.map(variant => mobileEntry(`vehicle/${variant}`, 'Xe cộ', vehicleLabels[variant] ?? variant, 'vehicle',
    variant.startsWith('coach') ? 3.5 : 4.5,
    assets => () => ({ model: createVehicle(variant, assets) }))),
  ...Object.entries(personLabels).map(([variant, label]) => mobileEntry(`person/${variant}`, 'Con người', label, 'person', 1.1,
    () => proceduralPerson('walker', variant))),
  mobileEntry('person/guide', 'Con người', 'Hướng dẫn viên', 'person', .9, () => proceduralPerson('guide', 'classic')),
  ...importedPeople.map(([assetId, label], i) => mobileEntry(`person/glb-${i}`, 'Con người', label, 'person', 1.2, assets => () => {
    const asset = assets?.people?.find(item => item.id === assetId);
    if (!asset) throw new Error(`Chưa tải mẫu nhân vật ${label}.`);
    const actor = createImportedPerson(asset.scene, asset.animations, asset.height);
    actor.setLocomotion('idle');
    return { model: actor.root, animate(dt, moving) { actor.update(dt, moving ? 'walk' : 'idle'); } };
  }))
].map(entry => Object.freeze(entry)));

export const catalogGroups = Object.freeze([...new Set(sceneCatalog.map(entry => entry.group))]);

export function catalogEntry(id) {
  return sceneCatalog.find(entry => entry.id === id) ?? null;
}

// Tạo bản thể mới: root là Group để transform của editor không đè lên transform nội tại của mô hình.
export function createCatalogInstance(id, assets) {
  const entry = catalogEntry(id);
  if (!entry) throw new Error(`Không có mẫu “${id}” trong catalog Live Editor.`);
  const root = new T.Group();
  let animate = null;
  if (entry.kind === 'mobile') {
    const instance = entry.build(assets)();
    root.add(instance.model);
    animate = instance.animate ?? null;
  } else {
    root.add(entry.build(assets));
  }
  root.traverse(object => {
    if (object.isMesh && entry.kind === 'static') object.castShadow = object.receiveShadow = true;
  });
  root.userData.catalog = id;
  return { entry, root, animate };
}

export function measureCatalogInstance(root) {
  const previous = [root.position.clone(), root.quaternion.clone(), root.scale.clone()];
  root.position.set(0, 0, 0); root.quaternion.identity(); root.scale.set(1, 1, 1);
  root.updateMatrixWorld(true);
  const size = new T.Box3().setFromObject(root).getSize(new T.Vector3());
  [root.position, root.quaternion, root.scale].forEach((target, i) => target.copy(previous[i]));
  root.updateMatrixWorld(true);
  const clean = value => Number.isFinite(value) ? Math.round(value * 100) / 100 : 0;
  return { footprint: [clean(size.x), clean(size.z)], height: clean(size.y) };
}
