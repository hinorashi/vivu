import { createHash } from 'node:crypto';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseSceneEditsSource, serializeSceneEdits, summarizeSceneEdits } from '../src/scene-edits-domain.js';

export const sceneEditorEnv = 'VIVU_SCENE_EDITOR';
export const sceneEditsFile = 'src/scene-edits.js';
const apiPath = '/__vivu-editor/scene-edits';
const loopbackAddresses = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const loopbackHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
const bodyLimit = 4 * 1024 * 1024;

export const sourceHash = source => createHash('sha256').update(source).digest('hex');

export function isLoopbackRequest(req) {
  if (!loopbackAddresses.has(req.socket?.remoteAddress)) return false;
  const origin = req.headers.origin;
  if (origin === undefined) return req.method === 'GET';
  try {
    return loopbackHosts.has(new URL(origin).hostname);
  } catch {
    return false;
  }
}

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > bodyLimit) throw Object.assign(new Error('Dữ liệu gửi lên quá lớn.'), { status: 413 });
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

// Chỉ ghi src/scene-edits.js; kiểm tra hash để không đè thay đổi vừa sửa tay trong VS Code.
export async function handleSceneEditsRequest(req, res, { root = process.cwd() } = {}) {
  const file = resolve(root, sceneEditsFile);
  if (!isLoopbackRequest(req)) return send(res, 403, { error: 'Live Editor chỉ nhận yêu cầu từ máy cục bộ.' });
  try {
    if (req.method === 'GET') {
      const source = await readFile(file, 'utf8');
      return send(res, 200, { edits: parseSceneEditsSource(source), hash: sourceHash(source), source, file: sceneEditsFile });
    }
    if (req.method !== 'PUT') return send(res, 405, { error: 'Chỉ hỗ trợ GET và PUT.' });
    if (req.headers['x-vivu-editor'] !== '1' || !String(req.headers['content-type']).startsWith('application/json')) {
      return send(res, 400, { error: 'Thiếu header của Live Editor.' });
    }
    const { edits, baseHash } = await readBody(req);
    const current = await readFile(file, 'utf8');
    if (baseHash !== sourceHash(current)) {
      return send(res, 409, { error: `${sceneEditsFile} vừa bị sửa ngoài Live Editor. Tải lại để gộp trước khi lưu.`, hash: sourceHash(current) });
    }
    const source = serializeSceneEdits(edits);
    const temp = `${file}.${process.pid}.tmp`;
    await writeFile(temp, source, 'utf8');
    await rename(temp, file);
    return send(res, 200, { hash: sourceHash(source), source, summary: summarizeSceneEdits(parseSceneEditsSource(source)) });
  } catch (error) {
    return send(res, error.status ?? 400, { error: error.message });
  }
}

export function sceneEditorPlugin({ enabled = process.env[sceneEditorEnv] === '1' } = {}) {
  return {
    name: 'vivu-scene-editor',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const { pathname } = new URL(req.url, 'http://localhost');
        const editorPage = pathname === '/editor.html';
        if (!editorPage && pathname !== apiPath) return next();
        if (!enabled) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          return res.end('Live Editor chỉ bật khi chạy npm run editor.');
        }
        if (editorPage) {
          if (!loopbackAddresses.has(req.socket?.remoteAddress)) {
            res.statusCode = 403;
            return res.end('Live Editor chỉ mở trên máy cục bộ.');
          }
          return next();
        }
        handleSceneEditsRequest(req, res, { root: server.config.root }).catch(next);
      });
    }
  };
}
