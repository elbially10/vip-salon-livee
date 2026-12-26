// سيرفر مركز تجميل VIP: حجز ودور ونقط وحسابات زباين. بيشتغل على Cloudflare Workers + D1، وعلى Node.
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, phone TEXT NOT NULL UNIQUE, name TEXT NOT NULL, salt TEXT NOT NULL, pin TEXT NOT NULL, points INTEGER NOT NULL DEFAULT 0 CHECK(points>=0), at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sessions(h TEXT PRIMARY KEY, uid INTEGER NOT NULL, exp INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS bookings(id INTEGER PRIMARY KEY, uid INTEGER NOT NULL, day TEXT NOT NULL, s INTEGER NOT NULL, e INTEGER NOT NULL, barber TEXT NOT NULL, what TEXT NOT NULL, cut TEXT NOT NULL, reward TEXT NOT NULL, cost INTEGER NOT NULL, total INTEGER NOT NULL, status TEXT NOT NULL, at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS b_day ON bookings(day,barber)`,
  `CREATE INDEX IF NOT EXISTS b_uid ON bookings(uid)`,
  `CREATE TABLE IF NOT EXISTS tickets(id INTEGER PRIMARY KEY, day TEXT NOT NULL, no INTEGER NOT NULL, uid INTEGER, name TEXT NOT NULL, status TEXT NOT NULL, UNIQUE(day,no))`,
  `CREATE UNIQUE INDEX IF NOT EXISTS t_one ON tickets(day,uid) WHERE uid IS NOT NULL AND status IN('wait','on')`,
  `CREATE TABLE IF NOT EXISTS cuts(id INTEGER PRIMARY KEY, name TEXT NOT NULL, note TEXT NOT NULL, img TEXT NOT NULL, at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS imgs(id TEXT PRIMARY KEY, b64 TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS hits(k TEXT PRIMARY KEY, n INTEGER NOT NULL, exp INTEGER NOT NULL)`
];
const DEFAULTS = {
  shop: { name: 'مركز تجميل VIP للرجال', phone: '01105703915', address: 'ميت تمامة، مركز منية النصر، الدقهلية', open: 600, close: 1440, closed: [] },
  sample: true, // الأسعار تجريبية لحد ما تتحفظ من لوحة التحكم
  services: [['cut', 'قص شعر', 120, 30], ['beard', 'تحديد دقن', 70, 20], ['duo', 'شعر ودقن', 170, 45], ['razor', 'حلاقة موس بفوطة سخنة', 100, 25], ['skin', 'تنظيف بشرة', 200, 40], ['color', 'صبغة', 250, 60], ['kids', 'حلاقة أطفال', 90, 25], ['groom', 'باكدج العريس', 1500, 150]].map(([id, n, p, m]) => ({ id, n, p, m })),
  barbers: ['حلاق ١'],
  rewards: [{ id: 'ten', n: 'خصم ١٠٪', c: 100, pct: 10, free: '' }, { id: 'beard', n: 'تحديد دقن مجاني', c: 200, pct: 0, free: 'beard' }, { id: 'cut', n: 'قصة شعر مجانية', c: 350, pct: 0, free: 'cut' }]
};
const CUTS = [['فيد وكروب', 'سكين فيد من الجناب وقُصة مدرّجة', 'crop'], ['بومبادور', 'عالي من قدام ومعاه دقن محددة', 'pomp'], ['فرق جنب', 'فرق محدد بالموس والجناب فيد', 'side'], ['باز كت', 'قصير ومن غير تسريح', 'buzz'], ['كيرلي فيد', 'الكيرلي من فوق والجناب نضيفة', 'curl'], ['طويل مدرّج', 'طويل لورا والجناب متدرجة', 'long']];
const LIVE = `('new','ok','done')`;

class Bad extends Error { constructor(m, s = 400) { super(m); this.s = s; } }
const must = (ok, m, s) => { if (!ok) throw new Bad(m, s); };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
const txt = (v, max, min = 0) => { const s = typeof v === 'string' ? v.replace(/[\u0000-\u001f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim() : ''; must(s.length >= min && s.length <= max, 'راجع البيانات المكتوبة.'); return s; };
const int = (v, a, b) => { must(Number.isInteger(v) && v >= a && v <= b, 'فيه رقم مش مظبوط.'); return v; };
const digits = s => String(s ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const phoneOf = v => { let p = digits(v).replace(/[^\d]/g, ''); if (p.startsWith('0020')) p = p.slice(3); else if (p.startsWith('20') && p.length === 12) p = p.slice(1); must(/^01[0125]\d{8}$/.test(p), 'اكتب رقم موبايل مصري صحيح (١١ رقم).'); return p; };
const pinOf = v => { const p = digits(v); must(/^\d{4,8}$/.test(p), 'الرقم السري من ٤ لـ ٨ أرقام.'); return p; };
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const rnd = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const enc = new TextEncoder();
const sha = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const kdf = async (pin, salt) => hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 20000 }, await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']), 256));
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1)); return d === 0; };
export function cairo(t = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(t)).map(x => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute };
}
const addDays = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const dow = day => new Date(day + 'T00:00:00Z').getUTCDay();
const dayOf = v => { must(typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(Date.parse(v)), 'اليوم مش مظبوط.'); return v; };

const ready = new WeakMap();
async function init(db) {
  await db.batch(SCHEMA.map(q => db.prepare(q)));
  if (!await db.prepare(`SELECT 1 x FROM kv WHERE k='seeded'`).first()) {
    const now = Date.now();
    await db.batch([
      db.prepare(`INSERT OR IGNORE INTO kv VALUES('settings',?)`).bind(JSON.stringify(DEFAULTS)),
      ...CUTS.map(([n, d, i], k) => db.prepare(`INSERT OR IGNORE INTO cuts VALUES(?,?,?,?,?)`).bind(k + 1, n, d, `/img/${i}.jpg`, now - k)),
      db.prepare(`INSERT OR IGNORE INTO kv VALUES('seeded','1')`)
    ]);
  }
}

export async function api(req, env, ip) {
  const db = env.DB, url = new URL(req.url), path = url.pathname, now = Date.now();
  const one = (q, ...a) => db.prepare(q).bind(...a).first();
  const all = async (q, ...a) => (await db.prepare(q).bind(...a).all()).results;
  const run = async (q, ...a) => (await db.prepare(q).bind(...a).run()).meta.changes;
  // حد للمحاولات
  const peek = async (k, max) => { const r = await one(`SELECT n FROM hits WHERE k=? AND exp>?`, k, now); must(!r || r.n < max, 'محاولات كتير. استنى شوية وجرّب تاني.', 429); };
  const hit = (k, mins) => run(`INSERT INTO hits VALUES(?1,1,?2) ON CONFLICT(k) DO UPDATE SET n=CASE WHEN exp>?3 THEN n+1 ELSE 1 END, exp=CASE WHEN exp>?3 THEN exp ELSE ?2 END`, k, now + mins * 6e4, now);
  const session = async (uid, days) => { const t = rnd(32); await run(`INSERT INTO sessions VALUES(?,?,?)`, await sha(t), uid, now + days * 864e5); if (Math.random() < .05) { await run(`DELETE FROM sessions WHERE exp<?`, now); await run(`DELETE FROM hits WHERE exp<?`, now); } return t; };
  const who = async () => { const t = (req.headers.get('authorization') || '').replace(/^Bearer /, ''); return /^[0-9a-f]{64}$/.test(t) ? one(`SELECT h,uid FROM sessions WHERE h=? AND exp>?`, await sha(t), now) : null; };
  const settings = async () => JSON.parse((await one(`SELECT v FROM kv WHERE k='settings'`)).v);

  try {
    if (!ready.has(db)) ready.set(db, init(db).catch(e => { ready.delete(db); throw e; }));
    await ready.get(db);

    if (path.startsWith('/u/')) {
      const r = await one(`SELECT b64 FROM imgs WHERE id=?`, path.slice(3)); must(r, 'مش موجود', 404);
      return new Response(Uint8Array.from(atob(r.b64), c => c.charCodeAt(0)), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } });
    }
    let b = {};
    if (req.method === 'POST') { const raw = await req.text(); must(raw.length < 1.6e6, 'الصورة كبيرة قوي.', 413); try { b = JSON.parse(raw || '{}'); } catch { must(false, 'طلب مش مفهوم.'); } must(b && typeof b === 'object' && !Array.isArray(b), 'طلب مش مفهوم.'); }
    const at = req.method + ' ' + path, C = cairo(now);
    const queue = async () => { const l = await all(`SELECT no,uid,status FROM tickets WHERE day=? ORDER BY no`, C.day); return { now: l.reduce((m, t) => t.status !== 'wait' && t.status !== 'left' ? Math.max(m, t.no) : m, 0), wait: l.filter(t => t.status === 'wait').map(t => t.no) }; };

    // ===== عام =====
    if (at === 'GET /api/state') { const s = await settings(); return json({ ...s, today: C.day, min: C.min, queue: await queue(), cuts: await all(`SELECT id,name,note,img FROM cuts ORDER BY at DESC,id`) }); }
    if (at === 'GET /api/busy') return json({ busy: await all(`SELECT barber,s,e FROM bookings WHERE day=? AND status IN${LIVE}`, dayOf(url.searchParams.get('day'))) });
    if (at === 'POST /api/join') {
      await peek('j' + ip, 12);
      const name = txt(b.name, 40, 2), phone = phoneOf(b.phone), pin = pinOf(b.pin), salt = rnd(16);
      await hit('j' + ip, 60);
      const n = await run(`INSERT INTO users(phone,name,salt,pin,points,at) VALUES(?,?,?,?,0,?) ON CONFLICT(phone) DO NOTHING`, phone, name, salt, await kdf(pin, salt), now);
      must(n, 'الرقم ده ليه كارت. ادخل بالرقم السري بتاعك.', 409);
      return json({ token: await session((await one(`SELECT id FROM users WHERE phone=?`, phone)).id, 365) });
    }
    if (at === 'POST /api/login') {
      const phone = phoneOf(b.phone), pin = pinOf(b.pin);
      await peek('l' + phone, 6); await peek('li' + ip, 30); await hit('l' + phone, 15); await hit('li' + ip, 15);
      const u = await one(`SELECT id,salt,pin FROM users WHERE phone=?`, phone), h = await kdf(pin, u?.salt || 'x');
      must(u && same(h, u.pin), 'رقم الموبايل أو الرقم السري غلط.', 401);
      await run(`DELETE FROM hits WHERE k=?`, 'l' + phone);
      return json({ token: await session(u.id, 365) });
    }

    // ===== لوحة التحكم =====
    if (path.startsWith('/api/admin/')) {
      if (at === 'POST /api/admin/login') {
        must(env.ADMIN_PASSWORD && env.ADMIN_PASSWORD.length >= 8, 'لازم تحط ADMIN_PASSWORD (٨ حروف على الأقل) في إعدادات الاستضافة.', 503);
        await peek('a' + ip, 6); await peek('a*', 60); await hit('a' + ip, 15); await hit('a*', 15);
        must(same(await sha(String(b.password ?? '')), await sha(env.ADMIN_PASSWORD)), 'كلمة السر غلط.', 401);
        await run(`DELETE FROM hits WHERE k=?`, 'a' + ip);
        return json({ token: await session(0, 30) });
      }
      const a = await who(); must(a && a.uid === 0, 'سجّل دخول الأول.', 401);
      const saveImg = async v => { must(typeof v === 'string' && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(v), 'الصورة لازم تكون JPG.'); const id = rnd(12) + '.jpg'; await run(`INSERT INTO imgs VALUES(?,?)`, id, v.slice(23)); return '/u/' + id; };
      const drop = i => i.startsWith('/u/') ? run(`DELETE FROM imgs WHERE id=?`, i.slice(3)) : 0;
      switch (at) {
        case 'POST /api/admin/logout': await run(`DELETE FROM sessions WHERE h=?`, a.h); return json({ ok: 1 });
        case 'GET /api/admin/day': {
          const day = dayOf(url.searchParams.get('day') || C.day);
          return json({ today: C.day, day, bookings: await all(`SELECT b.*,u.name,u.phone FROM bookings b JOIN users u ON u.id=b.uid WHERE b.day=? ORDER BY b.s,b.id`, day), coming: await all(`SELECT day,COUNT(*) n FROM bookings WHERE day>=? AND status IN('new','ok') GROUP BY day ORDER BY day LIMIT 20`, C.day), last: (await one(`SELECT COALESCE(MAX(id),0) m FROM bookings`)).m, queue: await all(`SELECT id,no,name,status FROM tickets WHERE day=? AND status!='left' ORDER BY no`, C.day) });
        }
        case 'POST /api/admin/booking': {
          const id = int(b.id, 1, 1e12), r = await one(`SELECT * FROM bookings WHERE id=?`, id); must(r, 'الحجز مش موجود.', 404);
          const from = { ok: `('new')`, done: `('new','ok')`, off: `('new','ok')`, miss: `('new','ok')` }[b.status]; must(from, 'حالة مش معروفة.');
          must(await run(`UPDATE bookings SET status=? WHERE id=? AND status IN${from}`, b.status, id), 'الحجز ده اتقفل قبل كده.', 409);
          if (b.status === 'done') await run(`UPDATE users SET points=points+? WHERE id=?`, Math.floor(r.total / 10), r.uid);
          if (b.status === 'off') await run(`UPDATE users SET points=points+? WHERE id=?`, r.cost, r.uid);
          return json({ ok: 1 });
        }
        case 'POST /api/admin/next': {
          const t = await one(`SELECT id FROM tickets WHERE day=? AND status='wait' ORDER BY no LIMIT 1`, C.day); must(t, 'مفيش حد مستني.');
          await run(`UPDATE tickets SET status='on' WHERE id=? AND status='wait'`, t.id); return json({ ok: 1 });
        }
        case 'POST /api/admin/ticket': must(['done', 'left'].includes(b.status), 'حالة مش معروفة.'); await run(`UPDATE tickets SET status=? WHERE id=? AND status IN('wait','on')`, b.status, int(b.id, 1, 1e12)); return json({ ok: 1 });
        case 'POST /api/admin/walkin': await run(`INSERT INTO tickets(day,no,uid,name,status) SELECT ?1,COALESCE(MAX(no),0)+1,NULL,?2,'wait' FROM tickets WHERE day=?1`, C.day, txt(b.name || 'زبون', 40, 1)); return json({ ok: 1 });
        case 'POST /api/admin/settings': {
          const s = await settings(), arr = (v, max) => { must(Array.isArray(v) && v.length && v.length <= max, 'القايمة مش مظبوطة.'); return v; };
          if (b.shop) { const o = int(b.shop.open, 0, 1410), c = int(b.shop.close, 30, 1440); must(c > o, 'ميعاد القفل لازم يكون بعد الفتح.'); const cl = b.shop.closed; must(Array.isArray(cl) && cl.length < 7 && cl.every(d => Number.isInteger(d) && d >= 0 && d < 7), 'الإجازات مش مظبوطة.'); s.shop = { name: txt(b.shop.name, 60, 2), phone: phoneOf(b.shop.phone), address: txt(b.shop.address, 120), open: o, close: c, closed: [...new Set(cl)] }; }
          if (b.services) { s.services = arr(b.services, 40).map(v => ({ id: /^[a-z0-9]{1,12}$/.test(v?.id) ? v.id : 's' + rnd(4), n: txt(v?.n, 40, 2), p: int(v?.p, 0, 100000), m: int(v?.m, 5, 480) })); must(new Set(s.services.map(v => v.id)).size === s.services.length, 'فيه خدمة متكررة.'); s.sample = false; }
          if (b.barbers) { s.barbers = arr(b.barbers, 15).map(v => txt(v, 30, 2)); must(new Set(s.barbers).size === s.barbers.length, 'فيه اسم حلاق متكرر.'); }
          if (b.rewards) { must(Array.isArray(b.rewards) && b.rewards.length <= 10, 'المكافآت مش مظبوطة.'); s.rewards = b.rewards.map(v => ({ id: /^[a-z0-9]{1,12}$/.test(v?.id) ? v.id : 'r' + rnd(4), n: txt(v?.n, 40, 2), c: int(v?.c, 1, 100000), pct: int(v?.pct ?? 0, 0, 100), free: s.services.some(x => x.id === v?.free) ? v.free : '' })); }
          await run(`UPDATE kv SET v=? WHERE k='settings'`, JSON.stringify(s)); return json(s);
        }
        case 'POST /api/admin/cut': {
          const name = txt(b.name, 40, 2), note = txt(b.note ?? '', 90);
          if (b.id) { const o = await one(`SELECT img FROM cuts WHERE id=?`, int(b.id, 1, 1e12)); must(o, 'القصة مش موجودة.', 404); const img = b.img ? await saveImg(b.img) : o.img; await run(`UPDATE cuts SET name=?,note=?,img=? WHERE id=?`, name, note, img, b.id); if (b.img) await drop(o.img); }
          else { must((await one(`SELECT COUNT(*) n FROM cuts`)).n < 200, 'وصلت لأقصى عدد قصات.'); await run(`INSERT INTO cuts(name,note,img,at) VALUES(?,?,?,?)`, name, note, await saveImg(b.img), now); }
          return json({ ok: 1 });
        }
        case 'POST /api/admin/cutdel': { const o = await one(`SELECT img FROM cuts WHERE id=?`, int(b.id, 1, 1e12)); if (o) { await run(`DELETE FROM cuts WHERE id=?`, b.id); await drop(o.img); } return json({ ok: 1 }); }
        case 'GET /api/admin/users': { const q = '%' + digits(url.searchParams.get('q') || '').slice(0, 40).replace(/[%_\\]/g, '') + '%'; return json({ total: (await one(`SELECT COUNT(*) n FROM users`)).n, users: await all(`SELECT u.id,u.name,u.phone,u.points,(SELECT COUNT(*) FROM bookings b WHERE b.uid=u.id AND b.status='done') visits FROM users u WHERE u.name LIKE ?1 OR u.phone LIKE ?1 ORDER BY u.id DESC LIMIT 60`, q) }); }
        case 'POST /api/admin/user': {
          const id = int(b.id, 1, 1e12), u = await one(`SELECT id FROM users WHERE id=?`, id); must(u, 'الزبون مش موجود.', 404);
          if (b.name !== undefined) await run(`UPDATE users SET name=? WHERE id=?`, txt(b.name, 40, 2), id);
          if (b.points !== undefined) await run(`UPDATE users SET points=? WHERE id=?`, int(b.points, 0, 1e6), id);
          if (b.pin !== undefined) { const salt = rnd(16); await run(`UPDATE users SET salt=?,pin=? WHERE id=?`, salt, await kdf(pinOf(b.pin), salt), id); await run(`DELETE FROM sessions WHERE uid=?`, id); }
          return json({ ok: 1 });
        }
      }
      must(false, 'مش موجود', 404);
    }

    // ===== الزبون =====
    const me = await who(); must(me && me.uid > 0, 'اعمل كارتك أو ادخل الأول.', 401);
    const uid = me.uid;
    if (at === 'POST /api/logout') { await run(`DELETE FROM sessions WHERE h=?`, me.h); return json({ ok: 1 }); }
    if (at === 'GET /api/me') {
      const u = await one(`SELECT name,phone,points FROM users WHERE id=?`, uid); must(u, 'ادخل من جديد.', 401);
      return json({ ...u, bookings: await all(`SELECT id,day,s,e,barber,what,cut,reward,total,status FROM bookings WHERE uid=? AND (day>=? OR status='done') ORDER BY CASE WHEN status IN('new','ok') THEN 0 ELSE 1 END, day DESC, s DESC LIMIT 12`, uid, C.day), ticket: await one(`SELECT no,status FROM tickets WHERE day=? AND uid=? AND status IN('wait','on')`, C.day, uid) });
    }
    if (at === 'POST /api/book') {
      const s = await settings(), day = dayOf(b.day), st = int(b.s, 0, 1439);
      must(Array.isArray(b.services) && b.services.length && b.services.length <= 8, 'اختار خدمة الأول.');
      const x = [...new Set(b.services)].map(id => s.services.find(v => v.id === id)); must(x.every(Boolean), 'الخدمات اتغيرت. حدّث الصفحة.');
      const min = x.reduce((a, v) => a + v.m, 0), sub = x.reduce((a, v) => a + v.p, 0), en = st + min;
      must(day >= C.day && day <= addDays(C.day, 14) && !s.shop.closed.includes(dow(day)), 'اليوم ده مش متاح.');
      must(st % 30 === 0 && st >= s.shop.open && en <= s.shop.close && (day > C.day || st > C.min), 'الميعاد ده مش متاح.');
      if (b.barber) must(s.barbers.includes(b.barber), 'الحلاق ده مش متاح.');
      must((await one(`SELECT COUNT(*) n FROM bookings WHERE uid=? AND day>=? AND status IN('new','ok')`, uid, C.day)).n < 3, 'عندك ٣ حجوزات مفتوحة. الغي واحد الأول.');
      const rw = b.reward ? s.rewards.find(r => r.id === b.reward) : null; must(!b.reward || rw, 'المكافأة مش موجودة.');
      const off = rw ? rw.free ? (x.find(v => v.id === rw.free)?.p || 0) : Math.round(sub * rw.pct / 100) : 0; must(!rw || off > 0, 'المكافأة مش ماشية مع الخدمات اللي اخترتها.');
      const cost = rw ? rw.c : 0;
      if (cost) must(await run(`UPDATE users SET points=points-?1 WHERE id=?2 AND points>=?1`, cost, uid), 'نقطك مش كفاية للمكافأة دي.');
      let id = 0, got = '';
      try {
        const load = await all(`SELECT barber,COUNT(*) n FROM bookings WHERE day=? AND status IN${LIVE} GROUP BY barber`, day), n = k => load.find(l => l.barber === k)?.n || 0;
        for (const br of b.barber ? [b.barber] : [...s.barbers].sort((p, q) => n(p) - n(q))) {
          // جملة واحدة: مستحيل اتنين ياخدوا نفس الميعاد
          const r = await db.prepare(`INSERT INTO bookings(uid,day,s,e,barber,what,cut,reward,cost,total,status,at) SELECT ?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,'new',?11 WHERE NOT EXISTS(SELECT 1 FROM bookings WHERE day=?2 AND barber=?5 AND s<?4 AND e>?3 AND status IN${LIVE})`).bind(uid, day, st, en, br, x.map(v => v.n).join(' + '), txt(b.cut ?? '', 40), rw ? rw.n : '', cost, sub - off, now).run();
          if (r.meta.changes) { id = r.meta.last_row_id; got = br; break; }
        }
        must(id, 'الميعاد ده لسه محجوز حالًا. اختار ميعاد تاني.', 409);
      } catch (e) { if (cost && !id) await run(`UPDATE users SET points=points+? WHERE id=?`, cost, uid); throw e; }
      return json({ id, barber: got, total: sub - off });
    }
    if (at === 'POST /api/cancel') {
      const r = await one(`SELECT cost,day,s FROM bookings WHERE id=? AND uid=?`, int(b.id, 1, 1e12), uid); must(r, 'الحجز مش موجود.', 404);
      must(r.day > C.day || (r.day === C.day && r.s > C.min), 'الميعاد عدّى خلاص.');
      must(await run(`UPDATE bookings SET status='off' WHERE id=? AND uid=? AND status IN('new','ok')`, b.id, uid), 'الحجز ده اتقفل قبل كده.', 409);
      if (r.cost) await run(`UPDATE users SET points=points+? WHERE id=?`, r.cost, uid);
      return json({ ok: 1 });
    }
    if (at === 'POST /api/queue') {
      const s = await settings(); must(!s.shop.closed.includes(dow(C.day)) && C.min >= s.shop.open && C.min < s.shop.close, 'الدور بيفتح في مواعيد الشغل بس.');
      await peek('q' + uid, 8); await hit('q' + uid, 60);
      must(!await one(`SELECT 1 x FROM tickets WHERE day=? AND uid=? AND status IN('wait','on')`, C.day, uid), 'إنت واخد دور فعلًا.', 409);
      await run(`INSERT INTO tickets(day,no,uid,name,status) SELECT ?1,COALESCE(MAX(no),0)+1,?2,?3,'wait' FROM tickets WHERE day=?1`, C.day, uid, (await one(`SELECT name FROM users WHERE id=?`, uid)).name);
      return json({ ok: 1 });
    }
    if (at === 'POST /api/leave') { await run(`UPDATE tickets SET status='left' WHERE day=? AND uid=? AND status='wait'`, C.day, uid); return json({ ok: 1 }); }
    must(false, 'مش موجود', 404);
  } catch (e) {
    if (e instanceof Bad) return json({ e: e.message }, e.s);
    if (/UNIQUE/.test(e?.message)) return json({ e: 'حد سبقك بلحظة. جرّب تاني.' }, 409);
    console.error(e); return json({ e: 'حصلت مشكلة في السيرفر. جرّب تاني.' }, 500);
  }
}
