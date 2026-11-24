#!/usr/bin/env node
/* Live, isolated Chromium journeys with synthetic inputs only. No submission to
 * WhatsApp, CRM, notification, uploads or other third parties. The consented
 * chat call goes through the real page, Worker and configured Gemini service.
 * puppeteer-core is installed in a temporary runner directory, not the repo. */
const puppeteer = require('puppeteer-core');
const SITE = 'https://nasr-realestate.github.io';
const CHAT = 'https://royal-snow-ea32.footcai-555.workers.dev/chat';
const VALUATION = 'https://noisy-bush-fd84.footcai-555.workers.dev/api';
const ALLOWED = new Set([new URL(SITE).origin, new URL(CHAT).origin, new URL(VALUATION).origin]);
const checks = [];
const encode = value => String(value).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const clean = value => String(value || '').replace(/\s+/g, ' ').replace(/\b(?:\+?20|0)?1[0125][0-9]{8}\b/g, '[رقم محجوب]').slice(0, 350);
function record(name, ok, detail = {}) {
  checks.push({ name, ok: Boolean(ok), ...detail });
  const line = JSON.stringify({ ok: Boolean(ok), ...detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${line}`);
  if (process.env.GITHUB_ACTIONS) console.log(`::notice title=Browser ${encode(name)}::${encode(line)}`);
}
async function makePage(browser) {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
  await page.setBypassServiceWorker(true); // exercise the fresh deployed page, not a stale cache
  await page.evaluateOnNewDocument(() => {
    window.__auditOpened = 0;
    window.open = () => { window.__auditOpened += 1; return null; };
  });
  const events = { posts: [], blockedPosts: [], pageErrors: [] };
  page.on('pageerror', e => events.pageErrors.push(clean(e.message)));
  await page.setRequestInterception(true);
  page.on('request', req => {
    let origin = '';
    try { origin = new URL(req.url()).origin; } catch {}
    const method = req.method();
    const target = req.url();
    const safePost = method === 'POST' && (target === CHAT || target === VALUATION);
    if (safePost) events.posts.push({ endpoint: target === CHAT ? 'chat' : 'valuation', method });
    const allowed = /^(?:data|blob):/.test(target) || (ALLOWED.has(origin) && (method === 'GET' || method === 'HEAD' || method === 'OPTIONS' || safePost));
    if (!allowed && !['GET', 'HEAD', 'OPTIONS'].includes(method)) events.blockedPosts.push({ method, origin });
    const action = allowed ? req.continue() : req.abort();
    action.catch(() => {});
  });
  return { page, events };
}
async function runAgent(browser) {
  const { page, events } = await makePage(browser);
  try {
    await page.evaluateOnNewDocument(() => { try { localStorage.removeItem('simsar_gemini_consent_v1'); } catch {} });
    await page.goto(`${SITE}/agent.html`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForSelector('#msgInput', { timeout: 15000 });
    await page.type('#msgInput', 'أبحث عن شقة للإيجار في مدينة نصر بحد أقصى ٢٠٠٠٠ جنيه شهريًا.');
    await page.click('#sendBtn');
    await page.waitForSelector('#privacyOverlay.show', { timeout: 10000 });
    const beforeConsent = events.posts.filter(p => p.endpoint === 'chat').length;
    record('consent-before-chat', beforeConsent === 0, { posts_before_consent: beforeConsent });
    const chatResponse = page.waitForResponse(r => r.url() === CHAT && r.request().method() === 'POST', { timeout: 50000 });
    await page.click('#consentAccept');
    const res = await chatResponse;
    let body = null; try { body = await res.json(); } catch {}
    await page.waitForFunction(() => !document.getElementById('sendBtn').disabled, { timeout: 12000 });
    const ui = await page.evaluate(() => ({
      ai: Array.from(document.querySelectorAll('#chatArea .msg-ai')).map(el => el.textContent.trim()),
      data: Array.from(document.querySelectorAll('#chatArea .msg-data')).map(el => el.textContent.trim()),
      summary: document.getElementById('summaryLine')?.textContent || '',
      opened: window.__auditOpened,
    }));
    const ok = res.status() === 200 && body?.ok === true && body?.provider?.name === 'gemini'
      && ui.ai.length > 0 && /Gemini|فحص الموقع/.test(ui.ai.at(-1)) && /إيجار/.test(ui.summary)
      && body?.state?.price?.value === 20000 && ui.opened === 0 && events.pageErrors.length === 0;
    record('actual-agent-reply', ok, { http: res.status(), error: body?.error ?? null, model: body?.provider?.model ?? null,
      state_price: body?.state?.price ?? null, response_shown: ui.ai.length > 0, cards: body?.results?.cards?.length ?? null,
      summary: clean(ui.summary), reply: clean(ui.ai.at(-1)), js_errors: events.pageErrors.slice(0, 4), opened: ui.opened });
    record('agent-no-unrelated-posts', events.posts.filter(p => p.endpoint === 'chat').length === 1 && events.blockedPosts.length === 0 && ui.opened === 0,
      { chat_posts: events.posts.filter(p => p.endpoint === 'chat').length, blocked_posts: events.blockedPosts, automatic_windows: ui.opened });
  } catch (e) {
    record('agent-browser-journey', false, { error: clean(e.message), posts: events.posts, js_errors: events.pageErrors.slice(0, 4) });
  } finally { await page.close(); }
}
async function runValuation(browser) {
  const { page, events } = await makePage(browser);
  try {
    await page.goto(`${SITE}/tools/valuation.html?from=agent&journey=seller`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => Array.from(document.querySelector('#area')?.options || []).some(o => o.value === 'المنطقة السادسة'), { timeout: 20000 });
    await page.select('#area', 'المنطقة السادسة');
    await page.select('#areaType', 'sale');
    await page.select('#propertyType', 'شقة');
    await page.type('#size', '0');
    await page.click('#analyzeBtn');
    const invalid = await page.$eval('#error-box', el => ({ text: el.textContent, shown: getComputedStyle(el).display !== 'none' }));
    record('valuation-validation-before-request', invalid.shown && /مساحة صحيحة/.test(invalid.text)
      && events.posts.filter(p => p.endpoint === 'valuation').length === 0,
      { message: clean(invalid.text), valuation_posts: events.posts.filter(p => p.endpoint === 'valuation').length });
    await page.$eval('#size', el => { el.value = ''; });
    await page.type('#size', '180');
    const valuationResponse = page.waitForResponse(r => r.url() === VALUATION && r.request().method() === 'POST', { timeout: 40000 });
    await page.click('#analyzeBtn');
    const res = await valuationResponse;
    let body = null; try { body = await res.json(); } catch {}
    if (res.status() === 200) await page.waitForSelector('#result.show', { timeout: 10000 });
    else await page.waitForFunction(() => getComputedStyle(document.getElementById('error-box')).display !== 'none', { timeout: 10000 });
    const ui = await page.evaluate(() => ({
      result: document.getElementById('result').classList.contains('show'),
      estimate: document.getElementById('estimate').textContent,
      area: document.getElementById('areaFound').textContent,
      confidence: document.getElementById('confidence').textContent,
      count: document.getElementById('sampleCount').textContent,
      period: document.getElementById('marketPeriod').textContent,
      updated: document.getElementById('snapshotUpdated').textContent,
      note: document.getElementById('valuationNature').textContent,
      warning: document.getElementById('confidenceWarningText').textContent,
      back: document.getElementById('backToAgentBtn')?.getAttribute('href') || '',
      error: document.getElementById('error-box').textContent,
      opened: window.__auditOpened,
    }));
    const url = new URL(ui.back || '/', SITE);
    record('actual-valuation-result', res.status() === 200 && body?.api_contract === 'd1-price-snapshots-v2' && ui.result
      && ui.estimate.trim() !== '—' && /ليس تقييمًا مهنيًا/.test(ui.note)
      && url.pathname === '/agent.html' && url.searchParams.get('return') === 'valuation'
      && Number(url.searchParams.get('estimate')) > 0 && ui.opened === 0 && events.pageErrors.length === 0,
      { http: res.status(), code: body?.code ?? null, displayed: ui.result, area: clean(ui.area), confidence: clean(ui.confidence),
        count: clean(ui.count), period: clean(ui.period), snapshot: clean(ui.updated), warning: clean(ui.warning),
        return_link: url.pathname === '/agent.html' && url.searchParams.get('return') === 'valuation', js_errors: events.pageErrors.slice(0, 4),
        error: res.status() !== 200 ? clean(ui.error) : null });
    if (ui.result && url.pathname === '/agent.html' && url.searchParams.get('return') === 'valuation') {
      await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForSelector('#chatArea', { timeout: 10000 });
      const back = await page.evaluate(() => ({ text: document.querySelector('#chatArea').textContent, location: location.search, opened: window.__auditOpened }));
      record('valuation-to-agent-handoff', /رجعت من أداة التقييم/.test(back.text) && !/estimate=/.test(back.location) && back.opened === 0,
        { banner: /رجعت من أداة التقييم/.test(back.text), valuation_removed_from_address_bar: !/estimate=/.test(back.location), automatic_windows: back.opened });
    } else record('valuation-to-agent-handoff', false, { reason: 'no valid result or return URL' });
    record('valuation-no-unrelated-posts', events.posts.filter(p => p.endpoint === 'valuation').length === 1 && events.blockedPosts.length === 0,
      { valuation_posts: events.posts.filter(p => p.endpoint === 'valuation').length, blocked_posts: events.blockedPosts });
  } catch (e) {
    record('valuation-browser-journey', false, { error: clean(e.message), posts: events.posts, js_errors: events.pageErrors.slice(0, 4) });
  } finally { await page.close(); }
}
(async () => {
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_BIN, headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try { await runAgent(browser); await runValuation(browser); } finally { await browser.close(); }
  const failed = checks.filter(c => !c.ok).map(c => c.name);
  const summary = { tested_at: new Date().toISOString(), viewport: '390x844', total: checks.length, passed: checks.length - failed.length, failed };
  console.log(`SUMMARY ${JSON.stringify(summary)}`);
  if (process.env.GITHUB_ACTIONS) console.log(`::notice title=AI browser summary::${encode(JSON.stringify(summary))}`);
  if (failed.length) process.exitCode = 1;
})().catch(e => {
  record('browser-launch', false, { error: clean(e.message) });
  process.exitCode = 1;
});
