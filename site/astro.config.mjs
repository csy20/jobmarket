import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

// Supports both custom domain (BASE_PATH="/") and GitHub Pages project site (BASE_PATH="/repo-name/")
const basePath = process.env.BASE_PATH || '/';
const siteUrl = process.env.SITE_URL || 'https://example.github.io';

export default defineConfig({
  site: siteUrl,
  base: basePath,
  output: 'static',
  trailingSlash: 'always',
  integrations: [react()],
  vite: {
    plugins: [tailwindcss()],
    build: {
      chunkSizeWarningLimit: 1200,
    },
  },
});
