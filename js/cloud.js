/*
 * cloud.js — مشاركة البيانات بين أفراد الأسرة عبر Firebase (اختياري).
 * يعمل فقط إذا وُضع إعداد في js/firebase-config.js، وإلا يبقى التطبيق محليًا كما هو.
 *
 * التخزين في Firestore:
 *   spaces/{space}/products/{id}   منتج لكل مستند
 *   spaces/{space}/recipes/{id}    وصفة لكل مستند
 *   spaces/{space}/meta/settings   الإعدادات
 * يُرفع فقط ما تغيّر (diffById)، فلا يكتب جهاز فوق تعديل جهاز آخر على عنصر مختلف.
 * نسخة محلية في المتصفح تبقى للعمل دون اتصال، وتُرفع التعديلات عند عودته.
 */
(function (root) {
  'use strict';
  const cfg = root.FIREBASE_CONFIG;
  // وضع محلي فقط: دون إعداد، أو عند فتح الملف مباشرة من الجهاز (تسجيل الدخول بـGoogle لا يعمل من file://)
  if (!cfg || location.protocol === 'file:') return;

  const M = root.CoffeeModel, S = root.CoffeeStore, U = root.UI, App = root.App;
  const { esc } = U;
  const SDK = '10.12.2';
  const SDK_FILES = ['firebase-app-compat.js', 'firebase-auth-compat.js', 'firebase-firestore-compat.js'];
  const space = root.SHARED_SPACE_ID || 'family';

  const cloud = {
    active: true,
    state: 'loading', // loading | signed-out | connecting | choose-start | ready | denied | error
    user: null,
    error: '',
    online: navigator.onLine !== false,
    pending: 0,
  };
  App.cloud = cloud;

  let fb, auth, db, unsub = [];
  let last = { products: new Map(), recipes: new Map(), settings: '' };
  let got = { products: null, recipes: null, settings: undefined };

  /* تحميل متوازٍ مع تنفيذ بالترتيب (async = false) */
  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = false;
      s.onload = res;
      s.onerror = () => rej(new Error('تعذّر تحميل ' + src));
      document.head.appendChild(s);
    });
  }

  async function start() {
    try {
      if (!root.firebase) await Promise.all(SDK_FILES.map((f) => loadScript(`https://www.gstatic.com/firebasejs/${SDK}/${f}`)));
      fb = root.firebase;
      fb.initializeApp(cfg);
      auth = fb.auth();
      db = fb.firestore();
      try { await db.enablePersistence({ synchronizeTabs: true }); } catch (e) { /* متصفح لا يدعم النسخة المحلية؛ يعمل متصلًا فقط */ }
      auth.onAuthStateChanged(onAuth);
    } catch (e) {
      setState('error', 'تعذّر الاتصال بخدمة المشاركة. تأكد من الاتصال بالإنترنت ثم أعد تحميل الصفحة.');
    }
  }

  function setState(s, err) {
    cloud.state = s;
    cloud.error = err || '';
    App.renderStatus && App.renderStatus();
    App.render();
  }

  const col = (name) => db.collection(`spaces/${space}/${name}`);
  const settingsRef = () => db.doc(`spaces/${space}/meta/settings`);

  function onAuth(user) {
    unsub.forEach((u) => u());
    unsub = [];
    cloud.user = user;
    if (!user) return setState('signed-out');
    got = { products: null, recipes: null, settings: undefined };
    setState('connecting');
    const fail = (e) => {
      if (e && e.code === 'permission-denied') setState('denied');
      else setState('error', 'تعذّرت قراءة البيانات المشتركة: ' + ((e && e.message) || ''));
    };
    unsub.push(col('products').onSnapshot((snap) => onData('products', snap), fail));
    unsub.push(col('recipes').onSnapshot((snap) => onData('recipes', snap), fail));
    unsub.push(settingsRef().onSnapshot((doc) => onData('settings', doc), fail));
  }

  function onData(kind, snap) {
    if (kind === 'settings') got.settings = snap.exists ? snap.data() : null;
    else got[kind] = snap.docs.map((d) => d.data()).sort((a, b) => String(a.id).localeCompare(String(b.id)));
    // لقطة تحمل تعديلاتنا التي لم تصل الخادم بعد: بياناتنا المحلية أحدث منها أصلًا
    if (cloud.state === 'ready' && snap.metadata && snap.metadata.hasPendingWrites) return;
    if (got.products === null || got.recipes === null || got.settings === undefined) return;

    // مساحة جديدة لم تُهيأ بعد: يختار المستخدم ما يبدأ به
    if (got.settings === null && !got.products.length && !got.recipes.length) {
      if (cloud.state !== 'choose-start') setState('choose-start');
      return;
    }
    const incoming = M.normalize({ products: got.products, recipes: got.recipes, settings: got.settings || {} });
    const before = JSON.stringify([App.data.products, App.data.recipes, App.data.settings]);
    const after = JSON.stringify([incoming.products, incoming.recipes, incoming.settings]);
    last = { products: M.snapshotMap(incoming.products), recipes: M.snapshotMap(incoming.recipes), settings: JSON.stringify(incoming.settings) };
    const firstLoad = cloud.state !== 'ready';
    const remoteChange = before !== after && !(snap.metadata && snap.metadata.hasPendingWrites);
    if (before !== after) {
      App.data = incoming;
      S.save(App.data); // نسخة محلية للعمل دون اتصال
    }
    if (firstLoad) setState('ready');
    else if (remoteChange) {
      App.render();
      U.toast('وصلت تحديثات من أحد أفراد الأسرة', 'ok');
    }
  }

  /** رفع التغييرات فقط (يُستدعى من App.commit) */
  cloud.push = function () {
    if (cloud.state !== 'ready' && cloud.state !== 'choose-start') return;
    const p = M.diffById(last.products, App.data.products);
    const r = M.diffById(last.recipes, App.data.recipes);
    const sJson = JSON.stringify(App.data.settings);
    const ops = [];
    p.upserts.forEach((it) => ops.push((b) => b.set(col('products').doc(it.id), it)));
    p.deletes.forEach((id) => ops.push((b) => b.delete(col('products').doc(id))));
    r.upserts.forEach((it) => ops.push((b) => b.set(col('recipes').doc(it.id), it)));
    r.deletes.forEach((id) => ops.push((b) => b.delete(col('recipes').doc(id))));
    if (sJson !== last.settings) ops.push((b) => b.set(settingsRef(), Object.assign({}, App.data.settings, { schema: M.SCHEMA_VERSION })));
    last = { products: p.next, recipes: r.next, settings: sJson };
    if (!ops.length) return;
    // حد Firestore: 500 عملية لكل دفعة
    const chunks = [];
    for (let i = 0; i < ops.length; i += 450) chunks.push(ops.slice(i, i + 450));
    cloud.pending++;
    App.renderStatus();
    Promise.all(chunks.map((c) => { const b = db.batch(); c.forEach((op) => op(b)); return b.commit(); }))
      .catch((e) => U.toast(e && e.code === 'permission-denied' ? 'لا يملك هذا الحساب صلاحية التعديل' : 'تعذّر رفع التعديل؛ سيُعاد المحاولة عند الاتصال', 'warn'))
      .finally(() => { cloud.pending--; App.renderStatus(); });
  };

  cloud.signIn = async function () {
    const provider = new fb.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      await auth.signInWithPopup(provider);
    } catch (e) {
      const code = (e && e.code) || '';
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') return auth.signInWithRedirect(provider);
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
      const msg = AUTH_ERRORS[code] || 'حدث خطأ غير متوقع أثناء تسجيل الدخول. أعد المحاولة، وإن تكرر فأرسل هذا الرمز لمن أعدّ الموقع: ' + esc(code || 'unknown');
      U.alertDialog('<p>' + msg + '</p>', 'تعذّر تسجيل الدخول');
    }
  };
  const AUTH_ERRORS = {
    'auth/operation-not-allowed': 'تسجيل الدخول بحساب Google غير مفعّل في مشروع Firebase. فعّله من Authentication ← Sign-in method ← Google.',
    'auth/unauthorized-domain': 'عنوان هذا الموقع غير مضاف إلى النطاقات المسموح بها في Firebase (Authentication ← Settings ← Authorized domains).',
    'auth/network-request-failed': 'تعذّر الاتصال بالإنترنت. تأكد من الاتصال ثم أعد المحاولة.',
    'auth/too-many-requests': 'محاولات كثيرة متتالية. انتظر قليلًا ثم أعد المحاولة.',
    'auth/user-disabled': 'هذا الحساب موقوف في مشروع Firebase.',
    'auth/internal-error': 'خطأ مؤقت من خدمة تسجيل الدخول. أعد المحاولة بعد قليل.',
  };

  /*
   * تسجيل الخروج يمسح نسخة البيانات المحفوظة في هذا المتصفح (التخزين المحلي ونسخة Firestore المؤقتة)،
   * حتى لا تبقى بيانات الأسرة مقروءة على جهاز مشترك. البيانات نفسها تبقى محفوظة على الإنترنت.
   */
  cloud.signOut = async () => {
    try { await auth.signOut(); } catch (e) { /* نكمل المسح */ }
    unsub.forEach((u) => u());
    unsub = [];
    S.clear();
    try { await db.terminate(); await db.clearPersistence(); } catch (e) { /* قد لا يدعم المتصفح ذلك */ }
    location.reload();
  };

  /** بداية مساحة جديدة: رفع بيانات هذا الجهاز، أو التجريبية، أو البدء فارغًا */
  async function initSpace(source) {
    const data = source === 'local' ? App.data : source === 'demo' ? M.demoData() : M.emptyData();
    App.data = M.normalize(data);
    last = { products: new Map(), recipes: new Map(), settings: '' };
    cloud.state = 'ready';
    S.save(App.data);
    cloud.push();
    App.render();
    U.toast('أُنشئت المساحة المشتركة', 'ok');
  }

  /* شاشة تظهر بدل الأقسام حتى يكتمل تسجيل الدخول والتحميل */
  App.gate = function (main) {
    const s = cloud.state;
    if (s === 'ready') return false;
    let body = '';
    if (s === 'loading' || s === 'connecting')
      body = `<p>${s === 'loading' ? 'جارٍ تحميل خدمة المشاركة…' : 'جارٍ تحميل البيانات المشتركة…'}</p>`;
    else if (s === 'signed-out')
      body = `<p>البيانات مشتركة بين أفراد الأسرة. سجّل الدخول بحساب Google المسموح له.</p>
        <p><button type="button" class="btn primary" id="cl-signin">تسجيل الدخول بحساب Google</button></p>`;
    else if (s === 'denied')
      body = `<p>الحساب <strong dir="ltr">${esc(cloud.user && cloud.user.email)}</strong> غير مسموح له بالوصول إلى بيانات الأسرة.</p>
        <p class="muted">اطلب من صاحب المشروع إضافة بريدك إلى قواعد Firestore، أو سجّل الدخول بحساب آخر.</p>
        <p><button type="button" class="btn" id="cl-signout">تسجيل الخروج</button></p>`;
    else if (s === 'choose-start') {
      const n = App.data.products.length, m = App.data.recipes.length;
      body = `<p>المساحة المشتركة فارغة. بماذا تريد أن تبدأ؟ سيراها كل أفراد الأسرة.</p>
        <div class="row-actions wrap">
          ${n || m ? `<button type="button" class="btn primary" data-start="local">رفع بيانات هذا الجهاز (${n} منتج، ${m} وصفة)</button>` : ''}
          <button type="button" class="btn" data-start="demo">البدء بالبيانات التجريبية</button>
          <button type="button" class="btn" data-start="empty">البدء فارغًا</button>
        </div>`;
    } else body = `<p class="neg">${esc(cloud.error)}</p><p><button type="button" class="btn" id="cl-retry">إعادة المحاولة</button></p>`;
    main.innerHTML = `<section class="panel gate"><h1>بيانات الأسرة المشتركة</h1>${body}</section>`;
    const si = U.$('#cl-signin', main); if (si) si.onclick = cloud.signIn;
    const so = U.$('#cl-signout', main); if (so) so.onclick = cloud.signOut;
    const rt = U.$('#cl-retry', main); if (rt) rt.onclick = () => location.reload();
    U.$$('[data-start]', main).forEach((b) => (b.onclick = async () => {
      const src = b.dataset.start;
      if (src !== 'local' || (await U.confirmDialog('<p>ستُرفع منتجات ووصفات هذا الجهاز لتصبح البيانات المشتركة للجميع.</p>', { title: 'رفع البيانات', ok: 'رفع' }))) initSpace(src);
    }));
    return true;
  };

  cloud.statusText = function () {
    if (cloud.state !== 'ready') return { text: 'المشاركة: ' + ({ 'signed-out': 'لم تسجّل الدخول', denied: 'حساب غير مسموح', error: 'خطأ في الاتصال' }[cloud.state] || 'جارٍ الاتصال…'), warn: cloud.state !== 'loading' && cloud.state !== 'connecting' };
    if (!cloud.online) return { text: 'غير متصل · التعديلات محفوظة وستُرفع عند عودة الاتصال', warn: true };
    if (cloud.pending) return { text: 'جارٍ رفع التعديلات…', warn: false };
    return { text: 'مشترك مع الأسرة · ' + ((cloud.user && (cloud.user.displayName || cloud.user.email)) || ''), warn: false };
  };
  window.addEventListener('online', () => { cloud.online = true; App.renderStatus(); });
  window.addEventListener('offline', () => { cloud.online = false; App.renderStatus(); });

  start();
})(typeof self !== 'undefined' ? self : this);
