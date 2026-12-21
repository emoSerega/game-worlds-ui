import { mkdir, readFile, writeFile, copyFile, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';

await rm('dist', { recursive: true, force: true });
await mkdir('dist');
const tags = {};
// Хеш меняется вместе с содержимым, чтобы после публикации не смешивались версии.
for (const file of ['cover.webp', 'alagard.ttf', 'mark.svg', 'api.js', 'style.css', 'app.js', 'index.html']) {
  if (file.endsWith('.webp') || file.endsWith('.ttf')) {
    await copyFile('src/' + file, 'dist/' + file);
    continue;
  }
  let source = await readFile('src/' + file, 'utf8');
  for (const [original, built] of Object.entries(tags)) {
    source = source.replaceAll('./' + original, './' + built);
  }
  const hash = createHash('sha256').update(source).digest('hex').slice(0, 10);
  const target = file === 'index.html' ? file : file.replace('.', '.' + hash + '.');
  tags[file] = target;
  await writeFile('dist/' + target, source);
}
console.log('Готово: dist/');
