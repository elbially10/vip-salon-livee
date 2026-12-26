'use strict';
const $ = i => document.getElementById(i), ar = n => Number(n).toLocaleString('ar-EG', { useGrouping: false }), egp = n => ar(n) + ' جنيه';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const dt = k => { const [a, b, c] = k.split('-'); return new Date(a, b - 1, c); };
const day = k => dt(k).toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' });
const tm = m => { const h = Math.floor(m / 60) % 24; return ar(h % 12 || 12) + ':' + ar(m % 60).padStart(2, '٠') + (h < 12 ? ' ص' : ' م'); };
const all = (q, v) => document.querySelectorAll(q).forEach(e => e.textContent = v);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { } } };
let token = store.get('vip-token'), C = null, ME = null, busy = [], busyDay = '', done = null;
let S = { s: [], b: '', d: '', t: null, cut: '', rw: null };

async function call(path, body) {
  let r, j;
  try { r = await fetch('/api/' + path, { method: body ? 'POST' : 'GET', headers: { ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }); j = await r.json(); }
  catch { throw Error('مفيش اتصال بالسيرفر. راجع النت وجرّب تاني.'); }
  if (!r.ok) { const e = Error(j.e || 'حصلت مشكلة. جرّب تاني.'); e.s = r.status; throw e; }
  return j;
}
const toast = m => { $('toast').textContent = m; $('toast').classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').classList.remove('on'), 4500); };
const wa = t => 'https://wa.me/2' + C.shop.phone + '?text=' + encodeURIComponent(t);

// ===== حركة =====
let shown = null, raf = 0, adv = false, just = false, lastNow = null;
const set = (i, v) => { const e = $(i), had = e.textContent; if (had === v) return; e.textContent = v; if (had) { e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); } };
function count(to) { const from = shown ?? to, t0 = performance.now(); shown = to; cancelAnimationFrame(raf); if (calm || from === to) { $('pts').textContent = ar(to); return; } const f = t => { const k = Math.min(1, Math.max(0, (t - t0) / 700)); $('pts').textContent = ar(Math.round(from + (to - from) * k)); if (k < 1) raf = requestAnimationFrame(f); }; raf = requestAnimationFrame(f); }
function burst() {
  if (calm) return; const w = innerWidth, cs = ['#f0bfa3', '#f7ece2', '#c98464', '#1f8a7f'];
  for (let i = 0; i < 44; i++) {
    const e = document.createElement('i'); e.style.cssText = `position:fixed;z-index:9;pointer-events:none;left:${w / 2}px;top:42%;width:${6 + i % 5 * 2}px;height:${10 + i % 3 * 5}px;background:${cs[i % 4]}`; document.body.append(e);
    const x = (Math.random() - .5) * Math.min(w, 900), y = -120 - Math.random() * 240;
    e.animate([{ transform: 'none' }, { transform: `translate(${x * .7}px,${y}px) rotate(${x}deg)`, offset: .35, easing: 'ease-in' }, { transform: `translate(${x}px,${innerHeight * .65}px) rotate(${x * 4}deg)`, opacity: .2 }], { duration: 1500 + Math.random() * 900, easing: 'ease-out' }).onfinish = () => e.remove();
  }
}

// ===== الحساب =====
const calc = () => { const x = C.services.filter(v => S.s.includes(v.id)), sub = x.reduce((a, v) => a + v.p, 0), min = x.reduce((a, v) => a + v.m, 0), r = C.rewards.find(r => r.id === S.rw), off = r ? r.free ? (x.find(v => v.id === r.free)?.p || 0) : Math.round(sub * r.pct / 100) : 0; return { x, sub, min, r, off, tot: sub - off }; };
const days = () => { const o = []; for (let i = 0; i <= 14 && o.length < 10; i++) { const d = dt(C.today); d.setDate(d.getDate() + i); if (!C.shop.closed.includes(d.getDay())) o.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')); } return o; };
const free = (s, e) => (S.b ? [S.b] : C.barbers).some(k => !busy.some(b => b.barber === k && b.s < e && b.e > s));
const slots = min => { const o = [], n = Math.max(min, 5); for (let m = Math.ceil(C.shop.open / 30) * 30; m + n <= C.shop.close; m += 30) if (S.d > C.today || m > C.min) o.push([m, busyDay === S.d && free(m, m + n)]); return o; };
const chip = (on, a, h, off) => `<button type="button" aria-pressed="${on}" ${off ? 'disabled' : ''} data-${a}>${h}</button>`;
const rwText = r => r.free ? 'لما تختار ' + (C.services.find(v => v.id === r.free)?.n || '') : 'على الحجز كله';
const next = () => ME?.bookings.filter(b => b.status === 'new' || b.status === 'ok').sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : a.s - b.s)[0];
const ST = { new: 'مستني تأكيد الصالون', ok: 'متأكد، مستنينك', done: 'تمت الزيارة', off: 'اتلغى', miss: 'ماحضرتش' };

function cards(typed) {
  const n = typed ?? ME?.name, nx = next(), p = ME ? ar(ME.points) + ' نقطة' : 'عضو VIP';
  all('.nm', n || 'اسمك هنا'); all('.cp', p); all('.ap', nx ? 'ميعادك: ' + day(nx.day) + ' ' + tm(nx.s) : ''); all('.bw', nx ? day(nx.day) + ' ' + tm(nx.s) + '، ' + nx.barber : 'لسه ماحجزتش'); all('.bp', p);
  if (typed && !calm) document.querySelectorAll('.nm').forEach(e => e.animate([{ textShadow: '0 0 14px #fff,0 0 4px #fff', transform: 'translateY(-3px)' }, { textShadow: '0 0 0 #fff0', transform: 'none' }], { duration: 450 }));
}
function draw() {
  if (!C) return;
  const ds = days(); if (!ds.includes(S.d)) { S.d = ds[0]; S.t = null; }
  S.s = S.s.filter(i => C.services.some(v => v.id === i)); if (S.b && !C.barbers.includes(S.b)) S.b = '';
  const c = calc(); let sl = slots(c.min);
  if (!sl.length && S.d === C.today && ds[1]) { S.d = ds[1]; S.t = null; sl = slots(c.min); }
  if (busyDay !== S.d) loadBusy();
  else if (S.t !== null && !sl.some(([m, f]) => m === S.t && f)) S.t = null;
  $('slist').innerHTML = C.services.map(v => `<div class="sv"><div><b>${esc(v.n)}</b><small>${ar(v.m)} دقيقة</small></div><strong>${ar(v.p)}</strong><button data-go="${esc(v.id)}" aria-label="احجز ${esc(v.n)}">احجز</button></div>`).join('');
  $('sn').textContent = C.sample ? 'الأسعار بالجنيه، وهي أرقام تجريبية لحد ما الصالون يحط أسعاره.' : 'الأسعار بالجنيه.';
  $('fs').innerHTML = C.services.map(v => chip(S.s.includes(v.id), `s="${esc(v.id)}"`, esc(v.n) + ' ' + ar(v.p))).join('');
  $('bf').hidden = C.barbers.length < 2;
  $('fb').innerHTML = ['', ...C.barbers].map(b => chip(S.b === b, `b="${esc(b)}"`, b ? esc(b) : 'أي حلاق فاضي')).join('');
  const sc = $('fd').scrollLeft;
  $('fd').innerHTML = ds.map(d => chip(S.d === d, `d="${d}"`, (d === C.today ? 'النهارده' : dt(d).toLocaleDateString('ar-EG', { weekday: 'long' })) + `<small>${dt(d).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' })}</small>`)).join(''); $('fd').scrollLeft = sc;
  $('times').innerHTML = sl.map(([t, f]) => chip(S.t === t, `t="${t}"`, tm(t), !f)).join('') || '<p>مفيش وقت كفاية في اليوم ده.</p>';
  $('fc').innerHTML = S.cut ? `<button type="button" data-nocut="1">القصة: ${esc(S.cut)}، شيلها</button>` : '<a href="#cuts" class="lk">اختار شكل القصة من المعرض</a>';
  const rows = [['الاسم', ME ? esc(ME.name) : 'لسه'], ['الخدمة', c.x.map(v => esc(v.n)).join(' + ') || 'لسه'], ...(S.cut ? [['القصة', esc(S.cut)]] : []), ['الحلاق', esc(S.b) || 'أي حلاق فاضي'], ['الميعاد', day(S.d) + (S.t !== null ? '، ' + tm(S.t) : '')], ['المدة', ar(c.min) + ' دقيقة تقريبًا']];
  if (c.r) rows.push([esc(c.r.n), c.off ? '− ' + egp(c.off) : esc(rwText(c.r))]);
  $('sum').innerHTML = rows.map(r => `<dt>${r[0]}</dt><dd>${r[1]}</dd>`).join(''); set('tot', egp(c.tot));
  $('send').textContent = ME ? 'أكّد الحجز' : 'ادخل بحسابك وأكّد الحجز';
  $('ok').hidden = !done; if (done) { $('okt').textContent = done.text; $('okw').href = wa(done.msg); }
  $('mine').innerHTML = ME?.bookings.length ? '<h3>حجوزاتي</h3>' + ME.bookings.map(b => `<div class="bk"><div><strong>${esc(b.what)}${b.cut ? '، ' + esc(b.cut) : ''}</strong><small>${day(b.day)} ${tm(b.s)}، ${esc(b.barber)}، ${egp(b.total)}</small><small>${ST[b.status] || ''}${b.status === 'done' ? '، اتضاف ' + ar(Math.floor(b.total / 10)) + ' نقطة' : ''}</small></div>${b.status === 'new' || b.status === 'ok' ? `<button data-x="${b.id}">الغي الحجز</button>` : ''}</div>`).join('') : '';
  // الدور
  const q = C.queue, my = ME?.ticket, ah = my?.status === 'wait' ? q.wait.filter(n => n < my.no).length : q.wait.length, w = Math.round(ah * 30 / C.barbers.length);
  if (lastNow !== null && q.now > lastNow) adv = true; lastNow = q.now;
  set('qn', q.now ? ar(q.now) : '٠');
  $('line').innerHTML = q.wait.map(n => { const m = my?.no === n; return `<li class="${m ? 'me' + (just ? ' deal' : '') : ''}${adv ? ' adv' : ''}">${ar(n)}${m ? '<small>إنت</small>' : ''}</li>`; }).join(''); adv = just = false;
  const cnt = ah === 1 ? 'واحد' : ah === 2 ? 'اتنين' : ar(ah), op = !C.shop.closed.includes(dt(C.today).getDay()) && C.min >= C.shop.open && C.min < C.shop.close;
  $('qs').textContent = my ? my.status === 'on' ? 'دورك جه، اتفضل على الكرسي.' : 'رقمك ' + ar(my.no) + (ah ? '. قدامك ' + cnt + '، يعني حوالي ' + ar(w) + ' دقيقة.' : '. إنت اللي عليك الدور الجاي.') : !op ? 'الدور مقفول دلوقتي، وبيفتح الساعة ' + tm(C.shop.open) + '.' : ah ? 'لو خدت دور دلوقتي هيبقى قدامك ' + cnt + '، يعني حوالي ' + ar(w) + ' دقيقة.' : 'مفيش حد مستني، تعالى على طول.';
  $('take').hidden = my?.status === 'on'; $('take').disabled = !my && !op; $('take').textContent = my ? 'سيب الدور' : 'خد دور';
  // النقط
  const P = ME?.points || 0; count(P);
  const R = [...C.rewards].sort((a, b) => a.c - b.c), nx = R.find(r => r.c > P);
  $('pn').textContent = !ME ? 'اعمل كارتك وابدأ تجمع نقط من أول زيارة.' : nx ? 'فاضلك ' + ar(nx.c - P) + ' نقطة على ' + nx.n : 'رصيدك يكفي أي مكافأة'; $('pb').style.width = Math.min(100, nx ? P / nx.c * 100 : 100) + '%';
  $('rw').innerHTML = R.map(r => `<div class="rw"><h3>${esc(r.n)}</h3><span>${esc(rwText(r))}</span><b>${ar(r.c)} نقطة</b><button data-r="${esc(r.id)}" class="${S.rw === r.id ? 'g' : ''}" ${P < r.c ? 'disabled' : ''}>${S.rw === r.id ? 'متفعلة، دوس للإلغاء' : P < r.c ? 'نقطك لسه مش كفاية' : 'استخدمها في الحجز'}</button></div>`).join('');
  $('hp').textContent = ME ? 'الكارت ده باسمك إنت بس.' : 'كارتك جاهز، ناقص اسمك عليه.'; $('mk').hidden = !!ME; $('acc').textContent = ME ? 'حسابي' : 'دخول';
  cards();
}
function gal() {
  $('cg').innerHTML = C.cuts.map(g => `<article class="cut"><img loading="lazy" src="${esc(g.img)}" alt="قصة ${esc(g.name)}"><h3>${esc(g.name)}</h3><p>${esc(g.note)}</p><button class="g" data-pick="${esc(g.name)}">عاوز دي</button></article>`).join('');
  [...$('cg').children].forEach((c, i) => c.style.setProperty('--i', Math.min(i, 8)));
}
async function loadBusy() { const d = S.d; if (loadBusy.d === d) return; loadBusy.d = d; try { const r = await call('busy?day=' + d); if (d === S.d) { busy = r.busy; busyDay = d; draw(); } } catch (e) { toast(e.message); } finally { loadBusy.d = ''; } }
let sig = '';
async function load(first) {
  try {
    const n = await call('state'); C = n;
    if (token) try { ME = await call('me'); } catch (e) { if (e.s === 401) { token = null; ME = null; store.set('vip-token', null); } }
    const g = JSON.stringify(C.cuts); if (g !== sig) { sig = g; gal(); }
    $('addr').textContent = C.shop.address; $('wa').textContent = C.shop.phone; $('wa').href = wa('السلام عليكم، عاوز أحجز في ' + C.shop.name); $('nmf').textContent = C.shop.name;
    const names = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
    $('hrs').textContent = 'من ' + tm(C.shop.open) + ' لحد ' + (C.shop.close === 1440 ? '١٢ بالليل' : tm(C.shop.close)) + (C.shop.closed.length ? '، والإجازة ' + C.shop.closed.map(d => names[d]).join(' و') : '، كل يوم') + '.';
    if (first) { S.s = C.services[0] ? [C.services[0].id] : []; busyDay = ''; }
    else if (S.d) { try { const r = await call('busy?day=' + S.d); busy = r.busy; busyDay = S.d; } catch { } }
    $('off').hidden = true; draw();
  } catch (e) { $('off').hidden = false; $('offt').textContent = e.message; }
}

// ===== الكارت =====
let mode = 'join', after = null;
const card = (m, fn) => { mode = m; after = fn || null; const j = m === 'join'; $('ct').textContent = j ? 'حساب جديد وكارت VIP' : 'ادخل بحسابك'; $('cnl').hidden = !j; $('cgo').textContent = j ? 'اعمل حسابي' : 'ادخل'; $('csw').textContent = j ? 'عندي حساب، ادخل' : 'اعمل حساب جديد'; $('cnt').textContent = j ? 'الاسم بيتثبت ومش هيتغير بعد كده، فراجعه كويس. الرقم السري من ٤ أرقام أو أكتر، وبيه تدخل حسابك من أي جهاز.' : 'نسيت الرقم السري؟ كلّم الصالون يعمل لك واحد جديد.'; $('cpin').autocomplete = j ? 'new-password' : 'current-password'; $('cerr').textContent = ''; if (!$('dlg').open) $('dlg').showModal(); };
$('cform').addEventListener('submit', async e => {
  e.preventDefault(); const b = $('cgo'); b.disabled = true; $('cerr').textContent = '';
  try {
    const r = await call(mode, { name: $('cname').value, phone: $('cphone').value, pin: $('cpin').value });
    token = r.token; store.set('vip-token', token); $('cpin').value = ''; $('dlg').close(); const f = after; after = null; await load(); burst(); if (f) f();
  } catch (x) { if (x.s === 409) card('login', after); $('cerr').textContent = x.message; }
  b.disabled = false;
});
$('csw').onclick = () => card(mode === 'join' ? 'login' : 'join', after);
$('cx').onclick = () => $('dlg').close();
$('dlg').addEventListener('close', () => cards());
$('cname').addEventListener('input', e => cards(e.target.value.trim() || 'اسمك هنا'));

$('pf').addEventListener('submit', async e => { e.preventDefault(); try { await call('pin', { old: $('p1').value, pin: $('p2').value }); $('ad').close(); toast('الرقم السري اتغيّر.'); } catch (x) { $('perr').textContent = x.message; } });

async function book() {
  const c = calc(), m = !S.s.length ? 'اختار خدمة الأول.' : S.t === null ? 'اختار الساعة.' : '';
  $('err').textContent = m; $('err').hidden = !m; if (m) return;
  if (!ME) return card('join', book);
  $('send').disabled = true;
  try {
    const rw = c.off ? S.rw : null, r = await call('book', { services: S.s, barber: S.b || null, day: S.d, s: S.t, cut: S.cut, reward: rw });
    done = { text: day(S.d) + ' ' + tm(S.t) + ' مع ' + r.barber + '. رقم الحجز ' + ar(r.id) + '.', msg: ['حجز جديد في مركز VIP رقم ' + r.id, 'الاسم: ' + ME.name, 'الموبايل: ' + ME.phone, 'الخدمة: ' + c.x.map(v => v.n).join(' + '), S.cut ? 'القصة: ' + S.cut : '', 'الحلاق: ' + r.barber, 'الميعاد: ' + day(S.d) + ' الساعة ' + tm(S.t), rw ? 'المكافأة: ' + c.r.n : '', 'الإجمالي: ' + egp(r.total)].filter(Boolean).join('\n') };
    S.t = null; S.cut = ''; S.rw = null; await load(); burst(); $('ok').scrollIntoView({ block: 'center' });
  } catch (e) { $('err').textContent = e.message; $('err').hidden = false; await load(); }
  $('send').disabled = false;
}
let armed = 0;
document.addEventListener('click', async e => {
  const b = e.target.closest('button,a'); if (!b || !C) return; const D = b.dataset;
  if (D.pick) { S.cut = D.pick; draw(); location.hash = 'book'; return; }
  if (D.go) { S.s = [D.go]; draw(); location.hash = 'book'; return; }
  if (b.id === 'mk') return card('join');
  if (b.id === 'acc') { if (!ME) return card('login'); $('an').textContent = ME.name + '، ' + ar(ME.points) + ' نقطة'; $('ap').textContent = ME.phone; $('p1').value = $('p2').value = $('perr').textContent = ''; return $('ad').showModal(); }
  if (b.id === 'axx') return $('ad').close();
  if (b.id === 'send') return book();
  if (b.id === 'retry') return load(!S.d);
  if (b.id === 'out') { try { await call('logout', {}); } catch { } token = null; ME = null; done = null; S.rw = null; store.set('vip-token', null); $('ad').close(); return draw(); }
  if (D.x) { if (armed !== D.x) { armed = D.x; b.textContent = 'متأكد؟ الغي'; return; } armed = 0; b.disabled = true; try { await call('cancel', { id: +D.x }); done = null; toast('الحجز اتلغى.'); } catch (x) { toast(x.message); } return load(); }
  if (b.id === 'take') { const go = async () => { b.disabled = true; try { const had = ME.ticket; await call(had ? 'leave' : 'queue', {}); just = !had; } catch (x) { toast(x.message); } await load(); }; return ME ? go() : card('join', () => { if (!ME.ticket) go(); }); }
  if (D.s !== undefined) S.s = S.s.includes(D.s) ? S.s.filter(x => x !== D.s) : [...S.s, D.s];
  else if (D.b !== undefined) S.b = D.b; else if (D.d) { S.d = D.d; S.t = null; } else if (D.t) S.t = +D.t; else if (D.nocut) S.cut = '';
  else if (D.r) { S.rw = S.rw === D.r ? null : D.r; if (S.rw) burst(); }
  else return;
  $('err').hidden = true; done = null; const k = ['s', 'b', 'd', 't', 'r'].find(a => D[a] !== undefined); draw();
  if (k) { const n = [...document.querySelectorAll(`[data-${k}]`)].find(x => x.dataset[k] === D[k]); n?.focus({ preventScroll: true }); n?.classList.add('jp'); }
});
function route() {
  const el = $(location.hash.slice(1)), v = el?.dataset.v || 'home';
  document.querySelectorAll('[data-v]').forEach(e => e.classList.toggle('on', e.dataset.v === v));
  $('tabs').style.setProperty('--t', ['home', 'cuts', 'book', 'queue', 'points'].indexOf(v));
  if (v === 'cuts') { const c = $('cg').classList; c.add('go'); setTimeout(() => c.remove('go'), 1700); }
  document.querySelectorAll('#tabs a').forEach(a => a.hash === '#' + v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (matchMedia('(max-width:759px)').matches) scrollTo({ top: 0, behavior: 'instant' });
}
$('dust').innerHTML = Array.from({ length: 16 }, (_, i) => `<i class="du" style="left:${(i * 37 + 9) % 100}%;animation-delay:${-i * .9}s;animation-duration:${7 + i % 5}s"></i>`).join('');
$('hw').addEventListener('click', () => $('hw').querySelector('.vc').classList.toggle('flip'));
const tilt = e => { if (calm) return; const b = $('hw').getBoundingClientRect(), x = (e.clientX - b.left) / b.width - .5, y = (e.clientY - b.top) / b.height - .5; $('ti').style.transform = `perspective(900px) rotateY(${x * 26}deg) rotateX(${-y * 22}deg)`; };
$('hw').addEventListener('pointermove', tilt); for (const n of ['pointerleave', 'pointerup', 'pointercancel']) $('hw').addEventListener(n, () => $('ti').style.transform = '');
addEventListener('hashchange', route); route(); load(true);
setInterval(() => { if (!document.hidden && C && !$('dlg').open) load(); }, 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && C && !$('dlg').open) load(); });
// تنزيل كأبلكيشن
let inst = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); inst = e; $('inst').hidden = false; });
$('inst').onclick = async () => { if (inst) { inst.prompt(); await inst.userChoice; inst = null; $('inst').hidden = true; } };
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => { });
