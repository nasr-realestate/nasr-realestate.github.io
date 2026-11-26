// حراسة إصلاح فحص الهاتف: لا تحجب دعوة التنبيهات العقار المميز،
// ولا تُقص جملة تعريف «سمسار طلبك» عند ضيق الشاشة.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const PUSH_JS = read('assets/js/push-notifications.js');
const PUSH_INC = read('_includes/push-notifications.html');
const HOME = read('index.html');
const CSS = read('assets/css/style.css');
const HOME_CSS = read('assets/css/route-home.min.css');

function initPush({ homepage }) {
  const callbacks = {};
  const moves = [];
  const banner = {};
  const hero = {
    insertAdjacentElement(where, element) { moves.push({ where, element }); }
  };
  const document = {
    readyState: 'loading',
    addEventListener(event, callback) { callbacks[event] = callback; },
    querySelector(selector) {
      if (selector === 'body.homepage .hp-hero') return homepage ? hero : null;
      if (selector === '.push-banner') return banner;
      return null;
    },
    querySelectorAll() { return []; }
  };
  const window = { addEventListener(event, callback) { callbacks[event] = callback; } };
  const storage = { getItem() { return null; } };
  vm.runInNewContext(PUSH_JS, { document, window, localStorage: storage });
  assert.equal(typeof callbacks.DOMContentLoaded, 'function');
  callbacks.DOMContentLoaded(); // قبل load أو استدعاء شبكة push
  return { moves, banner, callbacks };
}

test('بانر التنبيهات ينتقل تحت العقار المميز على الرئيسية فقط قبل ظهوره', () => {
  const home = initPush({ homepage: true });
  assert.equal(home.moves.length, 1);
  assert.equal(home.moves[0].where, 'afterend');
  assert.equal(home.moves[0].element, home.banner);
  assert.equal(typeof home.callbacks.load, 'function', 'لا يبدأ جلب الاشتراك قبل نقل البانر');

  const otherPage = initPush({ homepage: false });
  assert.equal(otherPage.moves.length, 0, 'الصفحات الأخرى تحتفظ بالبانر العائم');
});

test('بانر الرئيسية ضمن تدفق الصفحة على الهاتف فقط، مع بقاء الإغلاق والتفعيل', () => {
  const css = PUSH_INC.match(/<style>([\s\S]*?)<\/style>/)?.[1] || '';
  const mobile = css.slice(css.indexOf('@media (max-width:600px)'));
  assert.match(css, /\.push-banner\{position:fixed;/, 'الإعداد الافتراضي يبقى عائمًا');
  assert.match(mobile, /body\.homepage \.hp-hero \+ \.push-banner\{position:static;/,
    'البانر بعد الهيرو ليس طبقة فوق المحتوى على الهاتف');
  assert.match(PUSH_INC, /data-push-enable[\s\S]*data-push-dismiss/,
    'خيارات التفعيل والإغلاق ما زالت متاحة');
  assert.match(PUSH_JS, /function dismissPrompt\(\)[\s\S]*?el\.classList\.remove\('push-banner-visible'\)/,
    'الإغلاق يخفي البانر المعروض');
});

test('جملة تعريف الشخص والكيان تلتف عند المسافات، والقاعدة موجودة في CSS المنشور', () => {
  const intro = HOME.match(/<p class="hp-hero-contact">([\s\S]*?)<\/p>/)?.[1] || '';
  assert.match(intro, /<span><strong>سمسار طلبك<\/strong> هو طارق طنطاوي/);
  assert.match(CSS, /body\.homepage \.hp-hero-contact > span:first-child\s*\{\s*white-space:\s*normal;/,
    'السطر الأول فقط يستطيع الالتفاف ولا تُقسّم كلماته العربية');
  assert.match(HOME_CSS, /body\.homepage \.hp-hero-contact>span:first-child\{white-space:normal\}/,
    'يجب إعادة بناء CSS عند تغيير المصدر');
});
