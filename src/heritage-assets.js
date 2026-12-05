import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import panelUrl from '../assets/bamboo-panel-opt.glb?url';
import potUrl from '../assets/clay-pot.glb?url';
import carUrl from '../assets/quaternius-car-opt.glb?url';
import adventurerUrl from '../assets/quaternius-adventurer-opt.glb?url';
import swatUrl from '../assets/quaternius-swat-opt.glb?url';
import businessManUrl from '../assets/quaternius-business-man-opt.glb?url';
import witchUrl from '../assets/quaternius-witch-opt.glb?url';
import suvUrl from '../assets/quaternius-suv-opt.glb?url';
import sportsCarUrl from '../assets/quaternius-sports-car-opt.glb?url';
import racingCarUrl from '../assets/ignition-labs-car-opt.glb?url';
import taxiUrl from '../assets/quaternius-taxi-opt.glb?url';
import thatchUrl from '../assets/thatch-roof.webp';
import bambooUrl from '../assets/bamboo-weave.webp';
import tileUrl from '../assets/clay-roof.webp';

const tourPersonSources = Object.freeze({
  'poly-adventurer': {
    url: adventurerUrl,
    label: 'mẫu nhân vật khám phá',
    height: 1.75
  },
  'poly-swat': {
    url: swatUrl,
    label: 'mẫu nhân vật an ninh',
    height: 1.8
  },
  'poly-business-man': {
    url: businessManUrl,
    label: 'mẫu doanh nhân',
    height: 1.8
  },
  'poly-witch': {
    url: witchUrl,
    label: 'mẫu phù thủy',
    height: 1.8
  }
});
const personLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const personLoads = new Map();

export function loadHeritagePersonVariant(variant) {
  const source = tourPersonSources[variant];
  if (!source) return Promise.reject(new Error(`Mẫu nhân vật nhập khẩu không hợp lệ: ${variant}.`));
  if (!personLoads.has(variant)) {
    personLoads.set(
      variant,
      personLoader.loadAsync(source.url)
        .then(gltf => Object.freeze({
          scene: gltf.scene,
          animations: gltf.animations,
          height: source.height
        }))
        .catch(error => {
          personLoads.delete(variant);
          throw new Error(`Không tải được ${source.label}.`, { cause: error });
        })
    );
  }
  return personLoads.get(variant);
}

export async function loadHeritageAssets(renderer,onProgress=()=>{}) {
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), images = new T.TextureLoader();
  const load = (loader, url, label) => loader.loadAsync(url).catch(error => {
    throw new Error(`Không tải được ${label}.`, { cause: error });
  });
  onProgress('Đang tải vật liệu kiến trúc');
  const [thatch, bamboo, tile] = await Promise.all([
    load(images, thatchUrl, 'vật liệu mái tranh'),
    load(images, bambooUrl, 'vật liệu vách tre'),
    load(images, tileUrl, 'vật liệu mái ngói')
  ]);
  onProgress('Đang tải mẫu chậu cây');
  const pot = await load(gltf, potUrl, 'mẫu chậu cây');
  onProgress('Đang tải mẫu phên tre');
  const panel = await load(gltf, panelUrl, 'mẫu phên tre');
  onProgress('Đang tải mẫu ô tô');
  const [car,suv,sportsCar,racingCar,taxi] = await Promise.all([
    load(gltf, carUrl, 'mẫu ô tô sedan'),
    load(gltf, suvUrl, 'mẫu ô tô SUV'),
    load(gltf, sportsCarUrl, 'mẫu xe thể thao'),
    load(gltf, racingCarUrl, 'mẫu xe đua'),
    load(gltf, taxiUrl, 'mẫu taxi')
  ]);
  onProgress('Đang tải mẫu nhân vật');
  const [adventurer,swat,businessMan,witch] = await Promise.all([
    loadHeritagePersonVariant('poly-adventurer'),
    loadHeritagePersonVariant('poly-swat'),
    loadHeritagePersonVariant('poly-business-man'),
    loadHeritagePersonVariant('poly-witch')
  ]);
  for (const texture of [thatch, bamboo, tile]) {
    texture.colorSpace = T.SRGBColorSpace;
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  }
  panel.scene.traverse(object => {
    if (!object.isMesh) return;
    object.castShadow = object.receiveShadow = true;
    if (object.material.name === 'mat19') object.material.color.set('#aa9875');
    if (object.material.name === 'mat20') object.material.color.set('#655544');
  });
  pot.scene.traverse(object => {
    if (!object.isMesh) return;
    object.castShadow = object.receiveShadow = true;
    object.material.metalness = 0;
  });
  return {
    panel: panel.scene,
    pot: pot.scene,
    car: car.scene,
    vehicles: {
      'car-sedan': car.scene,
      'car-suv': suv.scene,
      'car-sports': sportsCar.scene,
      'car-racing': racingCar.scene,
      'car-taxi': taxi.scene
    },
    people: [
      {id:'people/entrance/0',scene:adventurer.scene,animations:adventurer.animations,height:adventurer.height},
      {id:'people/patrol/0',scene:swat.scene,animations:swat.animations,height:swat.height},
      {id:'people/entrance/1',scene:businessMan.scene,animations:businessMan.animations,height:businessMan.height},
      {id:'people/forecourt/0',scene:witch.scene,animations:witch.animations,height:witch.height}
    ],
    thatch: new T.MeshLambertMaterial({ map: thatch, side: T.DoubleSide }),
    bamboo: new T.MeshLambertMaterial({ map: bamboo, side: T.DoubleSide }),
    tile: new T.MeshLambertMaterial({ map: tile, side: T.DoubleSide })
  };
}
