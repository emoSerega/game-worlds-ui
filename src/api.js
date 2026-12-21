export const key = 'game-worlds-ui.server.v1';
export const defaultServer = 'http://127.0.0.1:8000';

export function normalize(value) {
  const raw = value.trim();
  if (!raw || /[\s\\?#]/.test(raw)) throw new Error('Введи адрес сервера без пробелов и параметров.');
  let url;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : 'http://' + raw);
  } catch {
    throw new Error('Проверь адрес и порт. Пример — localhost:8000.');
  }
  if (url.username || url.password || url.pathname !== '/' || raw.includes('@') || raw.endsWith(':')) {
    throw new Error('Укажи только адрес и порт, без логина, пароля и /docs.');
  }
  return url.origin;
}

export function loadServer(storage) {
  try {
    const saved = storage.getItem(key);
    return saved ? normalize(saved) : '';
  } catch {
    return '';
  }
}

export function payload(fields) {
  const result = {};
  for (const [field, limit] of Object.entries({ name: 80, genre: 40, description: 500 })) {
    const value = String(fields[field] ?? '').trim();
    if (!value || Array.from(value).length > limit) throw new Error('Заполни все поля и проверь длину текста.');
    result[field] = value;
  }
  const n = String(fields.max_players);
  if (!/^\d+$/.test(n) || +n < 1 || +n > 10000) throw new Error('Лимит игроков — целое число от 1 до 10 000.');
  return { ...result, max_players: Number(n) };
}

export function selectWorlds(data, query, genre, sort) {
  const lower = s => s.trim().toLocaleLowerCase('ru');
  const filtered = data.filter(w => lower(w.name).includes(lower(query)) && (!genre || lower(w.genre) === lower(genre)));
  return filtered.sort((a, b) => {
    if (sort === 'name') return a.name.localeCompare(b.name, 'ru');
    if (sort === 'players') return b.max_players - a.max_players || b.id - a.id;
    return b.id - a.id;
  });
}

function world(row) {
  if (!row || !Number.isSafeInteger(row.id) || row.id < 1 ||
      ['name','genre','description'].some(k => typeof row[k] !== 'string')) {
    throw new Error('Сервер вернул неизвестный формат карточки.');
  }
  return { ...payload(row), id: row.id };
}

export function client(address, send = fetch) {
  const base = normalize(address);
  async function request(path, method = 'GET', body) {
    const options = { method, credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout?.(12000) };
    if (body) {
      options.headers = { 'Content-Type': 'application/json' };
      options.body = JSON.stringify(payload(body));
    }
    let response;
    try {
      response = await send(base + path, options);
    } catch (error) {
      if (error.name === 'TimeoutError') throw new Error('Сервер не ответил за 12 секунд.');
      throw new Error('Нет связи. Проверь адрес, запуск контейнера, CORS и разрешение браузера на доступ к локальной сети.');
    }
    const errors = {
      404: 'Запись или маршрут не найдены. Проверь адрес и обнови каталог.',
      409: 'Мир с таким названием уже есть.',
      422: 'Сервер отклонил данные. Проверь поля карточки.'
    };
    if (!response.ok) throw new Error(errors[response.status] || 'Ошибка сервера HTTP ' + response.status);
    if (response.status === 204) return;
    try {
      return await response.json();
    } catch {
      throw new Error('Ожидался JSON. Укажи адрес API из ЛР №6.');
    }
  }
  return {
    async list() {
      const rows = await request('/worlds');
      if (!Array.isArray(rows)) throw new Error('Сервер не вернул список миров.');
      return rows.map(world);
    },
    async connect() {
      const info = await request('/health');
      if (info?.status !== 'ok') throw new Error('Сервер не подтвердил готовность.');
      return this.list();
    },
    async get(id) { return world(await request('/worlds/' + id)); },
    async save(fields, id) {
      return world(await request(id ? '/worlds/' + id : '/worlds', id ? 'PUT' : 'POST', fields));
    },
    remove(id) { return request('/worlds/' + id, 'DELETE'); }
  };
}
