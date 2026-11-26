/*
 * اختبار واجهة شامل (اختياري) يحتاج Playwright:  node tests/e2e.js
 * يتحقق من معايير القبول في متصفح حقيقي عبر file://
 * لحفظ لقطات شاشة: SHOTS=مجلد node tests/e2e.js
 */
const path = require('path');
const fs = require('fs');
const os = require('os');
const { chromium } = require('playwright');

const url = 'file://' + path.resolve(__dirname, '..', 'index.html');
const shots = process.env.SHOTS;
let failures = 0;
const check = (cond, msg) => {
  console.log((cond ? '✔ ' : '✘ ') + msg);
  if (!cond) failures++;
};

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/fonts\.g/.test(m.text()) && errors.push(m.text()));

  await page.goto(url + '#summary');
  await page.waitForSelector('.summary');
  const v60Cost = () => page.locator('.summary tbody tr').first().locator('td[data-label="تكلفة الكوب"]').innerText();
  check((await v60Cost()).includes('2.61'), 'الملخص: تكلفة V60 التجريبية 2.61 (بن 2 + كوب 0.24 + غطاء 0.12 + فلتر 0.25)');
  const r02 = page.locator('.summary tbody tr', { hasText: 'قهوة اليوم' });
  check((await r02.locator('td[data-label="أكواب من الكيلو"]').innerText()).trim() === '62', 'الملخص: قهوة اليوم 62 كوبًا من الكيلو');
  const iced = page.locator('.summary tbody tr', { hasText: 'V60 بارد' });
  check((await iced.innerText()).includes('150 غ + 180 غ'), 'الملخص: V60 بارد 50/60 = 150 غ ماء + 180 غ ثلج');
  check(!/هدر/.test(await page.locator('body').innerText()), 'لا ذكر للهدر في الملخص');
  if (shots) await page.screenshot({ path: path.join(shots, 'summary-desktop.png'), fullPage: true });

  // تعديل سعر البن مرة واحدة ⇒ تتحدث كل الحسابات
  await page.goto(url + '#products');
  await page.locator('tr', { hasText: 'بن إثيوبي' }).getByRole('button', { name: 'تعديل' }).click();
  await page.fill('#pf-price', '150');
  check((await page.locator('#pf-preview').innerText()).includes('0.15'), 'معاينة المنتج: تكلفة الغرام 0.15 بعد تعديل السعر');
  await page.getByRole('button', { name: 'حفظ التعديلات' }).click();
  await page.goto(url + '#summary');
  check((await v60Cost()).includes('3.61'), 'بعد تعديل سعر البن: تكلفة V60 أصبحت 3.61');

  // الحفظ بعد إعادة الفتح
  await page.reload();
  await page.waitForSelector('.summary');
  check((await v60Cost()).includes('3.61'), 'بعد إعادة تحميل الصفحة: التعديل محفوظ');

  // حذف منتج مرتبط بوصفة ممنوع
  await page.goto(url + '#products');
  await page.locator('tr', { hasText: 'فلاتر V60' }).getByRole('button', { name: 'حذف' }).click();
  check(await page.locator('dialog', { hasText: 'مستخدم في' }).isVisible(), 'حذف منتج مرتبط بوصفة يُمنع مع توضيح');
  await page.locator('dialog').getByRole('button', { name: 'حسنًا' }).click();

  // البحث لا يعيد إنشاء الحقل أثناء الكتابة (لوحات المفاتيح العربية على الجوال)
  await page.evaluate(() => (document.getElementById('p-search').dataset.mark = '1'));
  await page.locator('#p-search').pressSequentially('ثلج');
  const kept = await page.evaluate(() => document.getElementById('p-search').dataset.mark === '1' && document.activeElement.id === 'p-search');
  const rowsShown = await page.locator('#p-list tbody tr').count();
  check(kept && rowsShown === 1, 'البحث يصفّي القائمة دون إعادة إنشاء حقل البحث');
  await page.fill('#p-search', '');

  // تحذير التعديلات غير المحفوظة
  await page.locator('tr', { hasText: 'أغطية أكواب' }).getByRole('button', { name: 'تعديل' }).click();
  await page.fill('#pf-price', '99');
  await page.keyboard.press('Escape');
  check(await page.locator('dialog', { hasText: 'تعديلات غير محفوظة' }).isVisible(), 'Esc بعد تعديل حقل يسأل قبل تجاهل التعديلات');
  await page.getByRole('button', { name: 'تجاهل التعديلات' }).click();
  await page.waitForTimeout(100);
  check((await page.locator('dialog[open]').count()) === 0 && (await page.evaluate(() => App.product('P003').totalPrice)) === 60, 'التجاهل يغلق النموذج دون حفظ السعر');

  // إضافة منتج جديد ووصفة بمكوّن بوحدة مختلفة
  await page.getByRole('button', { name: '+ إضافة منتج' }).click();
  await page.fill('#pf-name', 'حليب كامل');
  await page.selectOption('#pf-cat', 'milk');
  await page.fill('#pf-packs', '٤');
  await page.fill('#pf-size', '1');
  await page.selectOption('#pf-unit', 'l');
  await page.fill('#pf-price', '24');
  await page.getByRole('button', { name: 'إضافة المنتج' }).click();
  check(await page.locator('tr', { hasText: 'حليب كامل' }).isVisible(), 'أُضيف منتج بأرقام عربية (٤ عبوات)');
  check((await page.locator('tr', { hasText: 'حليب كامل' }).innerText()).includes('0.006'), 'تكلفة مل الحليب 0.006');

  await page.goto(url + '#recipes');
  await page.getByRole('button', { name: '+ إضافة وصفة' }).click();
  await page.fill('#rf-name', 'لاتيه');
  await page.selectOption('#rf-coffee', 'P001');
  await page.fill('#rf-dose', '18');
  await page.fill('#rf-ratio', '1:2');
  await page.fill('#rf-price', '16');
  await page.click('#rf-add');
  const newId = await page.evaluate(() => App.data.products.find((p) => p.name === 'حليب كامل').id);
  await page.selectOption('#rc-p-0', newId);
  await page.selectOption('.comp-row [data-k="unit"]', 'l');
  await page.fill('#rc-q-0', '0.2');
  check((await page.locator('#rf-brew').innerText()).includes('36 غ'), 'ماء التحضير محسوب تلقائيًا (18 × 2 = 36 غ)');
  check((await page.locator('.comp-row [data-out="cost"]').innerText()).includes('1.20'), 'تكلفة 0.2 لتر حليب = 1.20');
  await page.getByRole('button', { name: 'إضافة الوصفة' }).click();
  check(await page.locator('.recipe-card', { hasText: 'لاتيه' }).isVisible(), 'حُفظت وصفة جديدة بمكوّن مرن');

  // الريشيو: حار وبارد
  await page.goto(url + '#ratio');
  await page.fill('#ra-coffee', '20');
  await page.fill('#ra-ratio', '15');
  check((await page.locator('#ra-out').innerText()).includes('300 غ'), 'حار: 20 غ × 1:15 = 300 غ ماء ساخن');
  await page.click('label.seg-btn:has(input[value="iced"])');
  let ro = await page.locator('#ra-out').innerText();
  check(ro.includes('150 غ') && ro.includes('1:15') && (await page.inputValue('#ra-coffee')) === '20', 'بارد 50/50: 150 + 150 والجرعة لم تتغير');
  await page.click('label.seg-btn:has(input[value="50-60"])');
  ro = await page.locator('#ra-out').innerText();
  check(ro.includes('180 غ') && ro.includes('330 غ') && ro.includes('1:16.5') && ro.includes('110%'), 'بارد 50/60: 150 + 180 = 330 غ، فعلي 1:16.5، مع ملاحظة 110%');
  await page.fill('#ra-ratio', '16');
  ro = await page.locator('#ra-out').innerText();
  check(ro.includes('160 غ') && ro.includes('192 غ') && ro.includes('1:17.6'), 'بارد 50/60 بريشيو 1:16: 160 + 192، فعلي 1:17.6');
  await page.click('[data-mode="coffee"]');
  await page.fill('#ra-total', '330');
  await page.fill('#ra-ratio', '15');
  check((await page.locator('#ra-out').innerText()).includes('20 غ'), 'عكسي 50/60: 330 غ ÷ 1.10 ÷ 15 = 20 غ بن');
  await page.click('[data-mode="ratio"]');
  await page.fill('#ra-coffee', '20');
  await page.fill('#ra-hot', '150');
  await page.fill('#ra-ice', '180');
  check((await page.locator('#ra-out').innerText()).includes('1:16.5'), 'استخراج الريشيو الإجمالي الفعلي من 150 + 180 = 1:16.5');
  await page.click('label.seg-btn:has(input[value="hot"])');
  await page.click('[data-mode="water"]');

  // حفظ وصفة باردة وبقاء الإعداد بعد إعادة الفتح
  await page.goto(url + '#recipes');
  await page.locator('.recipe-card').nth(1).getByRole('button', { name: 'تعديل' }).click();
  await page.click('dialog label.seg-btn:has(input[value="iced"])');
  await page.click('dialog label.seg-btn:has(input[value="50-60"])');
  check((await page.locator('#rf-brew').innerText()).includes('128 غ'), 'محرر الوصفة: 16 غ × 1:16 بارد 50/60 = 128 غ ماء');
  await page.getByRole('button', { name: 'حفظ التعديلات' }).click();
  await page.reload();
  const savedBrew = await page.evaluate(() => { const r = App.data.recipes.find((x) => x.name === 'قهوة اليوم'); return r.brewType + '/' + r.icedSplit; });
  check(savedBrew === 'iced/50-60', 'بعد إعادة الفتح: نوع التحضير وتقسيم البارد محفوظان');

  // الإنتاجية
  await page.goto(url + '#yield');
  await page.click('[data-src="custom"]');
  await page.fill('#yi-amount', '1000');
  await page.selectOption('#yi-unit', 'g');
  await page.fill('#yi-dose', '16');
  const yOut = await page.locator('#yi-out').innerText();
  check(yOut.includes('62.5') && yOut.includes('62 كوب') && yOut.includes('8 غ'), 'الإنتاجية: 62.5 نظري، 62 كامل، 8 غ متبقية');
  check(!(await page.locator('#yi-waste').count()), 'لا حقل هدر في الإنتاجية');

  // التخطيط
  await page.goto(url + '#plan');
  await page.selectOption('#pl-recipe', 'R001');
  await page.fill('#pl-cups', '100');
  const planTxt = await page.locator('#pl-out').innerText();
  check(planTxt.includes('2,000') && planTxt.includes('2 كغ'), 'التخطيط: 100 كوب × 20 غ = 2,000 غ (2 كغ)');
  await page.selectOption('#pl-recipe', 'R003');
  await page.fill('#pl-cups', '10');
  const icedPlan = await page.locator('#pl-out').innerText();
  check(icedPlan.includes('200 غ') && icedPlan.includes('1,500 غ') && icedPlan.includes('1,800 غ'), 'تخطيط 10 أكواب بارد 50/60: 200 غ بن + 1,500 ماء + 1,800 ثلج');
  check(icedPlan.includes('غير محتسب'), 'الماء غير المرتبط بمنتج يظهر «غير محتسب»');
  await page.selectOption('#pl-recipe', 'R001');
  await page.fill('#pl-cups', '2.5');
  check((await page.locator('#pl-cups-err').innerText()).length > 0, 'رفض عدد أكواب كسري');
  await page.fill('#pl-cups', '100');

  // تكلفة الكوب
  await page.goto(url + '#cost');
  check((await page.locator('.breakdown').innerText()).includes('الفلتر'), 'صفحة التكلفة تعرض تفصيل الفلتر');

  // تصدير JSON ثم الاستعادة
  await page.goto(url + '#data');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-export="backup-json"][data-mode="download"]')]);
  const file = path.join(os.tmpdir(), 'coffee-backup-test.json');
  await dl.saveAs(file);
  const backup = JSON.parse(fs.readFileSync(file, 'utf8'));
  check(backup.app === 'coffee-cost' && backup.recipes.some((r) => r.name === 'لاتيه'), 'التصدير: الملف يحتوي الوصفة الجديدة');

  await page.click('#wipe');
  await page.locator('dialog').getByRole('button', { name: 'حذف الكل' }).click();
  const wiped = await page.waitForFunction(() => App.data.recipes.length === 0, null, { timeout: 3000 }).then(() => true, () => false);
  check(wiped, 'حُذفت كل البيانات');

  await page.fill('#imp-text', '{"app":"coffee-cost","version":1,"products":"bad","recipes":[]}');
  await page.click('#imp-go');
  check(await page.locator('dialog', { hasText: 'ملف غير صالح' }).isVisible(), 'رفض نسخة احتياطية تالفة');
  await page.locator('dialog').getByRole('button', { name: 'حسنًا' }).click();

  await page.setInputFiles('#imp-file', file);
  await page.locator('dialog').getByRole('button', { name: 'استبدال البيانات' }).click();
  await page.waitForFunction(() => App.data.recipes.length > 0, null, { timeout: 3000 }).catch(() => {});
  await page.reload();
  const restored = await page.evaluate(() => App.data.recipes.map((r) => r.name));
  check(restored.includes('لاتيه') && restored.includes('V60'), 'الاستعادة نجحت وبقيت بعد إعادة التحميل');

  // استيراد نسخة قديمة فيها هدر
  await page.goto(url + '#data');
  const oldBackup = JSON.stringify({ app: 'coffee-cost', version: 1, settings: { defaultWaste: 0.05 },
    products: [{ id: 'P001', name: 'بن قديم', category: 'coffee', packs: 1, packSize: 1, unit: 'kg', totalPrice: 100, extraCost: 0 }],
    recipes: [{ id: 'R001', name: 'قديمة', coffeeId: 'P001', dose: 20, ratio: 15, waste: 0.04, price: 10, components: [] }] });
  await page.fill('#imp-text', oldBackup);
  await page.click('#imp-go');
  await page.locator('dialog').getByRole('button', { name: 'استبدال البيانات' }).click();
  await page.waitForFunction(() => App.data.recipes[0] && App.data.recipes[0].name === 'قديمة', null, { timeout: 3000 }).catch(() => {});
  await page.reload();
  const st = await page.evaluate(() => ({ raw: localStorage.getItem('coffeeCost.data.v1'), r: App.data.recipes[0] }));
  check(st.r.name === 'قديمة' && st.r.dose === 20 && st.r.brewType === 'hot' && !/waste/i.test(st.raw), 'نسخة قديمة: البيانات محفوظة، الهدر محذوف، والوصفة حارة افتراضيًا');
  await page.goto(url + '#cost');
  check((await page.locator('.breakdown tfoot').innerText()).includes('2.00'), 'تكلفة البن للكوب 2 ريال (100 ر.س/كغ × 20 غ)');

  // الجوال
  {
    const mp0 = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    await mp0.goto(url + '#plan');
    const fs = await mp0.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#pl-cups')).fontSize));
    check(fs >= 16, 'الجوال: خط الحقول 16px على الأقل (لا تكبير تلقائي في iPhone)');
  }
  const mob = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const mp = await mob.newPage();
  mp.on('pageerror', (e) => errors.push(e.message));
  for (const v of ['summary', 'products', 'recipes', 'ratio', 'yield', 'cost', 'plan', 'data']) {
    await mp.goto(url + '#' + v);
    await mp.waitForTimeout(80);
    const overflow = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(overflow <= 1, `الجوال (${v}): لا تمرير أفقي للصفحة`);
    if (shots) await mp.screenshot({ path: path.join(shots, `m-${v}.png`), fullPage: true });
  }
  if (shots) {
    await page.goto(url + '#plan');
    await page.screenshot({ path: path.join(shots, 'plan-desktop.png'), fullPage: true });
    await page.goto(url + '#cost');
    await page.screenshot({ path: path.join(shots, 'cost-desktop.png'), fullPage: true });
  }

  check(errors.length === 0, 'لا أخطاء JavaScript' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await browser.close();
  console.log(failures ? `\n${failures} اختبار فشل` : '\nكل اختبارات الواجهة نجحت');
  process.exit(failures ? 1 : 0);
})();
