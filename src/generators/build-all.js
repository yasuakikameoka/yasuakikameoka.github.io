import { buildReflections } from './build-reflections.js';
import { buildConcepts } from './build-concepts.js';
import { buildAspirations } from './build-aspirations.js';
import { loadConcepts } from '../lib/concepts.js';
import { loadAspirations } from '../lib/aspirations.js';
import { loadReflections } from '../lib/reflections.js';
import { buildIndexSeo } from './build-index-seo.js';
import { buildNav } from './build-nav.js';
import { buildSitemap } from './build-sitemap.js';

await buildIndexSeo();
await buildNav();
const reflectionsBySlug = await buildReflections();
await buildConcepts(reflectionsBySlug);
await buildAspirations(reflectionsBySlug);
await validateReferences();
await buildSitemap();

async function validateReferences() {
  const [concepts, aspirations, reflections] = await Promise.all([
    loadConcepts(),
    loadAspirations(),
    loadReflections(),
  ]);

  const knownSlugs = new Set([
    ...concepts.map((c) => c.slug),
    // 区分や slug を変えた原稿は、redirect_from に書いた旧 slug でも参照できる。
    ...concepts.flatMap((c) => c.redirect_from.map(legacySlug).filter(Boolean)),
    ...aspirations.map((a) => a.slug),
  ]);

  let hasWarnings = false;
  for (const reflection of reflections) {
    for (const ref of reflection.references) {
      if (!knownSlugs.has(ref)) {
        console.warn(`[warn] reflection "${reflection.slug}": unknown reference "${ref}"`);
        hasWarnings = true;
      }
    }
  }

  if (!hasWarnings) {
    console.log('All reflection references validated ✓');
  }
}

function legacySlug(path) {
  const match = /^(?:style|concepts|praxis)\/([a-z0-9-]+)\.html$/.exec(String(path).trim().replace(/^\/+/, ''));
  return match ? match[1] : null;
}
