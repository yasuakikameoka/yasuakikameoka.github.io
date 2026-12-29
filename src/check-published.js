// 公開中の sitemap.xml にあるページが、生成後の出力にすべて残っているかを確かめる。
// 1ページでも消えていれば失敗させ、公開を止める。意図して消すときは ALLOW_REMOVED=true を渡す。
import { access } from 'node:fs/promises';
import { SITE_URL } from './lib/site.js';

const root = new URL('../', import.meta.url);
const sitemapUrl = process.env.PUBLISHED_SITEMAP_URL || `${SITE_URL}sitemap.xml`;

const response = await fetch(sitemapUrl, { cache: 'no-store' });
if (!response.ok) throw new Error(`${sitemapUrl} を取得できませんでした（HTTP ${response.status}）`);

const paths = [...(await response.text()).matchAll(/<loc>([^<]+)<\/loc>/g)]
  .map((match) => decodeURIComponent(new URL(match[1]).pathname).slice(1));
if (paths.length === 0) throw new Error(`${sitemapUrl} にページがありません`);

const missing = [];
for (const path of paths) {
  const file = path === '' || path.endsWith('/') ? `${path}index.html` : path;
  try {
    await access(new URL(file, root));
  } catch {
    missing.push(file);
  }
}

if (missing.length === 0) {
  console.log(`公開中の${paths.length}ページがすべて残っています。`);
} else {
  console.error(`公開中の${missing.length}ページが生成結果にありません:\n${missing.map((file) => `- ${file}`).join('\n')}`);
  if (process.env.ALLOW_REMOVED !== 'true') process.exit(1);
  console.error('ALLOW_REMOVED=true のため続行します。');
}
