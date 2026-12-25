/* Executive Pro — Service Worker
   - ไม่แคชข้อมูลบัญชี (Google Apps Script) เด็ดขาด
   - หน้าแอป: เครือข่ายก่อน ถ้าช้าเกิน 3 วินาทีหรือออฟไลน์ ใช้ชุดที่เก็บไว้ (แล้วอัปเดตเบื้องหลัง)
   - ไลบรารีและฟอนต์ที่ระบุเวอร์ชันตายตัว: ใช้ที่เก็บไว้ก่อน เปิดแอปเร็วขึ้น
   - เลขเวอร์ชันใน CACHE ต้องตรงกับ app-version ใน index.html (แอปใช้ตรวจอัปเดต) */
const CACHE = 'execpro-shell-v8.0.0', LIBS = 'execpro-libs-1', WAIT = 3000;
const SHELL = ['./', './index.html', './manifest.webmanifest?v=8', './icons/icon-192.png?v=8', './icons/icon-512.png?v=8', './icons/apple-touch-icon.png?v=8'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'no-cache' })))).catch(() => null)); self.skipWaiting(); });
self.addEventListener('activate', e => {
    e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== LIBS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
const save = (name, key, res) => { if (res && (res.ok || res.type === 'opaque')) { const copy = res.clone(); return caches.open(name).then(c => c.put(key, copy)).catch(() => null); } };
self.addEventListener('fetch', e => {
    const req = e.request; if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (/script\.google(usercontent)?\.com$/.test(url.hostname)) return;            // ข้อมูลจริง: ผ่านเครือข่ายเสมอ
    if (/^(cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(url.hostname)) {
        e.respondWith(caches.open(LIBS).then(c => c.match(req)).then(hit => {
            // คำตอบแบบ opaque ใช้กับคำขอแบบ cors ไม่ได้ จึงโหลดใหม่ในกรณีนั้น
            if (hit && !(hit.type === 'opaque' && req.mode === 'cors')) return hit;
            return fetch(req).then(res => { e.waitUntil(Promise.resolve(save(LIBS, req, res))); return res; });
        }));
        return;
    }
    if (url.origin !== self.location.origin) return;
    if (url.searchParams.has('_chk')) return;                                        // ตรวจเวอร์ชัน: ห้ามใช้แคช
    const page = req.mode === 'navigate', key = page ? './index.html' : req;
    const cached = () => caches.open(CACHE).then(c => c.match(key));
    const net = fetch(req).then(res => { const p = save(CACHE, key, res); return res.ok || !page ? res : cached().then(r => r || res).finally(() => p); });
    e.waitUntil(net.catch(() => null));
    // เปิดด้วย _v (กดอัปเดต) ต้องได้เวอร์ชันใหม่เสมอ จึงไม่จำกัดเวลา
    const slow = url.searchParams.has('_v') ? new Promise(() => { }) : new Promise(r => setTimeout(r, WAIT)).then(cached);
    e.respondWith(Promise.race([net, slow.then(r => r || net)]).catch(() => cached().then(r => r || Response.error())));
});
