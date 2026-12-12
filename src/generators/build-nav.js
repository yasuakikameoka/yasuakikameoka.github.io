import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { hasPraxisSection } from '../lib/concepts.js';
import { renderNavLinks } from '../lib/site.js';

const root = new URL('../../', import.meta.url);

// 手書きのページ（index.html・404.html）のナビを、生成ページと同じ定義から差し替える。
// 生成範囲は <!-- nav:start --> と <!-- nav:end --> の間。
const STATIC_PAGES = [
  { file: 'index.html', homeHref: 'index.html', anchorBase: '', activeHome: true },
  { file: '404.html', homeHref: 'index.html', anchorBase: 'index.html', activeHome: false },
];

export async function buildNav() {
  const hasPraxis = await hasPraxisSection();

  for (const page of STATIC_PAGES) {
    const pagePath = new URL(page.file, root);
    const html = await readFile(pagePath, 'utf8');
    const startMarker = '<!-- nav:start -->';
    const endMarker = '<!-- nav:end -->';
    const start = html.indexOf(startMarker);
    const end = html.indexOf(endMarker);

    if (start === -1 || end === -1 || end <= start) {
      throw new Error(`Nav markers not found in ${page.file}`);
    }

    const links = renderNavLinks({
      homeHref: page.homeHref,
      anchorBase: page.anchorBase,
      hasPraxis,
      activeHome: page.activeHome,
    });
    const next = `${html.slice(0, start + startMarker.length)}\n      ${links}\n      ${html.slice(end)}`;
    if (next !== html) await writeFile(pagePath, next);
  }
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  buildNav().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
