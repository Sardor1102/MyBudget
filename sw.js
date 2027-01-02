// Офлайн-кэш: приложение открывается без интернета.
// Новая версия ставится кнопкой «Обновить» в настройках (её показывает version.json).
const CACHE = 'budget-v17.17.10';
const FILES = ['./', './index.html', './app.js', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png', './icon-mask-192.png', './icon-mask-512.png', './sql-wasm.js', './sql-wasm.wasm'];

self.addEventListener('install', e => {
  // cache:'reload' — брать файлы с сервера, а не из HTTP-кэша браузера
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.endsWith('/version.json')) return; // всегда из сети
  // запросы к серверу на том же адресе (приложение и сервер — один Worker): не кэшировать
  if (req.headers.has('X-Key') || /^\/(list|summary|log|sync|push|add|notif|ack|rekey)(\/|$)/.test(url.pathname)) return;
  e.respondWith(caches.open(CACHE).then(cache =>
    cache.match(req, { ignoreSearch: true }).then(cached => {
      const fresh = fetch(req, { cache: 'no-cache' }).then(res => {
        // ключ без ?… — текст чека из «Поделиться» (?text=) не остаётся в кэше
        if (res.ok) cache.put(url.search ? url.origin + url.pathname : req, res.clone());
        return res;
      }).catch(() => cached);
      return cached || fresh;
    })
  ));
});

// Уведомления (версия 17.5). Сервер присылает только {k:'d'|'w', d:'YYYY-MM-DD'} — итог дня или отчёт за неделю.
// Текст заранее собирает приложение на этом устройстве (IndexedDB budget-app / kv / notes) — сервер его не видит.
const NOTE_FALLBACK = {
  d: { title: 'Итог дня', body: 'Откройте приложение, чтобы внести траты за день.' },
  w: { title: 'Отчёт за неделю', body: 'Нажмите, чтобы открыть.' },
};
function readNotes() {
  return new Promise(res => {
    try {
      const r = indexedDB.open('budget-app', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => {
        try {
          const q = r.result.transaction('kv', 'readonly').objectStore('kv').get('notes');
          q.onsuccess = () => res(q.result || null);
          q.onerror = () => res(null);
        } catch (e) { res(null); }
      };
      r.onerror = () => res(null);
    } catch (e) { res(null); }
  });
}
self.addEventListener('push', e => {
  let p = {};
  try { p = e.data ? e.data.json() : {}; } catch (x) {}
  const k = p.k === 'w' ? 'w' : 'd';
  e.waitUntil(readNotes().then(n => {
    const m = (n && n.days && n.days[p.d] && n.days[p.d][k]) || NOTE_FALLBACK[k];
    const url = './?n=' + k + (k === 'w' && m.wk ? '&d=' + m.wk : '');
    return self.registration.showNotification(m.title, { body: m.body, tag: 'budget-' + k, icon: 'icon-192.png', data: { url } });
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if ('focus' in c) { c.postMessage({ open: url }); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
