import { readFile, readdir, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { formatDate } from './site.js';

export async function loadConceptMap() {
  const mapFile = await findConceptMapFile();
  const sourceUrl = new URL(mapFile.file, mapFile.sourceDir);
  const [raw, sourceStat] = await Promise.all([
    readFile(sourceUrl, 'utf8'),
    stat(sourceUrl),
  ]);
  const { data, body } = parseFrontmatter(raw);
  return {
    description: data.description || '',
    section_intro: data.section_intro || '',
    epigraph: data.epigraph || '',
    epigraph_attribution: data.epigraph_attribution || '',
    body_markdown: body.trim(),
    sourcePath: fileURLToPath(sourceUrl),
    modifiedAt: formatDate(sourceStat.mtime),
  };
}

export async function loadConcepts() {
  const concepts = await loadFromMarkdown();

  // slug はそのまま出力ファイル名とURLになる。英小文字・数字・ハイフン以外を含む原稿は、
  // 壊れたURLや意図しない場所への書き出しを避けるため、警告を出して生成から外す。
  const published = concepts.filter((concept) => {
    if (concept.is_published === false) return false;
    if (SLUG_PATTERN.test(concept.slug)) return true;
    if (!warnedSlugs.has(concept.sourcePath)) {
      warnedSlugs.add(concept.sourcePath);
      console.warn(`[warn] skipped ${concept.sourcePath}: slug "${concept.slug}" must use lowercase letters, digits and hyphens only`);
    }
    return false;
  });

  return dropDuplicateSlugs(published)
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
}

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const warnedSlugs = new Set();

// Praxis のナビとトップページの節は、公開中の原稿があるときだけ出す。
export async function hasPraxisSection() {
  const concepts = await loadConcepts();
  return concepts.some((concept) => concept.section === 'praxis');
}

// 同じ slug の公開原稿が複数あると、詳細ページは後の原稿で上書きされ、カードだけが重複する。
// 後の原稿を残し、どの原稿を外したかを警告する。
function dropDuplicateSlugs(concepts) {
  const bySlug = new Map();
  for (const concept of concepts) {
    const previous = bySlug.get(concept.slug);
    if (previous && !warnedDuplicateSlugs.has(`${previous.sourcePath}\n${concept.sourcePath}`)) {
      warnedDuplicateSlugs.add(`${previous.sourcePath}\n${concept.sourcePath}`);
      console.warn(`[warn] duplicate slug "${concept.slug}": using ${concept.sourcePath}, ignoring ${previous.sourcePath}`);
    }
    bySlug.delete(concept.slug);
    bySlug.set(concept.slug, concept);
  }
  return [...bySlug.values()];
}

const warnedDuplicateSlugs = new Set();

async function loadFromMarkdown() {
  const concepts = [];
  for (const sourceDir of conceptSourceDirectories()) {
    const files = await readdir(sourceDir);

    for (const file of files.filter(isMarkdownContentFile).sort()) {
      const sourceUrl = new URL(file, sourceDir);
      const [raw, sourceStat] = await Promise.all([
        readFile(sourceUrl, 'utf8'),
        stat(sourceUrl),
      ]);
      const { data, body } = parseFrontmatter(raw);
      if (isConceptMapFile(file, data)) continue;

      const concept = conceptFromMarkdown(body);
      if (!data.title && !concept.title) continue;

      const title = data.title || concept.title;
      const slug = data.slug || slugForConcept(title, concept.relatedTitle, file);

      const sortOrder = data.sort_order
        ? Number(data.sort_order)
        : sortOrderFromFilename(file, concepts.length * 10 + 10);
      concepts.push({
        slug,
        title,
        section: sectionForConcept(data, title),
        related_titles: parseList(data.related_titles) || (concept.relatedTitle ? [concept.relatedTitle] : []),
        redirect_from: parseList(data.redirect_from) || [],
        body_markdown: body.trim(),
        summary_override: data.summary_override || null,
        sort_order: sortOrder,
        is_published: parseBoolean(data.is_published, true),
        sourcePath: fileURLToPath(sourceUrl),
        modifiedAt: formatDate(sourceStat.mtime),
      });
    }
  }

  return concepts;
}

const sectionByTitle = new Map([
  ['スタイルの存在論', 'style'],
  ['歴史的制作的自己', 'style'],
  ['志との戯れ', 'style'],
  ['ペイオフ駆動', 'style'],
  ['動静一如システム', 'concept'],
  ['代替不可能性', 'concept'],
  ['栄光装置', 'concept'],
  ['パラダイム', 'concept'],
]);

function sectionForConcept(data, title) {
  if (data.section === 'style' || data.section === 'concept' || data.section === 'praxis') return data.section;
  return sectionByTitle.get(title) ?? 'concept';
}

// Praxis の原稿は frontmatter の section: praxis で区別する。専用フォルダを作る場合だけ PRAXIS_DIR を指定し、
// そのフォルダを下のどの読み込み元にも追加する。
function conceptSourceDirectories() {
  const praxisDirs = process.env.PRAXIS_DIR
    ? [pathToFileURL(`${resolve(process.env.PRAXIS_DIR)}/`)]
    : [];

  if (process.env.STYLE_DIR && process.env.CONCEPT_DIR) {
    return [
      pathToFileURL(`${resolve(process.env.STYLE_DIR)}/`),
      pathToFileURL(`${resolve(process.env.CONCEPT_DIR)}/`),
      ...praxisDirs,
    ];
  }

  if (process.env.CONCEPTS_DIR) {
    return [pathToFileURL(`${resolve(process.env.CONCEPTS_DIR)}/`), ...praxisDirs];
  }

  return [new URL('../../content/concepts/', import.meta.url), ...praxisDirs];
}

function conceptMapSourceDirectories() {
  if (process.env.STYLE_DIR && process.env.CONCEPT_DIR) {
    return [pathToFileURL(`${resolve(process.env.CONCEPT_DIR)}/`)];
  }

  return conceptSourceDirectories();
}

async function findConceptMapFile() {
  const candidates = [];

  for (const sourceDir of conceptMapSourceDirectories()) {
    const files = (await readdir(sourceDir)).filter(isMarkdownContentFile).sort();
    for (const file of files) {
      const raw = await readFile(new URL(file, sourceDir), 'utf8');
      const { data } = parseFrontmatter(raw);
      candidates.push({ file, sourceDir, data });
    }
  }

  return candidates.find(({ data }) => data.type === 'concept-map')
    ?? candidates.find(({ file }) => conceptMapFilenamePattern.test(file))
    ?? candidates.find(({ file }) => file === defaultConceptMapFilename)
    ?? { file: defaultConceptMapFilename, sourceDir: conceptMapSourceDirectories()[0], data: {} };
}

const defaultConceptMapFilename = '0. Concepts.md';
const conceptMapFilenamePattern = /0[_.\s].*(concept|コンセプト)/i;

function isMarkdownContentFile(name) {
  return name.endsWith('.md') && !name.startsWith('_');
}

function isConceptMapFile(file, data = {}) {
  return data.type === 'concept-map'
    || conceptMapFilenamePattern.test(file)
    || file === defaultConceptMapFilename;
}

function parseFrontmatter(raw) {
  if (!raw.startsWith('---\n')) {
    return { data: {}, body: raw };
  }

  const end = raw.indexOf('\n---', 4);
  if (end === -1) {
    throw new Error('Frontmatter closing --- not found');
  }

  const frontmatter = raw.slice(4, end).trim();
  const body = raw.slice(end + 4).replace(/^\r?\n/, '');
  const data = {};

  for (const line of frontmatter.split(/\r?\n/)) {
    const separator = line.indexOf(':');
    if (separator === -1) continue;
    const key = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim();
    data[key] = value === '' ? null : stripQuotes(value);
  }

  return { data, body };
}

function stripQuotes(value) {
  return String(value).replace(/^["']|["']$/g, '');
}

function parseBoolean(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  return String(value).toLowerCase() === 'true';
}

function parseList(value) {
  if (!value) return null;
  return String(value)
    .split(/(?<!\\),/)
    .map((item) => item.replaceAll('\\,', ',').trim())
    .filter(Boolean);
}

function conceptFromMarkdown(markdown) {
  const lines = String(markdown ?? '').split(/\r?\n/);
  const start = lines.findIndex((line) => /^#{1,6}\s+(?:Title|Concept)\s*$/i.test(line.trim()));
  if (start === -1) return {};

  const values = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (/^#{1,6}\s+/.test(line)) break;
    if (line) values.push(line);
  }

  return {
    title: values[0] || '',
    relatedTitle: values[1] || '',
  };
}

function sortOrderFromFilename(file, fallback) {
  const normalized = file.normalize('NFKC');
  const match = normalized.match(/^(\d+)/);
  if (!match) return fallback;
  return Number(match[1]) * 10;
}

function slugForConcept(title, relatedTitle, file) {
  const known = new Map([
    ['スタイルの存在論', 'style-ontology'],
    ['動静一如システム', 'movement-stillness-nonduality-system'],
    ['代替不可能性', 'the-singularity-of-being'],
    ['歴史的制作的自己', 'historical-poietic-self'],
    ['栄光装置', 'apparatus-of-glory'],
    ['志との戯れ', 'aspiration-play'],
    ['ペイオフ駆動', 'payoff-driven'],
  ]);

  if (known.has(title)) return known.get(title);

  const base = relatedTitle || title || file.replace(/\.md$/, '');
  return String(base)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || file.replace(/\.md$/, '');
}
