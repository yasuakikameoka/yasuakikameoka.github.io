# MacのObsidianで公開中の原稿を編集する

## 最初の1回

1. サイトのリポジトリのフォルダを用意する。これまで `npm run publish` に使っていたフォルダがあれば、それを使う。ない場合は、ターミナルで次を実行する。iCloud Driveの中には置かない（同期でGitの管理ファイルが壊れることがある）。

   ```bash
   git clone https://github.com/yasuakikameoka/yasuakikameoka.github.io.git ~/yasuakikameoka.github.io
   ```

2. Obsidianの「別の保管庫を開く」から「保管庫としてフォルダを開く」を選び、このフォルダを開く。いつものVaultはそのまま残る。
3. 設定の「コミュニティプラグイン」で「Git」を入れて有効にする。
4. Gitプラグインの設定で起動時の自動取り込み（Pull on startup）を有効にする。開いたときにGitHubの最新版を取り込むためである。

## 記事を直す

1. この保管庫を開き、`content/` の原稿を直す。
2. コマンドパレット（Command＋P）で「Git: Commit-and-sync」を実行する。数分で公開ページに反映される。

## 記事を公開する

1. いつものVaultで書いた原稿から、公開しない節（`Notes`、`Resonances`）を除いて `content/reflections/` に置く。
2. frontmatterの `slug`、`title`、`date`、`description`、`is_published: true` を確かめる。
3. 「Git: Commit-and-sync」を実行する。

`content/` に置いて送った文章は、`is_published: false` でも誰でも読める。書きかけの原稿は置かない。

iPhoneでは、いつものVaultで書いた原稿をClaudeのプロジェクトに貼り、公開を頼む。
