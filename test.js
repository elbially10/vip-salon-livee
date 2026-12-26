// اختبار السيرفر كله على قاعدة بيانات مؤقتة
import { spawn } from 'node:child_process'; import { rmSync } from 'node:fs'; import assert from 'node:assert/strict'; import { cairo } from './src/api.js';
const F = '/tmp/vip-test.db'; for (const x of ['', '-wal', '-shm']) rmSync(F + x, { force: true });
const p = spawn(process.execPath, ['node-server.js'], { env: { ...process.env, DB_FILE: F, PORT: 3911, ADMIN_PASSWORD: 'test-admin-pass' }, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise(r => p.stdout.once('data', r));
const B = 'http://127.0.0.1:3911', c = async (path, body, t) => { const r = await fetch(B + '/api/' + path, { method: body ? 'POST' : 'GET', headers: t ? { authorization: 'Bearer ' + t } : {}, body: body && JSON.stringify(body) }); return { s: r.status, ...await r.json() }; };
let n = 0; const ok = (m, v) => { assert.ok(v, m); n++; };
try {
  const st = await c('state'); ok('state', st.services.length === 8 && st.cuts.length === 6 && st.shop.phone === '01105703915');
  const a = await c('join', { name: 'محمود السيد', phone: '٠١٠١١١١١١١١', pin: '1234' }), b = await c('join', { name: '<b>علي', phone: '+201022222222', pin: '4321' }); ok('join', a.token && b.token);
  ok('نفس الرقم مرتين', (await c('join', { name: 'حد تاني', phone: '01011111111', pin: '9999' })).s === 409);
  ok('الاسم ثابت', (await c('me', null, a.token)).name === 'محمود السيد' && (await c('name', { name: 'x' }, a.token)).s === 404);
  ok('رقم غلط', (await c('join', { name: 'حد', phone: '12345', pin: '1234' })).s === 400);
  ok('من غير دخول', (await c('me')).s === 401 && (await c('admin/day')).s === 401 && (await c('admin/day', null, a.token)).s === 401 && (await c('admin/settings', { barbers: ['x x'] }, a.token)).s === 401);
  const day = new Date(Date.parse(cairo().day) + 864e5).toISOString().slice(0, 10), bk = { services: ['cut', 'beard'], day, s: 900, barber: null, cut: 'بومبادور' };
  const race = await Promise.all([c('book', bk, a.token), c('book', bk, b.token)]); ok('سباق على نفس الميعاد', race.filter(r => r.s === 200).length === 1 && race.filter(r => r.s === 409).length === 1);
  const w = race[0].s === 200 ? a : b, W = race.find(r => r.s === 200); ok('السعر من السيرفر', W.total === 190);
  ok('تداخل', (await c('book', { ...bk, s: 930 }, a.token)).s === 409); ok('ورا بعض', (await c('book', { ...bk, services: ['cut'], s: 960 }, w.token)).s === 200);
  ok('بره المواعيد', (await c('book', { ...bk, s: 540 }, a.token)).s === 400 && (await c('book', { ...bk, services: ['groom'], s: 1380 }, a.token)).s === 400 && (await c('book', { ...bk, day: '2020-01-01' }, a.token)).s === 400);
  ok('مكافأة من غير نقط', (await c('book', { ...bk, s: 1080, reward: 'ten' }, a.token)).s === 400);
  const o = w === a ? b : a; ok('يلغي حجز غيره', (await c('cancel', { id: W.id }, o.token)).s === 404);
  ok('كلمة سر غلط', (await c('admin/login', { password: 'nope' })).s === 401); const ad = (await c('admin/login', { password: 'test-admin-pass' })).token; ok('admin', ad);
  ok('التوكن الإداري مش زبون', (await c('me', null, ad)).s === 401);
  const d = await c('admin/day?day=' + day, null, ad); ok('يوم', d.bookings.length === 2 && d.bookings[0].cut === 'بومبادور');
  ok('done', (await c('admin/booking', { id: W.id, status: 'done' }, ad)).ok && (await c('admin/booking', { id: W.id, status: 'done' }, ad)).s === 409); ok('نقط مرة واحدة', (await c('me', null, w.token)).points === 19);
  const us = (await c('admin/users?q=' + encodeURIComponent('محمود'), null, ad)).users; ok('بحث', us.length === 1); await c('admin/user', { id: us[0].id, points: 100 }, ad);
  const rb = await c('book', { ...bk, s: 1200, reward: 'ten' }, a.token); ok('خصم', rb.total === 171 && (await c('me', null, a.token)).points === 0); await c('cancel', { id: rb.id }, a.token); ok('النقط رجعت', (await c('me', null, a.token)).points === 100);
  ok('الميعاد فضي', (await c('book', { ...bk, s: 1200 }, b.token)).s === 200);
  ok('أسعار غلط', (await c('admin/settings', { services: [{ n: 'قص', p: -5, m: 30 }] }, ad)).s === 400); const ns = await c('admin/settings', { services: [{ id: 'cut', n: 'قص شعر', p: 80, m: 30 }], barbers: ['أحمد', 'كريم'] }, ad); ok('أسعار', ns.sample === false && (await c('state')).services[0].p === 80);
  await c('admin/settings', { shop: { ...st.shop, open: 0, close: 1440 } }, ad);
  const t2 = await Promise.all([c('queue', {}, a.token), c('queue', {}, b.token), c('admin/walkin', { name: 'زبون' }, ad)]); ok('دور', t2.every(x => x.s === 200)); ok('دور مرتين', (await c('queue', {}, a.token)).s === 409); ok('أرقام مختلفة', new Set((await c('state')).queue.wait).size === 3);
  await c('admin/next', {}, ad); ok('نداء', (await c('state')).queue.now === 1);
  const jpg = 'data:image/jpeg;base64,/9j/4AAQSkZJRg=='; ok('صورة', (await c('admin/cut', { name: 'قصة جديدة', note: '', img: jpg }, ad)).ok && (await c('admin/cut', { name: 'x x', img: 'data:text/html;base64,PGI+' }, ad)).s === 400); const im = (await c('state')).cuts[0]; ok('عرض الصورة', (await fetch(B + im.img)).headers.get('content-type') === 'image/jpeg');
  ok('دخول', (await c('login', { phone: '01011111111', pin: '1234' })).token); for (let i = 0; i < 6; i++) await c('login', { phone: '01011111111', pin: '0000' }); ok('قفل التخمين', (await c('login', { phone: '01011111111', pin: '1234' })).s === 429);
  ok('ملفات السيرفر مقفولة', (await fetch(B + '/..%2fsrc%2fapi.js')).status === 404 && (await fetch(B + '/_headers')).status === 404);
  console.log('نجح ' + n + ' اختبار');
} finally { p.kill(); }
