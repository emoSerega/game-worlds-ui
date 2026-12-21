import assert from 'node:assert/strict';
import { client, defaultServer } from '../src/api.js';

const address = process.env.API_URL || defaultServer;
const origin = 'https://emoserega.github.io';
const api = client(address, async (url, init) => {
  const response = await fetch(url, { ...init, headers: { ...init.headers, Origin: origin } });
  assert.equal(response.headers.get('access-control-allow-origin'), origin);
  return response;
});
for (const method of ['GET','POST','PUT','DELETE']) {
  const res = await fetch(address + '/worlds', { method:'OPTIONS', headers:{
    Origin:origin, 'Access-Control-Request-Method':method, 'Access-Control-Request-Headers':'content-type'
  } });
  assert(res.ok && res.headers.get('access-control-allow-origin') === origin, 'Обнови CORS сервера ЛР 6');
}
await api.connect();
const data = { name:'check-' + crypto.randomUUID(), genre:'Тест', description:'Проверка API', max_players:10 };
const { id } = await api.save(data);
try {
  assert.equal((await api.get(id)).name, data.name);
  await assert.rejects(api.save(data), /уже есть/);
  await api.save({ ...data, max_players:20 }, id);
  assert.equal((await api.list()).find(row => row.id === id).max_players,20);
} finally {
  await api.remove(id);
}
await assert.rejects(api.get(id), /не найдены/);
console.log('CORS, подключение, создание, чтение, дубликат, изменение и удаление проверены.');
