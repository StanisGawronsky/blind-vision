import { defineConfig } from 'vite';

// Na GitHub Pages aplikacja żyje pod /blind-vision/; scripts/deploy.sh podaje tę ścieżkę w BASE_PATH.
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
});
