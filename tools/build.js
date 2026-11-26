/*
 * يبني نسخة من ملف واحد: dist/coffee-cost.html
 * (كل CSS و JS مضمّنان، تعمل بالنقر المزدوج دون خادم).
 * الاستخدام: node tools/build.js   — أو مع --body لإخراج محتوى الصفحة فقط (للمعاينة المستضافة).
 */
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const html = read('index.html');
const css = read('css/styles.css');
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
const js = scripts.map((s) => `/* ${s} */\n` + read(s).replace(/<\/script/gi, '<\\/script')).join('\n');
const body = html.split('<!--APP-BODY-START-->')[1].split('<!--APP-BODY-END-->')[0];
const fonts = html.match(/<link rel="stylesheet" href="https:\/\/fonts[^>]+>/)[0];
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });

const full = html
  .replace('<link rel="stylesheet" href="css/styles.css">', () => `<style>\n${css}\n</style>`)
  .replace(/<!--APP-SCRIPTS-START-->[\s\S]*<!--APP-SCRIPTS-END-->/, () => `<script>\n${js}\n</script>`);
fs.writeFileSync(path.join(root, 'dist/coffee-cost.html'), full);
// مجلد جاهز للرفع على استضافة ثابتة (Netlify / GitHub Pages): dist/site/index.html
fs.mkdirSync(path.join(root, 'dist/site'), { recursive: true });
// سياسة أمان المحتوى للموقع المنشور: تحدد من أين تُحمَّل السكربتات وإلى أين تُرسل البيانات.
// المصادر الخارجية: خطوط Google، ومكتبة Firebase من gstatic، وخدمات Google لتسجيل الدخول وFirestore.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.gstatic.com https://apis.google.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  'font-src https://fonts.gstatic.com',
  "img-src 'self' data: https://*.googleusercontent.com",
  "connect-src 'self' https://firestore.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://firebaseinstallations.googleapis.com",
  'frame-src https://*.firebaseapp.com https://*.web.app https://accounts.google.com https://apis.google.com',
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');
const site = full
  .replace('<meta charset="utf-8">', () => `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${CSP}">\n<meta name="referrer" content="strict-origin-when-cross-origin">`);
fs.writeFileSync(path.join(root, 'dist/site/index.html'), site);

if (process.argv.includes('--body')) {
  const out = process.argv[process.argv.indexOf('--body') + 1];
  const page = `<title>تكاليف وصفات القهوة</title>
<meta name="claude:viewport-fit-sides" content="cover">
${fonts}
<style>\n${css}\n</style>
<script>document.documentElement.lang='ar';document.documentElement.dir='rtl';</script>
${body}
<script>\n${js}\n</script>\n`;
  fs.writeFileSync(out, page);
}
console.log('built dist/coffee-cost.html');
