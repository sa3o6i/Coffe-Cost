/* لوحة الملخص */
(function (root) {
  'use strict';
  const C = root.CoffeeCalc, F = root.CoffeeFormat, U = root.UI, App = root.App;
  const { esc } = U;

  function render(main) {
    const rows = App.data.recipes.map((r) => C.recipeSummary(r, App.data.products));
    const badProducts = App.data.products.filter((p) => !C.productMetrics(p).ok);
    const badRecipes = rows.filter((r) => !r.ok);
    const losing = rows.filter((r) => r.profit.hasPrice && r.profit.diff < 0);

    main.innerHTML = `
      <header class="view-head"><div><h1>الملخص</h1>
        <p class="lede">${App.data.products.length} منتج · ${App.data.recipes.length} وصفة. كل الأرقام محسوبة من أحدث الأسعار المحفوظة.</p></div></header>
      <nav class="quick" aria-label="وصول سريع">
        <a href="#products" data-go="products" data-open="product" class="quick-btn"><span class="q-icon" aria-hidden="true">+</span>إضافة منتج</a>
        <a href="#recipes" data-go="recipes" data-open="recipe" class="quick-btn"><span class="q-icon" aria-hidden="true">+</span>إضافة وصفة</a>
        <a href="#ratio" data-go="ratio" class="quick-btn"><span class="q-icon" aria-hidden="true">÷</span>حساب الريشيو</a>
        <a href="#plan" data-go="plan" class="quick-btn"><span class="q-icon" aria-hidden="true">≡</span>تخطيط دفعة إنتاج</a>
      </nav>
      ${badProducts.length || badRecipes.length || losing.length ? `<section class="alerts">
        ${badProducts.length ? U.note(`⚠ ${badProducts.length} منتج ببيانات ناقصة: ${badProducts.map((p) => esc(p.name || p.id)).join('، ')}. <a href="#products">راجع المنتجات</a>`, 'warn') : ''}
        ${badRecipes.length ? U.note(`⚠ ${badRecipes.length} وصفة تحتاج مراجعة ولم تُحسب تكلفتها: ${badRecipes.map((r) => esc(r.name)).join('، ')}. <a href="#recipes">راجع الوصفات</a>`, 'warn') : ''}
        ${losing.length ? U.note(`⚠ سعر البيع أقل من التكلفة في: ${losing.map((r) => esc(r.name)).join('، ')}.`, 'warn') : ''}
      </section>` : ''}
      ${rows.length === 0 ? `<div class="empty"><p>لا توجد وصفات محفوظة.</p><p>أضف البن والمستلزمات في المنتجات، ثم أنشئ أول وصفة.</p></div>` : `
      <section class="panel"><h2 class="panel-title">الوصفات</h2>
      <div class="table-wrap"><table class="data-table summary cards-on-mobile">
        <thead><tr><th>الوصفة</th><th>التحضير</th><th>الجرعة</th><th>الماء الساخن + الثلج</th><th>أكواب من الكيلو</th><th>تكلفة الكوب</th><th>سعر البيع</th><th>الفرق قبل المصاريف غير المحتسبة</th><th>هامش الربح</th><th><span class="sr">إجراءات</span></th></tr></thead>
        <tbody>${rows.map((s) => {
          const r = App.recipe(s.id);
          return `<tr class="${s.ok ? '' : 'row-error'}">
            <td data-label="الوصفة" class="name-cell"><strong>${esc(s.name)}</strong> ${App.demoBadge(r)}${s.ok ? '' : `<div class="cell-err">⚠ ${esc(s.errors[0])}</div>`}</td>
            <td data-label="التحضير"><span class="badge brew-${esc(s.brewType)}">${esc(App.brewLabel(r))}</span></td>
            <td data-label="الجرعة" class="num">${F.qty(s.dose, 'g')}</td>
            <td data-label="الماء الساخن + الثلج" class="num">${s.brew ? F.qty(s.brew.hotWater, 'g') + (s.brewType === 'iced' ? ' + ' + F.qty(s.brew.ice, 'g') : '') : '—'}</td>
            <td data-label="أكواب من الكيلو" class="num">${F.count(s.cupsPerKg)}</td>
            <td data-label="تكلفة الكوب" class="num strong">${s.ok ? F.money(s.cost) : '—'}</td>
            <td data-label="سعر البيع" class="num">${s.price === null ? '<span class="muted">غير محدد</span>' : F.money(s.price)}</td>
            <td data-label="الفرق قبل المصاريف غير المحتسبة" class="num ${s.profit.hasPrice && s.profit.diff < 0 ? 'neg' : ''}">${s.profit.hasPrice ? F.money(s.profit.diff) : '—'}</td>
            <td data-label="هامش الربح" class="num">${marginCell(s.profit)}</td>
            <td class="actions-cell"><a class="btn small ghost" href="#cost" data-go="cost:${esc(s.id)}">التفصيل</a> <a class="btn small ghost" href="#plan" data-go="plan:${esc(s.id)}">تخطيط</a></td>
          </tr>`;
        }).join('')}</tbody></table></div>
        <p class="hint">«الفرق قبل المصاريف غير المحتسبة» ليس صافي ربح: لا يشمل الإيجار والرواتب إلا ما أدخلته كتكلفة تشغيل. أكواب الكيلو كاملة ومقرّبة للأسفل.</p>
        <div class="row-actions">${U.exportButtons('recipes-csv', 'تصدير الملخص CSV')}</div>
      </section>`}
      ${App.cloud ? U.note('بياناتكم مشتركة ومحفوظة على الإنترنت، وتظهر في أي جهاز تسجّلون الدخول منه. يمكنك أيضًا تصدير نسخة احتياطية JSON من <a href="#data">الإعدادات والنسخ</a>.', 'info') : U.note('بياناتك محفوظة في هذا المتصفح على هذا الجهاز فقط، ولا تتزامن مع أجهزة أخرى. صدّر نسخة احتياطية JSON من <a href="#data">الإعدادات والنسخ</a> بانتظام.', 'info')}
    `;
  }

  function marginCell(p) {
    if (!p.hasPrice) return '—';
    if (p.margin === null) return '<span class="muted">غير متاح</span>';
    const cls = p.margin < 0 ? 'neg' : p.margin < 0.5 ? 'mid' : 'good';
    return `<span class="pill ${cls}">${F.pct(p.margin, 1)}</span>`;
  }

  App.views.summary = { render };
})(typeof self !== 'undefined' ? self : this);
