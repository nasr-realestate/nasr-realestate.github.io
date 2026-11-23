import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const html = await readFile(new URL('../../guide-imdad-tamween.html', import.meta.url), 'utf8');
const script = html.match(/<script>\s*([\s\S]*?)<\/script>/)?.[1];
assert.ok(script, 'guide script must exist');
const storageKey = 'guide-imdad-tamween-v1';

// Keys present before the document review. A visitor's existing data must survive updates.
const legacyKeys = `paper_contract paper_receipts paper_id paper_buyer_id paper_utilities paper_letters
paper_notes paper_bag paper_notes_text contractType contract_number contract_holder installments
last_payment remaining_amount installments_notes fund_address fund_hours fund_officer fund_phone
q1 q2 q3 q4 q5 q6 q7 q8 q9 q10 q11 q12 q13 q14 q15 q16 fund_answers fee_transfer fee_contract
fee_civilian fee_payment fee_duration fee_paid fee_receipt fee_estimate buyerType buyer_name
buyer_phone b1 b2 b3 b4 a1 a2 a3 a4 a5 a6 a7 a8 a9 a10 a11 a12 transfer_date transfer_ref
transfer_officer followup_date after_notes seller buyer_plan price deposit balance payment_plan
place timing contract_clauses final_notes`.split(/\s+/);

class Element {
  constructor({ key = null, type = '', value = '', step = null } = {}) {
    this.key = key;
    this.type = type;
    this.value = value;
    this.checked = false;
    this.step = step;
    this.style = {};
    this.textContent = '';
    this.children = [];
    this.listeners = {};
    this.classes = new Set();
    this.classList = {
      add: name => this.classes.add(name),
      remove: name => this.classes.delete(name),
      toggle: (name, enabled) => enabled ? this.classes.add(name) : this.classes.delete(name),
      contains: name => this.classes.has(name),
    };
  }
  getAttribute(name) {
    if (name === 'data-key') return this.key;
    if (name === 'data-step') return String(this.step);
    return null;
  }
  addEventListener(type, listener) { this.listeners[type] = listener; }
  dispatch(type) { this.listeners[type]?.(); }
  appendChild(child) { this.children.push(child); }
  set innerHTML(value) { if (value === '') this.children = []; }
}

function readFields() {
  const tags = html.match(/<input\b[^>]*\bdata-key="[^"]+"[^>]*>|<textarea\b[^>]*\bdata-key="[^"]+"[^>]*>[\s\S]*?<\/textarea>/g) || [];
  return tags.map(tag => {
    const opening = tag.match(/^<[^>]+>/)[0];
    const attributes = Object.fromEntries([...opening.matchAll(/([\w-]+)="([^"]*)"/g)].map(match => [match[1], match[2]]));
    const textarea = opening.startsWith('<textarea');
    return new Element({
      key: attributes['data-key'],
      type: textarea ? 'textarea' : (attributes.type || 'text'),
      value: textarea ? tag.slice(opening.length, -'</textarea>'.length) : (attributes.value || ''),
    });
  });
}

function readDocumentItems(id) {
  const list = html.match(new RegExp(`<(?:ul|ol)\\b[^>]*id="${id}"[^>]*>([\\s\\S]*?)<\\/(?:ul|ol)>`));
  assert.ok(list, `missing document list: ${id}`);
  return [...list[1].matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map(match => ({
    textContent: match[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(),
  }));
}

function openGuide(saved) {
  const fields = readFields();
  const documentValues = readDocumentItems('document-values');
  const documentClauses = readDocumentItems('document-clauses');
  const documentTranscription = readDocumentItems('document-transcription');
  const steps = Array.from({ length: 10 }, (_, step) => new Element({ step }));
  const elements = Object.fromEntries(['stepper', 'progressBar', 'progressText', 'savedAt', 'prevBtn', 'nextBtn', 'reportText', 'toast'].map(id => [id, new Element()]));
  elements['step-9'] = steps[9];
  const values = new Map(saved === undefined ? [] : [[storageKey, JSON.stringify(saved)]]);
  const localStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
  };
  let confirmed = true;
  let printed = false;
  let copied = '';
  const window = { scrollTo() {}, print() { printed = true; } };
  const document = {
    querySelectorAll: selector => {
      if (selector === '[data-key]') return fields;
      if (selector === '.step') return steps;
      if (selector === '#document-values > li') return documentValues;
      if (selector === '#document-clauses > li') return documentClauses;
      if (selector === '#document-transcription > li') return documentTranscription;
      return [];
    },
    querySelector: selector => selector === '[data-key="contract_clauses"]' ? fields.find(field => field.key === 'contract_clauses') : null,
    getElementById: id => elements[id] || null,
    createElement: () => new Element(),
    addEventListener() {},
  };
  const navigator = { clipboard: { writeText(text) { copied = text; return Promise.resolve(); } } };
  Object.assign(window, { document, localStorage, navigator, confirm: () => confirmed, setTimeout: () => 0, clearTimeout() {} });
  window.window = window; // In a browser window properties are also globals.
  runInNewContext(script, window);
  return {
    fields, elements, steps, window, localStorage,
    field: key => fields.find(field => field.key === key),
    saved: () => JSON.parse(localStorage.getItem(storageKey)),
    confirm: value => { confirmed = value; },
    printed: () => printed,
    copied: () => copied,
  };
}

function legacySave() {
  const fields = readFields();
  const state = {};
  for (const key of legacyKeys) {
    const field = fields.find(item => item.key === key);
    assert.ok(field, `legacy field removed: ${key}`);
    if (field.type === 'radio') state[key] = { contractType: 'admin', installments: 'remaining', buyerType: 'civilian' }[key];
    else if (field.type === 'checkbox') state[key] = key.length % 2 === 0;
    else if (field.type === 'date') state[key] = '2026-11-23';
    else state[key] = `synthetic-${key}`;
  }
  state.unrecognized_legacy_key = 'retain this field too';
  return state;
}

test('every legacy field and an unknown legacy key survive loading and saving', () => {
  const old = legacySave();
  const guide = openGuide(old);
  assert.deepEqual(guide.saved(), old, 'initial load must not overwrite existing storage');
  assert.equal(guide.field('contract_clauses').value, old.contract_clauses);
  assert.equal(guide.fields.find(field => field.key === 'contractType' && field.checked).value, old.contractType);
  assert.equal(guide.field('q4').checked, old.q4);
  guide.field('price').value = 'synthetic-updated-price';
  guide.field('price').dispatch('input');
  const updated = guide.saved();
  for (const [key, value] of Object.entries(old)) {
    assert.deepEqual(updated[key], key === 'price' ? 'synthetic-updated-price' : value, `lost ${key}`);
  }
  assert.equal(updated.paper_conversion, false);
  assert.equal(updated.q17, false);
});

test('all earlier contract choices remain readable after a save', () => {
  for (const contractType of ['final', 'admin', 'signature', 'registered', 'unknown']) {
    const guide = openGuide({ ...legacySave(), contractType });
    assert.equal(guide.fields.find(field => field.key === 'contractType' && field.checked).value, contractType);
    guide.field('final_notes').dispatch('input');
    assert.equal(guide.saved().contractType, contractType);
  }
});

test('the report distinguishes historical document facts from current unknowns', () => {
  const guide = openGuide(legacySave());
  const report = guide.elements.reportText.textContent;
  for (const phrase of ['١٣ سبتمبر ٢٠١٥', 'رابعة العدوية', 'تطابقه', '١٠٥ م²', 'البند ١٢', 'موافقة كتابية', 'الصفة الحالي', 'حقيبة الأوراق']) {
    assert.ok(report.includes(phrase), `report is missing ${phrase}`);
  }
  assert.match(report, /يحتاج تأكيدًا/);
  assert.match(report, /لا يثبت العقد وحده/);
  assert.match(report, /synthetic-contract_clauses/);
  assert.doesNotMatch(html, /(?:drive|docs)\.google\.com/i);
  assert.doesNotMatch(html, /10% من قيمة العقد/);
});

// Numbering refers to positions in the actual eight-page PDF, checked against its images:
// 1 title/date; 2 introduction and clauses 1–2; 3 description and clauses 3–4;
// 4 clauses 5–8; 5 clauses 9–11; 6 clauses 12–16; 7 clauses 17–20;
// 8 clause 21, signatures and stamp. The private source itself must never be committed.
test('page citations in the guide and generated report follow the original PDF order', () => {
  const intro = html.match(/<section class="step active" data-step="0"[\s\S]*?<\/section>/)?.[0];
  assert.ok(intro, 'document summary section must exist');
  assert.match(intro, /١٣ سبتمبر ٢٠١٥ \(ص ١؛ التوقيعات ص ٨\)/);
  assert.match(intro, /سنة ١٩٩٧ \(ص ٢\)/);
  assert.match(intro, /رابعة العدوية» بمدينة نصر \(ص ٢\)/);
  assert.match(intro, /وصف الوحدة في العقد \(ص ٣\)<\/strong>\s*<span>١٠٥ م²/);
  assert.match(intro, /الاستخدام يحتاج مراجعة \(ص ١–٢\)/);
  assert.match(intro, /الأرض والأجزاء الأخرى \(ص ٢ و٥\)/);
  assert.match(intro, /البند ١٢ \(ص ٦\)/);
  assert.match(intro, /البنود ١٣ و١٥ و١٦[^\n]*\(ص ٦\)/);
  assert.match(intro, /البنود ١٧–٢٠[^\n]*\(ص ٧\).*البند ٢١[^\n]*\(ص ٨\)/);

  const lines = openGuide().elements.reportText.textContent.split('\n');
  const line = phrase => {
    const found = lines.find(item => item.includes(phrase));
    assert.ok(found, `missing report line containing ${phrase}`);
    return found;
  };
  assert.match(line('عقد تنازل ثلاثي سابق بتاريخ'), /٢٠١٥ \(ص ١؛ التوقيعات ص ٨\).*١٩٩٧ \(ص ٢\)/);
  assert.match(line('المشروع في العقد:'), /\(ص ٢\)/);
  assert.match(line('الوصف بخط اليد'), /١٠٥ م².*\(ص ٣\)/);
  assert.match(line('الاستخدام: العقد'), /\(ص ١–٢\)/);
  assert.match(line('الأرض: العقد'), /\(ص ٢ و٥\)/);
  assert.match(line('البند ١٢ يشترط'), /\(ص ٦\)/);
  assert.match(line('البند ٦ يتناول'), /\(ص ٤\)/);
  assert.match(line('البنود ١٣ و١٥ و١٦'), /\(ص ٦\).*\(ص ٧\).*\(ص ٨\)/);
});

test('the full set of source-backed values and 21 clause explanations reaches the report without prefilling a visitor’s fields', () => {
  const values = readDocumentItems('document-values');
  const clauses = readDocumentItems('document-clauses');
  assert.equal(values.length, 13);
  assert.equal(clauses.length, 21);
  const toArabicDigits = n => String(n).replace(/\d/g, digit => '٠١٢٣٤٥٦٧٨٩'[Number(digit)]);
  clauses.forEach((item, index) => {
    assert.ok(item.textContent.startsWith(`البند ${toArabicDigits(index + 1)} (`), `clause ${index + 1} is missing or out of order`);
  });
  const guide = openGuide();
  const report = guide.elements.reportText.textContent;
  for (const item of [...values, ...clauses]) {
    assert.ok(report.includes(item.textContent), `report omitted the displayed item: ${item.textContent.slice(0, 50)}`);
  }
  assert.match(report, /٥\/٢\/٩٧.*السنة برقمين/);
  assert.match(report, /خانات حدود الوحدة الأربع.*تبدو غير مملوءة/);
  assert.match(report, /١٥ يومًا.*ليست مدة إجراء التنازل/);
  assert.match(report, /من تاريخ استلام الطرف الثاني لها/);
  assert.match(report, /سعر الصفقة الحالية غير معلوم/);
  assert.match(report, /لا يحدد مبلغ الرسوم أو نسبتها/);
  assert.equal(guide.field('contract_number').value, '');
  assert.equal(guide.field('contract_holder').value, '');
  assert.equal(guide.field('price').value, '');
  assert.equal(guide.saved().contract_number, '');
  assert.doesNotMatch(html, /[0-9٠-٩]{14}/u, 'the public guide must not contain identity numbers');
});

test('a redacted preliminary transcript of the introduction and all clauses is accessible and included in the report', () => {
  const transcription = readDocumentItems('document-transcription');
  assert.equal(transcription.length, 22);
  assert.match(transcription[0].textContent, /^التمهيد \(ص ٢\):/);
  const toArabicDigits = n => String(n).replace(/\d/g, digit => '٠١٢٣٤٥٦٧٨٩'[Number(digit)]);
  transcription.slice(1).forEach((item, index) => {
    assert.ok(item.textContent.startsWith(`البند ${toArabicDigits(index + 1)} (`), `transcript clause ${index + 1} is missing or out of order`);
  });
  assert.match(html, /<details class="contract-transcript">\s*<summary>افتحي تفريغ التمهيد والبنود ١–٢١<\/summary>/);
  assert.match(transcription[0].textContent, /المتخذة رقم \(\[محجوب للخصوصية\]\) بالعقار رقم \(\[محجوب للخصوصية\]\)/);
  assert.match(transcription[2].textContent, /الحدود المكتوبة بخط اليد محجوبة/);
  assert.match(transcription[12].textContent, /لا يجوز للطرف الثالث التصرف بالبيع أو الهبة أو الرهن أو الإيجار.*سداد الرسوم المقررة بالصندوق/);
  assert.match(transcription[15].textContent, /\[عبارة الربط غير محسومة\]/);
  assert.match(transcription[18].textContent, /لا يحق للطرف الثالث في حالة فسخ العقد إخراج أية منقولات/);
  assert.match(transcription[20].textContent, /\[الكلمة الأخيرة غير محسومة في الصورة\]/);
  assert.match(transcription[21].textContent, /ثلاث نسخ تم تسليم نسخة لكل طرف/);
  assert.doesNotMatch(html, /(?:الوحدة|العقار)\s+رقم\s*[(]?[0-9٠-٩]+/u, 'unit and building numbers must stay private');

  const guide = openGuide();
  const report = guide.elements.reportText.textContent;
  assert.match(report, /تفريغ التمهيد والبنود ١–٢١ — أولي وغير مصدق/);
  assert.match(report, /ملاحظات عن الحجب أو الشطب أو القراءة غير المحسومة وليست نصًا من العقد/);
  for (const item of transcription) {
    assert.ok(report.includes(item.textContent), `report omitted transcript part: ${item.textContent.slice(0, 50)}`);
  }
  assert.match(report, /عنوان تاريخي لا يثبت المقر الحالي/);
  assert.equal(guide.field('fund_address').value, '', 'the historical office address must not prefill the current address');
  assert.equal(guide.saved().fund_address, '');
});

test('new questions, report, copy, print and explicit reset work on a fresh visit', () => {
  const guide = openGuide();
  assert.equal(guide.fields.some(field => field.key === 'contractType' && field.checked), false);
  assert.match(guide.field('contract_clauses').value, /التحقق من المستحقات/);
  assert.doesNotMatch(guide.field('contract_clauses').value, /البائع يقر بخلاص/);
  guide.field('q17').checked = true;
  guide.field('q17').dispatch('change');
  for (let i = 0; i < 9; i++) guide.window.nextStep();
  assert.ok(guide.steps[9].classList.contains('active'));
  assert.match(guide.elements.reportText.textContent, /\[✓\] ما إجراءات الموافقة الكتابية/);
  guide.window.copyReport();
  assert.match(guide.copied(), /رابعة العدوية/);
  guide.window.printReport();
  assert.ok(guide.printed());
  guide.confirm(false);
  const before = guide.saved();
  guide.window.resetAll();
  assert.deepEqual(guide.saved(), before, 'cancelled reset must not change storage');
  guide.confirm(true);
  guide.window.resetAll();
  assert.equal(guide.saved().q17, false);
  assert.match(guide.saved().contract_clauses, /التحقق من المستحقات/);
});
