// Tests: firebase-messaging-sw.js — تقييد روابط الإشعارات
//
// سبب الوجود (2026-11-22): كان `notificationclick` يفتح `payload.data.url` كما
// هو (أي أصل، وبعض المتصفحات تقبل javascript:)، ويستدعي decodeURIComponent على
// رابط مشوّه الترميز فيرمي استثناءً فيُفشل الضغط بالكامل. sw.js كان محميًا
// بالفعل، وهذا الملف لم يكن. الاختبار يشغّل الملف فعليًا داخل vm مع بدائل
// importScripts/firebase/self/clients ويقيس ما يُفتح فعلًا.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SRC = readFileSync(new URL('../../firebase-messaging-sw.js', import.meta.url), 'utf8');
const ORIGIN = 'https://nasr-realestate.github.io';
const abs = (pathname) => new URL(pathname, `${ORIGIN}/`).href;

function createSw({ openClients = [] } = {}) {
  const listeners = new Map();
  const notifications = [];
  const openedWindows = [];
  const focused = [];
  const imported = [];
  let backgroundHandler = null;

  const self = {
    location: { origin: ORIGIN },
    addEventListener(type, handler) { listeners.set(type, handler); },
    registration: {
      showNotification: async (title, options) => { notifications.push({ title, options }); },
    },
  };

  const clients = {
    async matchAll() {
      return openClients.map((url) => ({
        url,
        focus: async () => { focused.push(url); return null; },
      }));
    },
    async openWindow(url) { openedWindows.push(url); return null; },
  };

  const sandbox = {
    self,
    clients,
    importScripts: (url) => { imported.push(url); },
    firebase: {
      initializeApp: () => {},
      messaging: () => ({ onBackgroundMessage: (handler) => { backgroundHandler = handler; } }),
    },
    URL,
    console,
    decodeURIComponent,
  };
  vm.createContext(sandbox);
  vm.runInContext(SRC, sandbox, { filename: 'firebase-messaging-sw.js' });

  return {
    notifications, openedWindows, focused, imported,
    click: async (data) => {
      const handler = listeners.get('notificationclick');
      assert.ok(handler, 'معالج notificationclick مفقود');
      const pending = [];
      handler({ notification: { close() {}, data }, waitUntil: (p) => pending.push(p) });
      await Promise.all(pending);
    },
    push: async (payload) => {
      assert.ok(backgroundHandler, 'onBackgroundMessage غير مسجّل');
      backgroundHandler(payload);
      await new Promise((resolve) => setTimeout(resolve, 0));
    },
  };
}

test('السكربت يحمّل Firebase بنسخة مثبّتة ولا يسجّل SW آخر', () => {
  const sw = createSw();
  assert.equal(sw.imported.length, 2);
  for (const url of sw.imported) {
    assert.match(url, /^https:\/\/www\.gstatic\.com\/firebasejs\/10\.12\.2\/firebase-(app|messaging)-compat\.js$/);
  }
});

test('الإشعار في الخلفية: الرابط الخارجي والمشوّه يُستبدل بالرئيسية', async () => {
  const sw = createSw();

  await sw.push({ data: { title: 'وحدة جديدة', body: 'شقة 200م', url: 'https://evil.example/%E0%A4%A' } });
  assert.equal(sw.notifications.length, 1);
  assert.equal(sw.notifications[0].options.data.url, `${ORIGIN}/`);

  await sw.push({ data: { title: 'x', url: 'javascript:alert(1)' } });
  assert.equal(sw.notifications[1].options.data.url, `${ORIGIN}/`, 'javascript: مرفوض');

  await sw.push({ data: { title: 'x', url: '/properties/apartment-rent-tawfik-buildings-25k/' } });
  assert.equal(sw.notifications[2].options.data.url, abs('/properties/apartment-rent-tawfik-buildings-25k/'));
});

test('الضغط على إشعار: يفتح روابط الموقع فقط، ولا يرمي على ترميز مشوّه', async () => {
  const sw = createSw();

  await sw.click({ url: 'https://evil.example/phish' });
  assert.equal(sw.openedWindows.at(-1), `${ORIGIN}/`);

  await sw.click({ url: '//evil.example/phish' });
  assert.equal(sw.openedWindows.at(-1), `${ORIGIN}/`, 'مسار يبدأ // مرفوض');

  await sw.click({ url: 'javascript:alert(1)' });
  assert.equal(sw.openedWindows.at(-1), `${ORIGIN}/`);

  await sw.click({ url: '/properties/apartment-rent-tawfik-buildings-25k/' });
  assert.equal(sw.openedWindows.at(-1), abs('/properties/apartment-rent-tawfik-buildings-25k/'));

  await sw.click({ url: '/agent.html' });
  assert.equal(sw.openedWindows.at(-1), abs('/agent.html'));
});

test('نافذة مفتوحة على نفس الرابط تُركَّز بدل فتح تبويب جديد — حتى مع ترميز مشوّه', async () => {
  const target = abs('/agent.html');
  const sw = createSw({ openClients: [target] });

  await sw.click({ url: target });
  assert.equal(sw.focused.length, 1, 'التركيز على التبويب القائم');
  assert.equal(sw.openedWindows.length, 0);

  // عنوان عميل بترميز فاسد لا يكسر المقارنة (كان decodeURIComponent يرمي هنا)
  const weird = createSw({ openClients: [`${ORIGIN}/%E0%A4%A`] });
  await weird.click({ url: '/agent.html' });
  assert.equal(weird.openedWindows.at(-1), abs('/agent.html'));
});
