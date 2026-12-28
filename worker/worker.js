// Очередь платежей Apple Pay для приложения «Мой бюджет».
// Cloudflare Worker. Нужно KV-хранилище с именем привязки QUEUE.
// Ключ: если задан секрет KEY — используется он. Иначе сервер запоминает первый
// присланный ключ (от 16 символов) и дальше принимает только его.
//   POST /add   — команда iPhone присылает платёж {amount, merchant}
//                 или текст чека Payme / Paynet {text} (разбирает приложение); можно и простым текстом.
//                 Ключ — заголовок X-Key или ?key= в адресе.
//   POST /notif — Android (MacroDroid): текст уведомления банка / Google Wallet / СМС простым текстом
//                 (строки: приложение, заголовок, текст) или {app, title, text}; разбирает приложение.
//                 «Оплаты в Бюджет» (android/) добавляет t — время уведомления (могло ждать интернета) и id —
//                 постоянный номер: повтор той же отправки не создаёт вторую запись.
//   GET  /list  — приложение забирает платежи
//   POST /ack   — приложение подтверждает {ids:[...]}, записи удаляются
//   POST /rekey — замена ключа {key: новый} (с текущим ключом в X-Key)
//   POST /summary — приложение кладёт короткую сводку для виджета (лимит, проценты категорий)
//   GET  /summary — виджет забирает сводку; pend — оплаты из очереди, которых приложение ещё не видело
//   GET  /sync/ver — номер версии синхронизации {v}
//   GET  /sync     — зашифрованные данные {v, blob} (сервер их прочитать не может: ключ только на устройствах)
//   POST /sync     — {base, blob}: сохранить, если base совпадает с текущей версией, иначе 409 {v}; {force:true} — перезаписать
//   POST /sync/clear — удалить данные синхронизации
//   GET  /push/key   — открытый ключ VAPID для подписки на уведомления (пара ключей создаётся при первом запросе, KV cfg:vapid)
//   POST /push/sub   — подписка устройства {id, sub, tz, daily, dh, weekly, wd, wh, site} (KV push:subs)
//   POST /push/unsub — {id}: отписать устройство
//   POST /push/test  — {id, k:'d'|'w'}: прислать уведомление сейчас
//   Расписание (Cron Trigger «0 * * * *», раз в час): итог дня и отчёт за неделю в выбранный час.
//   В уведомлении только {k, d} — текст собирает телефон из своих данных.
// Каждый запрос — с заголовком X-Key: <ключ из настроек приложения>.
// Неподтверждённые записи сами удаляются через 30 дней.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Key',
  'Access-Control-Max-Age': '86400',
};
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } });

// «25 400,00 UZS» -> 25400 (копейки отбрасываются), как parseAmt() в приложении
function amt(v) {
  let s = String(v ?? '').replace(/[^\d.,]/g, '').replace(/[.,]\d{1,2}$/, '');
  return +s.replace(/\D/g, '') || 0;
}

// сумма из текста чека — только для подсказки виджету; точный разбор делает приложение
function receiptAmt(text) {
  const T = String(text || '').replace(/[\u00a0\u202f]/g, ' '), low = T.toLowerCase(), vals = [];
  const fj = T.match(/(?:jami to.?lov)\s*[:\n ]*\s*(\d[\d ,.]*\d)/i);
  if (fj) return +fj[1].trim().replace(/[.,]\d{1,2}$/, '').replace(/\D/g, '') || 0;
  const re = /(\d{1,3}(?:[ ]\d{3})+|\d{4,})(?:[.,]\d{1,2})?\s*(?:сум|сўм|uzs|sum)(?![a-zа-яё])/gi;
  let m;
  while ((m = re.exec(T))) {
    const a = T.lastIndexOf('\n', m.index) + 1, b = T.indexOf('\n', m.index), line = T.slice(a, b < 0 ? T.length : b).toLowerCase();
    if (!/месяц|лимит|комисс|баланс|кэшб|кешб|бонус/.test(line)) vals.push({ v: +m[1].replace(/\D/g, ''), i: m.index });
  }
  const it = low.search(/итого|jami|к оплате|сумма оплаты/), after = it >= 0 ? vals.find(x => x.i > it && x.v > 0) : null;
  const lab = T.match(/(?:цена|банковские карты|сумма платежа)\s*[:\n ]\s*(\d[\d ]*\d|\d)/i);
  return after ? after.v : lab ? +lab[1].replace(/\D/g, '') : vals.reduce((a, x) => Math.max(a, x.v), 0);
}

// ---------- Web Push (RFC 8291 aes128gcm + VAPID RFC 8292) ----------
const te = s => new TextEncoder().encode(s);
const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const ub64 = s => { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
async function hmac(key, data) {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}
async function vapid(env) {
  let v = await env.QUEUE.get('cfg:vapid', 'json');
  if (!v) {
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    v = { priv: await crypto.subtle.exportKey('jwk', kp.privateKey), pub: b64u(await crypto.subtle.exportKey('raw', kp.publicKey)) };
    await env.QUEUE.put('cfg:vapid', JSON.stringify(v));
  }
  return v;
}
async function pushEncrypt(sub, text) {
  const ua = ub64(sub.keys.p256dh), auth = ub64(sub.keys.auth);
  const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const as = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, kp.privateKey, 256));
  const ikm = await hmac(await hmac(auth, ecdh), cat(te('WebPush: info\0'), ua, as, new Uint8Array([1])));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, cat(te('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, cat(te('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, cat(te(text), new Uint8Array([2]))));
  const head = new Uint8Array(21); head.set(salt); new DataView(head.buffer).setUint32(16, 4096); head[20] = 65;
  return cat(head, as, ct);
}
async function pushSend(env, s, data) {
  const v = await vapid(env), aud = new URL(s.sub.endpoint).origin;
  const part = o => b64u(te(JSON.stringify(o)));
  const unsigned = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: /^(https:|mailto:)/.test(s.site || '') ? s.site : 'mailto:budget@example.com' });
  const pk = await crypto.subtle.importKey('jwk', v.priv, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pk, te(unsigned));
  const r = await fetch(s.sub.endpoint, {
    method: 'POST',
    headers: { Authorization: 'vapid t=' + unsigned + '.' + b64u(sig) + ', k=' + v.pub, TTL: '14400', Urgency: 'normal', 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream' },
    body: await pushEncrypt(s.sub, JSON.stringify(data)),
  });
  return r.status;
}
// местное время устройства: tz — смещение в минутах (Ташкент +300)
function localNow(now, tz) {
  const t = new Date(now + (+tz || 0) * 60000);
  return { d: t.toISOString().slice(0, 10), h: t.getUTCHours(), wd: (t.getUTCDay() + 6) % 7 };
}
async function pushCron(env, now) {
  const subs = await env.QUEUE.get('push:subs', 'json');
  if (!subs) return;
  let changed = false;
  for (const id of Object.keys(subs)) {
    const s = subs[id], L = localNow(now, s.tz), jobs = [];
    if (s.daily && L.h === s.dh && s.ld !== L.d) jobs.push('d');
    if (s.weekly && L.h === s.wh && L.wd === s.wd && s.lw !== L.d) jobs.push('w');
    for (const k of jobs) {
      const st = await pushSend(env, s, { k, d: L.d }).catch(() => 0);
      await log(env, { ev: 'push', kind: k, st });
      if (st === 404 || st === 410) { delete subs[id]; changed = true; break; }
      if (st >= 200 && st < 300) { if (k === 'd') s.ld = L.d; else s.lw = L.d; changed = true; }
    }
  }
  if (changed) await env.QUEUE.put('push:subs', JSON.stringify(subs));
}

async function body(req) {
  const type = req.headers.get('Content-Type') || '';
  try {
    if (type.includes('json')) return await req.json();
    if (type.includes('form')) return Object.fromEntries(await req.formData());
    const text = await req.text();
    try { return JSON.parse(text); } catch { return text.trim() ? { text } : {}; }  // простой текст = текст чека
  } catch { return {}; }
}

// короткий журнал последних событий (без текста чеков) — для диагностики, KV cfg:log
async function log(env, e) {
  try {
    const l = (await env.QUEUE.get('cfg:log', 'json')) || [];
    l.push({ t: Date.now(), ...e });
    await env.QUEUE.put('cfg:log', JSON.stringify(l.slice(-40)));
  } catch {}
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(req.url);
    const key = req.headers.get('X-Key') || url.searchParams.get('key') || '';
    let real = env.KEY || await env.QUEUE.get('cfg:key');
    if (!real && key.length >= 16) { await env.QUEUE.put('cfg:key', key); real = key; }
    if (!real || key !== real) { if (real && !['/list', '/summary', '/log', '/sync', '/sync/ver'].includes(url.pathname)) await log(env, { ev: 'denied', method: req.method, path: url.pathname.slice(0, 60), note: key ? 'неверный ключ' : 'нет ключа' }); return json({ error: 'key' }, 401); }

    if (url.pathname === '/rekey' && req.method === 'POST') {
      if (env.KEY) return json({ error: 'secret KEY is set, change it in Cloudflare' }, 409);
      const b = await body(req);
      const nk = String(b.key || '');
      if (nk.length < 16) return json({ error: 'short key' }, 400);
      await env.QUEUE.put('cfg:key', nk);
      return json({ ok: true });
    }

    if (url.pathname === '/add' && req.method === 'POST') {
      const b = await body(req);
      const t = Date.now();
      const id = t.toString(36) + crypto.randomUUID().slice(0, 6);
      const item = { id, t, amount: String(b.amount ?? '').slice(0, 40), merchant: String(b.merchant ?? '').slice(0, 100) };
      if (b.text) item.text = String(b.text).slice(0, 6000);
      if (!item.text && !amt(item.amount)) { await log(env, { ev: 'add-empty', note: 'пустой текст и сумма' }); return json({ error: 'empty' }, 400); }
      await env.QUEUE.put('tx:' + id, JSON.stringify(item), { expirationTtl: 60 * 60 * 24 * 30 });
      await log(env, { ev: 'add', kind: item.text ? 'чек' : 'apple pay', len: item.text ? item.text.length : 0, sum: item.text ? receiptAmt(item.text) : amt(item.amount) });
      return json({ ok: true, id });
    }
    if (url.pathname === '/notif' && req.method === 'POST') {
      const b = await body(req);
      const n = (b.app || b.title ? [b.app, b.title, b.text].map(x => String(x ?? '').trim()).join('\n') : String(b.text ?? '')).trim().slice(0, 2000);
      if (!n) { await log(env, { ev: 'notif-empty', note: 'пустой текст' }); return json({ error: 'empty' }, 400); }
      const r = Date.now(), t = +b.t > r - 30 * 864e5 && +b.t < r + 6e4 ? Math.floor(+b.t) : r;
      const id = /^n[a-z0-9]{8,30}$/.test(b.id) ? b.id : 'n' + r.toString(36) + crypto.randomUUID().slice(0, 6);
      await env.QUEUE.put('tx:' + id, JSON.stringify({ id, t, r, n }), { expirationTtl: 60 * 60 * 24 * 30 });
      await log(env, { ev: 'notif', id, len: n.length, sum: receiptAmt(n) });
      return json({ ok: true, id });
    }
    if (url.pathname === '/summary' && req.method === 'POST') {
      const text = await req.text();
      if (text.length > 8000) return json({ error: 'too big' }, 413);
      try { JSON.parse(text); } catch { return json({ error: 'json' }, 400); }
      await env.QUEUE.put('cfg:sum', text);
      return json({ ok: true });
    }
    if (url.pathname === '/summary' && req.method === 'GET') {
      const sum = await env.QUEUE.get('cfg:sum', 'json');
      if (!sum) return json({ error: 'no summary' }, 404);
      const list = await env.QUEUE.list({ prefix: 'tx:' });
      const items = (await Promise.all(list.keys.map(k => env.QUEUE.get(k.name, 'json')))).filter(Boolean);
      const fresh = items.filter(it => (it.r || it.t) > (sum.t || 0));
      const a = it => amt(it.amount) || (it.text || it.n ? receiptAmt(it.text || it.n) : 0);
      sum.pend = { n: fresh.length, sum: fresh.reduce((s, it) => s + a(it), 0), items: fresh.map(it => ({ t: it.t, a: a(it) })) };
      return json(sum);
    }
    if (url.pathname === '/sync/ver' && req.method === 'GET') return json({ v: +(await env.QUEUE.get('sync:ver')) || 0 });
    if (url.pathname === '/sync' && req.method === 'GET') {
      const d = await env.QUEUE.get('sync:data', 'json');
      return json(d || { v: 0, blob: null });
    }
    if (url.pathname === '/sync' && req.method === 'POST') {
      const text = await req.text();
      if (text.length > 20e6) return json({ error: 'too big' }, 413);
      let b; try { b = JSON.parse(text); } catch { return json({ error: 'json' }, 400); }
      if (typeof b.blob !== 'string' || !b.blob) return json({ error: 'blob' }, 400);
      const cur = +(await env.QUEUE.get('sync:ver')) || 0;
      if (!b.force && +b.base !== cur) return json({ error: 'conflict', v: cur }, 409);
      const v = cur + 1;
      await env.QUEUE.put('sync:data', JSON.stringify({ v, blob: b.blob, t: Date.now() }));
      await env.QUEUE.put('sync:ver', String(v));
      return json({ ok: true, v });
    }
    if (url.pathname === '/sync/clear' && req.method === 'POST') {
      await env.QUEUE.delete('sync:data');
      await env.QUEUE.put('sync:ver', String((+(await env.QUEUE.get('sync:ver')) || 0) + 1));
      return json({ ok: true });
    }
    if (url.pathname === '/push/key' && req.method === 'GET') return json({ key: (await vapid(env)).pub });
    if (url.pathname === '/push/sub' && req.method === 'POST') {
      const b = await body(req), sub = b.sub || {}, id = String(b.id || '').slice(0, 40);
      if (!id || !/^https:\/\//.test(sub.endpoint || '') || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) return json({ error: 'sub' }, 400);
      const h = x => Math.min(23, Math.max(0, Math.floor(+x) || 0));
      const subs = (await env.QUEUE.get('push:subs', 'json')) || {}, old = subs[id] || {};
      subs[id] = {
        sub: { endpoint: String(sub.endpoint).slice(0, 1000), keys: { p256dh: String(sub.keys.p256dh).slice(0, 200), auth: String(sub.keys.auth).slice(0, 100) } },
        tz: Math.max(-840, Math.min(840, +b.tz || 0)), daily: !!b.daily, dh: h(b.dh), weekly: !!b.weekly, wd: Math.min(6, Math.max(0, +b.wd || 0)), wh: h(b.wh),
        site: String(b.site || '').slice(0, 200), ld: old.ld, lw: old.lw, at: Date.now(),
      };
      const ids = Object.keys(subs);
      if (ids.length > 10) ids.sort((a, c) => subs[a].at - subs[c].at).slice(0, ids.length - 10).forEach(x => delete subs[x]);
      await env.QUEUE.put('push:subs', JSON.stringify(subs));
      return json({ ok: true });
    }
    if (url.pathname === '/push/unsub' && req.method === 'POST') {
      const b = await body(req), subs = (await env.QUEUE.get('push:subs', 'json')) || {};
      if (subs[b.id]) { delete subs[b.id]; await env.QUEUE.put('push:subs', JSON.stringify(subs)); }
      return json({ ok: true });
    }
    if (url.pathname === '/push/test' && req.method === 'POST') {
      const b = await body(req), subs = (await env.QUEUE.get('push:subs', 'json')) || {}, s = subs[b.id];
      if (!s) return json({ error: 'no sub', st: 410 });
      const st = await pushSend(env, s, { k: b.k === 'w' ? 'w' : 'd', d: localNow(Date.now(), s.tz).d }).catch(() => 0);
      await log(env, { ev: 'push-test', st });
      if (st === 404 || st === 410) { delete subs[b.id]; await env.QUEUE.put('push:subs', JSON.stringify(subs)); }
      return json({ ok: st >= 200 && st < 300, st });
    }
    if (url.pathname === '/log' && req.method === 'GET') return json((await env.QUEUE.get('cfg:log', 'json')) || []);
    if (url.pathname === '/list' && req.method === 'GET') {
      const list = await env.QUEUE.list({ prefix: 'tx:' });
      let items = (await Promise.all(list.keys.map(k => env.QUEUE.get(k.name, 'json')))).filter(Boolean);
      // уведомления MacroDroid отдаём только приложению 17.17.1+ (?nv=2): старая версия на другом устройстве их «съедала», не разобрав
      if (!(+url.searchParams.get('nv') >= 2)) items = items.filter(it => !it.n);
      return json({ items });
    }
    if (url.pathname === '/ack' && req.method === 'POST') {
      const b = await body(req);
      const ids = Array.isArray(b.ids) ? b.ids.slice(0, 200) : [];
      await Promise.all(ids.map(id => env.QUEUE.delete('tx:' + String(id))));
      // какое устройство забрало (?d=android|pc|iphone) и какие уведомления MacroDroid — чтобы было видно, куда делась оплата
      const dev = String(url.searchParams.get('d') || '').replace(/[^a-z]/g, '').slice(0, 10);
      const nids = ids.map(String).filter(id => id[0] === 'n').slice(0, 20);
      if (ids.length) await log(env, { ev: 'ack', n: ids.length, d: dev || '?', ...(nids.length ? { nids } : {}) });
      return json({ ok: true, deleted: ids.length });
    }
    await log(env, { ev: 'unknown', method: req.method, path: url.pathname.slice(0, 60) });
    return json({ error: 'not found' }, 404);
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(pushCron(env, event.scheduledTime || Date.now()));
  },
};
