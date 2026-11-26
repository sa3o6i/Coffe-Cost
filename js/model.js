/*
 * model.js — شكل البيانات، البيانات التجريبية، التحقق من النسخ الاحتياطية، الدمج، وبناء CSV.
 * لا يعتمد على الواجهة. يعمل في المتصفح (window.CoffeeModel) وفي Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./calc.js'));
  else root.CoffeeModel = factory(root.CoffeeCalc);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';

  const APP_ID = 'coffee-cost';
  const SCHEMA_VERSION = 2; // 2: نوع التحضير (حار/بارد) وإزالة الهدر

  const DEFAULT_SETTINGS = {
    unitCostDecimals: 4, // 4 أو 6
  };

  function today() {
    return new Date().toISOString().slice(0, 10);
  }

  function demoData() {
    const d = today();
    const P = (id, name, category, packs, packSize, unit, totalPrice, extraCost, stockQty, stockUnit) => ({
      id, name, category, packs, packSize, unit, totalPrice, extraCost, stockQty, stockUnit,
      notes: '', updatedAt: d, demo: true,
    });
    return {
      app: APP_ID,
      version: SCHEMA_VERSION,
      products: [
        P('P001', 'بن إثيوبي', 'coffee', 1, 1, 'kg', 100, 0, 1000, 'g'),
        P('P002', 'أكواب ورقية 8 أونص', 'cup', 1, 500, 'pc', 120, 0, 500, 'pc'),
        P('P003', 'أغطية أكواب', 'lid', 1, 500, 'pc', 60, 0, 300, 'pc'),
        P('P004', 'فلاتر V60', 'filter', 1, 100, 'pc', 25, 0, 40, 'pc'),
        P('P005', 'بن مزيج قهوة اليوم', 'coffee', 2, 1, 'kg', 160, 10, 1500, 'g'),
        P('P006', 'حليب طازج', 'milk', 6, 1, 'l', 39, 0, null, 'ml'),
        P('P007', 'ثلج مكعبات', 'ice', 1, 3, 'kg', 6, 0, null, 'g'),
      ],
      recipes: [
        {
          id: 'R001', name: 'V60', coffeeId: 'P001', dose: 20, ratio: 15, brewType: 'hot', icedSplit: '50-50',
          waterProductId: null, iceProductId: null, price: 15, opCost: null,
          notes: 'إعداد تشغيلي قابل للتعديل', updatedAt: d, demo: true,
          components: [
            { id: 'C1', productId: 'P002', qty: 1, unit: 'pc' },
            { id: 'C2', productId: 'P003', qty: 1, unit: 'pc' },
            { id: 'C3', productId: 'P004', qty: 1, unit: 'pc' },
          ],
        },
        {
          id: 'R002', name: 'قهوة اليوم', coffeeId: 'P005', dose: 16, ratio: 16, brewType: 'hot', icedSplit: '50-50',
          waterProductId: null, iceProductId: null, price: 10, opCost: null,
          notes: 'إعداد تشغيلي قابل للتعديل', updatedAt: d, demo: true,
          components: [
            { id: 'C1', productId: 'P002', qty: 1, unit: 'pc' },
            { id: 'C2', productId: 'P003', qty: 1, unit: 'pc' },
          ],
        },
        {
          id: 'R003', name: 'V60 بارد', coffeeId: 'P001', dose: 20, ratio: 15, brewType: 'iced', icedSplit: '50-60',
          waterProductId: null, iceProductId: 'P007', price: 16, opCost: null,
          notes: 'ماء ساخن فوق الثلج. الثلج مرتبط بمنتج فتُحتسب تكلفته، والماء غير مرتبط', updatedAt: d, demo: true,
          components: [
            { id: 'C1', productId: 'P002', qty: 1, unit: 'pc' },
            { id: 'C2', productId: 'P003', qty: 1, unit: 'pc' },
            { id: 'C3', productId: 'P004', qty: 1, unit: 'pc' },
          ],
        },
      ],
      settings: Object.assign({}, DEFAULT_SETTINGS),
    };
  }

  function emptyData() {
    return { app: APP_ID, version: SCHEMA_VERSION, products: [], recipes: [], settings: Object.assign({}, DEFAULT_SETTINGS) };
  }

  /** رمز تالٍ فريد مثل P007 */
  function nextId(prefix, items) {
    let max = 0;
    (items || []).forEach((it) => {
      const m = String(it.id || '').match(new RegExp('^' + prefix + '(\\d+)$'));
      if (m) max = Math.max(max, Number(m[1]));
    });
    let n = max + 1;
    const ids = new Set((items || []).map((i) => i.id));
    while (ids.has(prefix + String(n).padStart(3, '0'))) n++;
    return prefix + String(n).padStart(3, '0');
  }

  /* ---------- التحقق من النسخة الاحتياطية ---------- */
  const numOrNull = (v) => v === null || v === undefined || (typeof v === 'number' && Number.isFinite(v));

  function validateBackup(obj) {
    const errors = [];
    const warnings = [];
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { ok: false, errors: ['الملف ليس كائن JSON صالحًا'], warnings };
    if (obj.app !== APP_ID) errors.push('الملف ليس نسخة احتياطية من هذه الأداة');
    if (typeof obj.version !== 'number' || obj.version > SCHEMA_VERSION)
      errors.push('إصدار النسخة الاحتياطية غير مدعوم');
    if (!Array.isArray(obj.products)) errors.push('قائمة المنتجات مفقودة');
    if (!Array.isArray(obj.recipes)) errors.push('قائمة الوصفات مفقودة');
    if (errors.length) return { ok: false, errors, warnings };

    const pids = new Set();
    obj.products.forEach((p, i) => {
      const at = 'المنتج رقم ' + (i + 1);
      if (!p || typeof p !== 'object') return errors.push(at + ': بيانات غير صالحة');
      if (typeof p.id !== 'string' || !p.id) errors.push(at + ': معرف مفقود');
      else if (pids.has(p.id)) errors.push(at + ': معرف مكرر ' + p.id);
      else pids.add(p.id);
      if (typeof p.name !== 'string') errors.push(at + ': الاسم مفقود');
      if (p.notes != null && typeof p.notes !== 'string') errors.push(at + ': الملاحظات ليست نصًا');
      if (!C.CATEGORIES[p.category]) errors.push(at + ': تصنيف غير معروف');
      if (!C.UNITS[p.unit]) errors.push(at + ': وحدة غير معروفة');
      if (p.stockUnit != null && !C.UNITS[p.stockUnit]) errors.push(at + ': وحدة مخزون غير معروفة');
      ['packs', 'packSize', 'totalPrice', 'extraCost', 'stockQty'].forEach((k) => {
        if (!numOrNull(p[k])) errors.push(at + ': الحقل ' + k + ' ليس رقمًا');
      });
    });
    const rids = new Set();
    obj.recipes.forEach((r, i) => {
      const at = 'الوصفة رقم ' + (i + 1);
      if (!r || typeof r !== 'object') return errors.push(at + ': بيانات غير صالحة');
      if (typeof r.id !== 'string' || !r.id) errors.push(at + ': معرف مفقود');
      else if (rids.has(r.id)) errors.push(at + ': معرف مكرر ' + r.id);
      else rids.add(r.id);
      if (typeof r.name !== 'string') errors.push(at + ': الاسم مفقود');
      if (r.notes != null && typeof r.notes !== 'string') errors.push(at + ': الملاحظات ليست نصًا');
      ['dose', 'ratio', 'price', 'opCost'].forEach((k) => {
        if (!numOrNull(r[k])) errors.push(at + ': الحقل ' + k + ' ليس رقمًا');
      });
      if (r.brewType != null && !C.BREW_TYPES[r.brewType]) errors.push(at + ': نوع تحضير غير معروف');
      if (r.icedSplit != null && !C.ICED_SPLITS[r.icedSplit]) errors.push(at + ': تقسيم بارد غير معروف');
      ['waterProductId', 'iceProductId'].forEach((k) => {
        if (r[k] != null && typeof r[k] !== 'string') errors.push(at + ': الحقل ' + k + ' غير صالح');
        else if (r[k] && !pids.has(r[k])) warnings.push(at + ' (' + r.name + '): المنتج ' + r[k] + ' غير موجود في الملف');
      });
      if (!Array.isArray(r.components)) errors.push(at + ': قائمة المكونات مفقودة');
      else
        r.components.forEach((c, j) => {
          if (!c || typeof c !== 'object' || typeof c.productId !== 'string' || !numOrNull(c.qty) || !C.UNITS[c.unit])
            errors.push(at + ': المكوّن رقم ' + (j + 1) + ' غير صالح');
        });
      if (r.coffeeId && !pids.has(r.coffeeId)) warnings.push(at + ' (' + r.name + '): البن ' + r.coffeeId + ' غير موجود في الملف');
      (r.components || []).forEach((c) => {
        if (c && c.productId && !pids.has(c.productId))
          warnings.push(at + ' (' + r.name + '): المكوّن ' + c.productId + ' غير موجود في الملف');
      });
    });
    if (obj.settings != null && typeof obj.settings !== 'object') errors.push('الإعدادات غير صالحة');
    return { ok: errors.length === 0, errors, warnings };
  }

  /*
   * الحقول المعروفة فقط تُقبل من التخزين والنسخ الاحتياطية والمزامنة.
   * أي حقل آخر (بما فيه __proto__ وحقول الهدر القديمة) يُتجاهل.
   */
  const PRODUCT_FIELDS = ['id', 'name', 'category', 'packs', 'packSize', 'unit', 'totalPrice', 'extraCost', 'stockQty', 'stockUnit', 'notes', 'updatedAt', 'demo'];
  const RECIPE_FIELDS = ['id', 'name', 'coffeeId', 'dose', 'ratio', 'brewType', 'icedSplit', 'waterProductId', 'iceProductId', 'price', 'opCost', 'notes', 'updatedAt', 'demo', 'components'];
  const COMPONENT_FIELDS = ['id', 'productId', 'qty', 'unit'];
  const SETTINGS_FIELDS = ['unitCostDecimals'];
  const MAX_TEXT = 500;
  function pick(obj, fields) {
    const out = {};
    if (!obj || typeof obj !== 'object') return out;
    fields.forEach((k) => {
      if (Object.prototype.hasOwnProperty.call(obj, k) && obj[k] !== undefined) {
        const v = obj[k];
        out[k] = typeof v === 'string' && v.length > MAX_TEXT ? v.slice(0, MAX_TEXT) : v;
      }
    });
    return out;
  }

  function normalize(obj) {
    const data = emptyData();
    data.products = obj.products.map((p) => Object.assign({ notes: '', updatedAt: today(), demo: false, extraCost: null, stockQty: null, stockUnit: null }, pick(p, PRODUCT_FIELDS)));
    data.recipes = obj.recipes.map((r) => {
      // الوصفات القديمة دون نوع تحضير تُعتبر حارة، ويُحذف الهدر دون المساس بباقي البيانات
      const out = Object.assign(
        { notes: '', updatedAt: today(), demo: false, ratio: null, price: null, opCost: null, brewType: 'hot', icedSplit: C.DEFAULT_SPLIT, waterProductId: null, iceProductId: null },
        pick(r, RECIPE_FIELDS),
        { components: (Array.isArray(r.components) ? r.components : []).map((c, i) => Object.assign({ id: 'C' + (i + 1) }, pick(c, COMPONENT_FIELDS))) }
      );
      if (!out.brewType) out.brewType = 'hot';
      if (!out.icedSplit) out.icedSplit = C.DEFAULT_SPLIT;
      return out;
    });
    data.settings = Object.assign({}, DEFAULT_SETTINGS, pick(obj.settings, SETTINGS_FIELDS));
    if (![4, 6].includes(data.settings.unitCostDecimals)) data.settings.unitCostDecimals = DEFAULT_SETTINGS.unitCostDecimals;
    return data;
  }

  /** دمج: العناصر ذات المعرف نفسه تُستبدل بنسخة الملف، والجديدة تُضاف. الإعدادات الحالية تبقى. */
  function mergeData(current, incoming) {
    const out = normalize(current);
    const inc = normalize(incoming);
    const stats = { productsAdded: 0, productsReplaced: 0, recipesAdded: 0, recipesReplaced: 0 };
    const mergeList = (list, incList, addKey, repKey) => {
      const idx = new Map(list.map((x, i) => [x.id, i]));
      incList.forEach((x) => {
        if (idx.has(x.id)) {
          list[idx.get(x.id)] = x;
          stats[repKey]++;
        } else {
          list.push(x);
          stats[addKey]++;
        }
      });
    };
    mergeList(out.products, inc.products, 'productsAdded', 'productsReplaced');
    mergeList(out.recipes, inc.recipes, 'recipesAdded', 'recipesReplaced');
    out.settings = Object.assign({}, DEFAULT_SETTINGS, pick(current.settings, SETTINGS_FIELDS));
    return { data: out, stats };
  }

  function exportPayload(data) {
    return Object.assign({ app: APP_ID, version: SCHEMA_VERSION, exportedAt: new Date().toISOString() }, {
      products: data.products,
      recipes: data.recipes,
      settings: data.settings,
    });
  }

  /* ---------- CSV ---------- */
  function csvCell(v) {
    if (v === null || v === undefined) return '';
    let s = String(v);
    // حماية من حقن الصيغ: نص يبدأ بـ = + - @ قد ينفّذه Excel كمعادلة عند فتح الملف
    if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  /** rows: مصفوفة مصفوفات. يضيف BOM ليفتح Excel النص العربي بشكل صحيح. */
  function toCSV(headers, rows) {
    return '﻿' + [headers].concat(rows).map((r) => r.map(csvCell).join(',')).join('\r\n');
  }

  /* ---------- المزامنة: حساب الفروق ---------- */
  /**
   * يقارن العناصر الحالية بآخر نسخة متزامنة (Map: id → JSON) ويعيد ما يجب رفعه وحذفه فقط،
   * حتى لا يكتب جهاز فوق تعديلات جهاز آخر على عناصر لم يلمسها.
   */
  function diffById(prev, items) {
    const next = new Map();
    const upserts = [];
    (items || []).forEach((it) => {
      const json = JSON.stringify(it);
      next.set(it.id, json);
      if (prev.get(it.id) !== json) upserts.push(it);
    });
    const deletes = [];
    prev.forEach((_, id) => {
      if (!next.has(id)) deletes.push(id);
    });
    return { upserts, deletes, next };
  }
  function snapshotMap(items) {
    return new Map((items || []).map((it) => [it.id, JSON.stringify(it)]));
  }

  return { diffById, snapshotMap, APP_ID, SCHEMA_VERSION, DEFAULT_SETTINGS, demoData, emptyData, nextId, validateBackup, normalize, mergeData, exportPayload, toCSV, today };
});
