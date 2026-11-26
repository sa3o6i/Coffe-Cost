const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../js/model.js');

test('نسخة احتياطية سليمة تمر بالتحقق وتعود كما هي', () => {
  const d = M.demoData();
  const payload = JSON.parse(JSON.stringify(M.exportPayload(d)));
  const v = M.validateBackup(payload);
  assert.equal(v.ok, true, v.errors.join('\n'));
  const n = M.normalize(payload);
  assert.deepEqual(n.products, d.products);
  assert.deepEqual(n.recipes, d.recipes);
});

test('رفض الملفات غير الصالحة', () => {
  assert.equal(M.validateBackup(null).ok, false);
  assert.equal(M.validateBackup([]).ok, false);
  assert.equal(M.validateBackup({ app: 'other', version: 1, products: [], recipes: [] }).ok, false);
  const d = M.exportPayload(M.demoData());
  assert.equal(M.validateBackup({ ...d, version: 99 }).ok, false);
  assert.equal(M.validateBackup({ ...d, products: [d.products[0], d.products[0]] }).ok, false);
  assert.equal(M.validateBackup({ ...d, products: [{ ...d.products[0], totalPrice: 'abc' }] }).ok, false);
  assert.equal(M.validateBackup({ ...d, products: [{ ...d.products[0], unit: 'oz' }] }).ok, false);
});

test('تحذير عند وصفات تشير إلى منتجات غير موجودة', () => {
  const d = M.exportPayload(M.demoData());
  const v = M.validateBackup({ ...d, products: d.products.slice(0, 1) });
  assert.equal(v.ok, true);
  assert.ok(v.warnings.length > 0);
});

test('الدمج يستبدل المعرفات المتطابقة ويضيف الجديدة', () => {
  const cur = M.demoData();
  const inc = M.exportPayload({
    products: [{ ...cur.products[0], totalPrice: 120 }, { ...cur.products[0], id: 'P099', name: 'جديد' }],
    recipes: [],
    settings: {},
  });
  const { data, stats } = M.mergeData(cur, inc);
  assert.equal(stats.productsReplaced, 1);
  assert.equal(stats.productsAdded, 1);
  assert.equal(data.products.find((p) => p.id === 'P001').totalPrice, 120);
  assert.equal(data.products.length, cur.products.length + 1);
  assert.equal(data.recipes.length, cur.recipes.length);
});

test('nextId يولد رمزًا فريدًا', () => {
  assert.equal(M.nextId('P', [{ id: 'P001' }, { id: 'P006' }]), 'P007');
  assert.equal(M.nextId('R', []), 'R001');
});

test('CSV: BOM وتهريب الفواصل والاقتباس', () => {
  const s = M.toCSV(['a', 'b'], [['x,y', 'قال "مرحبا"']]);
  assert.ok(s.startsWith('﻿'));
  assert.ok(s.includes('"x,y"'));
  assert.ok(s.includes('"قال ""مرحبا"""'));
});

test('ترحيل نسخة قديمة فيها هدر: تُحذف خصائص الهدر وتبقى بقية البيانات', () => {
  const old = {
    app: 'coffee-cost', version: 1,
    products: [{ id: 'P001', name: 'بن', category: 'coffee', packs: 1, packSize: 1, unit: 'kg', totalPrice: 100, extraCost: 0 }],
    recipes: [{ id: 'R001', name: 'قديمة', coffeeId: 'P001', dose: 16, ratio: 16, waste: 0.04, price: 10, opCost: null, components: [] }],
    settings: { defaultWaste: 0.05, unitCostDecimals: 6 },
  };
  const v = M.validateBackup(old);
  assert.equal(v.ok, true, v.errors.join('\n'));
  const n = M.normalize(old);
  const r = n.recipes[0];
  assert.equal('waste' in r, false);
  assert.equal('defaultWaste' in n.settings, false);
  assert.equal(n.settings.unitCostDecimals, 6);
  assert.equal(r.brewType, 'hot', 'الوصفة القديمة تُعتبر حارة');
  assert.equal(r.dose, 16);
  assert.equal(r.price, 10);
  const exported = JSON.stringify(M.exportPayload(n));
  assert.equal(/waste/i.test(exported), false, 'النسخة الجديدة دون حقول هدر');
  const merged = M.mergeData(M.demoData(), old).data;
  assert.equal(/waste/i.test(JSON.stringify(merged)), false);
});

test('نوع التحضير وتقسيم البارد يبقيان بعد التصدير والاستيراد', () => {
  const d = M.demoData();
  const back = M.normalize(JSON.parse(JSON.stringify(M.exportPayload(d))));
  const iced = back.recipes.find((r) => r.brewType === 'iced');
  assert.equal(iced.icedSplit, '50-60');
  assert.equal(iced.iceProductId, 'P007');
  assert.equal(M.validateBackup({ ...M.exportPayload(d), recipes: [{ ...d.recipes[0], icedSplit: '60-40' }] }).ok, false);
});

test('المزامنة: لا يُرفع إلا ما تغيّر، ويُحذف ما أُزيل', () => {
  const d = M.demoData();
  const prev = M.snapshotMap(d.products);
  assert.equal(M.diffById(prev, d.products).upserts.length, 0, 'لا تغيير = لا رفع');
  const changed = d.products.map((p) => (p.id === 'P002' ? { ...p, totalPrice: 130 } : p)).filter((p) => p.id !== 'P006');
  changed.push({ ...d.products[0], id: 'P099' });
  const r = M.diffById(prev, changed);
  assert.deepEqual(r.upserts.map((p) => p.id).sort(), ['P002', 'P099']);
  assert.deepEqual(r.deletes, ['P006']);
  assert.equal(M.diffById(r.next, changed).upserts.length, 0);
});

test('الأمان: حماية CSV من حقن الصيغ', () => {
  const s = M.toCSV(['x'], [['=HYPERLINK("http://evil")'], ['+1'], ['@SUM(A1)'], [-5], ['بن عادي']]);
  assert.ok(s.includes(`"'=HYPERLINK(""http://evil"")"`));
  assert.ok(s.includes("'+1") && s.includes("'@SUM(A1)"));
  assert.ok(s.includes('\r\n-5\r\n'), 'الأرقام السالبة تبقى أرقامًا');
});

test('الأمان: الاستيراد يقبل الحقول المعروفة فقط ويتجاهل __proto__', () => {
  const raw = JSON.parse(`{"app":"coffee-cost","version":2,"products":[{"id":"P1","name":"بن","category":"coffee","packs":1,"packSize":1,"unit":"kg","totalPrice":100,"evil":"<img src=x>","__proto__":{"polluted":true}}],"recipes":[],"settings":{"unitCostDecimals":99,"x":1}}`);
  assert.equal(M.validateBackup(raw).ok, true);
  const n = M.normalize(raw);
  assert.equal('evil' in n.products[0], false);
  assert.equal(n.products[0].polluted, undefined);
  assert.equal({}.polluted, undefined);
  assert.equal(n.settings.unitCostDecimals, 4, 'قيمة إعداد غير صالحة تعود للافتراضي');
  assert.equal('x' in n.settings, false);
});
