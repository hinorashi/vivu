import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import panelUrl from '../assets/bamboo-panel.glb?url';
import potUrl from '../assets/clay-pot.glb?url';
import thatchUrl from '../assets/thatch-roof.jpg';
import bambooUrl from '../assets/bamboo-weave.jpg';
import tileUrl from '../assets/clay-roof.jpg';

export async function loadHeritageAssets(renderer) {
  const gltf = new GLTFLoader(), images = new T.TextureLoader();
  const load = (loader, url, label) => loader.loadAsync(url).catch(error => {
    throw new Error(`Không tải được ${label}.`, { cause: error });
  });
  const [panel, pot, thatch, bamboo, tile] = await Promise.all([
    load(gltf, panelUrl, 'mẫu phên tre'),
    load(gltf, potUrl, 'mẫu chậu cây'),
    load(images, thatchUrl, 'vật liệu mái tranh'),
    load(images, bambooUrl, 'vật liệu vách tre'),
    load(images, tileUrl, 'vật liệu mái ngói')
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
    thatch: new T.MeshLambertMaterial({ map: thatch, side: T.DoubleSide }),
    bamboo: new T.MeshLambertMaterial({ map: bamboo, side: T.DoubleSide }),
    tile: new T.MeshLambertMaterial({ map: tile, side: T.DoubleSide })
  };
}
