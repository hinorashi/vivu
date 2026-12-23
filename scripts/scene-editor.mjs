import { createServer } from 'vite';
import { sceneEditorEnv } from './vite-scene-editor.mjs';

// Live Editor chỉ nghe trên loopback; bản build production không chứa editor.html hay API ghi file.
process.env[sceneEditorEnv] = '1';
const server = await createServer({
  mode: 'dev',
  server: { host: '127.0.0.1', open: '/editor.html' }
});
await server.listen();
server.printUrls();
server.bindCLIShortcuts({ print: true });
