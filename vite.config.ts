import { defineConfig } from 'vite';

// GitHub Pages serves this project from https://sweedee.github.io/assetflip/,
// so all asset URLs need that path prefix instead of root-relative "/".
export default defineConfig({
  base: '/assetflip/',
});
