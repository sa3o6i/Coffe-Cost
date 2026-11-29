/*
 * app.js — حالة التطبيق، الحفظ، التنقل، والمعالجات العامة.
 * كل قسم في js/views/ يسجّل نفسه في App.views.
 */
(function (root) {
  'use strict';
  const C = root.CoffeeCalc;
  const M = root.CoffeeModel;
  const S = root.CoffeeStore;
  const F = root.CoffeeFormat;
  const U = root.UI;

  const NAV = [
    ['summary', 'الملخص'],
    ['products', 'المنتجات'],
    ['recipes', 'الوصفات'],
    ['ratio', 'الريشيو'],
    ['yield', 'إنتاجية البن'],
    ['cost', 'تكلفة الكوب'],
    ['plan', 'تخطيط الإنتاج'],
    ['data', 'الإعدادات والنسخ'],
  ];

  const loaded = S.load();
  const App = {
    data: loaded.data,
    loadInfo: loaded,
    savedAt: loaded.savedAt || null,
    calc: Object.assign({ ratio: {}, yield: {}, cost: {}, plan: {} }, S.loadCalc()),
    views: {},
    exporters: {},
    current: null,
    NAV,
  };
  root.App = App;

  // ترحيل: بيانات محفوظة بإصدار أقدم تُعاد كتابتها فورًا دون خصائص الهدر
  if (loaded.migrated) {
    const at = S.save(App.data);
    if (at) App.savedAt = at;
  }
  // إزالة مدخلات حاسبات قديمة لم تعد موجودة
  ['yield', 'plan'].forEach((k) => App.calc[k] && delete App.calc[k].waste);

  /* ---------- الوصول للبيانات ---------- */
  App.product = (id) => App.data.products.find((p) => p.id === id) || null;
  App.recipe = (id) => App.data.recipes.find((r) => r.id === id) || null;
  App.uc = (v) => F.unitCost(v, App.data.settings.unitCostDecimals || 4);
  App.hasDemo = () => App.data.products.some((p) => p.demo) || App.data.recipes.some((r) => r.demo);
  App.catLabel = (c) => C.CATEGORIES[c] || '—';
  App.unitLabel = (u) => (C.UNITS[u] ? C.UNITS[u].label : '—');
  App.demoBadge = (item) => (item && item.demo ? '<span class="badge demo" title="بيانات تجريبية يمكن تعديلها أو حذفها">تجريبي</span>' : '');

  /** خيارات المنتجات مجمّعة حسب التصنيف */
  App.productOptions = (filter) => {
    const groups = [];
    Object.keys(C.CATEGORIES).forEach((cat) => {
      const items = App.data.products.filter((p) => p.category === cat && (!filter || filter(p)));
      if (items.length)
        groups.push({ group: C.CATEGORIES[cat], options: items.map((p) => ({ value: p.id, label: p.id + ' — ' + p.name })) });
    });
    return groups;
  };
  App.recipeOptions = () =>
    App.data.recipes.map((r) => ({ value: r.id, label: r.name + ' · ' + App.brewLabel(r) + (r.demo ? ' (تجريبي)' : '') }));
  /** «حار» أو «بارد 50/60» */
  App.brewLabel = (r) =>
    (r.brewType || 'hot') === 'iced' ? 'بارد ' + (C.ICED_SPLITS[r.icedSplit || C.DEFAULT_SPLIT] || {}).label : 'حار';

  /* ---------- الحار والبارد: عناصر مشتركة بين الوصفات وحاسبة الريشيو ---------- */
  App.brewControls = (p, type, split) => `<fieldset class="brew-ctl">
      <legend>نوع التحضير</legend>
      <div class="seg" role="radiogroup" aria-label="نوع التحضير">
        ${Object.keys(C.BREW_TYPES).map((k) => `<label class="seg-btn${k === type ? ' on' : ''}"><input type="radio" name="${p}-type" value="${k}"${k === type ? ' checked' : ''}>${C.BREW_TYPES[k]}</label>`).join('')}
      </div>
      <div class="split-row" data-split-row="${p}"${type === 'iced' ? '' : ' hidden'}>
        <span class="label">تقسيم البارد</span>
        <div class="seg" role="radiogroup" aria-label="تقسيم البارد">
          ${Object.keys(C.ICED_SPLITS).map((k) => `<label class="seg-btn${k === split ? ' on' : ''}"><input type="radio" name="${p}-split" value="${k}"${k === split ? ' checked' : ''}>${C.ICED_SPLITS[k].label} <small>${C.ICED_SPLITS[k].desc}</small></label>`).join('')}
        </div>
        <small class="hint">ماء ساخن يُصب فوق الثلج (وليس كولد برو). النسب من كمية الماء الأساسية = الجرعة × الريشيو الأساسي.</small>
      </div>
    </fieldset>`;
  App.readBrewType = (scope, p) => (U.$(`input[name="${p}-type"]:checked`, scope) || {}).value || 'hot';
  App.readIcedSplit = (scope, p) => (U.$(`input[name="${p}-split"]:checked`, scope) || {}).value || C.DEFAULT_SPLIT;
  App.bindBrewControls = (scope, p, onChange) => {
    scope.addEventListener('change', (e) => {
      const n = e.target.name;
      if (n !== p + '-type' && n !== p + '-split') return;
      U.$$(`input[name="${n}"]`, scope).forEach((i) => i.closest('.seg-btn').classList.toggle('on', i.checked));
      const row = U.$(`[data-split-row="${p}"]`, scope);
      if (row) row.hidden = App.readBrewType(scope, p) !== 'iced';
      onChange();
    });
  };
  /** عرض نتيجة تقسيم الماء والثلج بأسمائها الصحيحة */
  App.brewSummaryHtml = (b) => {
    const iced = b.brewType === 'iced';
    const sp = iced ? C.ICED_SPLITS[b.split] : null;
    return `<dl class="kv compact">
      <div><dt>نوع التحضير</dt><dd>${iced ? 'بارد · ' + sp.label + ' ' + sp.desc : 'حار'}</dd></div>
      <div><dt>جرعة البن</dt><dd>${F.qty(b.dose, 'g')}</dd></div>
      <div><dt>الريشيو الأساسي</dt><dd>${F.ratio(b.ratio)}</dd></div>
      <div><dt>كمية الماء الأساسية</dt><dd>${F.qty(b.baseWater, 'g')}</dd></div>
      <div class="hl"><dt>الماء الساخن</dt><dd>${F.qty(b.hotWater, 'g')}</dd></div>
      <div class="hl"><dt>الثلج</dt><dd>${F.qty(b.ice, 'g')}</dd></div>
      <div><dt>إجمالي الماء والثلج</dt><dd>${F.qty(b.total, 'g')}</dd></div>
      <div><dt>الريشيو الإجمالي الفعلي</dt><dd>${F.ratio(b.effectiveRatio)}</dd></div>
    </dl>${iced && b.split === '50-60' ? `<p class="hint">تُحسب كمية الماء الساخن بنسبة 50% والثلج بنسبة 60% من الكمية الأساسية، لذلك يصبح الإجمالي 110% ويتغير الريشيو الفعلي.</p>` : ''}`;
  };
  /** سطر تكلفة الماء الساخن أو الثلج في ملخصات التكلفة */
  App.liquidKv = (l) => {
    if (!l) return '';
    if (!l.linked) return `<div><dt>${l.label}</dt><dd class="muted">غير محتسب</dd></div>`;
    if (!l.ok || l.cost === null) return `<div><dt>${l.label}</dt><dd class="neg">—</dd></div>`;
    return `<div><dt>${l.label}</dt><dd>${F.money(l.cost)}</dd></div>`;
  };

  /* ---------- الحفظ ---------- */
  App.commit = function (msg) {
    const at = S.save(App.data);
    if (at) App.savedAt = at;
    if (App.cloud) App.cloud.push();
    renderStatus();
    if (msg) U.toast(at ? msg : msg + ' — تعذّر الحفظ في المتصفح', at ? 'ok' : 'warn');
    return !!at;
  };
  App.saveCalc = () => S.saveCalc(App.calc);

  App.replaceData = function (data, msg) {
    App.data = M.normalize(data);
    App.commit(msg);
    App.render();
  };

  /* ---------- التنقل ---------- */
  App.go = function (view) {
    if (location.hash !== '#' + view) location.hash = view;
    else App.render();
  };

  App.render = function () {
    const name = (location.hash || '').replace('#', '');
    const view = App.views[name] ? name : 'summary';
    App.current = view;
    U.$$('.nav a').forEach((a) => a.classList.toggle('active', a.dataset.view === view));
    // عنصر جديد في كل عرض حتى لا تتراكم مستمعات الأحداث بين الأقسام
    const old = U.$('#view');
    const main = old.cloneNode(false);
    old.replaceWith(main);
    renderBanner();
    if (App.gate && App.gate(main)) return; // المشاركة: شاشة الدخول أو التحميل
    App.views[view].render(main);
    document.title = (NAV.find((n) => n[0] === view) || ['', ''])[1] + ' · تكاليف وصفات القهوة';
    const activeLink = U.$('.nav a.active');
    if (activeLink && activeLink.scrollIntoView && window.innerWidth < 900)
      activeLink.scrollIntoView({ block: 'nearest', inline: 'center' });
  };

  function renderStatus() {
    const el = U.$('#save-status');
    if (!el) return;
    if (App.cloud) {
      const st = App.cloud.statusText();
      el.textContent = st.text;
      el.className = 'save-status' + (st.warn ? ' warn' : '');
      return;
    }
    if (!S.isAvailable()) {
      el.textContent = 'الحفظ المحلي غير متاح في هذا المتصفح';
      el.className = 'save-status warn';
      return;
    }
    if (App.savedAt) {
      const d = new Date(App.savedAt);
      el.textContent = 'محفوظ على هذا الجهاز · ' + d.toLocaleTimeString('ar-SA-u-nu-latn', { hour: '2-digit', minute: '2-digit' });
    } else el.textContent = 'بيانات تجريبية · لم تُحفظ تعديلات بعد';
    el.className = 'save-status';
  }

  function renderBanner() {
    const el = U.$('#banner');
    const parts = [];
    if (!S.isAvailable())
      parts.push(U.note('<strong>الحفظ المحلي غير متاح</strong> (ربما نافذة خاصة أو تخزين محظور). يمكنك العمل، لكن البيانات لن تبقى بعد الإغلاق؛ صدّر نسخة احتياطية قبل الخروج.', 'warn'));
    else if (App.loadInfo.error === 'corrupt')
      parts.push(U.note('تعذّرت قراءة البيانات المحفوظة سابقًا لأنها تالفة، فعُرضت البيانات التجريبية. لن تُستبدل البيانات القديمة حتى تحفظ تعديلًا جديدًا.', 'warn'));
    const foot = U.$('#foot');
    if (foot) foot.textContent = 'الأسعار بالريال السعودي. ' + (App.cloud ? 'البيانات مشتركة ومحفوظة على الإنترنت.' : 'البيانات محفوظة في هذا المتصفح فقط.');
    if (App.cloud && App.cloud.state !== 'ready') { el.innerHTML = parts.join(''); return; } // لم تُحمَّل البيانات المشتركة بعد
    if (App.hasDemo() && App.current !== 'data')
      parts.push(
        U.note(
          'تحتوي الأداة على <strong>بيانات تجريبية</strong> موسومة بـ<span class="badge demo">تجريبي</span>. عدّلها لتصبح بياناتك، أو احذفها من <a href="#data">الإعدادات والنسخ</a>.',
          'demo'
        )
      );
    el.innerHTML = parts.join('');
  }

  App.renderStatus = renderStatus;

  /* ---------- معالجات عامة ---------- */
  document.addEventListener('click', async (e) => {
    const exp = e.target.closest('[data-export]');
    if (exp) {
      const fn = App.exporters[exp.dataset.export];
      if (!fn) return;
      const out = fn();
      if (!out) return U.toast('لا توجد بيانات للتصدير', 'warn');
      if (exp.dataset.mode === 'copy') {
        const okCopy = await U.copyText(out.text.replace(/^﻿/, ''));
        U.toast(okCopy ? 'نُسخ المحتوى إلى الحافظة' : 'تعذّر النسخ في هذا المتصفح', okCopy ? 'ok' : 'warn');
      } else {
        const res = await U.download(out.filename, out.text, out.mime);
        if (res === true) U.toast('حُفظ الملف ' + out.filename, 'ok');
        else if (res === 'declined') U.toast('أُلغي الحفظ', 'warn');
        else U.toast('تعذّر التنزيل هنا؛ استخدم زر «نسخ» بجانبه', 'warn');
      }
      return;
    }
    const go = e.target.closest('[data-go]');
    if (go) {
      e.preventDefault();
      const [view, id] = go.dataset.go.split(':');
      if (id && App.calc[view]) {
        App.calc[view] = Object.assign({}, App.calc[view], { recipeId: id, src: 'recipe' });
        App.saveCalc();
      }
      if (go.dataset.open) App.pendingOpen = go.dataset.open; // فتح نموذج إضافة بعد الانتقال
      App.go(view);
    }
  });

  function boot() {
    const nav = U.$('#nav');
    nav.innerHTML = NAV.map(([k, label]) => `<a href="#${k}" data-view="${k}">${label}</a>`).join('');
    renderStatus();
    window.addEventListener('hashchange', App.render);
    App.render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else setTimeout(boot, 0);
})(typeof self !== 'undefined' ? self : this);
