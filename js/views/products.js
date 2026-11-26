/* قسم المنتجات والمشتريات */
(function (root) {
  'use strict';
  const C = root.CoffeeCalc, M = root.CoffeeModel, F = root.CoffeeFormat, U = root.UI, App = root.App;
  const { esc } = U;
  let filter = { q: '', cat: '' };

  const unitOptions = (cur) => Object.keys(C.UNITS).map((k) => ({ value: k, label: C.UNITS[k].label, selected: k === cur }));

  function filtered() {
    return App.data.products.filter(
      (p) => (!filter.cat || p.category === filter.cat) && (!filter.q || (p.name + ' ' + p.id).toLowerCase().includes(filter.q.toLowerCase()))
    );
  }
  function listHtml() {
    const products = filtered();
    return App.data.products.length === 0 ? `<div class="empty"><p>لا توجد منتجات بعد.</p><p>ابدأ بإضافة البن ثم الأكواب والأغطية والفلاتر.</p></div>` :
      products.length === 0 ? `<div class="empty"><p>لا توجد منتجات تطابق البحث.</p></div>` : table(products);
  }
  /* يحدّث القائمة فقط، فيبقى حقل البحث كما هو أثناء الكتابة (مهم للوحات المفاتيح العربية على الجوال) */
  function drawList(main) {
    const list = U.$('#p-list', main);
    list.innerHTML = listHtml();
    U.$$('[data-edit]', list).forEach((b) => (b.onclick = () => openEditor(App.product(b.dataset.edit))));
    U.$$('[data-del]', list).forEach((b) => (b.onclick = () => remove(App.product(b.dataset.del))));
  }

  function render(main) {
    main.innerHTML = `
      <header class="view-head">
        <div><h1>المنتجات والمشتريات</h1>
        <p class="lede">أدخل كل منتج مرة واحدة. تكلفة الوحدة تُحسب تلقائيًا وتستخدمها كل الوصفات والحاسبات.</p></div>
        <div class="head-actions"><button class="btn primary" id="add-product" type="button">+ إضافة منتج</button></div>
      </header>
      <div class="toolbar">
        <input id="p-search" type="search" placeholder="بحث بالاسم أو الرمز" value="${esc(filter.q)}" aria-label="بحث في المنتجات">
        <div class="chips" role="group" aria-label="تصفية حسب التصنيف">
          <button type="button" class="chip${filter.cat ? '' : ' on'}" data-cat="">الكل</button>
          ${Object.keys(C.CATEGORIES).map((k) => `<button type="button" class="chip${filter.cat === k ? ' on' : ''}" data-cat="${k}">${C.CATEGORIES[k]}</button>`).join('')}
        </div>
      </div>
      <div id="p-list" aria-live="polite"></div>
      ${U.formula('كيف تُحسب تكلفة الوحدة؟', `
        <p>إجمالي الكمية = عدد العبوات × محتوى العبوة (بالوحدة الأساسية)</p>
        <p>التكلفة الإجمالية = إجمالي سعر الشراء + المصاريف الإضافية</p>
        <p>تكلفة الوحدة الأساسية = التكلفة الإجمالية ÷ إجمالي الكمية</p>
        <p>الوحدات الأساسية: الغرام للموزون، الملليلتر للسوائل، القطعة للمعدود. مثال: 500 كوب بـ120 ر.س ⇐ 0.24 ر.س للكوب.</p>`)}
      <div class="row-actions">${U.exportButtons('products-csv', 'تصدير المنتجات CSV')}</div>`;

    U.$('#add-product').onclick = () => openEditor(null);
    U.$('#p-search').oninput = (e) => {
      filter.q = e.target.value;
      drawList(main);
    };
    U.$$('[data-cat]', main).forEach((b) => (b.onclick = () => {
      filter.cat = b.dataset.cat;
      U.$$('[data-cat]', main).forEach((x) => x.classList.toggle('on', x === b));
      drawList(main);
    }));
    drawList(main);
    if (App.pendingOpen === 'product') { App.pendingOpen = null; openEditor(null); }
  }

  function table(products) {
    const rows = products.map((p) => {
      const m = C.productMetrics(p);
      const used = C.recipesUsingProduct(p.id, App.data.recipes);
      return `<tr class="${m.ok ? '' : 'row-error'}">
        <td data-label="الرمز"><code>${esc(p.id)}</code></td>
        <td data-label="المنتج" class="name-cell"><strong>${esc(p.name)}</strong> ${App.demoBadge(p)}
          ${m.ok ? '' : `<div class="cell-err">⚠ ${esc(m.errors.join('، '))}</div>`}
          ${m.warnings && m.warnings.length ? `<div class="cell-warn">${esc(m.warnings[0])}</div>` : ''}</td>
        <td data-label="التصنيف"><span class="badge cat-${p.category}">${App.catLabel(p.category)}</span></td>
        <td data-label="المشتريات" class="num">${F.count(p.packs)} × ${F.num(p.packSize, 3)} ${esc(App.unitLabel(p.unit))}</td>
        <td data-label="إجمالي سعر الشراء" class="num">${F.money(p.totalPrice)}${C.isNum(p.extraCost) && p.extraCost > 0 ? `<div class="sub">+ ${F.money(p.extraCost)} مصاريف</div>` : ''}</td>
        <td data-label="إجمالي الكمية" class="num calc">${m.ok ? F.qtyBase(m.totalQtyBase, m.baseUnit) : '—'}</td>
        <td data-label="تكلفة الوحدة" class="num calc strong">${m.ok ? App.uc(m.unitCost) + ' / ' + C.UNITS[m.baseUnit].short : '—'}</td>
        <td data-label="المخزون المتاح" class="num">${m.ok && m.stockBase !== null ? F.qtyBase(m.stockBase, m.baseUnit) : '<span class="muted">غير محدد</span>'}</td>
        <td data-label="آخر تحديث" class="num muted">${esc(p.updatedAt || '—')}</td>
        <td data-label="مستخدم في">${used.length ? used.map((r) => esc(r.name)).join('، ') : '<span class="muted">—</span>'}</td>
        <td class="actions-cell"><button class="btn small" type="button" data-edit="${esc(p.id)}">تعديل</button>
          <button class="btn small ghost danger-text" type="button" data-del="${esc(p.id)}">حذف</button></td>
      </tr>`;
    });
    return `<div class="table-wrap"><table class="data-table cards-on-mobile">
      <thead><tr><th>الرمز</th><th>المنتج</th><th>التصنيف</th><th>المشتريات</th><th>إجمالي سعر الشراء</th>
      <th>إجمالي الكمية</th><th>تكلفة الوحدة</th><th>المخزون المتاح</th><th>آخر تحديث</th><th>مستخدم في</th><th><span class="sr">إجراءات</span></th></tr></thead>
      <tbody>${rows.join('')}</tbody></table></div>`;
  }

  async function remove(p) {
    if (!p) return;
    const used = C.recipesUsingProduct(p.id, App.data.recipes);
    if (used.length) {
      await U.alertDialog(
        `<p>لا يمكن حذف <strong>${esc(p.name)}</strong> لأنه مستخدم في: ${used.map((r) => '<strong>' + esc(r.name) + '</strong>').join('، ')}.</p>
         <p>الحذف سيُفقد هذه الوصفات جزءًا من تكلفتها. أزل المنتج من الوصفات أو استبدله بمنتج آخر، ثم احذفه.</p>`,
        'المنتج مرتبط بوصفات'
      );
      return;
    }
    const ok = await U.confirmDialog(`<p>حذف المنتج <strong>${esc(p.name)}</strong> (${esc(p.id)}) نهائيًا؟</p>`, { title: 'حذف منتج', ok: 'حذف', danger: true });
    if (!ok) return;
    App.data.products = App.data.products.filter((x) => x.id !== p.id);
    App.commit('حُذف المنتج');
    App.render();
  }

  /* ---------- نموذج الإضافة والتعديل ---------- */
  function openEditor(p) {
    const isNew = !p;
    const d = p || { id: M.nextId('P', App.data.products), name: '', category: 'coffee', packs: 1, packSize: null, unit: 'kg', totalPrice: null, extraCost: null, stockQty: null, stockUnit: null, notes: '' };
    const dlg = document.createElement('dialog');
    dlg.className = 'dialog editor';
    dlg.innerHTML = `<form id="product-form" novalidate>
      <div class="dialog-head"><h2>${isNew ? 'إضافة منتج' : 'تعديل منتج'}</h2><span class="muted">الرمز: <code>${esc(d.id)}</code></span></div>
      <div class="dialog-body">
        <div class="grid-2">
          ${U.field({ id: 'pf-name', label: 'اسم المنتج', value: d.name, text: true, wide: true })}
          ${U.selectField({ id: 'pf-cat', label: 'التصنيف', value: d.category, options: Object.keys(C.CATEGORIES).map((k) => ({ value: k, label: C.CATEGORIES[k] })) })}
          ${U.field({ id: 'pf-packs', label: 'عدد العبوات المشتراة', value: U.inVal(d.packs), mode: 'numeric', unit: 'عبوة' })}
          ${U.field({ id: 'pf-size', label: 'محتوى العبوة الواحدة', value: U.inVal(d.packSize), unitHtml: `<select id="pf-unit" class="unit-select" aria-label="وحدة المحتوى">${unitOptions(d.unit).map((o) => `<option value="${o.value}"${o.selected ? ' selected' : ''}>${o.label}</option>`).join('')}</select>` })}
          ${U.field({ id: 'pf-price', label: 'إجمالي سعر شراء جميع العبوات', value: U.inVal(d.totalPrice), unit: 'ر.س', hint: 'المبلغ المدفوع لكل العبوات معًا، وليس سعر العبوة الواحدة.' })}
          ${U.field({ id: 'pf-extra', label: 'مصاريف شراء إضافية', optional: true, value: U.inVal(d.extraCost), unit: 'ر.س', hint: 'شحن أو توصيل لهذه الدفعة. تدخل في تكلفة الوحدة.' })}
          ${U.field({ id: 'pf-stock', label: 'المخزون المتاح حاليًا', optional: true, value: U.inVal(d.stockQty), unitHtml: `<select id="pf-stock-unit" class="unit-select" aria-label="وحدة المخزون"></select>`, hint: 'للتخطيط فقط. اتركه فارغًا إن لم تعرفه؛ لن يُعامل كصفر.' })}
          ${U.field({ id: 'pf-notes', label: 'ملاحظات', optional: true, value: d.notes, text: true, wide: true })}
        </div>
        <section class="preview" aria-live="polite" id="pf-preview"></section>
      </div>
      <div class="actions">
        <button type="button" class="btn" data-close>إلغاء</button>
        <button type="submit" class="btn primary">${isNew ? 'إضافة المنتج' : 'حفظ التعديلات'}</button>
      </div></form>`;
    document.body.appendChild(dlg);
    const f = U.$('form', dlg);
    const unitSel = U.$('#pf-unit', dlg);
    const stockSel = U.$('#pf-stock-unit', dlg);

    function fillStockUnits() {
      const keep = stockSel.value || d.stockUnit;
      const units = C.compatibleUnits(unitSel.value);
      stockSel.innerHTML = units.map((u) => `<option value="${u}">${C.UNITS[u].label}</option>`).join('');
      stockSel.value = units.includes(keep) ? keep : C.baseUnitOf(unitSel.value);
    }
    fillStockUnits();

    function read() {
      const r = {
        name: U.$('#pf-name', dlg).value.trim(),
        category: U.$('#pf-cat', dlg).value,
        unit: unitSel.value,
        stockUnit: stockSel.value,
        notes: U.$('#pf-notes', dlg).value.trim(),
      };
      const fields = [
        ['packs', 'pf-packs', { required: true, gt: 0, int: true }],
        ['packSize', 'pf-size', { required: true, gt: 0 }],
        ['totalPrice', 'pf-price', { required: true, min: 0 }],
        ['extraCost', 'pf-extra', { min: 0 }],
        ['stockQty', 'pf-stock', { min: 0 }],
      ];
      let valid = true;
      fields.forEach(([k, id, rules]) => {
        const v = U.readNum(id, rules, dlg);
        r[k] = v.value;
        if (!v.valid) valid = false;
      });
      U.setErr('pf-name', r.name ? '' : '', dlg);
      return { r, valid };
    }

    function preview() {
      const { r } = read();
      const cand = Object.assign({}, d, r);
      const m = C.productMetrics(cand);
      const el = U.$('#pf-preview', dlg);
      if (!m.ok) {
        el.innerHTML = `<h3>النتيجة المحسوبة</h3><p class="muted">${esc(m.errors.join('، '))}</p>`;
        return;
      }
      const bu = C.UNITS[m.baseUnit].short;
      el.innerHTML = `<h3>النتيجة المحسوبة</h3><dl class="kv">
        <div><dt>إجمالي الكمية المشتراة</dt><dd>${F.qtyBase(m.totalQtyBase, m.baseUnit)}</dd></div>
        <div><dt>التكلفة الإجمالية للشراء</dt><dd>${F.money(m.totalCost)}</dd></div>
        <div class="hl"><dt>تكلفة الوحدة الأساسية</dt><dd>${App.uc(m.unitCost)} / ${bu}</dd></div>
        <div><dt>سعر العبوة الواحدة (دون مصاريف)</dt><dd>${F.money(m.packPrice)}</dd></div>
        </dl>${m.warnings.length ? `<p class="cell-warn">${esc(m.warnings.join('، '))}</p>` : ''}`;
    }
    preview();
    dlg.addEventListener('input', preview);
    unitSel.addEventListener('change', () => { fillStockUnits(); preview(); });
    U.guardDialog(dlg);
    dlg.addEventListener('close', () => dlg.remove());

    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const { r, valid } = read();
      if (!r.name) U.setErr('pf-name', 'أدخل اسم المنتج', dlg);
      const cand = Object.assign({}, d, r, { stockUnit: r.stockQty === null ? null : r.stockUnit });
      const m = C.productMetrics(cand);
      if (!valid || !r.name || !m.ok) {
        U.toast('راجع الحقول المعلّمة: ' + (m.errors[0] || 'قيم غير صالحة'), 'warn');
        return;
      }
      const used = isNew ? [] : C.recipesUsingProduct(d.id, App.data.recipes);
      if (used.length) {
        const dimChanged = C.UNITS[d.unit] && C.UNITS[d.unit].dim !== C.UNITS[cand.unit].dim;
        const catBreak = (d.category === 'coffee') !== (cand.category === 'coffee');
        if (dimChanged || catBreak) {
          const ok = await U.confirmDialog(
            `<p>هذا التعديل يغيّر ${dimChanged ? 'نوع الوحدة' : 'تصنيف البن'} لمنتج مستخدم في: ${used.map((x) => '<strong>' + esc(x.name) + '</strong>').join('، ')}.</p>
             <p>ستظهر هذه الوصفات بحالة «تحتاج مراجعة» ولن تُحسب تكلفتها حتى تصحح مكوناتها. لن تتغير نتائجها بصمت.</p>`,
            { title: 'تأثير على وصفات مرتبطة', ok: 'حفظ على أي حال' }
          );
          if (!ok) return;
        }
      }
      cand.updatedAt = M.today();
      cand.demo = false;
      if (isNew) App.data.products.push(cand);
      else App.data.products[App.data.products.findIndex((x) => x.id === d.id)] = cand;
      dlg.close();
      App.commit(isNew ? 'أُضيف المنتج' : used.length ? `حُفظ المنتج وأُعيد حساب ${used.length} وصفة مرتبطة` : 'حُفظت التعديلات');
      App.render();
    });
    dlg.showModal();
    U.$('#pf-name', dlg).focus();
  }

  App.openProductEditor = openEditor;

  App.exporters['products-csv'] = () => {
    const rows = App.data.products.map((p) => {
      const m = C.productMetrics(p);
      return [p.id, p.name, App.catLabel(p.category), p.packs, p.packSize, App.unitLabel(p.unit), p.totalPrice, p.extraCost,
        m.ok ? m.totalQtyBase : '', m.ok ? C.UNITS[m.baseUnit].label : '', m.ok ? m.totalCost : '', m.ok ? m.unitCost : '',
        m.ok && m.stockBase !== null ? m.stockBase : 'غير محدد', p.updatedAt, p.demo ? 'تجريبي' : '', m.ok ? 'سليم' : m.errors.join('؛ ')];
    });
    return {
      filename: 'products.csv', mime: 'text/csv;charset=utf-8',
      text: M.toCSV(['الرمز', 'الاسم', 'التصنيف', 'عدد العبوات', 'محتوى العبوة', 'وحدة المحتوى', 'إجمالي سعر الشراء', 'مصاريف إضافية',
        'إجمالي الكمية (أساسية)', 'الوحدة الأساسية', 'التكلفة الإجمالية', 'تكلفة الوحدة الأساسية', 'المخزون (أساسية)', 'آخر تحديث', 'بيانات تجريبية', 'الحالة'], rows),
    };
  };

  App.views.products = { render };
})(typeof self !== 'undefined' ? self : this);
