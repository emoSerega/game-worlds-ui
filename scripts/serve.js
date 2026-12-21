import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const root = process.argv[2] === 'dist' ? 'dist' : 'src';
const types = { '.ttf':'font/ttf', '.js':'text/javascript', '.css':'text/css', '.html':'text/html', '.svg':'image/svg+xml', '.webp':'image/webp' };
createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  const file = path === '/' ? 'index.html' : path.slice(1);
  try {
    if (!/^[\w.-]+$/.test(file) || !types[extname(file)]) throw new Error();
    const data = await readFile(root + '/' + file);
    res.writeHead(200, { 'Content-Type': types[extname(file)], 'Cache-Control': 'no-store' });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
}).listen(5173, '127.0.0.1', () => console.log('http://127.0.0.1:5173/'));
