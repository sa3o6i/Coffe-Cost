/* الحاسبات: الريشيو (حار/بارد)، إنتاجية البن، تكلفة الكوب، تخطيط الإنتاج */
(function (root) {
  'use strict';
  const C = root.CoffeeCalc, M = root.CoffeeModel, F = root.CoffeeFormat, U = root.UI, App = root.App;
  const { esc } = U;

  /** اختيار وصفة صالحة من حالة الحاسبة أو أول وصفة */
  function pickRecipe(state) {
    let r = state.recipeId ? App.recipe(state.recipeId) : null;
    if (!r && App.data.recipes.length) {
      r = App.data.recipes[0];
      state.recipeId = r.id;
    }
    return r;
  }
  const noRecipes = () =>
    `<div class="empty"><p>لا توجد وصفات محفوظة بعد.</p><p><a class="btn primary" href="#recipes" data-go="recipes" data-open="recipe">+ إضافة وصفة</a></p></div>`;

  function recipeSelect(id, cur) {
    return U.selectField({ id, label: 'الوصفة', value: cur, options: App.recipeOptions() });
  }
  function clearBtn(id) {
    return `<button type="button" class="btn small ghost" id="${id}" title="يمسح مدخلات هذه الحاسبة فقط، ولا يحذف البيانات المحفوظة">مسح المدخلات</button>`;
  }
  const result = (label, value, o) => `<div class="result${o && o.hl ? ' hl' : ''}"><span class="r-label">${label}</span><span class="r-value">${value}</span>${o && o.sub ? `<span class="r-sub">${o.sub}</span>` : ''}</div>`;
  const errorBox = (errs) => `<div class="note warn">${errs.map(esc).join('<br>')}</div>`;

  /* ================= الريشيو ================= */
  const RATIO_MODES = {
    water: { label: 'حساب الماء والثلج' },
    coffee: { label: 'حساب البن' },
    ratio: { label: 'استخراج الريشيو' },
  };

  function renderRatio(main) {
    const st = App.calc.ratio;
    st.mode = RATIO_MODES[st.mode] ? st.mode : 'water';
    st.brewType = C.BREW_TYPES[st.brewType] ? st.brewType : 'hot';
    st.split = C.ICED_SPLITS[st.split] ? st.split : C.DEFAULT_SPLIT;
    if (st.factor === undefined) st.factor = '1';
    const iced = st.brewType === 'iced';
    const val = (k, def) => (st[k] !== undefined ? st[k] : def);
    const ratioField = U.field({ id: 'ra-ratio', label: 'الريشيو الأساسي', unitHtml: '<span class="unit">1 : س</span>', value: val('ratio', '15'), placeholder: 'مثل 15.5 أو 1:15.5', dir: 'ltr' });
    const inputs = {
      water: U.field({ id: 'ra-coffee', label: 'جرعة البن', unit: 'غرام', value: val('coffee', '20') }) + ratioField,
      coffee: U.field({ id: 'ra-total', label: iced ? 'إجمالي الماء والثلج المطلوب' : 'الماء الساخن المطلوب', unit: 'غرام', value: val('total', '300') }) + ratioField,
      ratio: U.field({ id: 'ra-coffee', label: 'جرعة البن', unit: 'غرام', value: val('coffee', '20') }) +
        U.field({ id: 'ra-hot', label: 'الماء الساخن', unit: 'غرام', value: val('hot', iced ? '150' : '320') }) +
        (iced ? U.field({ id: 'ra-ice', label: 'الثلج', unit: 'غرام', value: val('ice', '180') }) : ''),
    }[st.mode];

    main.innerHTML = `
      <header class="view-head"><div><h1>حاسبة الريشيو</h1>
        <p class="lede">نسبة البن إلى ماء التحضير، للحار والبارد. تدعم الريشيو العشري مثل 1:15.5.</p></div>
        <div class="head-actions">${clearBtn('ra-clear')}</div></header>
      <div class="panel slim">${App.brewControls('ra', st.brewType, st.split)}</div>
      <div class="seg" role="tablist" aria-label="نوع الحساب">
        ${Object.keys(RATIO_MODES).map((k) => `<button type="button" role="tab" aria-selected="${k === st.mode}" class="seg-btn${k === st.mode ? ' on' : ''}" data-mode="${k}">${RATIO_MODES[k].label}</button>`).join('')}
      </div>
      <div class="calc-layout">
        <section class="panel inputs"><h2 class="panel-title">المدخلات</h2>
          ${inputs}
          ${st.mode === 'ratio' ? '' : U.field({ id: 'ra-factor', label: 'مضاعفة الكمية', value: st.factor, unit: '×', hint: 'مثلًا 2 لتحضير كوبين. البن والماء والثلج تتضاعف بالنسبة نفسها.' })}
        </section>
        <section class="panel outputs" aria-live="polite"><h2 class="panel-title">النتيجة</h2><div id="ra-out"></div></section>
      </div>
      ${U.note('وزن ماء التحضير ليس بالضرورة وزن المشروب النهائي؛ جزء من الماء يمتصه البن. وإجمالي الماء والثلج ليس سعة الكوب.', 'info')}
      ${U.formula('المعادلات', `<p>كمية الماء الأساسية = جرعة البن × الريشيو الأساسي</p>
        <p>حار: الماء الساخن = الكمية الأساسية، والثلج = صفر (20 × 15 = 300 غ)</p>
        <p>بارد 50/50: الماء الساخن = الأساسية × 0.50، والثلج = الأساسية × 0.50 (150 + 150)</p>
        <p>بارد 50/60: الماء الساخن = الأساسية × 0.50، والثلج = الأساسية × 0.60، والإجمالي = الأساسية × 1.10 (150 + 180 = 330)</p>
        <p>الريشيو الإجمالي الفعلي = (الماء الساخن + الثلج) ÷ جرعة البن (330 ÷ 20 = 1:16.5)</p>
        <p>عكسيًا: الكمية الأساسية = الإجمالي المطلوب ÷ (1 للحار و50/50، أو 1.10 لـ50/60)، والجرعة = الأساسية ÷ الريشيو الأساسي</p>`)}
    `;
    U.$$('[data-mode]', main).forEach((b) => (b.onclick = () => { st.mode = b.dataset.mode; App.saveCalc(); App.render(); }));
    App.bindBrewControls(main, 'ra', () => {
      // تغيير نوع التحضير لا يغيّر الجرعة ولا الريشيو الأساسي
      st.brewType = App.readBrewType(main, 'ra');
      st.split = App.readIcedSplit(main, 'ra');
      App.saveCalc();
      const needsRerender = st.mode !== 'water';
      if (needsRerender) App.render();
      else update();
    });
    U.$('#ra-clear').onclick = () => {
      App.calc.ratio = { mode: st.mode, brewType: st.brewType, split: st.split, coffee: '', total: '', hot: '', ice: '', ratio: '', factor: '1' };
      App.saveCalc();
      App.render();
    };
    main.addEventListener('input', update);
    update();

    function update() {
      ['coffee', 'total', 'hot', 'ice', 'ratio', 'factor'].forEach((k) => { const el = U.$('#ra-' + k); if (el) st[k] = el.value; });
      App.saveCalc();
      const out = U.$('#ra-out');
      const type = st.brewType;
      const split = st.split;
      const read = (k, rules) => U.readNum('ra-' + k, Object.assign({ required: true, gt: 0 }, rules));

      if (st.mode === 'ratio') {
        const c = read('coffee'), h = read('hot'), i = type === 'iced' ? read('ice', { gt: undefined, min: 0 }) : { value: 0, valid: true };
        if (!c.valid || !h.valid || !i.valid || c.value === null || h.value === null || i.value === null) {
          out.innerHTML = '<p class="muted">أدخل الكميات لعرض النتيجة.</p>';
          return;
        }
        const r = C.effectiveRatioFrom(c.value, h.value, i.value);
        if (!r.ok) { out.innerHTML = errorBox(r.errors); return; }
        const base = C.baseRatioFor(c.value, r.total, type, split);
        out.innerHTML =
          result('الريشيو الإجمالي الفعلي', F.ratio(r.effectiveRatio), { hl: true, sub: '(الماء الساخن + الثلج) ÷ جرعة البن' }) +
          result('إجمالي الماء والثلج', F.qty(r.total, 'g')) +
          (type === 'iced'
            ? result('الريشيو الأساسي المكافئ لتقسيم ' + C.ICED_SPLITS[split].label, F.ratio(base), { sub: 'بافتراض أن الكميات تتبع هذا التقسيم: الإجمالي ÷ ' + F.num(C.brewFactors(type, split).water + C.brewFactors(type, split).ice, 2) + ' ÷ الجرعة' })
            : '') +
          saveBox(c.value, base, 'الريشيو الأساسي ' + F.ratio(base));
        bindSave(c.value, base);
        return;
      }

      const rt = read('ratio', { ratio: true });
      const fac = U.readNum('ra-factor', { gt: 0 });
      const factor = fac.value === null ? 1 : fac.value;
      let b;
      if (st.mode === 'water') {
        const c = read('coffee');
        if (!c.valid || !rt.valid || !fac.valid || c.value === null || rt.value === null) { out.innerHTML = '<p class="muted">أدخل قيمًا أكبر من صفر لعرض النتيجة.</p>'; return; }
        b = C.brewSplit(c.value, rt.value, type, split);
      } else {
        const t = read('total');
        if (!t.valid || !rt.valid || !fac.valid || t.value === null || rt.value === null) { out.innerHTML = '<p class="muted">أدخل قيمًا أكبر من صفر لعرض النتيجة.</p>'; return; }
        b = C.doseFromTotal(t.value, rt.value, type, split);
      }
      if (!b.ok) { out.innerHTML = errorBox(b.errors); return; }
      const sc = C.scaleBrew(b, factor);
      out.innerHTML =
        (st.mode === 'coffee' ? result('جرعة البن المطلوبة', F.qty(b.dose, 'g'), { hl: true }) : '') +
        App.brewSummaryHtml(b) +
        (factor !== 1 ? result('بعد المضاعفة × ' + F.num(factor, 2), F.qty(sc.coffee, 'g') + ' بن', { sub: 'ماء ساخن ' + F.qty(sc.hotWater, 'g') + (type === 'iced' ? ' + ثلج ' + F.qty(sc.ice, 'g') : '') + ' · الريشيو لا يتغير' }) : '') +
        saveBox(b.dose, b.ratio, 'الريشيو الأساسي ' + F.ratio(b.ratio));
      bindSave(b.dose, b.ratio);
    }

    function saveBox(dose, ratio, ratioText) {
      if (!App.data.recipes.length || !C.isNum(ratio)) return '';
      return `<div class="save-to"><label for="ra-target">حفظ في وصفة</label>
        <div class="inline"><select id="ra-target">${App.recipeOptions().map((o) => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('')}</select>
        <button type="button" class="btn small primary" id="ra-save">حفظ في الوصفة</button></div>
        <small class="hint">يحفظ جرعة ${F.qty(dose, 'g')} و${ratioText} ونوع التحضير (${esc(st.brewType === 'iced' ? 'بارد ' + C.ICED_SPLITS[st.split].label : 'حار')}) للكوب الواحد، دون المضاعفة.</small></div>`;
    }
    function bindSave(dose, ratio) {
      const btn = U.$('#ra-save');
      if (!btn) return;
      btn.onclick = async () => {
        const r = App.recipe(U.$('#ra-target').value);
        if (!r) return;
        const next = { brewType: st.brewType, icedSplit: st.brewType === 'iced' ? st.split : r.icedSplit || C.DEFAULT_SPLIT };
        const ok = await U.confirmDialog(`<p>تحديث الوصفة <strong>${esc(r.name)}</strong>:</p>
          <ul><li>الجرعة: ${F.qty(r.dose, 'g')} ⇐ <strong>${F.qty(dose, 'g')}</strong></li>
          <li>الريشيو الأساسي: ${F.ratio(r.ratio)} ⇐ <strong>${F.ratio(ratio)}</strong></li>
          <li>نوع التحضير: ${esc(App.brewLabel(r))} ⇐ <strong>${esc(App.brewLabel(next))}</strong></li></ul>
          <p class="muted">ستتغير تكلفة الكوب وكميات الماء والثلج لهذه الوصفة.</p>`, { title: 'حفظ في الوصفة', ok: 'حفظ' });
        if (!ok) return;
        Object.assign(r, next, { dose, ratio, updatedAt: M.today(), demo: false });
        if (r.brewType !== 'iced') r.iceProductId = null;
        App.commit('حُفظت الإعدادات في ' + r.name);
      };
    }
  }

  /* ================= إنتاجية البن ================= */
  function renderYield(main) {
    const st = App.calc.yield;
    if (!st.src) st.src = App.data.recipes.length ? 'recipe' : 'custom';
    if (st.amount === undefined) st.amount = '1';
    if (!st.amountUnit) st.amountUnit = 'kg';
    const r = st.src === 'recipe' ? pickRecipe(st) : null;
    if (st.src === 'recipe' && !r) st.src = 'custom';
    const fromRecipe = st.src === 'recipe';
    const dose = fromRecipe ? U.inVal(r.dose) : st.dose !== undefined ? st.dose : '20';
    const coffeeP = r ? App.product(r.coffeeId) : null;
    const cm = coffeeP ? C.productMetrics(coffeeP) : null;

    main.innerHTML = `
      <header class="view-head"><div><h1>إنتاجية البن</h1>
        <p class="lede">كم كوبًا كاملًا تخرج من كمية البن المتاحة، وكم يتبقى منها.</p></div>
        <div class="head-actions">${clearBtn('yi-clear')}</div></header>
      <div class="seg" role="tablist" aria-label="مصدر الجرعة">
        <button type="button" class="seg-btn${fromRecipe ? ' on' : ''}" data-src="recipe" ${App.data.recipes.length ? '' : 'disabled'}>من وصفة محفوظة</button>
        <button type="button" class="seg-btn${fromRecipe ? '' : ' on'}" data-src="custom">جرعة مخصصة</button>
      </div>
      <div class="calc-layout">
        <section class="panel inputs"><h2 class="panel-title">المدخلات</h2>
          ${fromRecipe ? recipeSelect('yi-recipe', r.id) : ''}
          ${U.field({ id: 'yi-amount', label: 'كمية البن المتاحة', value: st.amount,
            unitHtml: `<select id="yi-unit" class="unit-select" aria-label="الوحدة"><option value="g"${st.amountUnit === 'g' ? ' selected' : ''}>غرام</option><option value="kg"${st.amountUnit === 'kg' ? ' selected' : ''}>كيلوغرام</option></select>`,
            hint: cm && cm.ok && cm.stockBase !== null ? `<button type="button" class="link" id="yi-stock">استخدم مخزون ${esc(coffeeP.name)}: ${F.qtyBase(cm.stockBase, 'g')}</button>` : '' })}
          ${U.field({ id: 'yi-dose', label: 'جرعة البن للكوب', value: dose, unit: 'غرام', hint: fromRecipe ? 'من الوصفة. للتجربة بجرعة أخرى اختر «جرعة مخصصة».' : '' })}
        </section>
        <section class="panel outputs" aria-live="polite"><h2 class="panel-title">النتيجة</h2><div id="yi-out"></div></section>
      </div>
      ${U.formula('المعادلات', `<p>عدد الأكواب النظري = البن المتاح ÷ الجرعة</p>
        <p>عدد الأكواب الكاملة = تقريب العدد النظري للأسفل</p>
        <p>البن المتبقي = البن المتاح − (الأكواب الكاملة × الجرعة)</p>
        <p>مثال: 1000 غ بجرعة 16 غ = 62.5 نظريًا، أي 62 كوبًا كاملًا ويتبقى 8 غ.</p>`)}`;

    if (fromRecipe) U.$('#yi-dose').readOnly = true;
    U.$$('[data-src]', main).forEach((b) => (b.onclick = () => {
      if (b.dataset.src === 'custom' && st.src === 'recipe' && r) st.dose = U.inVal(r.dose);
      st.src = b.dataset.src; App.saveCalc(); App.render();
    }));
    const sel = U.$('#yi-recipe');
    if (sel) sel.onchange = () => { st.recipeId = sel.value; App.saveCalc(); App.render(); };
    const stockBtn = U.$('#yi-stock');
    if (stockBtn) stockBtn.onclick = () => { st.amount = U.inVal(cm.stockBase); st.amountUnit = 'g'; App.saveCalc(); App.render(); };
    U.$('#yi-clear').onclick = () => { App.calc.yield = { src: st.src, recipeId: st.recipeId, amount: '', amountUnit: 'kg', dose: '' }; App.saveCalc(); App.render(); };
    main.addEventListener('input', update);
    main.addEventListener('change', (e) => { if (e.target.id === 'yi-unit') update(); });
    update();

    function update() {
      st.amount = U.$('#yi-amount').value;
      st.amountUnit = U.$('#yi-unit').value;
      if (!fromRecipe) st.dose = U.$('#yi-dose').value;
      App.saveCalc();
      const a = U.readNum('yi-amount', { required: true, gt: 0 });
      const d = U.readNum('yi-dose', { required: true, gt: 0 });
      const out = U.$('#yi-out');
      if (!a.valid || !d.valid || a.value === null || d.value === null) { out.innerHTML = '<p class="muted">أدخل الكمية والجرعة لعرض النتيجة.</p>'; return; }
      const y = C.coffeeYield(C.toBase(a.value, st.amountUnit), d.value);
      if (!y.ok) { out.innerHTML = errorBox(y.errors); return; }
      out.innerHTML = `
        ${result('عدد الأكواب النظري (مع الكسور)', F.num(y.theoretical, 2) + ' كوب')}
        ${result('عدد الأكواب الكاملة', F.count(y.full) + ' كوب', { hl: true, sub: 'مقرّب للأسفل' })}
        ${result('البن المتبقي', F.qty(y.remainder, 'g'), { sub: 'رصيد قابل للاستخدام بعد إنتاج الأكواب الكاملة' })}`;
    }
  }

  /* ================= تكلفة الكوب ================= */
  function renderCost(main) {
    const st = App.calc.cost;
    const r = pickRecipe(st);
    if (!r) {
      main.innerHTML = `<header class="view-head"><div><h1>تكلفة الكوب</h1></div></header>${noRecipes()}`;
      return;
    }
    const cost = C.recipeCost(r, App.data.products);
    const pr = cost.ok ? C.profitability(r.price, cost.total) : { hasPrice: false };
    const uc = (l) => App.uc(l.unitCost) + ' / ' + C.UNITS[l.baseUnit].short;
    const group = (cat, label) => {
      const lines = cost.lines.filter((l) => l.category === cat && l.ok);
      if (!lines.length) return `<tr class="muted"><th scope="row">${label}</th><td colspan="2">غير مضاف للوصفة</td><td class="num">—</td></tr>`;
      return lines.map((l) => `<tr><th scope="row">${label}: ${esc(l.name)}</th><td class="num">${F.qty(l.qty, l.unit, 3)}</td><td class="num">${uc(l)}</td><td class="num">${App.uc(l.cost)}</td></tr>`).join('');
    };
    const liquidRow = (l) => {
      if (!l) return '';
      const qty = C.isNum(l.grams) ? F.qty(l.grams, 'g') : '—';
      if (!l.linked) return `<tr class="muted"><th scope="row">${l.label}</th><td class="num">${qty}</td><td>غير محتسب: لا يوجد منتج مرتبط</td><td class="num">—</td></tr>`;
      if (!l.ok || l.cost === null) return `<tr class="row-error"><th scope="row">${l.label}</th><td class="num">${qty}</td><td colspan="2">⚠ ${esc(l.error || '')}</td></tr>`;
      return `<tr><th scope="row">${l.label}: ${esc(l.name)}</th><td class="num">${qty}</td><td class="num">${uc(l)}</td><td class="num">${App.uc(l.cost)}</td></tr>`;
    };
    const others = cost.lines.filter((l) => l.ok && !['cup', 'lid', 'filter'].includes(l.category));
    const bad = cost.lines.filter((l) => !l.ok);
    const uncosted = [cost.water, cost.ice].filter((l) => l && !l.linked).map((l) => l.label);

    main.innerHTML = `
      <header class="view-head"><div><h1>تكلفة الكوب</h1>
        <p class="lede">تفصيل تكلفة كوب واحد من الوصفة، بأحدث الأسعار المحفوظة.</p></div>
        <div class="head-actions"><button type="button" class="btn small" id="co-edit">تعديل الوصفة</button></div></header>
      <div class="panel slim">${recipeSelect('co-recipe', r.id)}</div>
      ${cost.ok ? '' : errorBox(['لا يمكن حساب التكلفة الكاملة حتى تُصحح الأخطاء التالية:'].concat(cost.errors))}
      <div class="calc-layout wide-first">
        <section class="panel">
          <h2 class="panel-title">التفصيل</h2>
          <div class="table-wrap"><table class="data-table breakdown">
            <thead><tr><th>البند</th><th>الكمية</th><th>تكلفة الوحدة</th><th>التكلفة</th></tr></thead>
            <tbody>
              ${cost.coffee ? `<tr class="emph"><th scope="row">البن: ${esc(cost.coffee.product.name)}</th><td class="num">${F.qty(r.dose, 'g')}</td><td class="num">${App.uc(cost.coffee.unitCost)} / غ</td><td class="num">${F.money(cost.coffee.cost)}</td></tr>` :
                `<tr class="row-error"><th scope="row">البن</th><td colspan="3">غير متاح</td></tr>`}
              ${liquidRow(cost.water)}
              ${liquidRow(cost.ice)}
              ${group('cup', 'الكوب')}
              ${group('lid', 'الغطاء')}
              ${group('filter', 'الفلتر')}
              ${others.length ? others.map((l) => `<tr><th scope="row">${esc(App.catLabel(l.category))}: ${esc(l.name)}</th><td class="num">${F.qty(l.qty, l.unit, 3)}</td><td class="num">${uc(l)}</td><td class="num">${App.uc(l.cost)}</td></tr>`).join('')
                : '<tr class="muted"><th scope="row">بقية المكونات</th><td colspan="2">لا توجد</td><td class="num">—</td></tr>'}
              ${bad.map((l) => `<tr class="row-error"><th scope="row">${esc(l.name)}</th><td colspan="3">⚠ ${esc(l.error)}</td></tr>`).join('')}
              <tr><th scope="row">تكلفة التشغيل الإضافية</th><td colspan="2" class="muted">${C.isNum(r.opCost) ? 'مُدخلة في الوصفة' : 'غير مُدخلة'}</td><td class="num">${F.money(cost.opCost)}</td></tr>
            </tbody>
            <tfoot><tr><th scope="row">التكلفة الإجمالية للكوب</th><td colspan="2"></td><td class="num total">${cost.ok ? F.money(cost.total) : '—'}</td></tr></tfoot>
          </table></div>
          ${cost.ok ? `<p class="muted small">البن ${F.money(cost.coffee.cost)} + الماء والثلج ${F.money(cost.brewTotal)} + المكونات ${F.money(cost.componentsTotal)} + التشغيل ${F.money(cost.opCost)}.</p>` : ''}
          ${uncosted.length ? `<p class="cell-warn">${uncosted.join(' و')} غير محتسب${uncosted.length > 1 ? 'ين' : ''} في التكلفة. لاحتسابه أضف منتجًا من تصنيف «${uncosted.length > 1 ? 'ماء التحضير» و«ثلج' : uncosted[0] === 'الثلج' ? 'ثلج' : 'ماء التحضير'}» واربطه في الوصفة.</p>` : ''}
        </section>
        <div class="stack">
          <section class="panel outputs"><h2 class="panel-title">التحضير</h2>${cost.brew ? App.brewSummaryHtml(cost.brew) : `<p class="muted">${esc(App.brewLabel(r))} · لا يوجد ريشيو أساسي في الوصفة، فلا تُحسب كمية الماء.</p>`}</section>
          <section class="panel outputs"><h2 class="panel-title">سعر البيع والربحية</h2>${profitHtml(cost, pr)}</section>
        </div>
      </div>
      ${U.note('النتيجة تشمل فقط التكاليف التي أدخلتها. لا يدخل فيها الإيجار أو الرواتب أو غيرها إلا ما تضيفه كتكلفة تشغيل.', 'info')}
      ${U.note('لا يوجد نظام ضرائب في هذه النسخة: أدخل أسعار الشراء وأسعار البيع على أساس ضريبي واحد (كلها شاملة الضريبة أو كلها دونها).', 'info')}
      ${U.formula('المعادلات', `<p>تكلفة البن للكوب = جرعة البن × تكلفة غرام البن</p>
        <p>تكلفة الماء أو الثلج = الكمية بالغرام × تكلفة الوحدة للمنتج المرتبط (1 غ = 1 مل)</p>
        <p>تكلفة المكوّن = الكمية × تكلفة الوحدة الأساسية</p>
        <p>تكلفة الكوب = البن + الماء والثلج المرتبطان + بقية المكونات + تكلفة التشغيل</p>`)}
      <div class="row-actions">${U.exportButtons('cost-csv', 'تصدير التفصيل CSV')}</div>`;

    U.$('#co-recipe').onchange = (e) => { st.recipeId = e.target.value; App.saveCalc(); App.render(); };
    U.$('#co-edit').onclick = () => App.openRecipeEditor(App.recipe(r.id));
  }

  function profitHtml(cost, pr) {
    if (!cost.ok) return '<p class="muted">تظهر الربحية بعد اكتمال حساب التكلفة.</p>';
    if (!pr.hasPrice) return '<p class="muted">لم يُدخل سعر بيع لهذه الوصفة. أضفه من «تعديل الوصفة» لحساب الفرق والهامش.</p>';
    return `${result('سعر البيع', F.money(pr.price))}
      ${result('التكلفة المحسوبة', F.money(pr.cost))}
      ${result('الفرق قبل المصاريف غير المحتسبة', `<span class="${pr.diff < 0 ? 'neg' : ''}">${F.money(pr.diff)}</span>`, { hl: true, sub: 'ليس صافي ربح' })}
      ${result('هامش الربح', pr.margin === null ? 'غير متاح (سعر البيع صفر)' : F.pct(pr.margin, 1), { sub: 'الفرق ÷ سعر البيع' })}
      ${result('نسبة الزيادة على التكلفة', pr.markup === null ? 'غير متاح (التكلفة صفر)' : F.pct(pr.markup, 1), { sub: 'الفرق ÷ التكلفة' })}
      <p class="hint">الهامش يقيس نصيب الفرق من سعر البيع، والزيادة تقيسه منسوبًا للتكلفة. كوب تكلفته 2.5 ويباع بـ10: الهامش 75% والزيادة 300%.</p>`;
  }

  App.exporters['cost-csv'] = () => {
    const r = App.recipe(App.calc.cost.recipeId) || App.data.recipes[0];
    if (!r) return null;
    const c = C.recipeCost(r, App.data.products);
    const rows = [['نوع التحضير', App.brewLabel(r), '', '', '', '']];
    if (c.brew) {
      rows.push(['الريشيو الأساسي', '1:' + c.brew.ratio, '', '', '', '']);
      rows.push(['الريشيو الإجمالي الفعلي', '1:' + c.brew.effectiveRatio, '', '', '', '']);
    }
    if (c.coffee) rows.push(['البن', c.coffee.product.name, r.dose, 'غرام', c.coffee.unitCost, c.coffee.cost]);
    [c.water, c.ice].forEach((l) => {
      if (l) rows.push([l.label, l.linked ? l.name : 'غير مرتبط بمنتج', l.grams, 'غرام', l.unitCost, !l.linked ? 'غير محتسب' : l.ok ? l.cost : l.error]);
    });
    c.lines.forEach((l) => rows.push([App.catLabel(l.category), l.name, l.qty, App.unitLabel(l.unit), l.unitCost, l.ok ? l.cost : l.error]));
    rows.push(['تكلفة التشغيل', '', '', '', '', c.opCost]);
    rows.push(['الإجمالي', r.name, '', '', '', c.ok ? c.total : 'غير مكتمل']);
    const pr = c.ok ? C.profitability(r.price, c.total) : { hasPrice: false };
    if (pr.hasPrice) {
      rows.push(['سعر البيع', '', '', '', '', pr.price]);
      rows.push(['الفرق قبل المصاريف غير المحتسبة', '', '', '', '', pr.diff]);
      rows.push(['هامش الربح', '', '', '', '', pr.margin === null ? '' : pr.margin]);
      rows.push(['نسبة الزيادة على التكلفة', '', '', '', '', pr.markup === null ? '' : pr.markup]);
    }
    return { filename: 'cup-cost-' + r.id + '.csv', mime: 'text/csv;charset=utf-8', text: M.toCSV(['البند', 'التفاصيل', 'الكمية', 'الوحدة', 'تكلفة الوحدة', 'التكلفة (ر.س)'], rows) };
  };

  /* ================= تخطيط الإنتاج ================= */
  let lastPlan = null;
  function renderPlan(main) {
    const st = App.calc.plan;
    const r = pickRecipe(st);
    if (!r) {
      main.innerHTML = `<header class="view-head"><div><h1>تخطيط الإنتاج</h1></div></header>${noRecipes()}`;
      return;
    }
    if (st.cups === undefined) st.cups = '100';

    main.innerHTML = `
      <header class="view-head"><div><h1>تخطيط الإنتاج</h1>
        <p class="lede">احتياج المواد لعدد أكواب مستهدف، والنقص مقارنة بالمخزون، وعدد العبوات المطلوب شراؤها.</p></div>
        <div class="head-actions">${clearBtn('pl-clear')}</div></header>
      <div class="panel inputs row">
        ${recipeSelect('pl-recipe', r.id)}
        ${U.field({ id: 'pl-cups', label: 'عدد الأكواب المستهدف', value: st.cups, mode: 'numeric', unit: 'كوب' })}
      </div>
      <div id="pl-out" aria-live="polite"></div>
      ${U.note('هذه الحاسبة للتخطيط فقط ولا تخصم من المخزون. لتحديث المخزون عدّل المنتج من قسم المنتجات.', 'info')}
      ${U.formula('المعادلات', `<p>البن المطلوب = عدد الأكواب × جرعة البن</p>
        <p>الماء الساخن المطلوب = عدد الأكواب × الماء الساخن للوصفة</p>
        <p>الثلج المطلوب = عدد الأكواب × الثلج للوصفة</p>
        <p>النقص = الأكبر بين صفر و(المطلوب − المخزون)</p>
        <p>عبوات الشراء = تقريب (النقص ÷ محتوى العبوة) للأعلى</p>
        <p>مبلغ الشراء = عدد العبوات × سعر العبوة (إجمالي السعر ÷ عدد العبوات المشتراة)، دون المصاريف الإضافية.</p>`)}
      <div class="row-actions">${U.exportButtons('plan-csv', 'تصدير الخطة CSV')}</div>`;

    U.$('#pl-recipe').onchange = (e) => { st.recipeId = e.target.value; App.saveCalc(); App.render(); };
    U.$('#pl-clear').onclick = () => { App.calc.plan = { recipeId: st.recipeId, cups: '' }; App.saveCalc(); App.render(); };
    main.addEventListener('input', update);
    update();

    function update() {
      st.cups = U.$('#pl-cups').value;
      App.saveCalc();
      const cups = U.readNum('pl-cups', { required: true, gt: 0, int: true });
      const out = U.$('#pl-out');
      lastPlan = null;
      if (!cups.valid || cups.value === null) { out.innerHTML = '<div class="panel"><p class="muted">أدخل عددًا صحيحًا للأكواب لعرض الخطة.</p></div>'; return; }
      const plan = C.productionPlan(r, App.data.products, { cups: cups.value });
      if (!plan.ok) { out.innerHTML = errorBox(plan.errors); return; }
      lastPlan = { plan, recipe: r };
      const t = plan.totals;
      const iced = (r.brewType || 'hot') === 'iced';
      const unc = '<span class="tag unknown">غير محتسب</span>';
      const stockCell = (i) => (!i.costed ? '—' : i.stockBase === null ? '<span class="tag unknown">غير محدد</span>' : F.qtyBase(i.stockBase, i.baseUnit));
      const shortCell = (i) => (!i.costed ? '—' : i.shortageBase === null ? '<span class="tag unknown">غير محدد</span>' : i.shortageBase > 0 ? `<span class="neg">${F.qtyBase(i.shortageBase, i.baseUnit)}</span>` : '<span class="tag ok">لا نقص</span>');
      const packsCell = (i) => (!i.costed ? '—' : i.packs === null ? `<span class="muted">إن لم يتوفر مخزون: ${F.count(i.packsIfNoStock)}</span>` : F.count(i.packs));
      out.innerHTML = `
        <div class="kpis">
          ${result('البن المطلوب', F.qtyBase(plan.coffeeG, 'g'), { hl: true, sub: F.count(plan.cups) + ' × ' + F.qty(r.dose, 'g') })}
          ${result('الماء الساخن المطلوب', plan.hotWaterG === null ? 'الوصفة دون ريشيو' : F.qtyBase(plan.hotWaterG, 'g'), { sub: App.brewLabel(r) })}
          ${iced ? result('الثلج المطلوب', F.qtyBase(plan.iceG, 'g'), { sub: 'جزء من الوصفة' }) : ''}
        </div>
        <section class="panel"><h2 class="panel-title">المواد والمشتريات لـ ${F.count(plan.cups)} كوب</h2>
        <div class="table-wrap"><table class="data-table plan cards-on-mobile">
          <thead><tr><th>المادة</th><th>للكوب</th><th>المطلوب</th><th>تكلفة المستهلك</th><th>المخزون</th><th>النقص</th><th>محتوى العبوة</th><th>العبوات المطلوبة</th><th>سعر العبوة المستخدم</th><th>مبلغ الشراء</th></tr></thead>
          <tbody>${plan.items.map((i) => `<tr class="${i.costed ? '' : 'muted'}">
            <td data-label="المادة"><strong>${esc(i.name)}</strong> <span class="badge cat-${i.category}">${App.catLabel(i.category)}</span></td>
            <td data-label="للكوب" class="num">${F.qty(i.perCupBase, i.baseUnit, 3)}</td>
            <td data-label="المطلوب" class="num strong">${F.qtyBase(i.requiredBase, i.baseUnit)}</td>
            <td data-label="تكلفة المستهلك" class="num">${i.costed ? F.money(i.consumedCost) : unc}</td>
            <td data-label="المخزون" class="num">${stockCell(i)}</td>
            <td data-label="النقص" class="num">${shortCell(i)}</td>
            <td data-label="محتوى العبوة" class="num">${i.costed ? F.qtyBase(i.packQtyBase, i.baseUnit) : '—'}</td>
            <td data-label="العبوات المطلوبة" class="num strong">${packsCell(i)}</td>
            <td data-label="سعر العبوة المستخدم" class="num">${i.costed ? F.money(i.packPrice) : '—'}${i.packExtra > 0 ? `<div class="sub">+ ${F.money(i.packExtra)} مصاريف سابقة للعبوة، غير مضافة</div>` : ''}</td>
            <td data-label="مبلغ الشراء" class="num">${!i.costed ? '—' : i.purchaseCost === null ? '<span class="tag unknown">غير محدد</span>' : F.money(i.purchaseCost)}</td>
          </tr>`).join('')}</tbody></table></div></section>
        <section class="panel totals"><h2 class="panel-title">الإجماليات</h2>
          <div class="totals-grid">
            <div class="tot-block"><h3>تكلفة الاستهلاك</h3>
              ${result('تكلفة المواد المستهلكة', F.money(t.materials), { sub: 'البن والمكونات' + (t.uncosted.length ? '، دون ' + t.uncosted.join(' و') + ' (غير محتسب)' : ' والماء والثلج المرتبطة') })}
              ${result('تكلفة التشغيل للكمية', F.money(t.opTotal))}
              ${result('إجمالي تكلفة الإنتاج', F.money(t.production), { hl: true })}
            </div>
            <div class="tot-block"><h3>مبلغ الشراء</h3>
              ${result('شراء عبوات كاملة لتغطية النقص', F.money(t.purchase), { hl: true, sub: 'عبوات كاملة، فقد يزيد عن تكلفة الاستهلاك' })}
              ${t.unknownStockCount ? `<p class="cell-warn">${t.unknownStockCount} ${t.unknownStockCount === 1 ? 'مادة مخزونها' : 'مواد مخزونها'} غير محدد، فلم تدخل في مبلغ الشراء. أدخل المخزون في المنتجات لحساب نقصها.</p>` : ''}
              ${t.extrasIfRepeated > 0 ? `<p class="hint">إذا تكررت مصاريف الشراء الإضافية بالنسبة نفسها: + ${F.money(t.extrasIfRepeated)} تقريبًا.</p>` : ''}
            </div>
          </div>
        </section>`;
    }
  }

  App.exporters['plan-csv'] = () => {
    if (!lastPlan) return null;
    const { plan, recipe } = lastPlan;
    const u = (x) => (x === null ? 'غير محدد' : x);
    const rows = plan.items.map((i) => [i.name, App.catLabel(i.category), i.perCupBase, i.requiredBase, C.UNITS[i.baseUnit].label,
      i.costed ? i.unitCost : 'غير محتسب', i.costed ? i.consumedCost : 'غير محتسب', i.costed ? u(i.stockBase) : '', i.costed ? u(i.shortageBase) : '',
      i.costed ? i.packQtyBase : '', i.costed ? u(i.packs) : '', i.costed ? i.packPrice : '', i.costed ? i.packExtra : '', i.costed ? u(i.purchaseCost) : '']);
    rows.push([]);
    rows.push(['الوصفة', recipe.name, 'نوع التحضير', App.brewLabel(recipe), 'عدد الأكواب', plan.cups]);
    rows.push(['البن المطلوب (غ)', plan.coffeeG]);
    rows.push(['الماء الساخن المطلوب (غ)', plan.hotWaterG === null ? '' : plan.hotWaterG]);
    rows.push(['الثلج المطلوب (غ)', plan.iceG === null ? '' : plan.iceG]);
    rows.push(['تكلفة المواد المستهلكة', plan.totals.materials]);
    rows.push(['تكلفة التشغيل', plan.totals.opTotal]);
    rows.push(['إجمالي تكلفة الإنتاج', plan.totals.production]);
    rows.push(['مبلغ شراء العبوات (للمعروف مخزونه)', plan.totals.purchase]);
    return { filename: 'production-plan-' + recipe.id + '-' + plan.cups + '.csv', mime: 'text/csv;charset=utf-8',
      text: M.toCSV(['المادة', 'التصنيف', 'للكوب', 'المطلوب', 'الوحدة', 'تكلفة الوحدة', 'تكلفة المستهلك', 'المخزون', 'النقص', 'محتوى العبوة', 'العبوات المطلوبة', 'سعر العبوة', 'مصاريف إضافية للعبوة (سابقة)', 'مبلغ الشراء'], rows) };
  };

  App.views.ratio = { render: renderRatio };
  App.views.yield = { render: renderYield };
  App.views.cost = { render: renderCost };
  App.views.plan = { render: renderPlan };
})(typeof self !== 'undefined' ? self : this);
