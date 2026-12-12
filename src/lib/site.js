export const SITE_URL = 'https://yasuakikameoka.github.io/';
export const SITE_NAME = '亀岡恭昂 / Yasuaki Kameoka';
export const PERSON_NAME = '亀岡恭昂';
export const PERSON_NAME_EN = 'Yasuaki Kameoka';
export const PERSON_ID = `${SITE_URL}#person`;
export const OGP_IMAGE = `${SITE_URL}images/OGP.png`;
export const PROFILE_IMAGE = `${SITE_URL}images/Profile.jpeg`;
export const SITE_DESCRIPTION = '亀岡恭昂（Yasuaki Kameoka）の公式プロフィール。HERO Impact Capital Vice President、東北大学 ZERO INSTITUTE Director、百代スタジオ 代表取締役、慶應義塾大学SFC研究所 上席所員。科学技術政策・研究とイノベーション・教育を領域に、Style / Concepts / Aspiration / Reflection を綴る。';
export const SAME_AS = [
  'https://www.linkedin.com/in/yasuakikameoka/',
  'https://researchmap.jp/yasuakikameoka',
  'https://www.facebook.com/yasuakikameoka/',
  'https://jglobal.jst.go.jp/detail?JGLOBAL_ID=202101017728853216',
];

// トップページの区分。label は見出しとナビの表記、anchor は index.html 内の id、
// dir は詳細ページの出力先、tagline は見出しの下に置く一行。
export const SECTIONS = {
  style: {
    label: 'Style',
    anchor: 'style',
    dir: 'style',
    tagline: 'How I live — いかに生きるか',
  },
  concept: {
    label: 'Concepts',
    anchor: 'concepts',
    dir: 'concepts',
    tagline: 'How I see the world — 世界をいかに認識するか',
  },
  praxis: {
    label: 'Praxis',
    anchor: 'praxis',
    dir: 'praxis',
    tagline: 'How I act in the world — 世界にいかに働きかけるか',
  },
  aspiration: {
    label: 'Aspirations',
    anchor: 'aspiration',
    dir: 'aspirations',
    tagline: 'What I aspire to — いかなる世界を志すか',
  },
};

// 区分の見出し（ラベルと一行の説明）。値は上の定数だけなので HTML の特殊文字は含まない。
export function renderSectionHeading(key) {
  const section = SECTIONS[key];
  if (!section) throw new Error(`Unknown section: ${key}`);
  return `<p class="section-label">${section.label}</p>
      <p class="section-tagline">${section.tagline}</p>`;
}

// 共通ナビゲーションのリンク部分。Praxis は公開中の原稿があるときだけ出す。
// homeHref はトップページへの相対パス、anchorBase は #style などの前に付けるパス
// （トップページ自身では空文字にする）。
export function renderNavLinks({ homeHref, anchorBase = homeHref, hasPraxis = false, activeHome = false }) {
  const keys = ['style', 'concept', ...(hasPraxis ? ['praxis'] : []), 'aspiration'];
  const links = [
    `<a href="${homeHref}"${activeHome ? ' class="active"' : ''}>Home</a>`,
    ...keys.map((key) => `<a href="${anchorBase}#${SECTIONS[key].anchor}">${SECTIONS[key].label}</a>`),
  ];
  return links.join('\n      ');
}

export function absoluteUrl(path = '') {
  return `${SITE_URL}${String(path).replace(/^\/+/, '')}`;
}

export function canonicalFor(kind, slug) {
  const encodedSlug = slug === undefined ? '' : encodeURIComponent(String(slug));
  const paths = {
    home: '',
    'concept-map': 'concepts/',
    concept: `concepts/${encodedSlug}.html`,
    style: `style/${encodedSlug}.html`,
    praxis: `praxis/${encodedSlug}.html`,
    'reflection-index': 'reflection/',
    reflection: `reflection/posts/${encodedSlug}.html`,
    aspiration: `aspirations/${encodedSlug}.html`,
  };

  if (!(kind in paths)) {
    throw new Error(`Unknown canonical kind: ${kind}`);
  }

  return absoluteUrl(paths[kind]);
}

export function jsonLdScript(obj) {
  const json = JSON.stringify(obj, null, 2).replaceAll('</', '<\\/');
  return `<script type="application/ld+json">\n${json}\n</script>`;
}

export function personRef() {
  return {
    '@type': 'Person',
    '@id': PERSON_ID,
    name: PERSON_NAME,
    alternateName: PERSON_NAME_EN,
    url: SITE_URL,
  };
}

export function formatDate(date) {
  const value = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(value.getTime())) return '';

  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
