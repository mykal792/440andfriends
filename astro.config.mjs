import { defineConfig } from 'astro/config';

// While the site is previewed on GitHub Pages it lives under /440andfriends.
// On launch day (440andfriends.com) set SITE_BASE to "/" in the deploy workflow.
const base = process.env.SITE_BASE ?? '/440andfriends';

export default defineConfig({
  site: process.env.SITE_URL ?? 'https://mykal792.github.io',
  base,
  trailingSlash: 'ignore',
  build: { inlineStylesheets: 'always' },
  compressHTML: true,
});
