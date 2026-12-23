/**
 * Next.js Server Boot Instrumentation.
 * Prewarms Firestore taxonomy/catalog caches and top canonical HTML routes in the background
 * right after a production container starts so the very first crawler request hits warm memory & ISR.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (process.env.NODE_ENV !== 'production') return;
  if (process.env.NEXT_PHASE === 'phase-production-build') return;

  const timer = setTimeout(() => {
    void (async () => {
      try {
        const [
          { getAllSitemapTaxonomyData, getCatalogManifest },
          { collectPrewarmPaths, collectSitemapShardPaths, prewarmUrls },
          { startIndexNowScheduler },
        ] = await Promise.all([
          import('@/lib/data/firestore-reader'),
          import('@/lib/seo/prewarm'),
          import('@/lib/seo/indexnow-scheduler'),
        ]);

        // 1. Warm server data caches immediately
        await Promise.allSettled([getAllSitemapTaxonomyData(), getCatalogManifest()]);

        // 2. Warm sitemap index, all sitemap shards, and top canonical routes against the local server instance
        const [shardPaths, paths] = await Promise.all([
          collectSitemapShardPaths(),
          collectPrewarmPaths(60),
        ]);
        const port = Number(process.env.PORT) || 3000;
        const localBase = `http://127.0.0.1:${port}`;
        const targets = ['/sitemap.xml', ...shardPaths, ...paths];
        if (targets.length > 0) {
          await prewarmUrls(targets, {
            baseUrl: localBase,
            allowLocalLoopback: true,
            concurrency: 3,
            timeoutMs: 10000,
          });
        }

        // 3. Start non-aggressive, change-only IndexNow background scheduler
        startIndexNowScheduler();
      } catch {
        // Startup prewarm & scheduler are best-effort and must never crash the server
      }
    })();
  }, 1500);

  if (typeof timer === 'object' && typeof timer.unref === 'function') {
    timer.unref();
  }
}
