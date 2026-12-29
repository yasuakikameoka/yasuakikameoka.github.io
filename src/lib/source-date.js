import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../../', import.meta.url);
const rootPath = fileURLToPath(root);

// 原稿をリポジトリに取り込む前の更新日。内容の sha256 をキーにするので、
// 取り込んだまま直していない原稿だけがこの日付を使い、直した原稿は git の日付に切り替わる。
const importedDates = readImportedDates();

// 原稿の更新日（YYYY-MM-DD）。GitHub 上ではファイルの日付がチェックアウトの日になるため、mtime は使わない。
export function sourceDate(sourceUrl, raw) {
  const imported = importedDates[createHash('sha256').update(raw).digest('hex')];
  return imported ?? gitFileDate(fileURLToPath(sourceUrl)) ?? todayInJst();
}

// git の最終変更日（JST）。未コミットの変更があれば当日、履歴がなければ null を返す。
export function gitFileDate(path) {
  try {
    if (git(['status', '--porcelain', '--', path])) return todayInJst();
    const committed = git(['log', '-1', '--format=%cI', '--', path]);
    return committed ? todayInJst(new Date(committed)) : null;
  } catch {
    return null;
  }
}

export function todayInJst(date = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo' }).format(date);
}

function git(args) {
  return execFileSync('git', args, {
    cwd: rootPath,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
}

function readImportedDates() {
  try {
    return JSON.parse(readFileSync(new URL('content/imported-dates.json', root), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}
