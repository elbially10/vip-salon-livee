// النت الأول، ولو فصل يفتح آخر نسخة. بيانات الزباين مابتتخزنش هنا.
const V='vip-2';
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(['/','/app.js','/icon-192.png'])).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api/')||u.pathname.startsWith('/admin'))return;
e.respondWith(fetch(e.request).then(r=>{if(r.ok){const c=r.clone();e.waitUntil(caches.open(V).then(x=>x.put(e.request,c)))}return r}).catch(()=>caches.match(e.request).then(r=>r||Response.error())))});
self.addEventListener('push',e=>e.waitUntil(self.registration.showNotification('VIP: فيه جديد في الحجوزات',{body:'حجز جديد أو حجز اتلغى. دوس وشوف التفاصيل.',icon:'/icon-192.png',badge:'/icon-192.png',lang:'ar',dir:'rtl',tag:'vip-booking',renotify:true,vibrate:[200,100,200]})));
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window'}).then(l=>{const c=l.find(x=>new URL(x.url).pathname.startsWith('/admin'));return c?c.focus():self.clients.openWindow('/admin')}))});
