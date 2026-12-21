import { client, defaultServer, key, loadServer, normalize, payload, selectWorlds } from './api.js';

const $ = id => document.getElementById(id);
const node = (tag, text, cls = '') => {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = cls;
  return el;
};

let api, server, selected, editing;
let rows = [];
let busy = false;

function message(text = '', error = false) {
  $('notice').textContent = text;
  $('notice').classList.toggle('error', error);
}

async function task(errorId, fn) {
  if (busy) return;
  busy = true;
  $(errorId).textContent = '';
  document.body.classList.add('busy');
  const controls = [...document.querySelectorAll('button, input, select, textarea')];
  controls.forEach(el => { el.disabled = true; });
  try {
    await fn();
  } catch (e) {
    if (errorId === 'notice') message(e.message, true);
    else $(errorId).textContent = e.message;
  } finally {
    busy = false;
    controls.forEach(el => { el.disabled = false; });
    document.body.classList.remove('busy');
  }
}

function page(connected) {
  $('landing').hidden = connected;
  $('catalog').hidden = !connected;
  $('switch').hidden = !connected;
  $('back').hidden = !api;
  document.body.classList.toggle('online', connected);
  window.scrollTo(0, 0);
}

function render() {
  const shown = selectWorlds(rows, $('search').value, $('genre').value, $('sort').value);
  $('count').textContent = shown.length + ' ИЗ ' + rows.length;
  $('empty').hidden = !!shown.length;
  $('emptyTitle').textContent = rows.length ? 'Совпадений нет' : 'Здесь пока нет миров';
  $('reset').textContent = rows.length ? 'Сбросить фильтры' : 'Создать первый мир';
  $('grid').textContent = '';
  $('grid').append(...shown.map(row => {
    const card = node('button', '', 'world');
    const line = node('span', '', 'cardline');
    line.append(node('span', '№ ' + String(row.id).padStart(3, '0')), node('span', row.genre, 'tag'));
    const bottom = node('span', '', 'cardline');
    bottom.append(node('span', 'До ' + row.max_players + ' игр.'), node('span', 'Открыть →'));
    card.append(line, node('strong', row.name), node('span', row.description, 'snippet'), bottom);
    card.onclick = () => openWorld(row.id);
    return card;
  }));
}

function replaceRows(data, reset = false) {
  rows = data;
  const previous = reset ? '' : $('genre').value;
  if (reset) $('search').value = '';
  const genres = new Map(rows.map(w => [w.genre.toLowerCase(), w.genre]));
  $('genre').textContent = '';
  $('genre').append(new Option('Все жанры', ''));
  $('genres').textContent = '';
  for (const [value, label] of [...genres].sort((a,b) => a[0].localeCompare(b[0], 'ru'))) {
    $('genre').add(new Option(label, value));
    $('genres').append(new Option(label, label));
  }
  $('genre').value = genres.has(previous) ? previous : '';
  render();
}

async function connect() {
  const address = normalize($('address').value);
  const next = client(address);
  $('enter').textContent = 'Подключение…';
  let data;
  try {
    data = await next.connect();
  } finally {
    $('enter').textContent = 'Подключиться  →';
  }
  api = next;
  server = address;
  $('host').textContent = new URL(address).host;
  $('address').value = address;
  message();
  try {
    localStorage.setItem(key, address);
  } catch {
    message('Подключено. Браузер запретил сохранение адреса.', true);
  }
  page(true);
  replaceRows(data, true);
}

function openWorld(id) {
  task('notice', async () => {
    selected = await api.get(id);
    $('code').textContent = 'МИР / ' + String(id).padStart(3, '0');
    $('title').textContent = selected.name;
    $('meta').textContent = selected.genre + '   ·   До ' + selected.max_players + ' игр.';
    $('description').textContent = selected.description;
    $('detail').showModal();
  });
}

function editor(world) {
  editing = world?.id;
  $('card').reset();
  if (world) {
    for (const field of ['name','genre','max_players','description']) {
      $('card').elements.namedItem(field).value = world[field];
    }
  }
  $('editorTitle').textContent = world ? 'Изменить мир' : 'Новый мир';
  $('formError').textContent = '';
  $('editor').showModal();
  $('card').elements.namedItem('name').focus();
}

$('connect').onsubmit = e => {
  e.preventDefault();
  task('connectionError', connect);
};
$('switch').onclick = () => {
  $('address').value = server;
  $('connectionError').textContent = '';
  page(false);
  $('address').select();
};
$('back').onclick = () => page(true);
$('search').oninput = $('genre').onchange = $('sort').onchange = render;
$('refresh').onclick = () => task('notice', async () => {
  replaceRows(await api.list());
  message('Каталог обновлён.');
});
$('reset').onclick = () => rows.length ? replaceRows(rows, true) : editor();
$('create').onclick = () => editor();
$('edit').onclick = () => {
  $('detail').close();
  editor(selected);
};
$('card').onsubmit = e => {
  e.preventDefault();
  const values = Object.fromEntries(new FormData(e.target));
  task('formError', async () => {
    const saved = await api.save(payload(values), editing);
    $('editor').close();
    replaceRows([...rows.filter(w => w.id !== saved.id), saved], true);
    message(editing ? 'Изменения сохранены.' : 'Мир добавлен.');
  });
};
$('delete').onclick = () => {
  $('deleteError').textContent = '';
  $('warning').textContent = 'Мир «' + selected.name + '» исчезнет из каталога. Отменить удаление нельзя.';
  $('confirm').showModal();
};
$('accept').onclick = () => task('deleteError', async () => {
  await api.remove(selected.id);
  $('confirm').close();
  $('detail').close();
  replaceRows(rows.filter(w => w.id !== selected.id));
  message('Мир удалён.');
});
document.querySelectorAll('.close').forEach(button => {
  button.onclick = () => button.closest('dialog').close();
});
document.querySelectorAll('dialog').forEach(dialog => {
  dialog.oncancel = e => { if (busy) e.preventDefault(); };
});

let saved = '';
try { saved = loadServer(localStorage); } catch { /* Хранилище недоступно. */ }
$('address').value = saved || defaultServer;
if (saved) task('connectionError', connect);

function viewArt(enabled) {
  document.body.classList.toggle('view-art', enabled);
  $('art').setAttribute('aria-pressed', String(enabled));
  $('art').title = enabled ? 'Вернуться к интерфейсу' : 'Посмотреть фон';
  $('art').setAttribute('aria-label', $('art').title);
}
$('art').onclick = () => viewArt(!document.body.classList.contains('view-art'));
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && document.body.classList.contains('view-art')) viewArt(false);
});
