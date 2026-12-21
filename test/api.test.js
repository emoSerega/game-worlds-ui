import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, client, key, loadServer, payload, selectWorlds } from '../src/api.js';

const sample = { name:'Луна', genre:'Космос', description:'База', max_players:32 };
const first = { ...sample, id:1 };
const list = [first, { ...first, name:'Берег', genre:'Море', id:3, max_players:7 },
  { ...first, name:'Луна 2', genre:'Фэнтези', id:5, max_players:50 }];
const mock = fn => client('localhost:8000', fn);
const ok = data => Response.json(data);

test('Адрес без протокола и конечный слеш', () => {
  assert.equal(normalize(' localhost:8000/ '), 'http://localhost:8000');
  assert.equal(normalize('https://Example.org:443/'), 'https://example.org');
});
test('Отклоняются неверный порт, чужие схемы, учётные данные и пути', () => {
  for (const item of ['', 'a b', 'file:///tmp', 'http://u:p@host', 'localhost:8000/docs', 'host:65536','host:']) {
    assert.throws(() => normalize(item));
  }
});
test('Чтение адреса по ключу localStorage', () => {
  assert.equal(loadServer({ getItem(k) { assert.equal(k, key); return 'localhost:8000'; } }), 'http://localhost:8000');
});
test('Отключённое или повреждённое хранилище', () => {
  assert.equal(loadServer({ getItem() { throw new Error(); } }), '');
  assert.equal(loadServer({ getItem: () => 'bad address' }), '');
});
test('Лишние пробелы и id не попадают в тело запроса', () => {
  assert.deepEqual(payload({ ...first, name:' Луна ', max_players:'32' }), sample);
});
test('Границы лимита игроков', () => {
  for (const n of [1,10000]) assert.equal(payload({ ...sample, max_players:n }).max_players, n);
  for (const n of [0,10001,true,'',1.5,-1,'abc']) assert.throws(() => payload({ ...sample, max_players:n }));
});
test('Обязательные поля и максимальная длина', () => {
  for (const [k,v] of [['name',' '],['genre','x'.repeat(41)],['name','x'.repeat(81)],['description','x'.repeat(501)]]) {
    assert.throws(() => payload({ ...sample, [k]:v }));
  }
});
test('Одновременный поиск по названию и жанру без учёта регистра', () => {
  assert.deepEqual(selectWorlds(list,' УН ','КОСМОС','new'), [first]);
  assert.deepEqual(selectWorlds(list,'Нет','','new'), []);
});
test('Три режима сортировки не изменяют исходный список', () => {
  const ids = order => selectWorlds(list,'','',order).map(v => v.id);
  assert.deepEqual(ids('new'), [5,3,1]);
  assert.deepEqual(ids('name'), [3,1,5]);
  assert.deepEqual(ids('players'), [5,1,3]);
  assert.equal(list[0].id,1);
});
test('До загрузки списка проверяется /health', async () => {
  const calls = [];
  const api = mock(async url => { calls.push(url); return ok(url.endsWith('/health') ? { status:'ok' } : list); });
  assert.deepEqual(await api.connect(),list);
  assert.deepEqual(calls, ['http://localhost:8000/health','http://localhost:8000/worlds']);
});
test('Проверка формата ответа и статуса сервера', async () => {
  await assert.rejects(mock(async () => ok({ status:'fail' })).connect(), /готовность/);
  await assert.rejects(mock(async () => ok({})).list(), /список/);
  await assert.rejects(mock(async () => ok([{}])).list(), /формат/);
});
test('Создание и изменение отправляют JSON по правильным адресам', async () => {
  const requests = [];
  const api = mock(async (url, opts) => {
    requests.push([url, opts.method]);
    assert.deepEqual(JSON.parse(opts.body),sample);
    assert.equal(opts.headers['Content-Type'],'application/json');
    return ok(first);
  });
  await api.save(sample);
  await api.save(sample,1);
  assert.deepEqual(requests,[['http://localhost:8000/worlds','POST'],['http://localhost:8000/worlds/1','PUT']]);
});
test('Чтение карточки по номеру', async () => {
  assert.deepEqual(await mock(async url => { assert(url.endsWith('/worlds/1')); return ok(first); }).get(1),first);
});
test('Удаление с пустым телом 204', async () => {
  const result = await mock(async (url, opts) => {
    assert(url.endsWith('/worlds/1') && opts.method === 'DELETE');
    return new Response(null,{ status:204 });
  }).remove(1);
  assert.equal(result,undefined);
});
test('Понятные ошибки API', async () => {
  for (const [status,reason] of [[404,/не найдены/],[409,/уже есть/],[422,/отклонил/],[500,/500/]]) {
    await assert.rejects(mock(async () => new Response(null,{ status })).get(1),reason);
  }
});
test('Сетевой сбой и некорректный JSON', async () => {
  await assert.rejects(mock(async () => { throw new TypeError(); }).list(),/Нет связи/);
  await assert.rejects(mock(async () => new Response('html')).list(),/JSON/);
});
