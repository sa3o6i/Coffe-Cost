/*
 * store.js — الحفظ المحلي في المتصفح (localStorage).
 * البيانات تخص هذا الجهاز وهذا المتصفح فقط ولا تتزامن تلقائيًا.
 */
(function (root) {
  'use strict';
  const M = root.CoffeeModel;
  const KEY = 'coffeeCost.data.v1';
  const CALC_KEY = 'coffeeCost.calc.v1';

  let available = true;
  try {
    const t = '__t';
    root.localStorage.setItem(t, t);
    root.localStorage.removeItem(t);
  } catch (e) {
    available = false;
  }

  function load() {
    if (!available) return { data: M.demoData(), firstRun: true, error: 'storage' };
    try {
      const raw = root.localStorage.getItem(KEY);
      if (!raw) return { data: M.demoData(), firstRun: true };
      const obj = JSON.parse(raw);
      const v = M.validateBackup(obj);
      if (!v.ok) return { data: M.demoData(), firstRun: true, error: 'corrupt', raw };
      return { data: M.normalize(obj), firstRun: false, savedAt: obj.savedAt || null, migrated: (obj.version || 1) < M.SCHEMA_VERSION };
    } catch (e) {
      return { data: M.demoData(), firstRun: true, error: 'corrupt' };
    }
  }

  function save(data) {
    if (!available) return false;
    try {
      const payload = Object.assign({}, M.exportPayload(data), { savedAt: new Date().toISOString() });
      delete payload.exportedAt;
      root.localStorage.setItem(KEY, JSON.stringify(payload));
      return payload.savedAt;
    } catch (e) {
      return false;
    }
  }

  function loadCalc() {
    try {
      return JSON.parse(root.localStorage.getItem(CALC_KEY)) || {};
    } catch (e) {
      return {};
    }
  }
  function saveCalc(state) {
    try {
      root.localStorage.setItem(CALC_KEY, JSON.stringify(state));
    } catch (e) {
      /* اختياري */
    }
  }

  /** مسح البيانات المحلية (عند تسجيل الخروج من وضع المشاركة) */
  function clear() {
    try {
      root.localStorage.removeItem(KEY);
      root.localStorage.removeItem(CALC_KEY);
    } catch (e) {
      /* لا شيء */
    }
  }

  root.CoffeeStore = { load, save, clear, loadCalc, saveCalc, isAvailable: () => available };
})(typeof self !== 'undefined' ? self : this);
