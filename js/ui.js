/*
 * ui.js — أدوات واجهة مشتركة: الحقول، الحوارات، الإشعارات، التنزيل والنسخ.
 */
(function (root) {
  'use strict';
  const C = root.CoffeeCalc;

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
  const $ = (sel, el) => (el || document).querySelector(sel);
  const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));

  /** قيمة رقمية للعرض داخل حقل إدخال (دون تقريب مزعج) */
  function inVal(v) {
    return C.isNum(v) ? String(Math.round(v * 1e9) / 1e9) : '';
  }

  /**
   * حقل إدخال رقمي مع وحدة ظاهرة ومكان لرسالة الخطأ.
   * o: {id, label, value, unit, hint, placeholder, mode:'decimal'|'numeric', text:true}
   */
  function field(o) {
    const unit = o.unitHtml || (o.unit ? `<span class="unit">${esc(o.unit)}</span>` : '');
    return `<div class="field${o.wide ? ' wide' : ''}">
      <label for="${o.id}">${esc(o.label)}${o.optional ? ' <span class="opt">اختياري</span>' : ''}</label>
      <div class="input-wrap">
        <input id="${o.id}" name="${o.id}" type="text" ${o.text ? '' : `inputmode="${o.mode || 'decimal'}"`}
          autocomplete="off" value="${esc(o.value === undefined || o.value === null ? '' : o.value)}"
          placeholder="${esc(o.placeholder || '')}" ${o.dir ? `dir="${o.dir}"` : ''}>
        ${unit}
      </div>
      ${o.hint ? `<small class="hint">${o.hint}</small>` : ''}
      <small class="err" id="${o.id}-err" aria-live="polite"></small>
    </div>`;
  }

  function selectField(o) {
    const opts = o.options
      .map((op) => {
        if (op.group) return `<optgroup label="${esc(op.group)}">${op.options.map(optHtml(o.value)).join('')}</optgroup>`;
        return optHtml(o.value)(op);
      })
      .join('');
    return `<div class="field${o.wide ? ' wide' : ''}">
      <label for="${o.id}">${esc(o.label)}</label>
      <select id="${o.id}" name="${o.id}">${o.placeholder ? `<option value="">${esc(o.placeholder)}</option>` : ''}${opts}</select>
      ${o.hint ? `<small class="hint">${o.hint}</small>` : ''}
      <small class="err" id="${o.id}-err" aria-live="polite"></small>
    </div>`;
  }
  const optHtml = (cur) => (op) =>
    `<option value="${esc(op.value)}"${String(op.value) === String(cur) ? ' selected' : ''}${op.disabled ? ' disabled' : ''}>${esc(op.label)}</option>`;

  /**
   * قراءة حقل رقمي مع التحقق. يعرض الخطأ تحت الحقل.
   * rules: {required, min, gt, max, lt, int, ratio, label}
   * يعيد {value, valid}
   */
  function readNum(id, rules, scope) {
    rules = rules || {};
    const el = $('#' + id, scope);
    const errEl = $('#' + id + '-err', scope);
    if (!el) return { value: null, valid: !rules.required };
    const v = rules.ratio ? C.parseRatio(el.value) : C.parseNumber(el.value);
    let msg = '';
    if (v === null) {
      if (rules.required) msg = 'هذا الحقل مطلوب';
    } else if (Number.isNaN(v)) msg = 'أدخل رقمًا صحيحًا (مثل 15 أو ١٥٫٥)';
    else if (rules.gt !== undefined && !(v > rules.gt)) msg = 'يجب أن تكون القيمة أكبر من ' + rules.gt;
    else if (rules.min !== undefined && v < rules.min) msg = 'لا يُسمح بقيمة سالبة';
    else if (rules.lt !== undefined && !(v < rules.lt)) msg = rules.ltMsg || 'يجب أن تكون القيمة أقل من ' + rules.lt;
    else if (rules.int && !Number.isInteger(v)) msg = 'أدخل عددًا صحيحًا دون كسور';
    if (errEl) errEl.textContent = msg;
    el.classList.toggle('invalid', !!msg);
    el.setAttribute('aria-invalid', msg ? 'true' : 'false');
    return { value: msg ? null : v, valid: !msg, empty: v === null };
  }

  function setErr(id, msg, scope) {
    const e = $('#' + id + '-err', scope);
    if (e) e.textContent = msg || '';
    const el = $('#' + id, scope);
    if (el) el.classList.toggle('invalid', !!msg);
  }

  /* ---------- حوار تأكيد (بديل confirm الذي قد يكون محجوبًا) ---------- */
  function confirmDialog(message, o) {
    o = o || {};
    return new Promise((resolve) => {
      const dlg = document.createElement('dialog');
      dlg.className = 'dialog confirm';
      dlg.innerHTML = `<form method="dialog">
        <h2>${esc(o.title || 'تأكيد')}</h2>
        <div class="dialog-body">${message}</div>
        <div class="actions">
          <button value="cancel" class="btn" type="submit">${esc(o.cancel || 'إلغاء')}</button>
          ${o.okOnly ? '' : `<button value="ok" class="btn ${o.danger ? 'danger' : 'primary'}" type="submit">${esc(o.ok || 'تأكيد')}</button>`}
        </div></form>`;
      document.body.appendChild(dlg);
      dlg.addEventListener('close', () => {
        resolve(dlg.returnValue === 'ok');
        dlg.remove();
      });
      dlg.showModal();
    });
  }
  /*
   * يحمي نموذجًا داخل حوار من الإغلاق بالخطأ: إذا تغيّر أي حقل ثم ضُغط «إلغاء» أو Esc
   * يُسأل المستخدم قبل تجاهل التعديلات. الحفظ يغلق الحوار مباشرة عبر dlg.close().
   */
  function guardDialog(dlg) {
    let dirty = false;
    dlg.addEventListener('input', () => (dirty = true));
    dlg.addEventListener('change', () => (dirty = true));
    async function tryClose() {
      if (!dirty || (await confirmDialog('<p>لديك تعديلات لم تُحفظ. هل تريد إغلاق النموذج وتجاهلها؟</p>', { title: 'تعديلات غير محفوظة', ok: 'تجاهل التعديلات', cancel: 'متابعة التعديل', danger: true })))
        dlg.close();
    }
    dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      tryClose();
    });
    const btn = dlg.querySelector('[data-close]');
    if (btn) btn.onclick = tryClose;
  }

  function alertDialog(message, title) {
    return confirmDialog(message, { title: title || 'تنبيه', okOnly: true, cancel: 'حسنًا' });
  }

  let toastTimer;
  function toast(msg, kind) {
    let t = $('#toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'toast';
      t.setAttribute('role', 'status');
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.className = 'show ' + (kind || '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.className = ''), 2600);
  }

  /*
   * التنزيل: داخل معاينة claude.ai تُستخدم قدرة downloads (لأن الروابط المباشرة محجوبة هناك)،
   * وفي المتصفح العادي يُستخدم رابط تنزيل عادي.
   */
  let hostDownloads; // undefined = لم يُفحص بعد، null = غير متاح
  if (root.claude && typeof root.claude.use === 'function') {
    root.claude.use('downloads').then((d) => (hostDownloads = d), () => (hostDownloads = null));
  } else hostDownloads = null;

  function download(filename, text, mime) {
    if (hostDownloads) {
      return hostDownloads.save({ filename, data: new Blob([text], { type: mime || 'text/plain;charset=utf-8' }) }).then(
        () => true,
        (e) => (e && e.code === 'declined' ? 'declined' : false)
      );
    }
    try {
      const blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      return true;
    } catch (e) {
      return false;
    }
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(
        () => true,
        () => false
      );
    }
    return Promise.resolve(false);
  }

  /** زرّا تنزيل + نسخ لملف نصي. يستخدم data-export مع معالج عام. */
  function exportButtons(key, label) {
    return `<span class="export-group">
      <button class="btn small" type="button" data-export="${key}" data-mode="download">⬇ ${esc(label)}</button>
      <button class="btn small ghost" type="button" data-export="${key}" data-mode="copy" title="نسخ المحتوى إلى الحافظة">نسخ</button>
    </span>`;
  }

  function note(html, kind) {
    return `<div class="note ${kind || ''}">${html}</div>`;
  }

  function formula(title, html) {
    return `<details class="formula"><summary>${esc(title || 'كيف يُحسب؟')}</summary><div>${html}</div></details>`;
  }

  root.UI = { esc, $, $$, inVal, field, selectField, readNum, setErr, confirmDialog, alertDialog, guardDialog, toast, download, copyText, exportButtons, note, formula };
})(typeof self !== 'undefined' ? self : this);
