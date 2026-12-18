import {defineConfig} from 'vite'
import {buildInfoPlugin} from './scripts/build-info.mjs'
export default defineConfig({
  base: './',
  plugins: [buildInfoPlugin()],
  build: {target:'es2022', rollupOptions: {output:{manualChunks(id) {
    if(id.includes('elevation.json')) return 'islandsdem'
    if(id.includes('node_modules/three/')) return 'three'
    // The debris physics loads on its own after boot (src/arena-debris.ts).
    if(id.includes('node_modules/@dimforge/')) return 'rapier'
  }}}}
})
