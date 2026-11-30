// Очередь платежей Apple Pay для приложения «Мой бюджет».
// Cloudflare Worker. Нужно KV-хранилище с именем привязки QUEUE.
// Ключ: если задан секрет KEY — используется он. Иначе сервер запоминает первый
// присланный ключ (от 16 символов) и дальше принимает только его.
//   POST /add   — команда iPhone присылает платёж {amount, merchant}
//                 или текст чека Payme / Paynet {text} (разбирает приложение); можно и простым текстом.
//                 Ключ — заголовок X-Key или ?key= в адресе.
//   GET  /list  — приложение забирает платежи
//   POST /ack   — приложение подтверждает {ids:[...]}, записи удаляются
//   POST /rekey — замена ключа {key: новый} (с текущим ключом в X-Key)
//   POST /summary — приложение кладёт короткую сводку для виджета (лимит, проценты категорий)
//   GET  /summary — виджет забирает сводку; pend — оплаты из очереди, которых приложение ещё не видело
//   GET  /sync/ver — номер версии синхронизации {v}
//   GET  /sync     — зашифрованные данные {v, blob} (сервер их прочитать не может: ключ только на устройствах)
//   POST /sync     — {base, blob}: сохранить, если base совпадает с текущей версией, иначе 409 {v}; {force:true} — перезаписать
//   POST /sync/clear — удалить данные синхронизации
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
    await env.QUEUE.put('cfg:log', JSON.stringify(l.slice(-20)));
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
      const fresh = items.filter(it => it.t > (sum.t || 0));
      const a = it => amt(it.amount) || (it.text ? receiptAmt(it.text) : 0);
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
    if (url.pathname === '/log' && req.method === 'GET') return json((await env.QUEUE.get('cfg:log', 'json')) || []);
    if (url.pathname === '/list' && req.method === 'GET') {
      const list = await env.QUEUE.list({ prefix: 'tx:' });
      const items = (await Promise.all(list.keys.map(k => env.QUEUE.get(k.name, 'json')))).filter(Boolean);
      return json({ items });
    }
    if (url.pathname === '/ack' && req.method === 'POST') {
      const b = await body(req);
      const ids = Array.isArray(b.ids) ? b.ids.slice(0, 200) : [];
      await Promise.all(ids.map(id => env.QUEUE.delete('tx:' + String(id))));
      if (ids.length) await log(env, { ev: 'ack', n: ids.length });
      return json({ ok: true, deleted: ids.length });
    }
    await log(env, { ev: 'unknown', method: req.method, path: url.pathname.slice(0, 60) });
    return json({ error: 'not found' }, 404);
  },
};
