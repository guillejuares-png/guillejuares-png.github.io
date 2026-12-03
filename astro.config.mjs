// @ts-check
import { defineConfig } from 'astro/config';

// Sitio estático: `npm run build` genera la carpeta dist/ lista para subir
// a Vercel, Netlify o GitHub Pages.
export default defineConfig({
  site: 'https://guillejuares-png.github.io',
  output: 'static',
  trailingSlash: 'ignore',
});
