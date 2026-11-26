/*
 * format.js — تنسيق العرض فقط. القيم الداخلية لا تُقرَّب أبدًا.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./calc.js'));
  else root.CoffeeFormat = factory(root.CoffeeCalc);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';
  const DASH = '—';
  const ok = (v) => typeof v === 'number' && Number.isFinite(v);

  function num(v, maxDec, minDec) {
    if (!ok(v)) return DASH;
    if (Math.abs(v) < 1e-12) v = 0;
    return v.toLocaleString('en-US', {
      minimumFractionDigits: minDec || 0,
      maximumFractionDigits: maxDec === undefined ? 2 : maxDec,
    });
  }
  /** المبالغ الإجمالية: منزلتان */
  function money(v) {
    return ok(v) ? num(v, 2, 2) + ' ر.س' : DASH;
  }
  /** تكلفة الوحدة الصغيرة: حتى 4 أو 6 منازل، وبحد أدنى منزلتان */
  function unitCost(v, decimals) {
    return ok(v) ? num(v, decimals || 4, 2) + ' ر.س' : DASH;
  }
  function pct(fraction, dec) {
    return ok(fraction) ? num(fraction * 100, dec === undefined ? 2 : dec) + '%' : DASH;
  }
  function ratio(r) {
    return ok(r) ? '1:' + num(r, 2) : DASH;
  }
  function qty(v, unit, dec) {
    if (!ok(v)) return DASH;
    const u = C.UNITS[unit];
    return num(v, dec === undefined ? 2 : dec) + (u ? ' ' + u.short : '');
  }
  /** كمية بالوحدة الأساسية مع تحويل مقروء للكميات الكبيرة: 2,000 غ (2 كغ) */
  function qtyBase(v, baseUnit) {
    if (!ok(v)) return DASH;
    let s = qty(v, baseUnit);
    if (baseUnit === 'g' && v >= 1000) s += ' (' + num(v / 1000, 3) + ' كغ)';
    if (baseUnit === 'ml' && v >= 1000) s += ' (' + num(v / 1000, 3) + ' لتر)';
    return s;
  }
  function count(v) {
    return ok(v) ? num(v, 0) : DASH;
  }
  return { DASH, num, money, unitCost, pct, ratio, qty, qtyBase, count };
});
