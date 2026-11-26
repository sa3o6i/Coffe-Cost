/*
 * calc.js — منطق الحسابات فقط (بدون أي اعتماد على الواجهة أو المتصفح).
 * يعمل في المتصفح (window.CoffeeCalc) وفي Node (require).
 * كل الدوال تحتفظ بالدقة الكاملة؛ التقريب يتم عند العرض فقط،
 * باستثناء عدّ الأكواب الكاملة (للأسفل) وعدد عبوات الشراء (للأعلى).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CoffeeCalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- الوحدات ---------- */
  const UNITS = {
    g: { dim: 'mass', factor: 1, label: 'غرام', short: 'غ' },
    kg: { dim: 'mass', factor: 1000, label: 'كيلوغرام', short: 'كغ' },
    ml: { dim: 'volume', factor: 1, label: 'ملليلتر', short: 'مل' },
    l: { dim: 'volume', factor: 1000, label: 'لتر', short: 'لتر' },
    pc: { dim: 'count', factor: 1, label: 'قطعة', short: 'قطعة' },
  };
  const BASE_UNIT = { mass: 'g', volume: 'ml', count: 'pc' };

  const CATEGORIES = {
    coffee: 'بن',
    cup: 'أكواب',
    lid: 'أغطية',
    filter: 'فلاتر',
    water: 'ماء التحضير',
    ice: 'ثلج',
    milk: 'حليب',
    addon: 'إضافات',
    other: 'أخرى',
  };
  /* تصنيفات تُحسب كمياتها من إعدادات الوصفة نفسها، فلا تُضاف كمكونات (منعًا للاحتساب مرتين) */
  const BREW_CATEGORIES = ['coffee', 'water', 'ice'];

  /* ---------- نوع التحضير ---------- */
  const BREW_TYPES = { hot: 'حار', iced: 'بارد' };
  /* نسب من «كمية الماء الأساسية». في 50/60 المجموع 110% عن قصد. */
  const ICED_SPLITS = {
    '50-50': { water: 0.5, ice: 0.5, label: '50/50', desc: 'ماء وثلج بالتساوي' },
    '50-60': { water: 0.5, ice: 0.6, label: '50/60', desc: 'ماء مع ثلج إضافي' },
  };
  const DEFAULT_SPLIT = '50-50';

  function isNum(x) {
    return typeof x === 'number' && Number.isFinite(x);
  }
  function hasValue(x) {
    return x !== null && x !== undefined && x !== '';
  }
  function baseUnitOf(unit) {
    return UNITS[unit] ? BASE_UNIT[UNITS[unit].dim] : null;
  }
  function areCompatible(a, b) {
    return !!UNITS[a] && !!UNITS[b] && UNITS[a].dim === UNITS[b].dim;
  }
  function compatibleUnits(unit) {
    if (!UNITS[unit]) return [];
    return Object.keys(UNITS).filter((k) => UNITS[k].dim === UNITS[unit].dim);
  }
  function toBase(qty, unit) {
    if (!UNITS[unit]) return NaN;
    return qty * UNITS[unit].factor;
  }
  function fromBase(qty, unit) {
    if (!UNITS[unit]) return NaN;
    return qty / UNITS[unit].factor;
  }

  /* عدّ صحيح للأسفل/للأعلى مع إزالة أخطاء الفاصلة العائمة */
  function floorCount(x) {
    return Math.floor(Math.round(x * 1e6) / 1e6);
  }
  function ceilCount(x) {
    return Math.ceil(Math.round(x * 1e6) / 1e6);
  }

  /* ---------- قراءة الأرقام (عربية وإنجليزية) ---------- */
  /** يعيد null للحقل الفارغ، NaN للقيمة غير المفهومة، وإلا رقمًا. */
  function parseNumber(input) {
    if (input === null || input === undefined) return null;
    if (typeof input === 'number') return Number.isFinite(input) ? input : NaN;
    let s = String(input).trim();
    if (s === '') return null;
    s = s
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
      .replace(/[٫]/g, '.') // الفاصلة العشرية العربية ٫
      .replace(/[٬\s ]/g, '') // فاصل الآلاف العربي والمسافات
      .replace(/[−–]/g, '-')
      .replace(/%$/, '');
    if (!s.includes('.') && /^-?\d+[,،]\d+$/.test(s)) s = s.replace(/[,،]/, '.');
    if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
    return Number(s);
  }

  /** يقبل "15.5" أو "1:15.5" أو "١:١٥٫٥" */
  function parseRatio(input) {
    if (input === null || input === undefined) return null;
    const s = String(input).trim();
    if (s === '') return null;
    const m = s.match(/^\s*([\d٠-٩۰-۹]+)\s*[:：/]\s*(.+)$/);
    if (m) {
      const left = parseNumber(m[1]);
      const right = parseNumber(m[2]);
      if (!isNum(left) || !isNum(right) || left <= 0) return NaN;
      return right / left;
    }
    return parseNumber(s);
  }

  /* ---------- الحار والبارد ---------- */
  /** معاملات الماء الساخن والثلج من كمية الماء الأساسية، أو null إن كان الإعداد غير معروف */
  function brewFactors(brewType, split) {
    const type = brewType || 'hot';
    if (type === 'hot') return { water: 1, ice: 0 };
    if (type === 'iced') {
      const s = ICED_SPLITS[split || DEFAULT_SPLIT];
      return s ? { water: s.water, ice: s.ice } : null;
    }
    return null;
  }

  function brewErrors(dose, ratio, brewType, split) {
    const errors = [];
    if (!isNum(dose) || dose <= 0) errors.push('جرعة البن يجب أن تكون أكبر من صفر');
    if (!isNum(ratio) || ratio <= 0) errors.push('الريشيو الأساسي يجب أن يكون أكبر من صفر');
    if (!brewFactors(brewType, split)) errors.push('نوع التحضير أو تقسيم البارد غير معروف');
    return errors;
  }

  /**
   * تقسيم ماء التحضير:
   * الماء الأساسي = الجرعة × الريشيو الأساسي
   * الماء الساخن = الأساسي × نسبة الماء، الثلج = الأساسي × نسبة الثلج
   * الريشيو الإجمالي الفعلي = (الماء الساخن + الثلج) ÷ الجرعة
   */
  function brewSplit(dose, ratio, brewType, split) {
    const errors = brewErrors(dose, ratio, brewType, split);
    if (errors.length) return { ok: false, errors };
    const type = brewType || 'hot';
    const f = brewFactors(type, split);
    const baseWater = dose * ratio;
    const hotWater = baseWater * f.water;
    const ice = baseWater * f.ice;
    const total = hotWater + ice;
    return {
      ok: true,
      errors,
      brewType: type,
      split: type === 'iced' ? split || DEFAULT_SPLIT : null,
      dose,
      ratio,
      baseWater,
      hotWater,
      ice,
      total,
      effectiveRatio: total / dose,
    };
  }

  /**
   * الحساب العكسي: من إجمالي الماء والثلج المطلوب والريشيو الأساسي إلى الجرعة.
   * الماء الأساسي = الإجمالي ÷ (نسبة الماء + نسبة الثلج) — أي ÷1 للحار و50/50، و÷1.10 في 50/60.
   */
  function doseFromTotal(total, ratio, brewType, split) {
    const errors = [];
    if (!isNum(total) || total <= 0) errors.push('إجمالي الماء والثلج يجب أن يكون أكبر من صفر');
    if (!isNum(ratio) || ratio <= 0) errors.push('الريشيو الأساسي يجب أن يكون أكبر من صفر');
    const f = brewFactors(brewType, split);
    if (!f) errors.push('نوع التحضير أو تقسيم البارد غير معروف');
    if (errors.length) return { ok: false, errors };
    const baseWater = total / (f.water + f.ice);
    return brewSplit(baseWater / ratio, ratio, brewType, split);
  }

  /** استخراج الريشيو الإجمالي الفعلي من كميات موجودة */
  function effectiveRatioFrom(coffeeG, hotWaterG, iceG) {
    const errors = [];
    const ice = hasValue(iceG) ? iceG : 0;
    if (!isNum(coffeeG) || coffeeG <= 0) errors.push('وزن البن يجب أن يكون أكبر من صفر');
    if (!isNum(hotWaterG) || hotWaterG <= 0) errors.push('وزن الماء الساخن يجب أن يكون أكبر من صفر');
    if (!isNum(ice) || ice < 0) errors.push('وزن الثلج لا يكون سالبًا');
    if (errors.length) return { ok: false, errors };
    const total = hotWaterG + ice;
    return { ok: true, errors, coffee: coffeeG, hotWater: hotWaterG, ice, total, effectiveRatio: total / coffeeG };
  }

  /** الريشيو الأساسي المكافئ لكميات موجودة وفق تقسيم محدد (لحفظها في وصفة) */
  function baseRatioFor(coffeeG, totalG, brewType, split) {
    const f = brewFactors(brewType, split);
    if (!f || !isNum(coffeeG) || coffeeG <= 0 || !isNum(totalG) || totalG <= 0) return null;
    return totalG / (f.water + f.ice) / coffeeG;
  }

  /** مضاعفة: البن والماء الساخن والثلج تتضاعف بالنسبة نفسها فيبقى الريشيو ثابتًا */
  function scaleBrew(b, factor) {
    if (!isNum(factor) || factor <= 0) return { ok: false, errors: ['معامل المضاعفة يجب أن يكون أكبر من صفر'] };
    return { ok: true, errors: [], coffee: b.dose * factor, hotWater: b.hotWater * factor, ice: b.ice * factor, total: b.total * factor };
  }

  /* ---------- المنتجات ---------- */
  function productMetrics(p) {
    const errors = [];
    const warnings = [];
    if (!p) return { ok: false, errors: ['المنتج غير موجود'], warnings };
    if (!p.name || !String(p.name).trim()) errors.push('أدخل اسم المنتج');
    if (!CATEGORIES[p.category]) errors.push('اختر التصنيف');
    if (!isNum(p.packs) || p.packs < 1 || !Number.isInteger(p.packs))
      errors.push('عدد العبوات يجب أن يكون عددًا صحيحًا 1 أو أكثر');
    if (!isNum(p.packSize) || p.packSize <= 0) errors.push('محتوى العبوة يجب أن يكون أكبر من صفر');
    if (!UNITS[p.unit]) errors.push('اختر وحدة المحتوى');
    if (!hasValue(p.totalPrice)) errors.push('أدخل إجمالي سعر شراء جميع العبوات');
    else if (!isNum(p.totalPrice) || p.totalPrice < 0) errors.push('سعر الشراء لا يكون سالبًا');
    if (hasValue(p.extraCost) && (!isNum(p.extraCost) || p.extraCost < 0))
      errors.push('المصاريف الإضافية لا تكون سالبة');
    if (hasValue(p.stockQty)) {
      if (!isNum(p.stockQty) || p.stockQty < 0) errors.push('المخزون المتاح لا يكون سالبًا');
      else if (p.stockUnit && UNITS[p.unit] && !areCompatible(p.stockUnit, p.unit))
        errors.push('وحدة المخزون لا تتوافق مع وحدة المنتج');
    }
    if (UNITS[p.unit]) {
      const dim = UNITS[p.unit].dim;
      if (p.category === 'coffee' && dim !== 'mass') errors.push('البن يُدخل بوحدة وزن (غرام أو كيلوغرام)');
      if (['cup', 'lid', 'filter'].includes(p.category) && dim !== 'count')
        errors.push('الأكواب والأغطية والفلاتر تُدخل بالقطعة');
      if (['water', 'ice'].includes(p.category) && dim === 'count')
        errors.push('الماء والثلج يُدخلان بالوزن أو الحجم');
    }
    if (errors.length) return { ok: false, errors, warnings };

    const extra = hasValue(p.extraCost) ? p.extraCost : 0;
    const packQtyBase = toBase(p.packSize, p.unit);
    const totalQtyBase = p.packs * packQtyBase;
    const totalCost = p.totalPrice + extra;
    const unitCost = totalCost / totalQtyBase;
    const stockBase = hasValue(p.stockQty) ? toBase(p.stockQty, p.stockUnit || p.unit) : null;
    if (p.totalPrice === 0) warnings.push('سعر الشراء صفر؛ تأكد أن المنتج مجاني فعلًا');
    return {
      ok: true,
      errors,
      warnings,
      baseUnit: baseUnitOf(p.unit),
      packQtyBase,
      totalQtyBase,
      totalCost,
      unitCost,
      packPrice: p.totalPrice / p.packs, // سعر العبوة دون المصاريف الإضافية
      packExtra: extra / p.packs, // نصيب العبوة من المصاريف الإضافية السابقة
      stockBase,
    };
  }

  function indexProducts(products) {
    if (!products) return new Map();
    if (products instanceof Map) return products;
    return new Map(products.map((p) => [p.id, p]));
  }

  /* ---------- الوصفات ---------- */
  function validateRecipeFields(r) {
    const errors = [];
    const type = r.brewType || 'hot';
    if (!r.name || !String(r.name).trim()) errors.push('أدخل اسم الوصفة');
    if (!r.coffeeId) errors.push('اختر البن من قائمة المنتجات');
    if (!isNum(r.dose) || r.dose <= 0) errors.push('جرعة البن يجب أن تكون أكبر من صفر');
    if (!BREW_TYPES[type]) errors.push('نوع التحضير غير معروف');
    if (type === 'iced' && !ICED_SPLITS[r.icedSplit || DEFAULT_SPLIT]) errors.push('تقسيم البارد غير معروف');
    if (hasValue(r.ratio) && (!isNum(r.ratio) || r.ratio <= 0)) errors.push('الريشيو الأساسي يجب أن يكون أكبر من صفر');
    if (type === 'iced' && !hasValue(r.ratio)) errors.push('الوصفة الباردة تحتاج ريشيو أساسيًا لحساب الماء والثلج');
    if (hasValue(r.price) && (!isNum(r.price) || r.price < 0)) errors.push('سعر البيع لا يكون سالبًا');
    if (hasValue(r.opCost) && (!isNum(r.opCost) || r.opCost < 0)) errors.push('تكلفة التشغيل لا تكون سالبة');
    return errors;
  }

  /** تقسيم الماء والثلج لوصفة محفوظة، أو null إن لم يكن لها ريشيو */
  function recipeBrew(r) {
    if (!hasValue(r.ratio)) return null;
    const b = brewSplit(r.dose, r.ratio, r.brewType || 'hot', r.icedSplit || DEFAULT_SPLIT);
    return b.ok ? b : null;
  }

  /** تكلفة سطر مكوّن واحد */
  function componentLine(c, productsById) {
    const p = productsById.get(c.productId);
    const line = {
      productId: c.productId,
      product: p || null,
      name: p ? p.name : 'منتج محذوف أو غير موجود',
      category: p ? p.category : null,
      qty: c.qty,
      unit: c.unit,
      qtyBase: null,
      baseUnit: null,
      unitCost: null,
      cost: null,
      ok: false,
      error: null,
    };
    if (!c.productId) line.error = 'اختر المنتج';
    else if (!p) line.error = 'المنتج غير موجود؛ لن يُحتسب مجانًا';
    else if (p.category === 'coffee') line.error = 'البن يُحتسب من جرعة الوصفة، لا كمكوّن';
    else if (p.category === 'water' || p.category === 'ice')
      line.error = 'الماء والثلج يُحسبان من إعدادات التحضير؛ اربطهما في خانة «تكلفة الماء والثلج» بدل إضافتهما كمكوّن';
    else if (!isNum(c.qty) || c.qty <= 0) line.error = 'الكمية يجب أن تكون أكبر من صفر';
    else if (!areCompatible(c.unit, p.unit)) line.error = 'وحدة الكمية لا تتوافق مع وحدة المنتج';
    if (line.error) return line;
    const m = productMetrics(p);
    if (!m.ok) {
      line.error = 'بيانات المنتج غير مكتملة: ' + m.errors[0];
      return line;
    }
    line.qtyBase = toBase(c.qty, c.unit);
    line.baseUnit = m.baseUnit;
    line.unitCost = m.unitCost;
    line.cost = line.qtyBase * m.unitCost;
    line.ok = true;
    return line;
  }

  /**
   * سطر تكلفة الماء الساخن أو الثلج من منتج مربوط.
   * الكمية بالغرام؛ إن كان المنتج بالحجم يُعتبر 1 غ = 1 مل (ماء).
   */
  function brewLiquidLine(kind, productId, grams, productsById) {
    const label = kind === 'water' ? 'الماء الساخن' : 'الثلج';
    const line = { kind, label, productId: productId || null, product: null, name: label, grams, qtyBase: grams, baseUnit: null, unitCost: null, cost: null, linked: !!productId, ok: true, error: null };
    if (!productId) return line; // غير محتسب في التكلفة (ليس خطأ)
    const p = productsById.get(productId);
    line.product = p || null;
    if (!p) return Object.assign(line, { ok: false, error: label + ': المنتج المربوط غير موجود؛ لن يُحتسب مجانًا' });
    line.name = p.name;
    if (p.category !== kind) return Object.assign(line, { ok: false, error: label + ': المنتج المربوط ليس من تصنيف ' + CATEGORIES[kind] });
    const m = productMetrics(p);
    if (!m.ok) return Object.assign(line, { ok: false, error: label + ': بيانات المنتج غير مكتملة: ' + m.errors[0] });
    if (!isNum(grams)) return Object.assign(line, { ok: false, error: label + ': حدد الريشيو الأساسي لحساب الكمية' });
    line.baseUnit = m.baseUnit;
    line.unitCost = m.unitCost;
    line.cost = grams * m.unitCost;
    return line;
  }

  /** تكلفة الكوب الكاملة لوصفة */
  function recipeCost(recipe, products) {
    const productsById = indexProducts(products);
    const errors = validateRecipeFields(recipe);
    const res = {
      ok: false,
      errors,
      dose: recipe.dose,
      ratio: hasValue(recipe.ratio) ? recipe.ratio : null,
      brewType: recipe.brewType || 'hot',
      brew: recipeBrew(recipe),
      coffee: null,
      water: null,
      ice: null,
      lines: [],
      groups: { cup: 0, lid: 0, filter: 0, others: 0 },
      componentsTotal: null,
      brewTotal: 0,
      opCost: hasValue(recipe.opCost) ? recipe.opCost : 0,
      total: null,
    };

    const coffee = productsById.get(recipe.coffeeId);
    if (recipe.coffeeId && !coffee) errors.push('البن المحدد غير موجود في المنتجات');
    else if (coffee && coffee.category !== 'coffee') errors.push('المنتج المختار للبن ليس من تصنيف بن');
    else if (coffee) {
      const m = productMetrics(coffee);
      if (!m.ok) errors.push('بيانات البن غير مكتملة: ' + m.errors[0]);
      else if (isNum(recipe.dose) && recipe.dose > 0)
        res.coffee = { product: coffee, unitCost: m.unitCost, cost: recipe.dose * m.unitCost };
    }

    // الماء الساخن والثلج: تُحتسب تكلفتهما فقط إن رُبطا بمنتج
    const b = res.brew;
    res.water = brewLiquidLine('water', recipe.waterProductId, b ? b.hotWater : null, productsById);
    res.ice = res.brewType === 'iced' ? brewLiquidLine('ice', recipe.iceProductId, b ? b.ice : null, productsById) : null;
    [res.water, res.ice].forEach((l) => {
      if (!l) return;
      if (!l.ok) errors.push(l.error);
      else if (l.cost !== null) res.brewTotal += l.cost;
    });

    let compTotal = 0;
    (recipe.components || []).forEach((c) => {
      const line = componentLine(c, productsById);
      res.lines.push(line);
      if (!line.ok) {
        errors.push(line.name + ': ' + line.error);
        return;
      }
      compTotal += line.cost;
      const g = ['cup', 'lid', 'filter'].includes(line.category) ? line.category : 'others';
      res.groups[g] += line.cost;
    });
    res.componentsTotal = compTotal;

    if (errors.length || !res.coffee) return res;
    res.total = res.coffee.cost + res.brewTotal + compTotal + res.opCost;
    res.ok = true;
    return res;
  }

  /* ---------- الربحية ---------- */
  function profitability(price, cost) {
    if (!hasValue(price) || !isNum(price) || !isNum(cost)) return { hasPrice: false };
    const diff = price - cost;
    return {
      hasPrice: true,
      price,
      cost,
      diff,
      margin: price > 0 ? diff / price : null, // من سعر البيع
      markup: cost > 0 ? diff / cost : null, // من التكلفة
    };
  }

  /* ---------- إنتاجية البن ---------- */
  function coffeeYield(coffeeG, dose) {
    const errors = [];
    if (!isNum(coffeeG) || coffeeG <= 0) errors.push('كمية البن المتاحة يجب أن تكون أكبر من صفر');
    if (!isNum(dose) || dose <= 0) errors.push('جرعة الكوب يجب أن تكون أكبر من صفر');
    if (errors.length) return { ok: false, errors };
    const theoretical = coffeeG / dose;
    const full = floorCount(theoretical);
    const remainder = coffeeG - full * dose;
    return { ok: true, errors, coffee: coffeeG, dose, theoretical, full, remainder: Math.abs(remainder) < 1e-9 ? 0 : remainder };
  }

  /* ---------- تخطيط الإنتاج ---------- */
  function purchaseFor(requiredBase, m) {
    const stock = m.stockBase;
    const item = {
      stockBase: stock,
      shortageBase: null,
      packs: null,
      purchaseCost: null,
      extrasIfRepeated: null,
      packsIfNoStock: requiredBase > 0 ? ceilCount(requiredBase / m.packQtyBase) : 0,
    };
    if (stock === null) return item; // المخزون غير محدد
    item.shortageBase = Math.max(0, requiredBase - stock);
    item.packs = item.shortageBase > 0 ? ceilCount(item.shortageBase / m.packQtyBase) : 0;
    item.purchaseCost = item.packs * m.packPrice;
    item.extrasIfRepeated = item.packs * m.packExtra;
    return item;
  }

  function productItem(kind, product, perCupBase, cups) {
    const m = productMetrics(product);
    const required = perCupBase * cups;
    return Object.assign(
      {
        kind,
        productId: product.id,
        name: product.name,
        category: product.category,
        perCupBase,
        requiredBase: required,
        baseUnit: m.baseUnit,
        unitCost: m.unitCost,
        consumedCost: required * m.unitCost,
        packQtyBase: m.packQtyBase,
        packPrice: m.packPrice,
        packExtra: m.packExtra,
        costed: true,
      },
      purchaseFor(required, m)
    );
  }

  function productionPlan(recipe, products, opts) {
    const productsById = indexProducts(products);
    const cups = opts ? opts.cups : null;
    const errors = [];
    if (!isNum(cups) || cups < 1 || !Number.isInteger(cups)) errors.push('عدد الأكواب المستهدف عدد صحيح 1 أو أكثر');
    const cost = recipeCost(recipe, productsById);
    errors.push(...cost.errors);
    if (errors.length || !cost.ok) return { ok: false, errors, cost };

    const items = [productItem('coffee', cost.coffee.product, recipe.dose, cups)];
    const b = cost.brew;

    // الماء الساخن والثلج: بمنتج مربوط تدخل التكلفة والمشتريات، وإلا تظهر كميتها فقط
    [cost.water, cost.ice].forEach((l) => {
      if (!l || !b) return;
      const perCup = l.kind === 'water' ? b.hotWater : b.ice;
      if (l.kind === 'ice' && perCup === 0) return;
      if (l.linked) items.push(productItem(l.kind, l.product, perCup, cups));
      else
        items.push({
          kind: l.kind, productId: null, name: l.label, category: l.kind, perCupBase: perCup, requiredBase: perCup * cups,
          baseUnit: 'g', unitCost: null, consumedCost: null, costed: false, stockBase: null, shortageBase: null,
          packs: null, purchaseCost: null, extrasIfRepeated: null, packQtyBase: null, packPrice: null, packExtra: 0,
        });
    });

    // المكونات (يُجمع المنتج المكرر في سطر واحد لأن مخزونه مشترك)
    const agg = new Map();
    cost.lines.forEach((l) => {
      const cur = agg.get(l.productId) || { line: l, perCupBase: 0 };
      cur.perCupBase += l.qtyBase;
      agg.set(l.productId, cur);
    });
    agg.forEach(({ line, perCupBase }) => items.push(productItem('component', line.product, perCupBase, cups)));

    const sum = (arr, f) => arr.reduce((a, x) => a + (f(x) || 0), 0);
    const materials = sum(items, (i) => i.consumedCost);
    const opTotal = cups * cost.opCost;
    return {
      ok: true,
      errors: [],
      cost,
      cups,
      coffeeG: cups * recipe.dose,
      hotWaterG: b ? cups * b.hotWater : null,
      iceG: b ? cups * b.ice : null,
      items,
      totals: {
        materials,
        opTotal,
        production: materials + opTotal,
        purchase: sum(items, (i) => i.purchaseCost),
        extrasIfRepeated: sum(items, (i) => i.extrasIfRepeated),
        unknownStockCount: items.filter((i) => i.costed && i.stockBase === null).length,
        uncosted: items.filter((i) => !i.costed).map((i) => i.name),
      },
    };
  }

  /* ---------- الملخص ---------- */
  function recipeSummary(recipe, products) {
    const cost = recipeCost(recipe, products);
    const row = {
      id: recipe.id,
      name: recipe.name,
      dose: recipe.dose,
      brewType: recipe.brewType || 'hot',
      icedSplit: recipe.brewType === 'iced' ? recipe.icedSplit || DEFAULT_SPLIT : null,
      brew: cost.brew,
      ok: cost.ok,
      errors: cost.errors,
      cupsPerKg: isNum(recipe.dose) && recipe.dose > 0 ? floorCount(1000 / recipe.dose) : null,
      cost: cost.ok ? cost.total : null,
      price: hasValue(recipe.price) ? recipe.price : null,
      profit: { hasPrice: false },
    };
    if (cost.ok) row.profit = profitability(row.price, cost.total);
    return row;
  }

  /** الوصفات التي تستخدم منتجًا (كبن أو ماء أو ثلج أو مكوّن) */
  function recipesUsingProduct(productId, recipes) {
    return (recipes || []).filter(
      (r) =>
        r.coffeeId === productId ||
        r.waterProductId === productId ||
        (r.brewType === 'iced' && r.iceProductId === productId) ||
        (r.components || []).some((c) => c.productId === productId)
    );
  }

  return {
    UNITS,
    BASE_UNIT,
    CATEGORIES,
    BREW_CATEGORIES,
    BREW_TYPES,
    ICED_SPLITS,
    DEFAULT_SPLIT,
    isNum,
    hasValue,
    baseUnitOf,
    areCompatible,
    compatibleUnits,
    toBase,
    fromBase,
    floorCount,
    ceilCount,
    parseNumber,
    parseRatio,
    brewFactors,
    brewSplit,
    doseFromTotal,
    effectiveRatioFrom,
    baseRatioFor,
    scaleBrew,
    productMetrics,
    validateRecipeFields,
    recipeBrew,
    componentLine,
    brewLiquidLine,
    recipeCost,
    profitability,
    coffeeYield,
    productionPlan,
    recipeSummary,
    recipesUsingProduct,
  };
});
