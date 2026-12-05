import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';

const [inputPath, outputPath] = process.argv.slice(2);
if (!inputPath || !outputPath || !inputPath.endsWith('.glb') || !outputPath.endsWith('.glb')) {
  console.error('Dùng: npm run asset:locomotion -- input.glb assets/name-opt.glb');
  process.exit(1);
}
const input = resolve(inputPath), output = resolve(outputPath);
if (!existsSync(input)) throw new Error(`Không tìm thấy ${input}.`);
if (existsSync(output)) throw new Error(`${output} đã tồn tại; hãy dùng tên phiên bản mới.`);
const clipNames = new Set(['Idle', 'Walk', 'Run', 'Run_Back', 'Run_Left', 'Run_Right']);

const glb = readFileSync(input);
if (glb.toString('latin1', 0, 4) !== 'glTF' || glb.readUInt32LE(4) !== 2) {
  throw new Error('Đầu vào không phải GLB 2.0.');
}
const jsonLength = glb.readUInt32LE(12);
const document = JSON.parse(glb.subarray(20, 20 + jsonLength).toString('utf8').replace(/\0/g, ''));
const binHeader = 20 + jsonLength;
const binLength = glb.readUInt32LE(binHeader);
const bin = glb.subarray(binHeader + 8, binHeader + 8 + binLength);
const clips = (document.animations ?? []).filter(animation => {
  const name = animation.name?.split('|').at(-1);
  return name && [...clipNames].some(candidate => candidate.toLowerCase() === name.toLowerCase());
});
const walk = clips.filter(animation => /(^|\|)Walk$/i.test(animation.name ?? ''));
if (walk.length !== 1) throw new Error(`Cần đúng một clip Walk; tìm thấy ${walk.length}.`);
for (const name of clipNames) {
  const count = clips.filter(animation => /(^|\|)[^|]+$/i.test(animation.name ?? '')
    && animation.name.split('|').at(-1).toLowerCase() === name.toLowerCase()).length;
  if (count > 1) throw new Error(`Clip locomotion "${name}" bị trùng ${count} lần.`);
}

const componentCount = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const componentBytes = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const reader = { 5120: 'readInt8', 5121: 'readUInt8', 5122: 'readInt16LE', 5123: 'readUInt16LE',
  5125: 'readUInt32LE', 5126: 'readFloatLE' };
for (const animation of clips) {
  for (const channel of animation.channels) {
    if (channel.target.path !== 'translation') continue;
    const node = document.nodes[channel.target.node];
    if (!/(^|[|:.])(Body|Hips|Root|Pelvis)$/i.test(node?.name ?? '')) continue;
    const sampler = animation.samplers[channel.sampler];
    const accessor = document.accessors[sampler.output];
    const view = document.bufferViews[accessor.bufferView];
    const count = componentCount[accessor.type];
    const bytes = componentBytes[accessor.componentType] ?? 0;
    const stride = view.byteStride ?? bytes * count;
    const offset = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    const first = [];
    let travel = 0;
    for (let i = 0; i < accessor.count; i++) {
      const sample = [];
      for (let axis = 0; axis < count; axis++) {
        sample[axis] = bin[reader[accessor.componentType]](offset + i * stride + axis * bytes);
      }
      if (!first.length) first.push(...sample);
      travel = Math.max(travel, Math.hypot(...sample.map((value, axis) => value - first[axis])));
    }
    if (travel > .05) {
      throw new Error(`Clip "${animation.name}" có root-motion ${travel.toFixed(2)} m tại "${node.name}".`);
    }
  }
}
document.animations = clips;

const source = Buffer.from(JSON.stringify(document), 'utf8');
const json = Buffer.alloc(Math.ceil(source.length / 4) * 4, 0x20);
source.copy(json);
const dir = mkdtempSync(join(tmpdir(), 'vivu-poly-pizza-'));
try {
  const walkPath = join(dir, `${basename(output, '.glb')}-walk.glb`);
  const padding = (4 - binLength % 4) % 4;
  const prepared = Buffer.alloc(20 + json.length + 8 + binLength + padding);
  prepared.writeUInt32LE(0x46546c67, 0);
  prepared.writeUInt32LE(2, 4);
  prepared.writeUInt32LE(prepared.length, 8);
  prepared.writeUInt32LE(json.length, 12);
  prepared.writeUInt32LE(0x4e4f534a, 16);
  json.copy(prepared, 20);
  prepared.writeUInt32LE(binLength, 20 + json.length);
  prepared.writeUInt32LE(0x004e4942, 24 + json.length);
  bin.copy(prepared, 28 + json.length);
  writeFileSync(walkPath, prepared);

  const command = process.platform === 'win32'
    ? [process.env.ComSpec ?? 'cmd.exe', ['/d', '/s', '/c', 'npx', '--yes', '@gltf-transform/cli',
      'prune', walkPath, output]]
    : ['npx', ['--yes', '@gltf-transform/cli', 'prune', walkPath, output]];
  const result = spawnSync(command[0], command[1], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status) throw new Error(`gltf-transform prune lỗi với mã ${result.status}.`);
  console.log(`Đã tạo ${output} với ${clips.length} clip locomotion: ${clips.map(clip => clip.name).join(', ')}.`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
