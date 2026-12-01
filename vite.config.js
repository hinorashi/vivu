import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  base:'./',
  build:{
    rollupOptions:{
      input:{
        main:fileURLToPath(new URL('./index.html',import.meta.url)),
        graph:fileURLToPath(new URL('./graph.html',import.meta.url)),
        feedback:fileURLToPath(new URL('./feedback.html',import.meta.url))
      }
    }
  }
});
