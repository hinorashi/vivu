import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  base:'./',
  build:{
    rollupOptions:{
      input:{
        main:fileURLToPath(new URL('./index.html',import.meta.url)),
        graph:fileURLToPath(new URL('./graph.html',import.meta.url)),
        adminGraph:fileURLToPath(new URL('./admin/graph.html',import.meta.url)),
        admin:fileURLToPath(new URL('./admin.html',import.meta.url)),
        privacy:fileURLToPath(new URL('./privacy.html',import.meta.url)),
        terms:fileURLToPath(new URL('./terms.html',import.meta.url)),
        dataDeletion:fileURLToPath(new URL('./data-deletion.html',import.meta.url))
      }
    }
  }
});
