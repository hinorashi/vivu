// Snapshot the public VR360 tour's capture points (titles + GPS only, no imagery) for placing models.
import { writeFile } from 'node:fs/promises';

const tour = 'https://vr360.com.vn/projects/ditich-langkimlien-vr360/';
const res = await fetch(new URL('pano.xml', tour));
if (!res.ok) throw new Error(`pano.xml: HTTP ${res.status}`);
const xml = await res.text();
const unescape = s => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const nodes = [];
// Attribute values may legally contain '>', so match quoted values explicitly.
for (const [, attrs] of xml.matchAll(/<userdata\b((?:[^>"]|"[^"]*")*)>/g)) {
  const a = Object.fromEntries([...attrs.matchAll(/(\w+)="([^"]*)"/g)].map(([, k, v]) => [k, unescape(v)]));
  const lat = Number(a.latitude), lon = Number(a.longitude);
  if (!a.nodeid || !lat || !lon) continue;
  // Pano2VR stores -3048 for ground captures; a positive altitude is a drone position, not the landmark.
  nodes.push({ id: a.nodeid, title: a.title.trim(), position: [lon, lat], aerial: Number(a.altitude) > 0, heading: Number(a.heading) || 0 });
}
if (nodes.length < 50) throw new Error(`Only ${nodes.length} capture points found; the tour format may have changed.`);
const data = { source: tour, note: 'Toạ độ điểm chụp do VR360 công bố, dùng làm tham khảo vị trí; không chứa ảnh.',
  retrieved: new Date().toISOString().slice(0, 10), nodes };
await writeFile(new URL('../assets/panoramas.json', import.meta.url), JSON.stringify(data, null, 1) + '\n');
console.log(`Imported ${nodes.length} capture points.`);
