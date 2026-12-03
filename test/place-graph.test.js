import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildPlaceGraph,createPlaceGraph } from '../src/place-graph.js';
import { readMap } from '../src/map.js';
import { readPlaces } from '../src/places.js';
import { groupReferences } from '../src/reference-links.js';

const json=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
const data=json('../assets/place-graph.json'),vr360=json('../assets/panoramas.json'),
  star=json('../assets/starglobal-scenes.json'),curation=json('../assets/place-links.json');
const places=readPlaces(readMap(json('../lang-sen.geo.json')));
const graph=createPlaceGraph(data);

test('graph is deterministic and current with every place and both complete capture catalogs',()=>{
  assert.deepEqual(buildPlaceGraph(places,vr360,star,curation),data);
  for(const place of places)assert.equal(graph.get(`vivu:${place.id}`).placeId,place.id);
  for(const [provider,captures] of [['vr360',vr360.nodes],['starglobal',star.scenes]]) {
    assert.equal(graph.nodes.filter(node=>node.kind==='capture'&&node.provider===provider).length,captures.length);
    for(const capture of captures) {
      const node=graph.get(`${provider}:${capture.id}`),url=new URL(node.url);
      assert.deepEqual(node.position,capture.position);
      assert.equal(provider==='vr360'?url.hash.slice(1):url.searchParams.get('startscene'),capture.id);
    }
  }
});

test('lookup is accent-insensitive and bidirectional with explicit evidence and uncertainty',()=>{
  assert.ok(graph.search('ho phun nuoc').some(node=>node.id==='vivu:model/ho-phun-nuoc'));
  assert.ok(graph.search('cay da').some(node=>node.id==='vivu:cay-da'));
  const refs=graph.references('model/ho-phun-nuoc');
  assert.deepEqual(new Set(refs.map(item=>item.node.provider)),new Set(['vr360','starglobal']));
  const observed=refs.find(item=>item.node.id==='vr360:node158');
  assert.equal(observed.edge.confidence,'confirmed');
  assert.ok(graph.neighbors('vr360:node158').some(item=>item.node.id==='vivu:model/ho-phun-nuoc'));
  const existing=graph.references('way/241936043').find(item=>item.node.id==='vr360:node9');
  assert.equal(existing.edge.method,'EXTRACTED');
  assert.equal(existing.edge.confidence,'approximate');
  const candidate=graph.references('model/den-lang-sen').find(item=>item.node.provider==='starglobal');
  assert.equal(candidate.edge.method,'INFERRED');
  assert.equal(candidate.edge.confidence,'unverified');
  assert.equal(candidate.edge.relation,'nearby');
  assert.ok(data.edges.every(edge=>edge.evidence&&edge.sourceFile&&edge.sourceLocator));
});

test('graph preserves missing metadata, photo pins and unmapped places without inventing matches',()=>{
  const missing=star.scenes.find(scene=>scene.position===null);
  assert.ok(missing);
  assert.equal(graph.get(`starglobal:${missing.id}`).position,null);
  assert.equal(graph.get('vivu:nha-tuong-niem').role,'photo_pin');
  assert.equal(graph.references('nut-re-ql46').length,0);
  const aerial=graph.nodes.find(node=>node.kind==='capture'&&node.aerial===true);
  assert.ok(aerial);
  assert.notDeepEqual(aerial.position,graph.get('vivu:model/ho-phun-nuoc').position);
  assert.deepEqual(graph.path('vivu:model/ho-phun-nuoc','vr360:node158').nodes.map(node=>node.id),
    ['vivu:model/ho-phun-nuoc','vr360:node158']);
  assert.equal(graph.path('vivu:nut-re-ql46','vr360:node158'),null);
  assert.throws(()=>graph.get('missing'),/Không tìm thấy/);
});

test('refined service footprints have provisional location tags and explicit nearby references',()=>{
  const ids=['way/428165592','way/428165595','way/428165583','way/428165585','way/428165591'];
  for(const id of ids){
    const place=places.find(item=>item.id===id);
    assert.ok(place,id);
    assert.match(place.name,/tên tạm$/,id);
    assert.match(place.note,/tên gọi tạm theo vị trí/,id);
    const refs=graph.references(id);
    assert.equal(refs.length,1,id);
    assert.equal(refs[0].edge.relation,'nearby',id);
    assert.equal(refs[0].edge.confidence,'approximate',id);
  }
});

test('reception hall has an official location label and nearby panorama reference',()=>{
  const place=places.find(item=>item.id==='way/428165577');
  assert.equal(place.name,'Phòng tiếp khách và hội trường');
  assert.doesNotMatch(place.note,/tên tạm/);
  const ref=graph.references(place.id);
  assert.equal(ref.length,1);
  assert.equal(ref[0].node.id,'vr360:node56');
  assert.equal(ref[0].edge.relation,'nearby');
});

test('graph rejects duplicate IDs, broken endpoints, unsafe URLs and invalid provenance',()=>{
  for(const corrupt of [
    copy=>copy.nodes.push(copy.nodes[0]),
    copy=>{copy.edges[0].target='missing';},
    copy=>{copy.nodes.find(node=>node.kind==='capture').url='javascript:alert(1)';},
    copy=>{copy.nodes.find(node=>node.kind==='capture').url='https://example.com/';},
    copy=>{copy.nodes.find(node=>node.kind==='capture').url='https://vr360.com.vn/projects/ditich-langkimlien-vr360/#node999999';},
    copy=>{copy.edges[0].evidence='';},
    copy=>{copy.edges[0].confidence='certain';}
  ]) {
    const copy=structuredClone(data);corrupt(copy);assert.throws(()=>createPlaceGraph(copy));
  }
  const duplicate=structuredClone(curation);duplicate.mappings.push(duplicate.mappings[0]);
  assert.throws(()=>buildPlaceGraph(places,vr360,star,duplicate),/Trùng ánh xạ/);
  const broken=structuredClone(curation);broken.mappings[0].scenes=['node999999'];
  assert.throws(()=>buildPlaceGraph(places,vr360,star,broken),/không hợp lệ/);
});

test('reference groups collapse numbered captures of one tour without losing any link',()=>{
  const ref=(provider,label)=>({node:{provider,label},edge:{}});
  const groups=groupReferences([
    ref('starglobal','Nhà A 1'),ref('starglobal','Nhà A 2'),ref('starglobal','Nhà A 10'),ref('starglobal','Nhà A 4)'),
    ref('vr360','Nhà A 1'),ref('vr360','Cổng'),ref('starglobal','Nhà B 3')
  ]);
  assert.deepEqual(groups.map(group=>[group.provider,group.stem,group.items.map(item=>item.number)]),[
    ['starglobal','Nhà A',['1','2','10','4']],['vr360','Nhà A',['1']],['vr360','Cổng',[null]],['starglobal','Nhà B',['3']]
  ]);
  for(const place of places) {
    const refs=graph.references(place.id),grouped=groupReferences(refs);
    assert.deepEqual(grouped.flatMap(group=>group.items.map(item=>item.node.id)).sort(),refs.map(item=>item.node.id).sort());
  }
});
