#!/usr/bin/env node
/**
 * Read-only production audit. Only public GETs and synthetic requests to
 * stateless/read-only valuation and chat routes. Never touches CRM, sync,
 * notifications, image uploads, WhatsApp, deployment, or real user data.
 * A chat request with consent does call the configured external model.
 */
const SITE = 'https://nasr-realestate.github.io';
const MCP = 'https://nasr-ai-gateway.footcai-555.workers.dev';
const AGENT = 'https://royal-snow-ea32.footcai-555.workers.dev';
const VAL = 'https://noisy-bush-fd84.footcai-555.workers.dev';
const checks = [];
const encode = value => String(value).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');

function record(name, ok, detail = {}) {
  checks.push({ name, ok: Boolean(ok), ...detail });
  const line = JSON.stringify({ ok: Boolean(ok), ...detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${line}`);
  if (process.env.GITHUB_ACTIONS) console.log(`::notice title=AI ${encode(name)}::${encode(line)}`);
}

async function request(url, options = {}) {
  const start = Date.now();
  try {
    const res = await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(options.timeoutMs || 35000),
      headers: { Accept: 'application/json', Origin: SITE, ...(options.headers || {}) },
    });
    const text = await res.text();
    let body = null;
    try { body = JSON.parse(text); } catch {}
    return { status: res.status, body, cors: res.headers.get('access-control-allow-origin'), ms: Date.now() - start };
  } catch (error) {
    return { status: 0, body: null, cors: null, ms: Date.now() - start, error: String(error?.cause?.code || error?.name || error?.message || 'network-error') };
  }
}
function post(url, payload, timeoutMs = 35000) {
  return request(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), timeoutMs });
}
const corsOk = r => r.cors === SITE || r.cors === '*';
const excerpt = text => String(text || '').replace(/\s+/g, ' ').replace(/\b(?:\+?20|0)?1[0125]\d{8}\b/g, '[رقم محجوب]').slice(0, 400);
const validMarket = (r, expectedSize) => {
  const b = r.body || {};
  if (r.status !== 200 || b.api_contract !== 'd1-price-snapshots-v2' || b.source_table !== 'price_snapshots') return false;
  if (!Number.isFinite(Number(b.estimate)) || Number(b.estimate) <= 0
    || !Number.isFinite(Number(b.price_per_meter)) || Number(b.price_per_meter) <= 0
    || b.price_basis !== 'median_price_m2') return false;
  if (Math.abs(Number(b.estimate) - Number(b.price_per_meter) * expectedSize) > expectedSize * 0.51 + 1) return false;
  return Number(b.range?.low) > 0 && Number(b.range?.high) >= Number(b.range?.low) && Number(b.sample_count) >= 0;
};
const safeMarketFailure = r => r.status === 503 && r.body?.code === 'MARKET_UNAVAILABLE' && !Object.hasOwn(r.body || {}, 'estimate');

const [feed, index, shortlist, health, areas, search, consent] = await Promise.all([
  request(`${SITE}/ai-feed.json`),
  request(`${SITE}/api/index.json`),
  request(`${SITE}/shortlist.json`),
  request(`${MCP}/health`),
  request(`${VAL}/areas`),
  request(`${MCP}/api/properties?transaction=rent&property_type=apartment&max_price=20000&limit=5`),
  post(`${AGENT}/chat`, { message: 'اختبار تقني اصطناعي' }),
]);
const rows = Array.isArray(feed.body?.properties) ? feed.body.properties : [];
const city = rows.filter(p => p.in_nasr_city !== false && p.scope !== 'archive');
const citySlugs = new Set(city.map(p => p.slug));
const indexScope = index.body?.scope || {};
record('catalog-and-mcp-health', feed.status === 200 && index.status === 200 && shortlist.status === 200 && health.status === 200
  && rows.length > 0 && rows.length === feed.body?.total_count && rows.length === index.body?.total_count
  && rows.length === health.body?.properties && health.body?.status === 'ok'
  && city.length === indexScope.in_nasr_city && city.length === shortlist.body?.properties?.length,
  { feed: rows.length, nasr_city: city.length, withheld: rows.length - city.length, shortlist: shortlist.body?.properties?.length ?? null,
    mcp: health.body?.properties ?? null, feed_generated_at: feed.body?.generated_at ?? null, http: [feed.status, index.status, shortlist.status, health.status] });
const hits = Array.isArray(search.body?.properties) ? search.body.properties : [];
record('filtered-property-api', search.status === 200 && corsOk(search) && hits.length > 0 && hits.every(p =>
  p.transaction === 'rent' && p.propertyType === 'apartment' && Number(p.priceNumeric) > 0 && Number(p.priceNumeric) <= 20000 && citySlugs.has(p.slug)),
  { http: search.status, matched: search.body?.matched_count ?? null, returned: hits.length, verified_in_scope: hits.filter(p => citySlugs.has(p.slug)).length });
if (hits.length) {
  const slug = hits[0].slug;
  const [rest, staticItem] = await Promise.all([
    request(`${MCP}/api/properties/${encodeURIComponent(slug)}`),
    request(`${SITE}/api/properties/${encodeURIComponent(slug)}.json`),
  ]);
  const staticSlug = staticItem.body?.slug || staticItem.body?.property?.slug || null;
  const restSlug = rest.body?.slug || rest.body?.property?.slug || null;
  record('property-detail-apis', rest.status === 200 && staticItem.status === 200 && restSlug === slug && staticSlug === slug,
    { slug, rest_http: rest.status, static_http: staticItem.status, rest_slug: restSlug, static_slug: staticSlug });
} else record('property-detail-apis', false, { reason: 'no filtered sample to check' });
record('valuation-area-service', areas.status === 200 && corsOk(areas) && areas.body?.status === 'running'
  && areas.body?.api_contract === 'd1-price-snapshots-v2' && areas.body?.source_table === 'price_snapshots'
  && Array.isArray(areas.body?.available_areas) && areas.body.available_areas.length === areas.body.areas,
  { http: areas.status, count: areas.body?.areas ?? null, version: areas.body?.version ?? null, contract: areas.body?.api_contract ?? null });
record('chat-consent-gate', consent.status === 412 && consent.body?.error === 'consent_required' && corsOk(consent),
  { http: consent.status, code: consent.body?.error ?? consent.error ?? null });

const valuationCases = [
  { id: 'sale-zone-6', body: { area: 'المنطقة السادسة', areaType: 'sale', propertyType: 'شقة', size: 180 }, required: true },
  { id: 'sale-zone-8', body: { area: 'المنطقة الثامنة', areaType: 'sale', propertyType: 'شقة', size: 180 } },
  { id: 'sale-zone-9', body: { area: 'المنطقة التاسعة', areaType: 'sale', propertyType: 'شقة', size: 180 } },
  { id: 'sale-district-10', body: { area: 'الحي العاشر', areaType: 'sale', propertyType: 'شقة', size: 180 } },
  { id: 'rent-furnished', body: { area: 'المنطقة السادسة', areaType: 'rent', propertyType: 'شقة', size: 120, rentCondition: 'furnished' } },
  { id: 'rent-unfurnished', body: { area: 'المنطقة السادسة', areaType: 'rent', propertyType: 'شقة', size: 120, rentCondition: 'unfurnished' } },
  { id: 'warehouse-sale', body: { area: 'المنطقة السادسة', areaType: 'sale', propertyType: 'مخزن', size: 200 } },
];
const valuations = await Promise.all(valuationCases.map(async c => ({ ...c, response: await post(`${VAL}/api`, c.body) })));
for (const c of valuations) {
  const r = c.response;
  const b = r.body || {};
  const valid = validMarket(r, c.body.size);
  const noData = safeMarketFailure(r);
  let result = 'unexpected';
  if (valid) result = 'estimate';
  else if (noData) result = 'no_matching_market_data';
  record(`valuation-${c.id}`, corsOk(r) && (valid || (!c.required && noData)),
    { http: r.status, result, code: b.code || r.error || null,
      area_requested: c.body.area, area_used: b.area_found ?? null, fallback: b.fallback_used ?? null,
      rent_condition: b.rent_condition ?? null, count: b.sample_count ?? null, confidence: b.confidence ?? null,
      period: b.period ?? null, calculated_at: b.calculated_at ?? null, updated_at: b.updated_at ?? null });
}
const [badSize, badArea] = await Promise.all([
  post(`${VAL}/api`, { area: 'المنطقة السادسة', areaType: 'sale', propertyType: 'شقة', size: 0 }),
  post(`${VAL}/api`, { area: 'منطقة اختبار غير موجودة', areaType: 'sale', propertyType: 'شقة', size: 100 }),
]);
record('valuation-invalid-input', badSize.status === 400 && badSize.body?.code === 'INVALID_AREA_SIZE'
  && badArea.status === 400 && badArea.body?.code === 'AREA_NOT_FOUND'
  && !Object.hasOwn(badSize.body || {}, 'estimate') && !Object.hasOwn(badArea.body || {}, 'estimate'),
  { size_http: badSize.status, size_code: badSize.body?.code ?? null, area_http: badArea.status, area_code: badArea.body?.code ?? null });

const firstMessage = 'أبحث عن شقة للإيجار في مدينة نصر بحد أقصى ٢٠٠٠٠ جنيه شهريًا.';
const first = await post(`${AGENT}/chat`, { consent: 'gemini-v1', message: firstMessage }, 45000);
const one = first.body || {};
const cards1 = one.results?.cards || [];
const goodCards1 = cards1.every(p => citySlugs.has(p.slug) && p.transaction === 'rent' && Number(p.priceNumeric) > 0 && Number(p.priceNumeric) <= 20000);
const chatOneOk = first.status === 200 && one.ok === true && one.provider?.name === 'gemini' && typeof one.reply === 'string' && one.reply.trim()
  && one.state?.role === 'seeker' && one.state?.operation === 'rent' && one.state?.price?.value === 20000 && one.state?.price?.kind === 'monthly'
  && one.results && Array.isArray(cards1) && goodCards1 && corsOk(first);
record('chat-live-rent', chatOneOk,
  { http: first.status, error: one.error ?? first.error ?? null, provider: one.provider?.name ?? null, model: one.provider?.model ?? null,
    elapsed_ms: first.ms, state: { role: one.state?.role ?? null, operation: one.state?.operation ?? null,
      property_type: one.state?.propertyType ?? null, price: one.state?.price ?? null },
    result_count: one.results?.count ?? null, cards: cards1.length, cards_in_scope_and_budget: goodCards1,
    notices: (one.notices || []).map(n => n.kind), grounding: one.grounding ?? null, reply: excerpt(one.reply) });
if (first.status === 200 && one.ok === true && one.state && typeof one.reply === 'string') {
  const correction = 'غيّر الميزانية فقط إلى ١٥٠٠٠ جنيه شهريًا.';
  const second = await post(`${AGENT}/chat`, { consent: 'gemini-v1', message: correction, state: one.state,
    history: [{ role: 'user', text: firstMessage }, { role: 'assistant', text: one.reply }] }, 45000);
  const two = second.body || {};
  const cards2 = two.results?.cards || [];
  const goodCards2 = cards2.every(p => citySlugs.has(p.slug) && p.transaction === 'rent' && Number(p.priceNumeric) > 0 && Number(p.priceNumeric) <= 15000);
  const kept = two.state?.role === one.state.role && two.state?.operation === one.state.operation && two.state?.propertyType === one.state.propertyType;
  record('chat-live-budget-correction', second.status === 200 && two.ok === true && two.provider?.name === 'gemini' && kept
    && two.state?.price?.value === 15000 && two.state?.price?.kind === 'monthly' && Array.isArray(cards2) && goodCards2 && corsOk(second),
    { http: second.status, error: two.error ?? second.error ?? null, elapsed_ms: second.ms, retained_role_deal_type: kept,
      price: two.state?.price ?? null, result_count: two.results?.count ?? null, cards: cards2.length,
      cards_in_scope_and_budget: goodCards2, grounding: two.grounding ?? null, reply: excerpt(two.reply) });
} else record('chat-live-budget-correction', false, { reason: 'first synthetic turn did not return state' });

const failed = checks.filter(c => !c.ok).map(c => c.name);
const summary = { tested_at: new Date().toISOString(), total: checks.length, passed: checks.length - failed.length, failed };
console.log(`SUMMARY ${JSON.stringify(summary)}`);
if (process.env.GITHUB_ACTIONS) console.log(`::notice title=AI services summary::${encode(JSON.stringify(summary))}`);
if (failed.length) process.exitCode = 1;
