import { readFile,writeFile } from 'node:fs/promises';
import { readMap } from '../src/map.js';
import { readPlaces } from '../src/places.js';
import { buildPlaceGraph } from '../src/place-graph.js';

const json=async path=>JSON.parse(await readFile(new URL(path,import.meta.url),'utf8'));
const [map,vr360,starglobal,mappings]=await Promise.all([
  json('../lang-sen.geo.json'),json('../assets/panoramas.json'),json('../assets/starglobal-scenes.json'),json('../assets/place-links.json')
]);
const data=buildPlaceGraph(readPlaces(readMap(map)),vr360,starglobal,mappings);
const target=new URL('../assets/place-graph.json',import.meta.url), output=JSON.stringify(data,null,1)+'\n';
const args=process.argv.slice(2);
if (args.length && (args.length!==1||args[0]!=='--check')) throw new Error('Dùng: node scripts/build-place-graph.mjs [--check]');
if (args[0]==='--check') {
  if (await readFile(target,'utf8')!==output) throw new Error('Graph đã cũ. Chạy npm run graph:build và lưu kết quả.');
} else await writeFile(target,output);
console.log(`${data.nodes.length} node, ${data.edges.length} quan hệ; ${args[0]==='--check'?'đã đồng bộ':'đã xuất JSON'}.`);
