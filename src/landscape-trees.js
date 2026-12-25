import { project, readTreeSites, selectCanopyIndices } from './map.js';
import { landscapeTreeHideId } from './scene-edits-domain.js';
import { readWalkways } from './walkways.js';
import { entranceGarden, fountainSite, gardenPlants, lotusSite, memorialGarden, stadiumSite } from './village-layout.js';

// Cây cảnh quan chung (OSM + tán canopy + cây trồng thêm trong Live Editor); `crowns` lấy từ assets/canopy.json.
export function readLandscapeTrees(map, crowns, { walkways = readWalkways(map), includeHidden = false } = {}) {
  const hidden = new Set(map.edits?.hidden ?? []);
  const sites = readTreeSites(map.features);
  const mappedTrees = sites.map(tree => [...tree.position, tree.height]).concat(gardenPlants.map(p => [...p.position, p.height]));
  const fountainTrees = fountainSite.trees.concat(entranceGarden.trees, memorialGarden.trees, lotusSite.trees)
    .map(tree => [...tree.position, tree.height]);
  fountainTrees.push([...stadiumSite.banyan, 16]);
  const canopyIndices = selectCanopyIndices({ ...map, canWalk: (x, z) => map.canWalk(x, z) && !walkways.contains(x, z) },
    crowns, mappedTrees.concat(fountainTrees));
  const trees = [
    ...sites.map(tree => ({ id: tree.id, source: 'osm', position: tree.position, height: tree.height })),
    ...canopyIndices.map(i => ({ id: `canopy/${i}`, source: 'canopy', position: project(crowns[i]), height: crowns[i][2] }))
  ].map(tree => ({ ...tree, hidden: hidden.has(landscapeTreeHideId(tree.id)) }))
    .concat((map.edits?.trees ?? []).map(tree => ({ ...tree, source: 'edit', hidden: false })));
  return includeHidden ? trees : trees.filter(tree => !tree.hidden);
}
