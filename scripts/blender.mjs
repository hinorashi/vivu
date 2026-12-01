// npm run blender -- --check                       → in phiên bản, xuất thử khối lập phương và kiểm tra GLB
// npm run blender -- model.blend assets/name-v2.glb → xuất model.blend thành GLB cho web
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

function findBlender() {
  if (process.env.BLENDER) return process.env.BLENDER;
  const root = 'C:\\Program Files\\Blender Foundation';
  const installed = existsSync(root) ? readdirSync(root).filter(d => /^Blender /.test(d)).sort((a, b) => b.localeCompare(a, undefined, { numeric: true })) : [];
  for (const dir of installed) if (existsSync(join(root, dir, 'blender.exe'))) return join(root, dir, 'blender.exe');
  return 'blender';
}

function run(args) {
  const result = spawnSync(findBlender(), args, { encoding: 'utf8' });
  if (result.error) throw new Error(`Không chạy được Blender (đặt biến BLENDER nếu cần): ${result.error.message}`);
  if (result.status) throw new Error(`Blender lỗi:\n${result.stderr || result.stdout}`);
  return result.stdout;
}

const script = fileURLToPath(new URL('./blender-export.py', import.meta.url));
const args = process.argv.slice(2);
if (args[0] === '--check') {
  console.log(run(['--version']).split('\n')[0]);
  const dir = mkdtempSync(join(tmpdir(), 'vivu-blender-')), out = join(dir, 'cube.glb');
  try {
    run(['-b', '--factory-startup', '-P', script, '--', out]);
    const glb = readFileSync(out);
    if (glb.toString('latin1', 0, 4) !== 'glTF' || glb.readUInt32LE(4) !== 2) throw new Error('GLB xuất ra không hợp lệ.');
    console.log(`OK: xuất thử GLB ${glb.length} byte`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
} else if (args.length === 2 && args[0].endsWith('.blend') && args[1].endsWith('.glb')) {
  if (existsSync(args[1])) throw new Error(`${args[1]} đã tồn tại: hãy đặt tên biến thể mới thay vì ghi đè.`);
  console.log(run(['-b', args[0], '-P', script, '--', args[1]]).match(/VIVU_EXPORTED .*/)?.[0]);
} else {
  console.error('Dùng: npm run blender -- --check | npm run blender -- model.blend assets/name-v2.glb');
  process.exit(1);
}
