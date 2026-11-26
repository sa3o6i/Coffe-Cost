// اختبارات الحسابات: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/calc.js');
const M = require('../js/model.js');
const F = require('../js/format.js');

const close = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg || ''} expected ${b}, got ${a}`);

const coffee = { id: 'P1', name: 'بن', category: 'coffee', packs: 1, packSize: 1, unit: 'kg', totalPrice: 100, extraCost: 0 };
const cups = { id: 'P2', name: 'أكواب', category: 'cup', packs: 1, packSize: 500, unit: 'pc', totalPrice: 120 };

test('قراءة الأرقام العربية والإنجليزية', () => {
  assert.equal(C.parseNumber('١٥٫٥'), 15.5);
  assert.equal(C.parseNumber('15.5'), 15.5);
  assert.equal(C.parseNumber('15,5'), 15.5);
  assert.equal(C.parseNumber('۲۰'), 20);
  assert.equal(C.parseNumber(''), null);
  assert.ok(Number.isNaN(C.parseNumber('abc')));
  assert.equal(C.parseNumber('-3'), -3);
  assert.equal(C.parseRatio('1:15.5'), 15.5);
  assert.equal(C.parseRatio('١:١٦'), 16);
  assert.equal(C.parseRatio('16'), 16);
});

test('الحار: 20 غ × 1:15 = 300 غ ماء ساخن دون ثلج', () => {
  const b = C.brewSplit(20, 15, 'hot');
  assert.equal(b.baseWater, 300);
  assert.equal(b.hotWater, 300);
  assert.equal(b.ice, 0);
  assert.equal(b.effectiveRatio, 15);
  close(C.brewSplit(20, 15.5, 'hot').hotWater, 310);
  assert.equal(F.ratio(15.5), '1:15.5');
});

test('بارد 50/50: 20 غ × 1:15 = 150 ماء + 150 ثلج، والريشيو الفعلي 1:15', () => {
  const b = C.brewSplit(20, 15, 'iced', '50-50');
  close(b.hotWater, 150);
  close(b.ice, 150);
  close(b.total, 300);
  close(b.effectiveRatio, 15);
});

test('بارد 50/60: 20 غ × 1:15 = 150 ماء + 180 ثلج = 330، والريشيو الفعلي 1:16.5', () => {
  const b = C.brewSplit(20, 15, 'iced', '50-60');
  close(b.baseWater, 300);
  close(b.hotWater, 150);
  close(b.ice, 180);
  close(b.total, 330);
  close(b.effectiveRatio, 16.5);
  assert.equal(b.ratio, 15, 'الريشيو الأساسي لا يتغير');
  assert.equal(F.ratio(b.effectiveRatio), '1:16.5');
});

test('بارد 50/60: 20 غ × 1:16 = 160 ماء + 192 ثلج، والريشيو الفعلي 1:17.6', () => {
  const b = C.brewSplit(20, 16, 'iced', '50-60');
  close(b.hotWater, 160);
  close(b.ice, 192);
  close(b.effectiveRatio, 17.6);
  assert.equal(F.ratio(b.effectiveRatio), '1:17.6');
});

test('الحساب العكسي من إجمالي الماء والثلج', () => {
  close(C.doseFromTotal(300, 15, 'hot').dose, 20);
  const a = C.doseFromTotal(300, 15, 'iced', '50-50');
  close(a.baseWater, 300);
  close(a.dose, 20);
  const b = C.doseFromTotal(330, 15, 'iced', '50-60');
  close(b.baseWater, 300); // 330 ÷ 1.10
  close(b.dose, 20);
  close(b.ice, 180);
  assert.equal(C.doseFromTotal(0, 15, 'hot').ok, false);
  assert.equal(C.doseFromTotal(300, 0, 'hot').ok, false);
});

test('استخراج الريشيو الإجمالي الفعلي', () => {
  assert.equal(C.effectiveRatioFrom(20, 320).effectiveRatio, 16);
  close(C.effectiveRatioFrom(20, 150, 180).effectiveRatio, 16.5);
  close(C.baseRatioFor(20, 330, 'iced', '50-60'), 15);
  assert.equal(C.effectiveRatioFrom(0, 300).ok, false);
  assert.equal(C.effectiveRatioFrom(20, 150, -1).ok, false);
});

test('مدخلات غير صالحة للتحضير', () => {
  assert.equal(C.brewSplit(0, 15, 'hot').ok, false);
  assert.equal(C.brewSplit(20, -1, 'hot').ok, false);
  assert.equal(C.brewSplit(20, 15, 'iced', '60-40').ok, false, 'إعداد 60/40 محذوف');
  assert.equal(C.ICED_SPLITS['60-40'], undefined);
});

test('المضاعفة تحفظ النسبة', () => {
  const s = C.scaleBrew(C.brewSplit(20, 15, 'iced', '50-60'), 2);
  assert.equal(s.coffee, 40);
  close(s.hotWater, 300);
  close(s.ice, 360);
});

test('تكلفة الوحدة من المشتريات', () => {
  close(C.productMetrics(cups).unitCost, 0.24, 'كوب');
  close(C.productMetrics(coffee).unitCost, 0.1, 'غرام بن');
  const withExtra = C.productMetrics({ ...coffee, packs: 2, totalPrice: 160, extraCost: 10 });
  assert.equal(withExtra.totalQtyBase, 2000);
  assert.equal(withExtra.totalCost, 170);
  close(withExtra.unitCost, 0.085);
  assert.equal(withExtra.packPrice, 80);
  assert.equal(withExtra.packExtra, 5);
});

test('تحقق المنتجات: سالب، كسري، وحدة غير متوافقة، سعر مفقود', () => {
  assert.equal(C.productMetrics({ ...cups, totalPrice: -1 }).ok, false);
  assert.equal(C.productMetrics({ ...cups, packs: 1.5 }).ok, false);
  assert.equal(C.productMetrics({ ...coffee, unit: 'pc' }).ok, false);
  assert.equal(C.productMetrics({ ...cups, unit: 'g' }).ok, false);
  assert.equal(C.productMetrics({ ...cups, totalPrice: null }).ok, false);
});

test('إنتاجية البن: 1000 غ بجرعة 20 = 50 كوبًا دون متبقٍ', () => {
  const y = C.coffeeYield(1000, 20);
  assert.equal(y.theoretical, 50);
  assert.equal(y.full, 50);
  assert.equal(y.remainder, 0);
});

test('إنتاجية البن: 1000 غ بجرعة 16 = 62.5 نظريًا، 62 كاملًا، 8 غ متبقية', () => {
  const y = C.coffeeYield(1000, 16);
  assert.equal(y.theoretical, 62.5);
  assert.equal(y.full, 62);
  assert.equal(y.remainder, 8);
  assert.equal(C.coffeeYield(1000, 0).ok, false);
  assert.equal(C.coffeeYield(-5, 16).ok, false);
});

test('تكلفة الكوب: 20 غ بن (100 ر.س/كغ) + كوب 0.24 = 2.24', () => {
  const r = { id: 'R1', name: 'اختبار', coffeeId: 'P1', dose: 20, components: [{ productId: 'P2', qty: 1, unit: 'pc' }] };
  const c = C.recipeCost(r, [coffee, cups]);
  assert.equal(c.ok, true);
  close(c.coffee.cost, 2);
  close(c.groups.cup, 0.24);
  close(c.total, 2.24);
});

test('تكلفة البن للكوب = الجرعة × تكلفة الغرام، دون أي معامل إضافي', () => {
  const r = { id: 'R1', name: 'x', coffeeId: 'P1', dose: 20, opCost: 0.5, components: [{ productId: 'P2', qty: 1, unit: 'pc' }] };
  const c = C.recipeCost(r, [coffee, cups]);
  close(c.coffee.cost, 2);
  close(c.total, 2 + 0.24 + 0.5);
});

test('تكلفة الماء والثلج: تُحتسب عند ربطهما بمنتج، وإلا تُترك غير محتسبة', () => {
  const ice = { id: 'P7', name: 'ثلج', category: 'ice', packs: 1, packSize: 3, unit: 'kg', totalPrice: 6 };
  const water = { id: 'P8', name: 'ماء', category: 'water', packs: 1, packSize: 10, unit: 'l', totalPrice: 5 };
  const base = { id: 'R', name: 'بارد', coffeeId: 'P1', dose: 20, ratio: 15, brewType: 'iced', icedSplit: '50-60', components: [] };
  const unlinked = C.recipeCost(base, [coffee]);
  assert.equal(unlinked.ok, true);
  assert.equal(unlinked.water.linked, false);
  assert.equal(unlinked.ice.linked, false);
  close(unlinked.total, 2);
  const linked = C.recipeCost({ ...base, iceProductId: 'P7', waterProductId: 'P8' }, [coffee, ice, water]);
  close(linked.ice.cost, 180 * 0.002); // 6 ر.س ÷ 3000 غ
  close(linked.water.cost, 150 * 0.0005); // 1 غ = 1 مل
  close(linked.total, 2 + 0.36 + 0.075);
  // منع الاحتساب مرتين: الثلج لا يُقبل كمكوّن
  const dup = C.recipeCost({ ...base, iceProductId: 'P7', components: [{ productId: 'P7', qty: 180, unit: 'g' }] }, [coffee, ice]);
  assert.equal(dup.ok, false);
  // منتج مربوط محذوف لا يُعامل كمجاني
  assert.equal(C.recipeCost({ ...base, iceProductId: 'GONE' }, [coffee]).ok, false);
});

test('الوصفة الباردة تحتاج ريشيو أساسيًا', () => {
  const r = { id: 'R', name: 'x', coffeeId: 'P1', dose: 20, brewType: 'iced', icedSplit: '50-50', components: [] };
  assert.equal(C.recipeCost(r, [coffee]).ok, false);
  assert.equal(C.recipeCost({ ...r, brewType: 'hot' }, [coffee]).ok, true);
});

test('مكوّن مفقود أو بن كمكوّن أو وحدة غير متوافقة: لا يُحتسب مجانًا', () => {
  const base = { id: 'R1', name: 'x', coffeeId: 'P1', dose: 20 };
  assert.equal(C.recipeCost({ ...base, components: [{ productId: 'NOPE', qty: 1, unit: 'pc' }] }, [coffee]).ok, false);
  assert.equal(C.recipeCost({ ...base, components: [{ productId: 'P1', qty: 1, unit: 'g' }] }, [coffee]).ok, false);
  assert.equal(C.recipeCost({ ...base, components: [{ productId: 'P2', qty: 1, unit: 'g' }] }, [coffee, cups]).ok, false);
  assert.equal(C.recipeCost({ ...base, coffeeId: 'GONE', components: [] }, [coffee]).ok, false);
});

test('تحويل وحدات المكوّن: 0.15 لتر حليب = 150 مل', () => {
  const milk = { id: 'P6', name: 'حليب', category: 'milk', packs: 6, packSize: 1, unit: 'l', totalPrice: 39 };
  const r = { id: 'R', name: 'x', coffeeId: 'P1', dose: 18, components: [{ productId: 'P6', qty: 0.15, unit: 'l' }] };
  const c = C.recipeCost(r, [coffee, milk]);
  close(c.lines[0].qtyBase, 150);
  close(c.lines[0].cost, 150 * (39 / 6000));
});

test('تحديث سعر المنتج ينعكس على تكلفة الوصفة', () => {
  const r = { id: 'R', name: 'x', coffeeId: 'P1', dose: 20, components: [] };
  close(C.recipeCost(r, [coffee]).total, 2);
  close(C.recipeCost(r, [{ ...coffee, totalPrice: 150 }]).total, 3);
});

test('الربحية: هامش وزيادة وحالات الصفر', () => {
  const p = C.profitability(10, 2.5);
  close(p.diff, 7.5);
  close(p.margin, 0.75);
  close(p.markup, 3);
  const z = C.profitability(0, 2);
  assert.equal(z.margin, null);
  close(z.diff, -2);
  assert.equal(C.profitability(5, 0).markup, null);
  assert.equal(C.profitability(null, 2).hasPrice, false);
});

test('تخطيط الإنتاج: 100 كوب × 20 غ = 2000 غ، والعبوات للأعلى', () => {
  const r = { id: 'R', name: 'x', coffeeId: 'P1', dose: 20, components: [{ productId: 'P2', qty: 1, unit: 'pc' }] };
  const prod = [{ ...coffee, stockQty: 800, stockUnit: 'g' }, cups];
  const plan = C.productionPlan(r, prod, { cups: 100 });
  assert.equal(plan.ok, true);
  assert.equal(plan.coffeeG, 2000);
  const c = plan.items[0];
  assert.equal(c.shortageBase, 1200);
  assert.equal(c.packs, 2);
  assert.equal(c.purchaseCost, 200);
  close(plan.totals.materials, 200 + 24);
  const cupItem = plan.items.find((i) => i.productId === 'P2');
  assert.equal(cupItem.stockBase, null);
  assert.equal(cupItem.shortageBase, null);
  assert.equal(cupItem.packs, null);
  assert.equal(cupItem.packsIfNoStock, 1);
  assert.equal(plan.totals.unknownStockCount, 1);
  assert.equal(C.productionPlan(r, prod, { cups: 2.5 }).ok, false);
});

test('تخطيط 10 أكواب بارد 50/60 بجرعة 20 وريشيو 1:15 = 200 غ بن + 1500 ماء + 1800 ثلج', () => {
  const r = { id: 'R', name: 'بارد', coffeeId: 'P1', dose: 20, ratio: 15, brewType: 'iced', icedSplit: '50-60', components: [] };
  const plan = C.productionPlan(r, [coffee], { cups: 10 });
  assert.equal(plan.ok, true);
  close(plan.coffeeG, 200);
  close(plan.hotWaterG, 1500);
  close(plan.iceG, 1800);
  const ice = plan.items.find((i) => i.kind === 'ice');
  assert.equal(ice.costed, false);
  close(ice.requiredBase, 1800);
  assert.deepEqual(plan.totals.uncosted, ['الماء الساخن', 'الثلج']);
  assert.equal(plan.totals.unknownStockCount, 1); // البن فقط، لا الماء والثلج غير المربوطين
});

test('الملخص: أكواب الكيلو للبيانات التجريبية', () => {
  const d = M.demoData();
  const s = d.recipes.map((r) => C.recipeSummary(r, d.products));
  assert.equal(s[0].cupsPerKg, 50);
  assert.equal(s[1].cupsPerKg, 62);
  close(s[0].cost, 2 + 0.24 + 0.12 + 0.25);
  close(s[2].cost, 2 + 0.36 + 0.24 + 0.12 + 0.25); // V60 بارد مع ثلج مربوط
  assert.equal(s[2].brewType, 'iced');
});

test('التنسيق: لا NaN ولا Infinity', () => {
  assert.equal(F.money(NaN), '—');
  assert.equal(F.money(Infinity), '—');
  assert.equal(F.money(2.236), '2.24 ر.س');
  assert.equal(F.unitCost(0.24), '0.24 ر.س');
  assert.equal(F.unitCost(0.0065, 6), '0.0065 ر.س');
  assert.equal(F.pct(0.04), '4%');
});
