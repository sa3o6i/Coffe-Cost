/*
 * إعداد المشاركة عبر Firebase.
 * اتركه null ليعمل التطبيق محليًا على هذا الجهاز فقط.
 * للمشاركة: ضع هنا إعداد مشروع Firebase (من Project settings ← Your apps ← Web app).
 * هذه القيم ليست سرية؛ الحماية تأتي من قواعد Firestore التي تسمح فقط لبريد أفراد الأسرة.
 *
 * window.FIREBASE_CONFIG = {
 *   apiKey: '...',
 *   authDomain: 'xxx.firebaseapp.com',
 *   projectId: 'xxx',
 *   appId: '...',
 * };
 * window.SHARED_SPACE_ID = 'family';
 */
window.FIREBASE_CONFIG = null;
window.SHARED_SPACE_ID = 'family';
