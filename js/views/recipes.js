/* قسم الوصفات ومكوناتها */
(function (root) {
  'use strict';
  const C = root.CoffeeCalc, M = root.CoffeeModel, F = root.CoffeeFormat, U = root.UI, App = root.App;
  const { esc } = U;

  function render(main) {
    const recipes = App.data.recipes;
    main.innerHTML = `
      <header class="view-head">
        <div><h1>الوصفات</h1>
        <p class="lede">كل وصفة تأخذ البن ومكوناته من قائمة المنتجات، فتتحدث تكلفتها تلقائيًا عند تعديل أي سعر.</p></div>
        <div class="head-actions"><button class="btn primary" id="add-recipe" type="button">+ إضافة وصفة</button></div>
      </header>
      ${recipes.length === 0 ? `<div class="empty"><p>لا توجد وصفات بعد.</p>${coffeeCount() ? '' : '<p>أضف منتجًا من تصنيف «بن» أولًا.</p>'}</div>` :
        `<div class="recipe-grid">${recipes.map(card).join('')}</div>`}
      ${U.note('التكاليف محسوبة بأحدث الأسعار المحفوظة في المنتجات، وليست سجلًا تاريخيًا لتكاليف المشتريات السابقة.', 'info')}
      <div class="row-actions">${U.exportButtons('recipes-csv', 'تصدير الوصفات CSV')} ${U.exportButtons('components-csv', 'تصدير المكونات CSV')}</div>`;

    U.$('#add-recipe').onclick = () => openEditor(null);
    U.$$('[data-edit]', main).forEach((b) => (b.onclick = () => openEditor(App.recipe(b.dataset.edit))));
    U.$$('[data-dup]', main).forEach((b) => (b.onclick = () => duplicate(App.recipe(b.dataset.dup))));
    U.$$('[data-del]', main).forEach((b) => (b.onclick = () => remove(App.recipe(b.dataset.del))));
    if (App.pendingOpen === 'recipe') { App.pendingOpen = null; openEditor(null); }
  }

  const coffeeCount = () => App.data.products.filter((p) => p.category === 'coffee').length;

  function card(r) {
    const cost = C.recipeCost(r, App.data.products);
    const coffee = App.product(r.coffeeId);
    const pr = cost.ok ? C.profitability(r.price, cost.total) : { hasPrice: false };
    return `<article class="recipe-card${cost.ok ? '' : ' has-error'}">
      <header><h2>${esc(r.name)}</h2><span class="brew-tags"><span class="badge brew-${esc(r.brewType || 'hot')}">${esc(App.brewLabel(r))}</span>${App.demoBadge(r)}</span></header>
      <p class="muted">${coffee ? esc(coffee.name) : '<span class="cell-err">البن غير موجود</span>'}</p>
      <dl class="kv compact">
        <div><dt>الجرعة</dt><dd>${F.qty(r.dose, 'g')}</dd></div>
        <div><dt>الريشيو الأساسي</dt><dd>${F.ratio(r.ratio)}</dd></div>
        <div><dt>الماء الساخن</dt><dd>${cost.brew ? F.qty(cost.brew.hotWater, 'g') : '—'}</dd></div>
        ${(r.brewType || 'hot') === 'iced' ? `<div><dt>الثلج</dt><dd>${cost.brew ? F.qty(cost.brew.ice, 'g') : '—'}</dd></div>
        <div><dt>الريشيو الإجمالي الفعلي</dt><dd>${cost.brew ? F.ratio(cost.brew.effectiveRatio) : '—'}</dd></div>` : ''}
        <div><dt>المكونات</dt><dd>${(r.components || []).length}</dd></div>
        <div class="hl"><dt>تكلفة الكوب</dt><dd>${cost.ok ? F.money(cost.total) : '—'}</dd></div>
        <div><dt>سعر البيع</dt><dd>${C.isNum(r.price) ? F.money(r.price) : '<span class="muted">غير محدد</span>'}</dd></div>
        <div><dt>الفرق</dt><dd class="${pr.hasPrice && pr.diff < 0 ? 'neg' : ''}">${pr.hasPrice ? F.money(pr.diff) : '—'}</dd></div>
      </dl>
      ${cost.ok ? '' : `<div class="cell-err">⚠ تحتاج مراجعة: ${esc(cost.errors.slice(0, 2).join('، '))}</div>`}
      ${r.notes ? `<p class="notes">${esc(r.notes)}</p>` : ''}
      <footer>
        <button class="btn small" type="button" data-edit="${esc(r.id)}">تعديل</button>
        <a class="btn small ghost" href="#cost" data-go="cost:${esc(r.id)}">التكلفة</a>
        <a class="btn small ghost" href="#plan" data-go="plan:${esc(r.id)}">تخطيط</a>
        <button class="btn small ghost" type="button" data-dup="${esc(r.id)}">نسخ</button>
        <button class="btn small ghost danger-text" type="button" data-del="${esc(r.id)}">حذف</button>
      </footer>
    </article>`;
  }

  function duplicate(r) {
    const copy = JSON.parse(JSON.stringify(r));
    copy.id = M.nextId('R', App.data.recipes);
    copy.name = r.name + ' (نسخة)';
    copy.demo = false;
    copy.updatedAt = M.today();
    App.data.recipes.push(copy);
    App.commit('نُسخت الوصفة');
    App.render();
  }

  async function remove(r) {
    const ok = await U.confirmDialog(`<p>حذف الوصفة <strong>${esc(r.name)}</strong>؟ لن تتأثر المنتجات.</p>`, { title: 'حذف وصفة', ok: 'حذف', danger: true });
    if (!ok) return;
    App.data.recipes = App.data.recipes.filter((x) => x.id !== r.id);
    App.commit('حُذفت الوصفة');
    App.render();
  }

  /* ---------- محرر الوصفة ---------- */
  function openEditor(r, preset) {
    const isNew = !r;
    if (isNew && !coffeeCount()) {
      U.alertDialog('<p>لا يوجد منتج من تصنيف «بن». أضف البن في قسم المنتجات أولًا، ثم أنشئ الوصفة.</p>', 'البن مطلوب');
      return;
    }
    const d = r ? JSON.parse(JSON.stringify(r)) : Object.assign({
      id: M.nextId('R', App.data.recipes), name: '', coffeeId: (App.data.products.find((p) => p.category === 'coffee') || {}).id,
      dose: null, ratio: null, brewType: 'hot', icedSplit: C.DEFAULT_SPLIT, waterProductId: null, iceProductId: null,
      price: null, opCost: null, notes: '', components: [],
    }, preset || {});
    let rows = (d.components || []).map((c) => Object.assign({}, c));
    const dlg = document.createElement('dialog');
    dlg.className = 'dialog editor wide';
    dlg.innerHTML = `<form novalidate>
      <div class="dialog-head"><h2>${isNew ? 'إضافة وصفة' : 'تعديل وصفة'}</h2><span class="muted">الرمز: <code>${esc(d.id)}</code></span></div>
      <div class="dialog-body">
        <div class="grid-2">
          ${U.field({ id: 'rf-name', label: 'اسم الوصفة', value: d.name, text: true })}
          ${U.selectField({ id: 'rf-coffee', label: 'نوع البن (من المنتجات)', value: d.coffeeId, options: App.productOptions((p) => p.category === 'coffee'), placeholder: 'اختر البن' })}
          ${U.field({ id: 'rf-dose', label: 'جرعة البن للكوب', value: U.inVal(d.dose), unit: 'غرام' })}
          ${U.field({ id: 'rf-ratio', label: 'الريشيو الأساسي', optional: true, value: U.inVal(d.ratio), unitHtml: '<span class="unit">1 : س</span>', placeholder: 'مثل 15 أو 1:15.5', dir: 'ltr', hint: 'مطلوب للوصفة الباردة.' })}
          <div class="field wide">${App.brewControls('rf', d.brewType || 'hot', d.icedSplit || C.DEFAULT_SPLIT)}</div>
          <div class="field wide"><span class="label">ماء التحضير للكوب (محسوب)</span><div id="rf-brew" class="calc-out brew-out">—</div></div>
          ${U.selectField({ id: 'rf-water-p', label: 'تكلفة الماء الساخن', value: d.waterProductId || '', options: App.productOptions((p) => p.category === 'water'), placeholder: 'غير محتسبة (لا يوجد منتج مرتبط)', hint: 'اختر منتجًا من تصنيف «ماء التحضير» لاحتساب تكلفته. يُعتبر 1 غ = 1 مل.' })}
          <div id="rf-ice-wrap">${U.selectField({ id: 'rf-ice-p', label: 'تكلفة الثلج', value: d.iceProductId || '', options: App.productOptions((p) => p.category === 'ice'), placeholder: 'غير محتسبة (لا يوجد منتج مرتبط)', hint: 'اختر منتجًا من تصنيف «ثلج» لاحتساب تكلفته.' })}</div>
          ${U.field({ id: 'rf-price', label: 'سعر البيع', optional: true, value: U.inVal(d.price), unit: 'ر.س' })}
          ${U.field({ id: 'rf-op', label: 'تكلفة تشغيل إضافية للكوب', optional: true, value: U.inVal(d.opCost), unit: 'ر.س', hint: 'مثل نصيب الكوب من الكهرباء أو الغاز إن أردت احتسابها.' })}
          ${U.field({ id: 'rf-notes', label: 'ملاحظات', optional: true, value: d.notes, text: true, wide: true })}
        </div>
        <section class="components">
          <div class="section-head"><h3>المكونات الإضافية للكوب</h3>
            <button type="button" class="btn small" id="rf-add">+ إضافة مكوّن</button></div>
          <p class="hint">كوب، غطاء، فلتر، حليب، إضافات… لا تُضف البن أو ماء التحضير أو الثلج هنا؛ كمياتها تُحسب من إعدادات الوصفة، فتُحتسب مرة واحدة.</p>
          <div id="rf-rows"></div>
        </section>
        <section class="preview" id="rf-preview" aria-live="polite"></section>
      </div>
      <div class="actions"><button type="button" class="btn" data-close>إلغاء</button>
        <button type="submit" class="btn primary">${isNew ? 'إضافة الوصفة' : 'حفظ التعديلات'}</button></div>
    </form>`;
    document.body.appendChild(dlg);
    const compOptions = App.productOptions((p) => !C.BREW_CATEGORIES.includes(p.category));
    App.bindBrewControls(dlg, 'rf', () => preview());

    function rowHtml(c, i) {
      const p = App.product(c.productId);
      const units = p ? C.compatibleUnits(p.unit) : [];
      const missing = c.productId && !p;
      return `<div class="comp-row" data-i="${i}">
        <div class="field"><label for="rc-p-${i}">المنتج</label>
          <select id="rc-p-${i}" data-k="productId"><option value="">اختر المنتج</option>
            ${missing ? `<option value="${esc(c.productId)}" selected>${esc(c.productId)} — غير موجود</option>` : ''}
            ${compOptions.map((g) => `<optgroup label="${esc(g.group)}">${g.options.map((o) => `<option value="${esc(o.value)}"${o.value === c.productId ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}</optgroup>`).join('')}
          </select></div>
        <div class="field"><label for="rc-q-${i}">الكمية للكوب</label>
          <div class="input-wrap"><input id="rc-q-${i}" data-k="qty" type="text" inputmode="decimal" value="${esc(c.qtyRaw !== undefined ? c.qtyRaw : U.inVal(c.qty))}">
          <select class="unit-select" data-k="unit" aria-label="الوحدة">${units.map((u) => `<option value="${u}"${u === c.unit ? ' selected' : ''}>${C.UNITS[u].label}</option>`).join('') || '<option value="">—</option>'}</select></div></div>
        <div class="comp-calc"><span class="muted">تكلفة الوحدة</span><output data-out="uc">—</output></div>
        <div class="comp-calc"><span class="muted">تكلفة الكمية</span><output data-out="cost">—</output></div>
        <button type="button" class="btn small ghost danger-text" data-remove="${i}" aria-label="حذف المكوّن">✕</button>
        <small class="err comp-err" data-out="err"></small>
      </div>`;
    }
    function drawRows() {
      U.$('#rf-rows', dlg).innerHTML = rows.length ? rows.map(rowHtml).join('') : '<p class="muted">لا توجد مكونات إضافية.</p>';
    }
    drawRows();

    function read() {
      const out = {
        name: U.$('#rf-name', dlg).value.trim(),
        coffeeId: U.$('#rf-coffee', dlg).value,
        notes: U.$('#rf-notes', dlg).value.trim(),
        brewType: App.readBrewType(dlg, 'rf'),
        icedSplit: App.readIcedSplit(dlg, 'rf'),
        waterProductId: U.$('#rf-water-p', dlg).value || null,
        iceProductId: U.$('#rf-ice-p', dlg).value || null,
      };
      if (out.brewType !== 'iced') out.iceProductId = null;
      let valid = true;
      const take = (k, id, rules, scale) => {
        const v = U.readNum(id, rules, dlg);
        out[k] = v.value === null ? null : scale ? v.value / scale : v.value;
        if (!v.valid) valid = false;
      };
      take('dose', 'rf-dose', { required: true, gt: 0 });
      take('ratio', 'rf-ratio', { gt: 0, ratio: true, required: out.brewType === 'iced' });
      take('price', 'rf-price', { min: 0 });
      take('opCost', 'rf-op', { min: 0 });
      out.components = rows.map((c, i) => {
        const raw = c.qtyRaw !== undefined ? c.qtyRaw : U.inVal(c.qty);
        const q = C.parseNumber(raw);
        return { id: c.id || 'C' + (i + 1), productId: c.productId, qty: C.isNum(q) ? q : null, unit: c.unit };
      });
      return { out, valid };
    }

    function preview() {
      const { out } = read();
      const cand = Object.assign({}, d, out);
      const cost = C.recipeCost(cand, App.data.products);
      U.$('#rf-ice-wrap', dlg).hidden = out.brewType !== 'iced';
      U.$('#rf-brew', dlg).innerHTML = cost.brew ? App.brewSummaryHtml(cost.brew) : '<span class="muted">أدخل الجرعة والريشيو الأساسي لحساب الماء' + (out.brewType === 'iced' ? ' والثلج' : '') + '.</span>';
      U.$$('.comp-row', dlg).forEach((rowEl, i) => {
        const line = cost.lines[i];
        if (!line) return;
        U.$('[data-out="uc"]', rowEl).textContent = line.ok ? App.uc(line.unitCost) + ' / ' + C.UNITS[line.baseUnit].short : '—';
        U.$('[data-out="cost"]', rowEl).textContent = line.ok ? App.uc(line.cost) : '—';
        U.$('[data-out="err"]', rowEl).textContent = line.ok ? '' : line.error;
      });
      const el = U.$('#rf-preview', dlg);
      if (!cost.coffee) {
        el.innerHTML = `<h3>تكلفة الكوب</h3><p class="muted">${esc(cost.errors[0] || 'أكمل بيانات الوصفة')}</p>`;
        return;
      }
      const pr = cost.ok ? C.profitability(cand.price, cost.total) : { hasPrice: false };
      el.innerHTML = `<h3>تكلفة الكوب</h3><dl class="kv">
        <div><dt>البن</dt><dd>${F.money(cost.coffee.cost)}</dd></div>
        ${App.liquidKv(cost.water)}${App.liquidKv(cost.ice)}
        <div><dt>المكونات</dt><dd>${F.money(cost.componentsTotal)}</dd></div>
        <div><dt>التشغيل</dt><dd>${F.money(cost.opCost)}</dd></div>
        <div class="hl"><dt>الإجمالي</dt><dd>${cost.ok ? F.money(cost.total) : 'غير مكتمل'}</dd></div>
        ${pr.hasPrice ? `<div><dt>الفرق عن سعر البيع</dt><dd class="${pr.diff < 0 ? 'neg' : ''}">${F.money(pr.diff)}</dd></div>` : ''}
      </dl>${cost.ok ? '' : `<p class="cell-err">${esc(cost.errors.join('، '))}</p>`}`;
    }
    preview();

    dlg.addEventListener('input', (e) => {
      const row = e.target.closest('.comp-row');
      if (row && e.target.dataset.k === 'qty') rows[row.dataset.i].qtyRaw = e.target.value;
      preview();
    });
    dlg.addEventListener('change', (e) => {
      const row = e.target.closest('.comp-row');
      if (!row) return preview();
      const c = rows[row.dataset.i];
      if (e.target.dataset.k === 'productId') {
        c.productId = e.target.value;
        const p = App.product(c.productId);
        if (p && !C.areCompatible(c.unit, p.unit)) c.unit = C.baseUnitOf(p.unit);
        drawRows();
      } else if (e.target.dataset.k === 'unit') c.unit = e.target.value;
      preview();
    });
    dlg.addEventListener('click', (e) => {
      const rm = e.target.closest('[data-remove]');
      if (rm) {
        rows.splice(Number(rm.dataset.remove), 1);
        drawRows();
        preview();
      }
    });
    U.$('#rf-add', dlg).onclick = () => {
      rows.push({ id: 'C' + Date.now().toString(36), productId: '', qty: 1, unit: 'pc' });
      drawRows();
      preview();
      const sel = U.$('#rc-p-' + (rows.length - 1), dlg);
      if (sel) sel.focus();
    };
    U.guardDialog(dlg);
    dlg.addEventListener('close', () => dlg.remove());

    U.$('form', dlg).addEventListener('submit', (e) => {
      e.preventDefault();
      const { out, valid } = read();
      U.setErr('rf-name', out.name ? '' : 'أدخل اسم الوصفة', dlg);
      U.setErr('rf-coffee', out.coffeeId ? '' : 'اختر البن', dlg);
      const cand = Object.assign({}, d, out, { updatedAt: M.today(), demo: false });
      const fieldErrors = C.validateRecipeFields(cand);
      const badRows = cand.components.filter((c) => !c.productId || !C.isNum(c.qty) || c.qty <= 0);
      if (!valid || fieldErrors.length || badRows.length) {
        U.toast(badRows.length ? 'أكمل المنتج والكمية لكل مكوّن أو احذفه' : 'راجع الحقول: ' + (fieldErrors[0] || 'قيم غير صالحة'), 'warn');
        return;
      }
      cand.components.forEach((c) => delete c.qtyRaw);
      const idx = App.data.recipes.findIndex((x) => x.id === d.id);
      if (idx >= 0) App.data.recipes[idx] = cand;
      else App.data.recipes.push(cand);
      dlg.close();
      App.commit(isNew ? 'أُضيفت الوصفة' : 'حُفظت الوصفة');
      App.render();
    });
    dlg.showModal();
    U.$('#rf-name', dlg).focus();
  }

  App.openRecipeEditor = openEditor;

  App.exporters['recipes-csv'] = () => {
    const rows = App.data.recipes.map((r) => {
      const s = C.recipeSummary(r, App.data.products);
      const c = C.recipeCost(r, App.data.products);
      const coffee = App.product(r.coffeeId);
      const b = c.brew;
      const liquid = (l) => (!l ? '' : !l.linked ? 'غير محتسبة' : l.cost === null ? '' : l.cost);
      return [r.id, r.name, coffee ? coffee.name : r.coffeeId, C.BREW_TYPES[r.brewType || 'hot'], r.brewType === 'iced' ? C.ICED_SPLITS[r.icedSplit].label : '',
        r.dose, r.ratio, b ? b.baseWater : '', b ? b.hotWater : '', b ? b.ice : '', b ? b.total : '', b ? b.effectiveRatio : '',
        r.price, r.opCost, c.coffee ? c.coffee.cost : '', liquid(c.water), liquid(c.ice), c.ok ? c.componentsTotal : '', s.cost,
        s.profit.hasPrice ? s.profit.diff : '', s.profit.margin == null ? '' : s.profit.margin, s.cupsPerKg, r.notes, r.demo ? 'تجريبي' : '', s.ok ? 'جاهزة' : s.errors.join('؛ ')];
    });
    return { filename: 'recipes.csv', mime: 'text/csv;charset=utf-8',
      text: M.toCSV(['الرمز', 'الوصفة', 'البن', 'نوع التحضير', 'تقسيم البارد', 'الجرعة (غ)', 'الريشيو الأساسي', 'الماء الأساسي (غ)', 'الماء الساخن (غ)', 'الثلج (غ)',
        'إجمالي الماء والثلج (غ)', 'الريشيو الإجمالي الفعلي', 'سعر البيع', 'تكلفة التشغيل', 'تكلفة البن', 'تكلفة الماء الساخن', 'تكلفة الثلج', 'تكلفة المكونات', 'تكلفة الكوب',
        'الفرق قبل المصاريف غير المحتسبة', 'هامش الربح', 'أكواب/كغ', 'ملاحظات', 'بيانات تجريبية', 'الحالة'], rows) };
  };
  App.exporters['components-csv'] = () => {
    const rows = [];
    App.data.recipes.forEach((r) => {
      C.recipeCost(r, App.data.products).lines.forEach((l) => {
        rows.push([r.id, r.name, l.productId, l.name, App.catLabel(l.category), l.qty, App.unitLabel(l.unit), l.unitCost, l.ok ? C.UNITS[l.baseUnit].label : '', l.cost, l.ok ? 'سليم' : l.error]);
      });
    });
    return { filename: 'recipe-components.csv', mime: 'text/csv;charset=utf-8',
      text: M.toCSV(['رمز الوصفة', 'الوصفة', 'رمز المنتج', 'المنتج', 'التصنيف', 'الكمية للكوب', 'الوحدة', 'تكلفة الوحدة الأساسية', 'الوحدة الأساسية', 'تكلفة الكمية', 'الحالة'], rows) };
  };

  App.views.recipes = { render };
})(typeof self !== 'undefined' ? self : this);
