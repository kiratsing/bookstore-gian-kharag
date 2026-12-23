// @ts-check
import { readFile } from 'node:fs/promises';
import { defineConfig } from 'astro/config';

/**
 * Serves sample-data/catalog.json at /data/catalog.json in `astro dev` only.
 * It stays out of public/ so a build can never overwrite the real catalog,
 * which the sync Lambda writes to the same path in S3.
 */
const sampleCatalog = {
  name: 'sample-catalog',
  /** @param {import('vite').ViteDevServer} server */
  configureServer(server) {
    server.middlewares.use('/data/catalog.json', async (_req, res) => {
      const body = await readFile(new URL('./sample-data/catalog.json', import.meta.url));
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(body);
    });
  },
};

export default defineConfig({
  // CloudFront rewrites /basket/ to /basket/index.html (infra/20-site.yaml).
  trailingSlash: 'always',
  build: { format: 'directory' },
  devToolbar: { enabled: false },
  vite: { plugins: [sampleCatalog] },
});
