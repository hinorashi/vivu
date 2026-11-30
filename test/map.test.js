import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { project, unproject, readMap, selectCanopy } from '../src/map.js';
import { readPlaces } from '../src/places.js';

const map = readMap(JSON.parse(readFileSync(new URL('../lang-sen.geo.json', import.meta.url))));
const stops = readPlaces(map);

test('a point north and east of the shared pin has metre-scale offsets and round-trips', () => {
  const point = [105.5564976, 18.6757468];
  const [x, z] = project(point);
  assert.ok(x > 105 && x < 106 && z > -112 && z < -111);
  const [lon, lat] = unproject([x, z]);
  assert.ok(Math.abs(lat - point[1]) < 1e-9 && Math.abs(lon - point[0]) < 1e-9);
});

test('all tour pins are distinct, inside the modeled area and have a walkable approach', () => {
  assert.equal(new Set(stops.map(s => s.id)).size, stops.length);
  for (const stop of stops) {
    const [x, z] = stop.anchor;
    assert.ok(x > map.left && x < map.right && z > map.top && z < map.bottom, stop.name);
    assert.ok(map.canWalk(...stop.eye), `Blocked viewpoint: ${stop.name}`);
  }
});

test('walking excludes the eastern pond, house interior and uncharted ground', () => {
  assert.equal(map.canWalk(44, -30), false);
  assert.equal(map.canWalk(-19, -67), false);
  assert.equal(map.canWalk(map.left - 2, 0), false);
});

test('Maps points to each landmark, not its walking approach, and preserves the supplied place link', () => {
  for (const stop of stops) {
    if (stop.id === 'lang-sen') {
      assert.equal(stop.mapsUrl, 'https://maps.app.goo.gl/6HNV7NbQZ4jLYAFt6');
      continue;
    }
    const u = new URL(stop.mapsUrl);
    assert.equal(u.origin + u.pathname, 'https://www.google.com/maps/search/');
    assert.equal(u.searchParams.get('api'), '1');
    const [lat, lon] = u.searchParams.get('query').split(',').map(Number);
    const [x, z] = project([lon, lat]);
    assert.ok(Math.hypot(x - stop.anchor[0], z - stop.anchor[1]) < .02, stop.name);
  }
});

test('both shared photo stops retain their original photo, camera position and separate map pin', () => {
  const views = stops.filter(s => s.photoUrl);
  assert.deepEqual(views.map(s => s.photoUrl), ['https://maps.app.goo.gl/4wQ4gyhwBeeghNCP7', 'https://maps.app.goo.gl/PazvvMdET4MSbN766']);
  for (const v of views) {
    assert.deepEqual(v.eye, v.anchor);
    assert.notDeepEqual(v.eye, v.target);
    assert.notEqual(v.mapsUrl, v.photoUrl);
  }
});

test('satellite raster and crown centres cover the same north-up extent as the tour', () => {
  const c = JSON.parse(readFileSync(new URL('../assets/canopy.json', import.meta.url)));
  const png = readFileSync(new URL('../assets/sentinel.png', import.meta.url));
  assert.deepEqual(c.bbox, map.bbox);
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], c.rgbSize);
  assert.ok(Math.abs((map.right - map.left) / c.rgbSize[0] - 10) < .1);
  assert.ok(Math.abs((map.bottom - map.top) / c.rgbSize[1] - 10) < .1);
  assert.ok(c.crowns.length > 0);
  for (const [lon, lat, h] of c.crowns) {
    const [x, z] = project([lon, lat]);
    assert.ok(x > map.left && x < map.right && z > map.top && z < map.bottom && h >= 3);
  }
});

test('canopy filtering preserves courtyard holes but rejects paving, road centres and mapped trees', () => {
  const square = n => [[-n,-n],[n,-n],[n,n],[-n,n],[-n,-n]];
  const courtyard = { kind: 'plaza', points: [square(40), square(20)] };
  const road = { kind: 'road', highway: 'secondary', points: [[-25,0],[25,0]] };
  const candidates = [[8,8],[30,25],[6,2],[9,-10]].map(p => [...unproject(p), 7]);
  const chosen = selectCanopy({ canWalk: () => true, features: [courtyard, road] }, candidates, [[10,-10,5]]);
  assert.equal(chosen.length, 1);
  assert.ok(Math.hypot(chosen[0][0] - 8, chosen[0][1] - 8) < .01);
});
