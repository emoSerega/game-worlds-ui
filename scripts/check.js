import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

for (const dir of ['src', 'scripts', 'test']) {
  for (const name of readdirSync(dir).filter(n => /\.(js|css|html)$/.test(n))) {
    const file = dir + '/' + name;
    const source = readFileSync(file, 'utf8');
    assert(!/\t|[ \t]+$/m.test(source), file + ': табуляция или пробелы в конце строки');
    assert(source.endsWith('\n'), file + ': нет перевода строки в конце файла');
    if (name.endsWith('.js')) execFileSync(process.execPath, ['--check', file]);
  }
}
const html = readFileSync('src/index.html','utf8');
const app = readFileSync('src/app.js','utf8');
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
assert.equal(new Set(ids).size, ids.length, 'Повторяющийся id');
for (const [,id] of app.matchAll(/\$\('([^']+)'\)/g)) assert(ids.includes(id), 'Нет элемента ' + id);
assert(!app.includes('innerHTML'), 'Используй textContent для данных сервера');
assert(html.includes('lang="ru"') && html.includes('name="viewport"'));
console.log('Синтаксис, оформление и привязки HTML проверены.');
