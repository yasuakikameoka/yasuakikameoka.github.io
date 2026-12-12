import { mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { loadConcepts, loadConceptMap } from '../lib/concepts.js';
import { buildNav } from './build-nav.js';
import { escapeAttribute, escapeHtml } from '../lib/escape.js';
import { firstParagraphText, renderConceptMarkdown, renderMarkdown, summaryFromConcept, extractChangelogEntries, stripTrailingChangelog, renderChangelog } from '../lib/markdown.js';
import { renderResonancesSection } from '../lib/reflection-cards.js';
import { canonicalFor, jsonLdScript, OGP_IMAGE, personRef, PERSON_NAME, renderNavLinks, renderSectionHeading, SECTIONS, SITE_NAME, SITE_URL } from '../lib/site.js';

const root = new URL('../../', import.meta.url);

export async function buildConcepts(reflectionsBySlug = new Map()) {
  const [concepts, conceptMap] = await Promise.all([loadConcepts(), loadConceptMap()]);
  const template = await readFile(new URL('src/templates/concept.html', root), 'utf8');

  const hasPraxis = concepts.some((concept) => concept.section === 'praxis');
  const navLinks = renderNavLinks({ homeHref: '../index.html', hasPraxis });

  for (const dir of CONCEPT_OUTPUT_DIRS) {
    await mkdir(new URL(`${dir}/`, root), { recursive: true });
  }
  await clearGeneratedConceptPages();

  for (const concept of concepts) {
    const outDir = `${sectionDir(concept)}/`;
    const summary = summaryFromConcept(concept);
    const relatedTitles = normalizeRelatedTitles(concept.related_titles);
    const relatedTitlesHtml = relatedTitles.length > 0
      ? `<p class="article-related-title">${relatedTitles.map(escapeHtml).join(' / ')}</p>`
      : '';
    const resonances = resonancesFor(concept, reflectionsBySlug);
    const canonicalUrl = canonicalFor(concept.section, concept.slug);
    const article = {
      '@context': 'https://schema.org',
      '@type': 'Article',
      '@id': `${canonicalUrl}#article`,
      mainEntityOfPage: canonicalUrl,
      url: canonicalUrl,
      headline: concept.title,
      ...(relatedTitles.length > 0 ? {
        alternativeHeadline: relatedTitles.length === 1 ? relatedTitles[0] : relatedTitles,
      } : {}),
      description: summary,
      inLanguage: 'ja',
      image: OGP_IMAGE,
      dateModified: concept.modifiedAt,
      author: personRef(),
      publisher: personRef(),
      isPartOf: { '@id': `${SITE_URL}#website` },
    };
    const html = template
      .replaceAll('{{title}}', () => escapeHtml(concept.title))
      .replaceAll('{{description}}', () => escapeAttribute(summary))
      .replaceAll('{{canonicalUrl}}', () => escapeAttribute(canonicalUrl))
      .replaceAll('{{jsonLd}}', () => jsonLdScript(article))
      .replaceAll('{{slug}}', () => encodeURIComponent(concept.slug))
      .replaceAll('{{nav}}', () => navLinks)
      .replaceAll('{{relatedTitles}}', () => relatedTitlesHtml)
      .replaceAll('{{body}}', () => indent(renderConceptMarkdown(concept.body_markdown), 8))
      .replaceAll('{{resonances}}', () => renderResonancesSection(resonances));

    await writeFile(new URL(`${outDir}${concept.slug}.html`, root), html);
  }

  await writeFile(new URL('concepts/index.html', root), renderConceptIndexPage(concepts, conceptMap, navLinks));
  const redirectCount = await writeRedirectPages(concepts);
  await updateIndexConcepts(concepts, conceptMap);
  console.log(`Built ${concepts.length} concept pages${redirectCount > 0 ? ` and ${redirectCount} redirect pages` : ''}`);
}

// Style・Concepts・Praxis の詳細ページの出力先。
const CONCEPT_OUTPUT_DIRS = [SECTIONS.style.dir, SECTIONS.concept.dir, SECTIONS.praxis.dir];

function sectionDir(concept) {
  return (SECTIONS[concept.section] ?? SECTIONS.concept).dir;
}

function outputPathFor(concept) {
  return `${sectionDir(concept)}/${concept.slug}.html`;
}

// frontmatter の redirect_from に書いた旧パスのうち、転送ページを置けるものだけを返す。
const REDIRECT_PATH_PATTERN = new RegExp(`^(?:${CONCEPT_OUTPUT_DIRS.join('|')})/([a-z0-9-]+)\\.html$`);

function redirectSlug(path) {
  const match = REDIRECT_PATH_PATTERN.exec(String(path).trim().replace(/^\/+/, ''));
  return match ? match[1] : null;
}

// 旧 slug を参照している Reflection も、移した先のページの Resonances に出す。
function resonancesFor(concept, reflectionsBySlug) {
  const slugs = [concept.slug, ...concept.redirect_from.map(redirectSlug).filter(Boolean)];
  const bySlug = new Map();
  for (const slug of slugs) {
    for (const reflection of reflectionsBySlug.get(slug) ?? []) {
      bySlug.set(reflection.slug, reflection);
    }
  }
  return [...bySlug.values()].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
}

// 区分や slug を変えた原稿の旧URLに、新しいページへ転送するだけのページを置く。
// GitHub Pages ではサーバー側の転送を設定できないため、meta refresh と canonical で新URLを示す。
async function writeRedirectPages(concepts) {
  const livePaths = new Set(['concepts/index.html', ...concepts.map(outputPathFor)]);
  const written = new Set();

  for (const concept of concepts) {
    for (const rawPath of concept.redirect_from) {
      const oldPath = String(rawPath).trim().replace(/^\/+/, '');
      if (!redirectSlug(oldPath)) {
        console.warn(`[warn] concept "${concept.slug}": ignoring redirect_from "${rawPath}" (expected style/<slug>.html, concepts/<slug>.html or praxis/<slug>.html)`);
        continue;
      }
      if (livePaths.has(oldPath) || written.has(oldPath)) {
        if (oldPath !== outputPathFor(concept)) {
          console.warn(`[warn] concept "${concept.slug}": redirect_from "${oldPath}" is used by another page; skipped`);
        }
        continue;
      }

      await writeFile(new URL(oldPath, root), renderRedirectPage(concept));
      written.add(oldPath);
    }
  }

  return written.size;
}

function renderRedirectPage(concept) {
  const canonicalUrl = canonicalFor(concept.section, concept.slug);
  const relativeUrl = `../${sectionDir(concept)}/${encodeURIComponent(concept.slug)}.html`;

  return `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(concept.title)} — ${escapeHtml(SITE_NAME)}</title>
  <link rel="canonical" href="${escapeAttribute(canonicalUrl)}">
  <meta http-equiv="refresh" content="0; url=${escapeAttribute(relativeUrl)}">
  <link rel="icon" href="/favicon.png" type="image/png" sizes="192x192">
  <link rel="stylesheet" href="../style.css">
  <script>(function(){var t=localStorage.getItem('theme')||'light';document.documentElement.setAttribute('data-theme',t);})();</script>
</head>
<body>

  <main>
    <section class="profile-section">
      <div class="not-found">
        <h1>${escapeHtml(concept.title)}</h1>
        <p>このページは移動しました。</p>
        <a class="detail-link" href="${escapeAttribute(relativeUrl)}">新しいページを開く →</a>
      </div>
    </section>
  </main>

</body>
</html>
`;
}

async function clearGeneratedConceptPages() {
  for (const dir of CONCEPT_OUTPUT_DIRS) {
    await clearHtmlDir(new URL(`${dir}/`, root));
  }
}

async function clearHtmlDir(dirUrl) {
  const files = await readdir(dirUrl);
  await Promise.all(files
    .filter((file) => file.endsWith('.html'))
    .map((file) => unlink(new URL(file, dirUrl))));
}

async function updateIndexConcepts(concepts, conceptMap) {
  const indexPath = new URL('index.html', root);
  const index = await readFile(indexPath, 'utf8');
  const startMarker = '<!-- concepts:start -->';
  const endMarker = '<!-- concepts:end -->';
  const start = index.indexOf(startMarker);
  const end = index.indexOf(endMarker);

  if (start === -1 || end === -1 || end <= start) {
    throw new Error('Concept markers not found in index.html');
  }

  const section = renderConceptSection(concepts, conceptMap);
  const next = `${index.slice(0, start + startMarker.length)}\n${section}\n    ${index.slice(end)}`;
  await writeFile(indexPath, next);
}

function renderConceptSection(concepts, conceptMap) {
  const sortedConcepts = [...concepts].sort(compareConcepts);
  const styleItems = sortedConcepts.filter((concept) => concept.section === 'style');
  const styleOntology = styleItems[0];
  const styleConcepts = styleItems.slice(1);
  const lensConcepts = sortedConcepts.filter((concept) => concept.section === 'concept');
  const praxisConcepts = sortedConcepts.filter((concept) => concept.section === 'praxis');
  const conceptIntro = firstParagraphText(conceptMap.body_markdown) || conceptMap.section_intro;

  if (!styleOntology) {
    throw new Error('Featured style concept not found');
  }

  // Praxis は公開中の原稿があるときだけ節を出す。
  const praxisSection = praxisConcepts.length > 0
    ? `

    <section id="${SECTIONS.praxis.anchor}">
      ${renderSectionHeading('praxis')}
      <div class="${gridClass(praxisConcepts.length)}">
${praxisConcepts.map(renderConceptCard).join('\n\n')}
      </div>
    </section>`
    : '';

  return `    <section id="${SECTIONS.style.anchor}" class="style-core">
      ${renderSectionHeading('style')}
      ${renderFeaturedConcept(styleOntology)}
      <div class="${gridClass(styleConcepts.length)}">
${styleConcepts.map(renderConceptCard).join('\n\n')}
      </div>
    </section>

    <section id="${SECTIONS.concept.anchor}">
      ${renderSectionHeading('concept')}
      <p class="section-intro">${escapeHtml(conceptIntro)}</p>
      <div class="${gridClass(lensConcepts.length)}">
${lensConcepts.map(renderConceptCard).join('\n\n')}
      </div>
    </section>${praxisSection}`;
}

// カードの枚数に合わせて列数を決める。3枚は3列、それ以外は2列。
function gridClass(count) {
  if (count === 3) return 'concept-grid concept-grid-three';
  if (count === 4) return 'concept-grid concept-grid-four';
  return 'concept-grid';
}

function compareConcepts(a, b) {
  return (a.sort_order ?? 0) - (b.sort_order ?? 0);
}

function conceptUrl(concept) {
  return `${sectionDir(concept)}/${escapeAttribute(concept.slug)}.html`;
}

function renderFeaturedConcept(concept) {
  const summary = summaryFromConcept(concept);
  const relatedTitles = normalizeRelatedTitles(concept.related_titles);
  const related = relatedTitles.length > 0
    ? `<span class="concept-title-related">${relatedTitles.map(escapeHtml).join(', ')}</span>`
    : '';

  return `<a class="style-ontology" href="${conceptUrl(concept)}">
        <span class="concept-title">
          <span class="concept-title-main">${escapeHtml(concept.title)}</span>${related}
        </span>
        <span class="concept-note">${escapeHtml(summary)}</span>
      </a>`;
}

function renderConceptCard(concept) {
  const summary = summaryFromConcept(concept);
  const relatedTitles = normalizeRelatedTitles(concept.related_titles);
  const related = relatedTitles.length > 0
    ? `<span class="concept-title-related">${relatedTitles.map(escapeHtml).join(', ')}</span>`
    : '';

  return `        <a class="concept-card" href="${conceptUrl(concept)}">
          <span class="concept-title">
            <span class="concept-title-main">${escapeHtml(concept.title)}</span>${related}
          </span>
          <span class="concept-note">${escapeHtml(summary)}</span>
        </a>`;
}

function renderConceptIndexPage(concepts, conceptMap, navLinks) {
  const canonicalUrl = canonicalFor('concept-map');
  const title = `Concept Map — ${SITE_NAME}`;
  const socialTitle = `Concept Map — ${PERSON_NAME}`;
  const description = conceptMap.description;
  const collectionPage = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    url: canonicalUrl,
    name: 'Concept Map',
    description,
    inLanguage: 'ja',
    isPartOf: { '@id': `${SITE_URL}#website` },
    author: personRef(),
    publisher: personRef(),
  };
  const cards = concepts.map((concept) => {
    const summary = summaryFromConcept(concept);
    const relatedTitles = normalizeRelatedTitles(concept.related_titles);
    const related = relatedTitles.length > 0
      ? `<span class="concept-title-related">${relatedTitles.map(escapeHtml).join(', ')}</span>`
      : '';
    const href = `../${sectionDir(concept)}/${escapeAttribute(concept.slug)}.html`;
    return `          <a class="concept-card" href="${href}">
            <span class="concept-title">
              <span class="concept-title-main">${escapeHtml(concept.title)}</span>${related}
            </span>
            <span class="concept-note">${escapeHtml(summary)}</span>
          </a>`;
  }).join('\n\n');

  return `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeAttribute(description)}">
  <link rel="canonical" href="${escapeAttribute(canonicalUrl)}">

  <meta property="og:site_name" content="${escapeAttribute(SITE_NAME)}">
  <meta property="og:locale" content="ja_JP">
  <meta property="og:title" content="${escapeAttribute(socialTitle)}">
  <meta property="og:description" content="${escapeAttribute(description)}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${escapeAttribute(canonicalUrl)}">
  <meta property="og:image" content="${escapeAttribute(OGP_IMAGE)}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="629">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeAttribute(socialTitle)}">
  <meta name="twitter:description" content="${escapeAttribute(description)}">
  <meta name="twitter:image" content="${escapeAttribute(OGP_IMAGE)}">
  <link rel="icon" href="/favicon.png" type="image/png" sizes="192x192">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
${indent(jsonLdScript(collectionPage), 2)}

  <link rel="stylesheet" href="../style.css">
  <script>(function(){var t=localStorage.getItem('theme')||'light';document.documentElement.setAttribute('data-theme',t);})();</script>
</head>
<body>

  <header>
    <a class="site-name" href="../index.html">Yasuaki Kameoka</a>
    <nav>
      ${navLinks}
      <button class="theme-toggle" aria-label="ダークモード切替">☾</button>
    </nav>
  </header>

  <main>

    <section class="profile-section">
      <div class="article-header">
        <h1>Concept Map</h1>
        <p class="article-related-title">コンセプトの体系</p>
      </div>

      <div class="article-body concept-map-body">
        <blockquote class="concept-map-epigraph">
          <p>&quot;${escapeHtml(conceptMap.epigraph)}&quot;</p>
          <cite>(${escapeHtml(conceptMap.epigraph_attribution)})</cite>
        </blockquote>

${indent(renderMarkdown(stripTrailingChangelog(conceptMap.body_markdown)), 8)}
${indent(renderChangelog(extractChangelogEntries(conceptMap.body_markdown)), 8)}
      </div>

      <div class="concept-map-grid">
${cards}
      </div>

      <a class="back-link" href="../index.html">Back to Home</a>
    </section>

  </main>

  <footer>
    &copy; Yasuaki Kameoka / 2026
  </footer>

  <script src="../script.js"></script>
</body>
</html>
`;
}

function indent(value, spaces) {
  const padding = ' '.repeat(spaces);
  return String(value).split('\n').map((line) => `${padding}${line}`).join('\n');
}

function normalizeRelatedTitles(value) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }

  if (typeof value === 'string') {
    return value.split(',').map((item) => item.trim()).filter(Boolean);
  }

  return [];
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  // 単独で実行したときも、手書きページのナビを Praxis の有無に合わせる。
  buildNav().then(() => buildConcepts()).catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
