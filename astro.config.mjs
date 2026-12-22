import { defineConfig } from 'astro/config';

// The live site (www.440andfriends.com) sets SITE_BASE="/" in the deploy workflow.
// Left unset (local builds) it keeps the old preview path /440andfriends.
const base = process.env.SITE_BASE ?? '/440andfriends';

export default defineConfig({
  site: process.env.SITE_URL ?? 'https://mykal792.github.io',
  base,
  trailingSlash: 'ignore',
  build: { inlineStylesheets: 'always' },
  compressHTML: true,
});
