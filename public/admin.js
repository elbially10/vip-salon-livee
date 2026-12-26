'use strict';
const $ = i => document.getElementById(i), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), ar = n => Number(n).toLocaleString('ar-EG', { useGrouping: false });
const dt = k => { const [a, b, c] = k.split('-'); return new Date(a, b - 1, c); }, dayN = k => dt(k).toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' });
const tm = m => { const h = Math.floor(m / 60) % 24; return ar(h % 12 || 12) + ':' + ar(m % 60).padStart(2, '٠') + (h < 12 ? ' ص' : ' م'); };
const D = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'], ST = { new: 'جديد', ok: 'متأكد', done: 'تمت الزيارة', off: 'ملغي', miss: 'ماحضرش' };
const TABS = { day: 'الحجوزات', queue: 'الدور', cuts: 'القصات', staff: 'الحلاقين', prices: 'الأسعار', shop: 'بيانات الصالون', users: 'الزباين' };
let who = null, oldB = '', token = null, tab = 'day', day = '', last = null, X = null, eid = null, q = '';
try { token = localStorage.getItem('vip-admin'); } catch { }
const keep = t => { token = t; try { t ? localStorage.setItem('vip-admin', t) : localStorage.removeItem('vip-admin'); } catch { } };
const toast = m => { $('toast').textContent = m; $('toast').hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').hidden = true, 4000); };
async function call(p, body) {
  let r, j; try { r = await fetch('/api/' + p, { method: body ? 'POST' : 'GET', headers: token ? { authorization: 'Bearer ' + token } : {}, body: body ? JSON.stringify(body) : undefined }); j = await r.json(); } catch { throw Error('مفيش اتصال بالسيرفر.'); }
  if (!r.ok) { if (r.status === 401 && !/login$/.test(p)) { keep(null); boot(); } throw Error(j.e || 'حصلت مشكلة.'); } return j;
}
const act = async (p, b, m) => { try { await call('admin/' + p, b); if (m) toast(m); } catch (e) { toast(e.message); } await show(); };
const ownerMode = o => { $('ls').hidden = o; $('lo').hidden = !o; $('lt').textContent = o ? 'دخول صاحب الصالون' : 'دخول الحلاقين'; $('lsw').textContent = o ? 'أنا حلاق' : 'أنا صاحب الصالون'; $('lh').hidden = o; };
const tabs = () => Object.entries(TABS).filter(([k]) => who.role === 'owner' || k === 'day' || k === 'queue');
const canPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const sub = async () => canPush ? (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription() : null;
async function push(ask) {
  try {
    if (!canPush) { if (ask) toast('المتصفح ده مش بيدعم الإشعارات. على الآيفون لازم تضيف اللوحة للشاشة الرئيسية الأول.'); return; }
    if (Notification.permission !== 'granted') { if (!ask || await Notification.requestPermission() !== 'granted') { if (ask) toast('الإشعارات مقفولة. افتحها من إعدادات الموقع في المتصفح.'); return; } }
    await navigator.serviceWorker.register('/sw.js'); const r = await navigator.serviceWorker.ready, k = Uint8Array.from(atob(who.key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const s = await r.pushManager.getSubscription() || await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k });
    await call('admin/push', { ep: s.endpoint }); if (ask) { toast('تمام، أي حجز جديد هيوصلك إشعار على الموبايل ده.'); show(); }
  } catch (e) { if (ask) toast('الإشعارات ماشتغلتش: ' + e.message); }
}
const bell = () => canPush && Notification.permission === 'granted' ? '' : '<button id="bell" class="g" style="width:100%;margin-bottom:14px">فعّل إشعار الحجوزات على الموبايل ده</button>';
async function boot() { $('login').hidden = !!token; $('nav').hidden = $('out').hidden = !token; if (!token) { who = null; $('v').innerHTML = ''; $('hi').textContent = 'لوحة التحكم'; return; } if (!who) { try { who = await call('admin/who'); } catch (e) { toast(e.message); return; } push(false); } $('hi').textContent = who.role === 'staff' ? 'أهلًا ' + who.name : 'صاحب الصالون'; if (!tabs().some(([k]) => k === tab)) tab = 'day'; $('nav').innerHTML = tabs().map(([k, n]) => `<button data-tab="${k}" aria-pressed="${k === tab}">${n}</button>`).join(''); show(); }
async function show(poll) {
  if (!token) return; const at = tab;
  try {
    let h = '';
    if (tab === 'day' || tab === 'queue') {
      const d = await call('admin/day' + (day ? '?day=' + day : '')); if (at !== tab) return; day = d.day;
      if (last !== null && d.last > last) { toast('وصلك حجز جديد.'); document.title = 'حجز جديد، لوحة VIP'; } last = d.last;
      if (tab === 'day') h = bell() + `<h2>${d.day === d.today ? 'حجوزات النهارده' : 'حجوزات ' + dayN(d.day)}</h2><label>اختار يوم<input type="date" id="dd" value="${d.day}"></label>${d.coming.filter(c => c.day !== d.day).length ? '<div class="row" style="margin-bottom:14px">' + d.coming.filter(c => c.day !== d.day).map(c => `<button data-day="${c.day}">${dayN(c.day)}: ${ar(c.n)}</button>`).join('') + '</div>' : ''}` + (d.bookings.map(b => `<div class="r ${['off', 'miss', 'done'].includes(b.status) ? 'dim' : ''}"><time>${tm(b.s)}</time><div><strong>${esc(b.name)}</strong> <a href="tel:+2${esc(b.phone)}" dir="ltr">${esc(b.phone)}</a><small>${esc(b.what)}${b.cut ? '، قصة ' + esc(b.cut) : ''}، ${esc(b.barber)}، لحد ${tm(b.e)}</small><small>${ar(b.total)} جنيه${b.reward ? ' بعد ' + esc(b.reward) : ''}، ${ST[b.status]}</small></div>${b.status === 'new' ? `<button class="g" data-b="ok" data-id="${b.id}">أكّد</button>` : ''}${b.status === 'new' || b.status === 'ok' ? `<a href="https://wa.me/2${esc(b.phone)}?text=${encodeURIComponent('أهلًا ' + b.name + '، ميعادك في مركز VIP متأكد ' + dayN(b.day) + ' الساعة ' + tm(b.s) + '.')}" target="_blank" rel="noopener">واتساب</a><button data-b="done" data-id="${b.id}">تمت الزيارة</button><button data-b="miss" data-id="${b.id}">ماحضرش</button><button data-b="off" data-id="${b.id}">الغي</button>` : ''}</div>`).join('') || '<p>مفيش حجوزات في اليوم ده.</p>') + (who.role === 'staff' ? '<p style="margin-top:26px"><button id="mypin">غيّر رقمي السري</button></p>' : '');
      else {
        if (d.day !== d.today) { day = ''; return show(); }
        const on = d.queue.filter(t => t.status === 'on'), w = d.queue.filter(t => t.status === 'wait'), li = (t, x) => `<div class="r"><time>${ar(t.no)}</time><div><strong>${esc(t.name)}</strong></div>${x}<button data-t="${t.id}" data-s="left">شيله</button></div>`;
        const typed = $('wn')?.value || '';
        h = `<h2>الدور</h2><button class="g" id="next" style="width:100%;font-size:20px;min-height:60px" ${w.length ? '' : 'disabled'}>${w.length ? 'نادي رقم ' + ar(w[0].no) + '، ' + esc(w[0].name) : 'مفيش حد مستني'}</button><h3>على الكرسي</h3>${on.map(t => li(t, `<button class="g" data-t="${t.id}" data-s="done">خلص</button>`)).join('') || '<p>الكراسي فاضية.</p>'}<h3>مستنيين</h3>${w.map(t => li(t, '')).join('') || '<p>مفيش حد مستني.</p>'}<h3>ضيف زبون جه من غير موبايل</h3><div class="row"><input id="wn" aria-label="اسم الزبون" placeholder="اسمه (اختياري)" maxlength="40" value="${esc(typed)}"><button id="walk">ضيفه في الدور</button></div>`;
        if (poll && document.activeElement?.id === 'wn') return;
      }
    } else if (poll) return;
    else if (tab === 'staff') { const d = await call('admin/staff'); if (at !== tab) return; h = `<h2>الحلاقين</h2><p>كل حلاق بيدخل برقم موبايله والرقم السري اللي تعمله له، ويشوف حجوزاته والدور بس.</p><button class="g" id="addst" style="margin-bottom:14px">ضيف حلاق</button>` + d.staff.map(s => `<div class="r"><div><strong>${esc(s.name)}</strong><small dir="${s.phone ? 'ltr' : 'rtl'}" style="text-align:right">${s.phone ? esc(s.phone) : 'مالوش حساب لسه'}</small></div><button data-sn="${esc(s.name)}" data-sp="${esc(s.phone)}">${s.phone ? 'عدّل' : 'اعمل له حساب'}</button><button data-sd="${esc(s.name)}">امسح</button></div>`).join('') + `<h3>رابط دخول الحلاقين</h3><p dir="ltr" style="text-align:right;overflow-wrap:anywhere">${esc(location.origin)}/admin</p><button id="cpl">انسخ الرابط</button>`; }
    else if (tab === 'users') { const d = await call('admin/users?q=' + encodeURIComponent(q)); if (at !== tab) return; h = `<h2>الزباين (${ar(d.total)})</h2><form id="uf" class="row" style="margin-bottom:14px"><input id="uq" aria-label="بحث" placeholder="اسم أو رقم موبايل" value="${esc(q)}"><button>دوّر</button></form>` + d.users.map(u => `<div class="r" data-u="${u.id}"><div><strong>${esc(u.name)}</strong> <span dir="ltr">${esc(u.phone)}</span><small>${ar(u.points)} نقطة، ${ar(u.visits)} زيارة</small></div><button data-ue="name">عدّل الاسم</button><button data-ue="points">عدّل النقط</button><button data-ue="pin">رقم سري جديد</button></div>`).join(''); }
    else {
      X = await call('state'); if (at !== tab) return;
      if (tab === 'cuts') h = `<h2>القصات</h2><button class="g" id="addc" style="margin-bottom:14px">ضيف قصة بصورة</button><div class="cg">${X.cuts.map(c => `<article><img src="${esc(c.img)}" alt="" loading="lazy"><h3 style="margin:8px 4px 2px">${esc(c.name)}</h3><div class="row"><button data-ce="${c.id}">عدّل</button><button data-cd="${c.id}">امسح</button></div></article>`).join('')}</div>`;
      if (tab === 'prices') h = `<h2>الأسعار</h2>${X.sample ? '<p class="warn">الأسعار دي تجريبية. عدّلها واحفظ، وساعتها كلمة "تجريبية" هتختفي من الموقع.</p>' : ''}<h3>الخدمات</h3><div class="sv"><span>الخدمة</span><span>السعر</span><span>الدقايق</span></div><div id="sl">${X.services.map(sv).join('')}</div><button id="adds">ضيف خدمة</button><p><button class="g" id="saveP" style="width:100%">احفظ الأسعار</button></p><h3>مكافآت النقط</h3><p>كل ١٠ جنيه بنقطة. المكافأة يا إما خصم بالنسبة، يا إما خدمة مجانية.</p><div id="rl">${X.rewards.map(rw).join('')}</div><button id="addr">ضيف مكافأة</button><p><button class="g" id="saveR" style="width:100%">احفظ المكافآت</button></p>`;
      if (tab === 'shop') { const s = X.shop, op = v => Array.from({ length: 49 }, (_, i) => `<option value="${i * 30}" ${i * 30 === v ? 'selected' : ''}>${i === 48 ? '١٢ بالليل' : tm(i * 30)}</option>`).join(''); h = `<h2>بيانات الصالون</h2><label>الاسم<input id="sn" value="${esc(s.name)}"></label><label>رقم الحجز والواتساب<input id="sp" inputmode="tel" value="${esc(s.phone)}"></label><label>العنوان<input id="sa" value="${esc(s.address)}"></label><div class="row"><label>بيفتح<select id="so">${op(s.open)}</select></label><label>بيقفل<select id="sc">${op(s.close)}</select></label></div><h3>أيام الإجازة</h3><div class="ck">${D.map((n, i) => `<label><input type="checkbox" data-cl="${i}" ${s.closed.includes(i) ? 'checked' : ''}>${n}</label>`).join('')}</div><button class="g" id="saveS" style="width:100%">احفظ البيانات</button>`; }
    }
    $('v').innerHTML = h;
  } catch (e) { toast(e.message); }
}
const sv = (v = {}) => `<div class="sv" data-id="${esc(v.id || '')}"><input aria-label="اسم الخدمة" value="${esc(v.n || '')}"><input aria-label="السعر" inputmode="numeric" value="${v.p ?? ''}"><input aria-label="الدقايق" inputmode="numeric" value="${v.m ?? 30}"><button data-rm aria-label="شيل الخدمة">×</button></div>`;
const rw = (r = {}) => `<div class="rw" data-id="${esc(r.id || '')}"><input aria-label="اسم المكافأة" placeholder="اسم المكافأة" value="${esc(r.n || '')}"><input aria-label="النقط المطلوبة" placeholder="النقط المطلوبة" inputmode="numeric" value="${r.c ?? ''}"><button data-rm aria-label="شيل المكافأة">×</button><select aria-label="نوع المكافأة"><option value="">خصم بالنسبة</option>${X.services.map(s => `<option value="${esc(s.id)}" ${s.id === r.free ? 'selected' : ''}>مجاني: ${esc(s.n)}</option>`).join('')}</select><input aria-label="نسبة الخصم" placeholder="نسبة الخصم ٪" inputmode="numeric" value="${r.free ? '' : r.pct ?? ''}"></div>`;
const num = v => { const s = String(v).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).trim(); return /^\d+$/.test(s) ? +s : null; };
const shrink = f => new Promise((ok, no) => { const u = URL.createObjectURL(f), i = new Image(), er = () => no(Error('الصورة دي مش بتفتح. جرّب JPG أو PNG.')); i.onload = () => { const k = Math.min(1, 1000 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = i.naturalWidth * k; c.height = i.naturalHeight * k; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', .84)); }; i.onerror = () => { URL.revokeObjectURL(u); er(); }; i.src = u; });

$('login').onsubmit = async e => { e.preventDefault(); try { const o = !$('lo').hidden; keep((await (o ? call('admin/login', { password: $('pw').value }) : call('admin/stafflogin', { phone: $('lp').value, pin: $('ln').value }))).token); $('pw').value = $('ln').value = ''; who = null; last = null; day = ''; boot(); } catch (x) { toast(x.message); } };
$('out').onclick = async () => { try { const s = await sub(); await call('admin/logout', { ep: s?.endpoint }); await s?.unsubscribe(); } catch { } keep(null); who = null; boot(); };
let arm = null;
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset, sure = t => { if (arm === b) { arm = null; return true; } arm = b; b.textContent = t || 'متأكد؟'; return false; };
  if (d.tab) { tab = d.tab; if (tab !== 'day') day = ''; document.title = 'لوحة تحكم VIP'; return boot(); }
  if (d.day) { day = d.day; return show(); }
  if (d.b) { if ((d.b === 'off' || d.b === 'miss') && !sure()) return; b.disabled = true; return act('booking', { id: +d.id, status: d.b }, { ok: 'الحجز اتأكد.', done: 'تمام، والنقط اتضافت للزبون.', off: 'الحجز اتلغى.', miss: 'اتسجل إنه ماحضرش.' }[d.b]); }
  if (d.t) { if (d.s === 'left' && !sure()) return; return act('ticket', { id: +d.t, status: d.s }); }
  if (b.id === 'next') { b.disabled = true; return act('next', {}); }
  if (b.id === 'walk') { const n = $('wn').value; $('wn').value = ''; return act('walkin', { name: n.trim() || 'زبون' }); }
  if ('rm' in d) return b.parentElement.remove();
  if (b.id === 'adds') return $('sl').insertAdjacentHTML('beforeend', sv());
  if (b.id === 'lsw') return ownerMode($('lo').hidden);
  if (b.id === 'bell') return push(true);
  if (b.id === 'cpl') { try { await navigator.clipboard.writeText(location.origin + '/admin'); toast('الرابط اتنسخ.'); } catch { toast('انسخه بإيدك من السطر اللي فوق.'); } return; }
  if (b.id === 'addst' || 'sn' in d) { oldB = d.sn || ''; $('bt').textContent = !oldB ? 'ضيف حلاق' : d.sp ? 'عدّل ' + oldB : 'حساب ' + oldB; $('bn').value = oldB; $('bp').value = d.sp || ''; $('bi').value = ''; $('bl3').textContent = d.sp ? 'رقم سري جديد (سيبه فاضي لو مش هتغيّره)' : 'رقم سري للدخول'; $('bh').textContent = 'الرقم السري من ٤ لـ ٨ أرقام. قوله للحلاق، ويقدر يغيّره بعد ما يدخل.'; return $('bd').showModal(); }
  if (b.id === 'bx') return $('bd').close();
  if (d.sd) { if (!sure()) return; arm = null; return act('staffdel', { name: d.sd }, 'الحلاق اتمسح، وحسابه اتقفل.'); }
  if (b.id === 'mypin') { const f = document.createElement('form'); f.className = 'row'; f.innerHTML = '<label>الرقم السري القديم<input type="password" inputmode="numeric" maxlength="8"></label><label>الرقم الجديد<input type="password" inputmode="numeric" maxlength="8"></label><button class="g">احفظ</button>'; b.replaceWith(f); f.onsubmit = async ev => { ev.preventDefault(); const [o, n] = f.querySelectorAll('input'); try { await call('admin/mypin', { old: o.value, pin: n.value }); toast('الرقم السري اتغيّر.'); show(); } catch (x) { toast(x.message); } }; return; }
  if (b.id === 'addr') return $('rl').insertAdjacentHTML('beforeend', rw());
  if (b.id === 'saveP') { const services = [...$('sl').children].map(r => { const [n, p, m] = [...r.querySelectorAll('input')].map(i => i.value); return { id: r.dataset.id, n, p: num(p), m: num(m) }; }); try { await call('admin/settings', { services }); toast('اتحفظ، وظهر في الموقع.'); show(); } catch (x) { toast(x.message); } return; }
  if (b.id === 'saveR') { const rewards = [...$('rl').children].map(r => { const [n, c, p] = [...r.querySelectorAll('input')].map(i => i.value), free = r.querySelector('select').value; return { id: r.dataset.id, n, c: num(c), pct: free ? 0 : num(p), free }; }); if (rewards.some(r => !r.free && !r.pct)) return toast('اكتب نسبة الخصم.'); try { await call('admin/settings', { rewards }); toast('المكافآت اتحفظت.'); show(); } catch (x) { toast(x.message); } return; }
  if (b.id === 'saveS') { try { await call('admin/settings', { shop: { name: $('sn').value, phone: $('sp').value, address: $('sa').value, open: +$('so').value, close: +$('sc').value, closed: [...document.querySelectorAll('[data-cl]:checked')].map(x => +x.dataset.cl) } }); toast('البيانات اتحفظت.'); } catch (x) { toast(x.message); } return; }
  if (b.id === 'addc' || d.ce) { const c = X.cuts.find(c => c.id === +d.ce); eid = c?.id || null; $('ch').textContent = c ? 'عدّل القصة' : 'ضيف قصة'; $('cname').value = c?.name || ''; $('cnote').value = c?.note || ''; $('cfile').value = ''; $('pv').hidden = !c; if (c) $('pv').src = c.img; return $('dlg').showModal(); }
  if (d.cd) { if (!sure()) return; return act('cutdel', { id: +d.cd }, 'القصة اتمسحت.'); }
  if (b.id === 'cx') return $('dlg').close();
  if (d.ue) { const r = b.closest('[data-u]'), f = document.createElement('form'); f.className = 'row'; f.style.flexBasis = '100%'; f.innerHTML = `<input aria-label="القيمة الجديدة" placeholder="${{ name: 'الاسم الجديد', points: 'رصيد النقط الجديد', pin: 'رقم سري جديد، ٤ أرقام أو أكتر' }[d.ue]}" ${d.ue === 'name' ? '' : 'inputmode="numeric"'}><button class="g">احفظ</button>`; r.querySelector('form')?.remove(); r.append(f); f.querySelector('input').focus(); f.onsubmit = ev => { ev.preventDefault(); const v = f.querySelector('input').value; act('user', { id: +r.dataset.u, [d.ue]: d.ue === 'points' ? num(v) : v }, 'اتحفظ.'); }; }
});
document.addEventListener('change', e => { if (e.target.id === 'dd' && e.target.value) { day = e.target.value; show(); } if (e.target.id === 'cfile' && e.target.files[0]) shrink(e.target.files[0]).then(u => { $('pv').src = u; $('pv').hidden = false; }).catch(x => toast(x.message)); });
document.addEventListener('submit', e => { if (e.target.id === 'uf') { e.preventDefault(); q = $('uq').value; show(); } });
$('cf').onsubmit = async e => { e.preventDefault(); const f = $('cfile').files[0], b = e.submitter; if (!f && !eid) return toast('اختار صورة الأول.'); if (b) b.disabled = true; try { await call('admin/cut', { id: eid || undefined, name: $('cname').value, note: $('cnote').value, img: f ? await shrink(f) : undefined }); $('dlg').close(); toast('القصة اتحفظت.'); show(); } catch (x) { toast(x.message); } if (b) b.disabled = false; };
$('bf').onsubmit = async e => { e.preventDefault(); const pin = $('bi').value.trim(), phone = $('bp').value.trim(); try { await call('admin/staff', { old: oldB, name: $('bn').value, phone, pin }); $('bd').close(); toast(phone ? 'الحساب جاهز. ابعت للحلاق الرابط ورقمه السري.' : 'الحلاق اتضاف من غير حساب دخول.'); show(); } catch (x) { toast(x.message); } };
setInterval(() => { if (token && who && !document.querySelector('main form.row') && !document.hidden && !arm && (tab === 'day' || tab === 'queue') && document.activeElement?.id !== 'dd') show(true); }, 15000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) document.title = 'لوحة تحكم VIP'; });
boot();
