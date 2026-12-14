import { defineConfig } from 'vite';

// Static site build. `base: './'` keeps asset paths relative so the dist folder
// works on Vercel, Netlify and GitHub Pages sub-paths alike.
export default defineConfig({
  base: './',
  server: { host: true, port: 5173 },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
});
