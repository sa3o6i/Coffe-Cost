/*
 * اختبار طبقة المشاركة (js/cloud.js) بمحاكاة Firebase في المتصفح — دون حساب حقيقي.
 * node tests/cloud-e2e.js   (يحتاج Playwright)
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');

const FAKE = `
(() => {
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const store = new Map();
  const listeners = [];
  let user = null, authCb = null;
  const fake = window.__fake = { store, writes: [], deny: location.search.includes('deny') };
  const parentOf = (p) => p.slice(0, p.lastIndexOf('/'));
  function fire(l, pending) {
    if (fake.deny) return l.err({ code: 'permission-denied' });
    if (l.isDoc) l.cb({ exists: store.has(l.p), data: () => clone(store.get(l.p)), metadata: { hasPendingWrites: pending } });
    else l.cb({ docs: [...store.entries()].filter(([k]) => parentOf(k) === l.p).map(([, v]) => ({ data: () => clone(v) })), metadata: { hasPendingWrites: pending } });
  }
  const emit = (pending) => listeners.slice().forEach((l) => fire(l, pending));
  const listen = (p, isDoc) => (cb, err) => { const l = { p, isDoc, cb, err }; listeners.push(l); setTimeout(() => fire(l, false), 5); return () => listeners.splice(listeners.indexOf(l), 1); };
  const db = {
    enablePersistence: async () => {},
    terminate: async () => {},
    clearPersistence: async () => {},
    collection: (p) => ({ onSnapshot: listen(p, false), doc: (id) => ({ path: p + '/' + id }) }),
    doc: (p) => ({ path: p, onSnapshot: listen(p, true) }),
    batch() {
      const ops = [];
      return { set: (r, d) => ops.push(['set', r.path, clone(d)]), delete: (r) => ops.push(['del', r.path]),
        commit: () => { ops.forEach(([t, p, d]) => (t === 'set' ? store.set(p, d) : store.delete(p))); fake.writes.push(...ops); emit(true); return Promise.resolve(); } };
    },
  };
  const auth = {
    onAuthStateChanged: (cb) => { authCb = cb; setTimeout(() => cb(user), 5); },
    signInWithPopup: async () => { user = { email: 'family@example.com', displayName: 'أحد أفراد الأسرة' }; authCb(user); },
    signOut: async () => { user = null; authCb(null); },
  };
  fake.remoteSet = (p, d) => { store.set(p, clone(d)); emit(false); };
  window.firebase = { initializeApp() {}, auth: Object.assign(() => auth, { GoogleAuthProvider: function () { this.setCustomParameters = () => {}; } }), firestore: () => db };
})();`;

const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/js/firebase-config.js') {
    res.setHeader('content-type', 'text/javascript');
    return res.end("window.FIREBASE_CONFIG = { projectId: 'test' }; window.SHARED_SPACE_ID = 'family';\n" + FAKE);
  }
  const f = path.join(root, u === '/' ? 'index.html' : u);
  if (!f.startsWith(root) || !fs.existsSync(f)) { res.statusCode = 404; return res.end(); }
  res.setHeader('content-type', f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8');
  fs.createReadStream(f).pipe(res);
});

let failures = 0;
const check = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) failures++; };

server.listen(0, async () => {
  const url = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url + '#summary');

  await page.waitForSelector('#cl-signin');
  check(true, 'دون تسجيل دخول: تظهر شاشة الدخول بدل البيانات');
  await page.click('#cl-signin');
  await page.waitForSelector('[data-start]');
  check(await page.locator('[data-start="local"]').isVisible(), 'مساحة فارغة: يُعرض رفع بيانات الجهاز أو البدء بالتجريبية أو فارغًا');
  await page.click('[data-start="local"]');
  await page.locator('dialog').getByRole('button', { name: 'رفع' }).click();
  await page.waitForSelector('.summary');
  const counts = await page.evaluate(() => ({ docs: [...__fake.store.keys()].length, products: [...__fake.store.keys()].filter((k) => k.includes('/products/')).length }));
  check(counts.products === 7 && counts.docs === 7 + 3 + 1, 'رُفعت البيانات: 7 منتجات و3 وصفات والإعدادات، كل عنصر في مستند');
  check((await page.locator('#save-status').innerText()).includes('مشترك مع الأسرة'), 'المؤشر: «مشترك مع الأسرة»');

  // تعديل منتج واحد ⇒ رفع مستند واحد فقط
  await page.evaluate(() => (__fake.writes.length = 0));
  await page.goto(url + '#products');
  await page.locator('tr', { hasText: 'أغطية أكواب' }).getByRole('button', { name: 'تعديل' }).click();
  await page.fill('#pf-price', '75');
  await page.getByRole('button', { name: 'حفظ التعديلات' }).click();
  await page.waitForFunction(() => __fake.writes.length > 0);
  const w = await page.evaluate(() => __fake.writes.map((x) => x[0] + ' ' + x[1]));
  check(w.length === 1 && w[0] === 'set spaces/family/products/P003', 'تعديل سعر منتج يرفع ذلك المنتج فقط: ' + w.join(', '));

  // تعديل يصل من جهاز آخر
  await page.goto(url + '#summary');
  const before = await page.locator('.summary tbody tr').first().locator('td[data-label="تكلفة الكوب"]').innerText();
  await page.evaluate(() => {
    const p = __fake.store.get('spaces/family/products/P001');
    __fake.remoteSet('spaces/family/products/P001', Object.assign({}, p, { totalPrice: 200 }));
  });
  await page.waitForFunction(() => /4\.\d\d/.test(document.querySelector('.summary tbody tr td[data-label="تكلفة الكوب"]').innerText));
  const after = await page.locator('.summary tbody tr').first().locator('td[data-label="تكلفة الكوب"]').innerText();
  check(before.includes('2.') && after.includes('4.'), `تعديل سعر البن من جهاز آخر حدّث التكلفة هنا مباشرة (${before} ⇐ ${after})`);
  const cached = await page.evaluate(() => JSON.parse(localStorage.getItem('coffeeCost.data.v1')).products.find((p) => p.id === 'P001').totalPrice);
  check(cached === 200, 'النسخة المحلية للعمل دون اتصال تحدّثت أيضًا');

  // تسجيل الخروج يمسح نسخة البيانات من هذا المتصفح
  await page.evaluate(() => App.cloud.signOut());
  await page.waitForSelector('#cl-signin');
  const left = await page.evaluate(() => localStorage.getItem('coffeeCost.data.v1'));
  check(left === null, 'تسجيل الخروج يمسح بيانات الأسرة من تخزين المتصفح');

  // حساب غير مسموح
  await page.goto(url + '?deny#summary');
  await page.click('#cl-signin');
  await page.waitForSelector('#cl-signout');
  check((await page.locator('.gate').innerText()).includes('غير مسموح'), 'حساب غير مضاف للقواعد: رسالة واضحة دون عرض البيانات');

  check(errors.length === 0, 'لا أخطاء JavaScript' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await browser.close();
  server.close();
  console.log(failures ? `\n${failures} اختبار فشل` : '\nكل اختبارات المشاركة نجحت');
  process.exit(failures ? 1 : 0);
});
