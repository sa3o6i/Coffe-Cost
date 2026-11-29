/* الإعدادات والنسخ الاحتياطي */
(function (root) {
  'use strict';
  const C = root.CoffeeCalc, M = root.CoffeeModel, S = root.CoffeeStore, U = root.UI, App = root.App;
  const { esc } = U;

  function render(main) {
    const st = App.data.settings;
    const saved = App.savedAt ? new Date(App.savedAt).toLocaleString('ar-SA-u-nu-latn-ca-gregory') : 'لم تُحفظ تعديلات بعد';
    const demoCount = App.data.products.filter((p) => p.demo).length + App.data.recipes.filter((r) => r.demo).length;
    main.innerHTML = `
      <header class="view-head"><div><h1>الإعدادات والنسخ الاحتياطي</h1></div></header>

      ${App.cloud ? `<section class="panel">
        <h2 class="panel-title">المشاركة مع الأسرة</h2>
        <p>البيانات <strong>مشتركة عبر Firebase</strong> بين الحسابات المسموح لها. أي تعديل يصل لبقية الأجهزة خلال ثوانٍ، ويبقى العمل ممكنًا دون اتصال ثم يُرفع عند عودته.</p>
        <dl class="kv compact"><div><dt>الحساب</dt><dd dir="ltr">${esc((App.cloud.user && App.cloud.user.email) || '—')}</dd></div>
          <div><dt>المحتوى</dt><dd>${App.data.products.length} منتج، ${App.data.recipes.length} وصفة</dd></div></dl>
        <p class="hint">الاستعادة من نسخة احتياطية، واستعادة البيانات التجريبية، وحذف الكل تؤثر على كل أفراد الأسرة.</p>
        <div class="row-actions"><button type="button" class="btn" id="cl-out">تسجيل الخروج ومسح نسخة هذا الجهاز</button></div>
        <p class="hint">استخدم تسجيل الخروج على أي جهاز مشترك. تبقى البيانات محفوظة على الإنترنت، وتعود عند تسجيل الدخول مرة أخرى.</p>
      </section>` : ''}
      <section class="panel"${App.cloud ? ' hidden' : ''}>
        <h2 class="panel-title">أين تُحفظ بياناتك؟</h2>
        <p>تُحفظ المنتجات والوصفات والإعدادات <strong>محليًا في هذا المتصفح على هذا الجهاز</strong>. لا يوجد حساب ولا خادم، ولا تتزامن البيانات تلقائيًا بين الأجهزة أو المتصفحات.</p>
        <p>مسح بيانات المتصفح أو استخدام نافذة خاصة قد يحذفها. لنقلها إلى جهاز آخر: صدّر نسخة JSON هنا ثم استوردها هناك.</p>
        <dl class="kv compact"><div><dt>الحفظ المحلي</dt><dd>${S.isAvailable() ? 'متاح' : '<span class="neg">غير متاح</span>'}</dd></div>
          <div><dt>آخر حفظ</dt><dd>${esc(saved)}</dd></div>
          <div><dt>المحتوى</dt><dd>${App.data.products.length} منتج، ${App.data.recipes.length} وصفة</dd></div></dl>
      </section>

      <section class="panel">
        <h2 class="panel-title">النسخة الاحتياطية (JSON)</h2>
        <div class="row-actions">${U.exportButtons('backup-json', 'تصدير نسخة احتياطية')}</div>
        <h3>استيراد نسخة</h3>
        <div class="import">
          <label class="btn" for="imp-file">اختيار ملف JSON</label>
          <input type="file" id="imp-file" accept="application/json,.json" class="visually-hidden">
          <span class="muted">أو الصق محتوى الملف:</span>
          <textarea id="imp-text" rows="3" dir="ltr" placeholder='{"app":"coffee-cost", ...}' aria-label="محتوى النسخة الاحتياطية"></textarea>
          <fieldset class="radio-row"><legend>طريقة الاستيراد</legend>
            <label><input type="radio" name="imp-mode" value="replace" checked> استبدال كل البيانات الحالية</label>
            <label><input type="radio" name="imp-mode" value="merge"> دمج (العناصر بالرمز نفسه تُستبدل، والجديدة تُضاف)</label>
          </fieldset>
          <button type="button" class="btn primary" id="imp-go">فحص الملف واستيراده</button>
        </div>
        <p class="hint">يُفحص الملف كاملًا قبل أي تغيير. لن تُستبدل بياناتك إذا كان الملف غير صالح.</p>
      </section>

      <section class="panel">
        <h2 class="panel-title">تصدير الجداول (CSV)</h2>
        <p class="hint">تُفتح في Excel أو Google Sheets. تكاليف الكوب وخطط الإنتاج تُصدّر من صفحاتها.</p>
        <div class="row-actions wrap">
          ${U.exportButtons('products-csv', 'المنتجات')}
          ${U.exportButtons('recipes-csv', 'الوصفات والملخص')}
          ${U.exportButtons('components-csv', 'مكونات الوصفات')}
        </div>
      </section>

      <section class="panel">
        <h2 class="panel-title">الإعدادات</h2>
        <div class="grid-2">
          ${U.selectField({ id: 'set-dec', label: 'دقة عرض تكلفة الغرام أو الملليلتر أو القطعة', value: st.unitCostDecimals || 4, options: [{ value: 4, label: '4 أرقام بعد الفاصلة (مثل 0.0003)' }, { value: 6, label: '6 أرقام بعد الفاصلة (مثل 0.000265)' }], hint: 'يغيّر طريقة العرض فقط؛ الحسابات تتم بالدقة الكاملة دائمًا. الإجماليات مثل تكلفة الكوب تظهر دائمًا بمنزلتين.' })}
        </div>
        <button type="button" class="btn primary" id="set-save">حفظ الإعدادات</button>
      </section>

      <section class="panel danger-zone">
        <h2 class="panel-title">البيانات التجريبية والمسح</h2>
        <div class="row-actions wrap">
          <button type="button" class="btn" id="demo-remove" ${demoCount ? '' : 'disabled'}>حذف البيانات التجريبية (${demoCount})</button>
          <button type="button" class="btn" id="demo-restore">استعادة البيانات التجريبية</button>
          <button type="button" class="btn danger" id="wipe">حذف كل البيانات</button>
        </div>
        <p class="hint">حذف البيانات التجريبية يُبقي ما أضفته أو عدّلته بنفسك. الاستعادة والحذف الكامل يستبدلان كل البيانات الحالية.</p>
      </section>`;

    const out = U.$('#cl-out');
    if (out) out.onclick = () => App.cloud.signOut();
    U.$('#set-save').onclick = () => {
      App.data.settings.unitCostDecimals = Number(U.$('#set-dec').value);
      App.commit('حُفظت الإعدادات');
    };
    U.$('#imp-file').onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      U.$('#imp-text').value = await file.text();
      e.target.value = '';
      runImport();
    };
    U.$('#imp-go').onclick = runImport;
    U.$('#demo-remove').onclick = removeDemo;
    U.$('#demo-restore').onclick = async () => {
      if (await U.confirmDialog('<p>استعادة البيانات التجريبية <strong>تستبدل كل المنتجات والوصفات الحالية</strong>.</p><p>صدّر نسخة احتياطية أولًا إذا أردت الاحتفاظ ببياناتك.</p>', { title: 'استعادة البيانات التجريبية', ok: 'استبدال بالبيانات التجريبية', danger: true }))
        App.replaceData(M.demoData(), 'استُعيدت البيانات التجريبية');
    };
    U.$('#wipe').onclick = async () => {
      if (await U.confirmDialog('<p>حذف <strong>كل المنتجات والوصفات</strong> من هذا المتصفح نهائيًا؟</p><p>لا يمكن التراجع إلا من نسخة احتياطية.</p>', { title: 'حذف كل البيانات', ok: 'حذف الكل', danger: true }))
        App.replaceData(M.emptyData(), 'حُذفت كل البيانات');
    };
  }

  async function runImport() {
    const text = U.$('#imp-text').value.trim();
    if (!text) return U.toast('اختر ملفًا أو الصق محتواه أولًا', 'warn');
    if (text.length > 5 * 1024 * 1024) return U.alertDialog('<p>الملف أكبر من 5 ميغابايت، وهذا أكبر بكثير من أي نسخة احتياطية لهذه الأداة. تأكد أنك اخترت الملف الصحيح.</p>', 'ملف كبير جدًا');
    let obj;
    try {
      obj = JSON.parse(text);
    } catch (e) {
      return U.alertDialog('<p>المحتوى ليس JSON صالحًا. تأكد أنك اخترت ملف النسخة الاحتياطية الصحيح ولم يُعدّل يدويًا.</p>', 'تعذّر قراءة الملف');
    }
    const v = M.validateBackup(obj);
    if (!v.ok)
      return U.alertDialog(`<p>لم تُستورد البيانات، وبياناتك الحالية لم تتغير.</p><ul>${v.errors.slice(0, 8).map((x) => '<li>' + esc(x) + '</li>').join('')}</ul>${v.errors.length > 8 ? `<p>و${v.errors.length - 8} أخطاء أخرى.</p>` : ''}`, 'ملف غير صالح');
    const mode = (U.$('input[name="imp-mode"]:checked') || {}).value || 'replace';
    const warn = v.warnings.length ? `<p class="cell-warn">تنبيهات (${v.warnings.length}):</p><ul>${v.warnings.slice(0, 5).map((x) => '<li>' + esc(x) + '</li>').join('')}</ul>` : '';
    if (mode === 'merge') {
      const { data, stats } = M.mergeData(App.data, obj);
      const ok = await U.confirmDialog(`<p>الملف سليم. نتيجة الدمج:</p><ul>
        <li>منتجات جديدة: ${stats.productsAdded}، منتجات تُستبدل: ${stats.productsReplaced}</li>
        <li>وصفات جديدة: ${stats.recipesAdded}، وصفات تُستبدل: ${stats.recipesReplaced}</li></ul>${warn}`, { title: 'تأكيد الدمج', ok: 'دمج' });
      if (ok) { App.replaceData(data, 'تم الدمج'); }
    } else {
      const ok = await U.confirmDialog(`<p>الملف سليم: ${obj.products.length} منتج و${obj.recipes.length} وصفة${obj.exportedAt ? ' (صُدّر في ' + esc(String(obj.exportedAt).slice(0, 10)) + ')' : ''}.</p>
        <p><strong>سيستبدل كل بياناتك الحالية</strong> (${App.data.products.length} منتج، ${App.data.recipes.length} وصفة).</p>${warn}`, { title: 'تأكيد الاستبدال', ok: 'استبدال البيانات', danger: true });
      if (ok) App.replaceData(M.normalize(obj), 'استُعيدت النسخة الاحتياطية');
    }
  }

  async function removeDemo() {
    const demoP = App.data.products.filter((p) => p.demo);
    const demoR = App.data.recipes.filter((r) => r.demo);
    // لا نحذف منتجًا تجريبيًا تستخدمه وصفة غير تجريبية
    const keepP = demoP.filter((p) => C.recipesUsingProduct(p.id, App.data.recipes.filter((r) => !r.demo)).length);
    const delP = demoP.filter((p) => !keepP.includes(p));
    const ok = await U.confirmDialog(`<p>سيُحذف ${delP.length} منتج و${demoR.length} وصفة موسومة «تجريبي».</p>
      ${keepP.length ? `<p>سيبقى ${keepP.length} منتج تجريبي لأن وصفاتك تستخدمه: ${keepP.map((p) => esc(p.name)).join('، ')}.</p>` : ''}`, { title: 'حذف البيانات التجريبية', ok: 'حذف', danger: true });
    if (!ok) return;
    App.data.recipes = App.data.recipes.filter((r) => !r.demo);
    App.data.products = App.data.products.filter((p) => !delP.includes(p));
    App.commit('حُذفت البيانات التجريبية');
    App.render();
  }

  App.exporters['backup-json'] = () => ({
    filename: 'coffee-cost-backup-' + M.today() + '.json',
    mime: 'application/json',
    text: JSON.stringify(M.exportPayload(App.data), null, 2),
  });

  App.views.data = { render };
})(typeof self !== 'undefined' ? self : this);
