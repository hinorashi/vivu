// Convert the Kim Lien OSM API bbox extract (not planet files) to a local GeoJSON snapshot.
import { readFile, writeFile } from 'node:fs/promises';

if (!process.argv[2]) throw new Error('Usage: node scripts/import-osm.mjs <map.osm.json>');
const osm = JSON.parse(await readFile(process.argv[2], 'utf8'));
const nodes = new Map(osm.elements.filter(e => e.type === 'node').map(n => [n.id, [n.lon, n.lat]]));
const ways = new Map(osm.elements.filter(e => e.type === 'way').map(w => [w.id, w]));
const features = [];
const line = w => w.nodes.map(id => {
  if (!nodes.has(id)) throw new Error(`Missing node ${id} in way ${w.id}`);
  return nodes.get(id);
});
const ring = w => {
  if (!w || w.nodes[0] !== w.nodes.at(-1)) throw new Error('Expected a complete, closed OSM ring');
  return line(w);
};
function add(e, kind, type, coordinates, properties = {}) {
  features.push({ type: 'Feature', id: `${e.type}/${e.id}`, properties: { kind, ...properties }, geometry: { type, coordinates } });
}
for (const w of ways.values()) {
  const t = w.tags ?? {};
  const kind = t.building ? 'building' : t.landuse === 'basin' || t.natural === 'water' ? 'water'
    : t.landuse === 'grass' ? 'garden' : t.landuse === 'farmyard' ? 'yard'
    : t.amenity === 'parking' ? 'parking' : t.highway && t.area === 'yes' ? 'plaza' : null;
  if (kind) add(w, kind, 'Polygon', [ring(w)], t.name ? { name: t.name } : {});
  else if (t.highway) add(w, 'road', 'LineString', line(w), {
    highway: t.highway, ...Object.fromEntries(['name', 'ref', 'junction', 'oneway', 'surface', 'width', 'sidewalk', 'access', 'foot']
      .filter(k => t[k]).map(k => [k, t[k]]))
  });
  else if (t.natural === 'tree_row') add(w, 'trees', 'LineString', line(w), { height: Number(t.height) || 4 });
}
for (const e of osm.elements) {
  if (e.type === 'node' && e.tags?.natural === 'tree') add(e, 'tree', 'Point', nodes.get(e.id), { height: Number(e.tags.height) || 5 });
  if (e.type === 'relation' && e.tags?.type === 'multipolygon' && e.tags.highway === 'pedestrian') {
    const rings = role => e.members.filter(m => m.type === 'way' && m.role === role).map(m => ring(ways.get(m.ref)));
    const outers = rings('outer');
    if (outers.length !== 1) throw new Error(`Unsupported multi-outer plaza: ${e.id}`);
    add(e, 'plaza', 'Polygon', [...outers, ...rings('inner')]);
  }
}
const { minlon, minlat, maxlon, maxlat } = osm.bounds;
const data = { type: 'FeatureCollection', attribution: '© OpenStreetMap contributors', license: 'ODbL-1.0',
  bbox: [minlon, minlat, maxlon, maxlat], features };
await writeFile(new URL('../lang-sen.geo.json', import.meta.url), JSON.stringify(data) + '\n');
console.log(`Imported ${features.length} features.`);
