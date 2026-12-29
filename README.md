# Profile Page

`content/` のMarkdownから、公開用の静的HTMLを生成するプロフィールサイトです。データベースやCMSは使いません。

## 設計書

サイトの設計思想、情報構造、各ページの役割、コンテンツと生成処理の境界は [`docs/site-design.md`](docs/site-design.md) に記録します。

サイトに関する作業を行うときは、作業前に設計書を確認し、ページ構成、デザイン原則、原稿形式、生成方法、運用手順などに変更があれば、実装と同じ作業の中で設計書も更新してください。単純な誤字修正などの場合も、設計書と実装に食い違いがないか確認します。

## 更新フロー

MacのObsidianで原稿を開く手順は [`docs/obsidian-setup.md`](docs/obsidian-setup.md) にあります。

公開した原稿の正本は `content/` です。下書きは非公開のObsidian Vaultで書き、公開するときに `content/` へ移します。このリポジトリは公開設定なので、`content/` に置いたものは `is_published: false` でも誰でも読めます。

1. Vaultの原稿を `content/reflections/`（Style・Concept・Praxisは `content/concepts/`、Aspirationは `content/aspirations/`）に移す。公開しないメモ（`Notes` の節など）は外す
2. Vaultの元のノートは残し、公開した本文を公開ページのURLに置き換える。`Notes` や `Resonances` などの公開しない節はVaultに残す
3. `main` に送ると、`.github/workflows/publish.yml` がページを生成して公開する

公開後の修正は `content/` の原稿だけを直します。設計に影響する変更は `docs/site-design.md` にも反映します。

公開中のページが生成結果から消える場合、`src/check-published.js` が公開を止めます。意図してページを消すときは、GitHubのActions画面から `allow_removed` を付けて実行します。

手元で確かめるときは `npm run publish` のあと `npm run serve` を実行します。`concepts/*.html`、`style/*.html`、`praxis/*.html`、`reflection/`、`sitemap.xml` は生成物なので直接編集しません。

ローカル表示：

```bash
npm run serve
```

`http://127.0.0.1:4173` を開きます。

## Markdown

Style・Concept・Praxisはfrontmatterの `section`（`style` / `concept` / `praxis`）、`slug`、`sort_order`、`is_published`、`redirect_from`（区分やslugを変えたときの旧パス）を読みます。ファイル名の先頭の数字は、`sort_order` がない場合の表示順フォールバックです。本文は現在の `# Concept`、`# Summary`、`# Body` 形式をそのまま利用できます。

本文中で行頭タブから始まる段落は、引用ではない補足ブロックとして `aside.supplement` に変換されます。

本文中のリンクは `[表示文字](URL)` 形式で書きます。クリック可能な `<a>` に変換され、`http(s)://` で始まる外部リンクは自動的に別タブ（`target="_blank" rel="noopener"`）で開きます。URLを生のまま直書きせず、必ずこの形式を用います。画像記法 `![alt](URL)` はリンク化しません。Obsidian内部リンク `[[...]]` はサイトには出力されません（`## Resonances` などVault専用の導線）。

Reflectionはfrontmatterの`styles`、`concepts`、`praxis`、`aspirations`に接続先のslugをカンマ区切りで指定すると、各詳細ページのResonancesに表示されます。従来の`tags`もStyle・Conceptの接続先として利用できます。
