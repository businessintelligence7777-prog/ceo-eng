// Form + tracking behaviour with mocked endpoints.
const { chromium } = require('playwright');
const URL0 = 'http://localhost:8801/ar/mba-engineers/index.html';
const SHEET = 'https://script.google.com/macros/s/TEST/exec';
let failures = 0;
const ok = (cond, msg, extra) => { console.log((cond ? 'PASS ' : 'FAIL ') + msg + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); if (!cond) failures++; };

async function setup(browser, opts = {}) {
  const ctx = opts.ctx || await browser.newContext({ viewport: { width: opts.w || 1440, height: 900 } });
  const page = await ctx.newPage();
  const log = { lead: [], sheet: [], events: [], pixels: [] };
  const mode = opts.mode || { db: 200, sheet: 200 };
  page._mode = mode;
  await page.addInitScript(() => {
    window.__px = [];
    window.fbq = function () { window.__px.push(['fbq', ...arguments]); };
    window.snaptr = function () { window.__px.push(['snaptr', ...arguments]); };
    window.gtag = function () { window.__px.push(['gtag', ...arguments]); };
  });
  await page.route(/functions\/v1\/lead/, async (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST' } });
    log.lead.push(JSON.parse(r.request().postData()));
    const st = typeof page._mode.db === 'function' ? page._mode.db() : page._mode.db;
    if (st === 'abort') return r.abort();
    r.fulfill({ status: st, body: JSON.stringify({ ok: st === 200 }), headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' } });
  });
  await page.route(/script\.google\.com/, async (r) => {
    log.sheet.push(JSON.parse(r.request().postData()));
    const st = typeof page._mode.sheet === 'function' ? page._mode.sheet() : page._mode.sheet;
    if (st === 'abort') return r.abort();
    r.fulfill({ status: 200, body: JSON.stringify(st === 200 ? { ok: true } : st === 400 ? { ok: false, rejected: true } : { ok: false }), headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' } });
  });
  await page.route(/functions\/v1\/track/, async (r) => {
    const b = JSON.parse(r.request().postData());
    b.events.forEach((e) => log.events.push(Object.assign({ _ctx: b.ctx }, e)));
    r.fulfill({ status: 200, body: '{"ok":true}', headers: { 'access-control-allow-origin': '*' } });
  });
  page.log = log;
  await page.goto(opts.url || URL0 + '?utm_source=facebook&utm_medium=paid&utm_campaign=eng-dec&utm_content=ad-7&fbclid=FBX123', { waitUntil: 'networkidle' });
  if (opts.sheet !== false) await page.evaluate((s) => { IG.SHEET_URL = s; }, SHEET);
  return page;
}
async function fill(page, phone = '501234567') {
  await page.fill('#f-name', 'محمد اختبار');
  await page.fill('#f-phone', phone);
  await page.selectOption('#f-spec', 'مدني');
  await page.selectOption('#f-years', '5 – 10');
  await page.check('input[name=consent]');
}
const flushEvents = (page) => page.evaluate(() => SU.flush());
const pixels = (page) => page.evaluate(() => window.__px.filter((p) => !(p[0] === 'gtag' && p[1] !== 'event')));

(async () => {
  const browser = await chromium.launch();

  // 1) Empty submit
  let page = await setup(browser);
  await page.click('#lead-form button[type=submit]');
  const errs = await page.evaluate(() => ['err-name', 'err-phone', 'err-selects', 'err-consent'].map((id) => [id, !document.getElementById(id).hidden, document.getElementById(id).textContent]));
  ok(errs.every((e) => e[1]), 'empty submit shows 4 Arabic errors', errs.map((e) => e[2]));
  ok(await page.evaluate(() => document.activeElement.id) === 'f-name', 'focus moves to first invalid field');
  ok(await page.evaluate(() => getComputedStyle(document.getElementById('f-name')).borderColor) === 'rgb(179, 38, 30)', 'red border on invalid field');
  await page.waitForTimeout(300);
  ok(page.log.lead.length === 0 && page.log.sheet.length === 0, 'nothing sent on invalid submit');
  ok((await pixels(page)).length === 0, 'no pixel event on invalid submit');
  await flushEvents(page); await page.waitForTimeout(300);
  ok(page.log.events.some((e) => e.event === 'form_invalid' && e.detail === 'name,phone,spec,years,consent'), 'form_invalid lists the fields');

  // 2) Valid submit: both destinations OK
  await fill(page);
  await page.click('#lead-form button[type=submit]');
  await page.waitForSelector('#lead-thanks:not([hidden])');
  const L = page.log.lead[0];
  ok(!!L && /^[0-9a-f-]{36}$/.test(L.lead_id), 'lead sent to DB with lead_id', L && L.lead_id);
  ok(L.utm === 'utm_source=facebook&utm_medium=paid&utm_campaign=eng-dec&utm_content=ad-7&fbclid=FBX123' && L.utm_source === 'facebook' && L.utm_content === 'ad-7', 'UTM sent with the lead');
  ok(L.click_id === 'fbclid:FBX123' && L.first_utm_source === 'facebook' && L.visitor_id && L.session_id && L.visit_no === 1, 'click id / first source / visitor sent', { click: L.click_id, first: L.first_utm_source });
  ok(L.phone === '+966501234567' && L.name === 'محمد اختبار' && L.specialty === 'مدني' && L.experience === '5 – 10' && L.consent === true, 'payload fields');
  ok(page.log.sheet.length === 1 && page.log.sheet[0].lead_id === L.lead_id, 'same lead sent to sheet with same lead_id');
  const px = await pixels(page);
  ok(px.filter((p) => p[0] === 'fbq').length === 1 && px.find((p) => p[0] === 'fbq')[4].eventID === L.lead_id, 'Meta Lead once, eventID = lead_id', px);
  ok(px.filter((p) => p[0] === 'snaptr' && p[2] === 'SIGN_UP').length === 1 && px.filter((p) => p[0] === 'gtag' && p[2] === 'generate_lead').length === 1, 'Snap SIGN_UP and GA4 generate_lead once each');
  ok(await page.evaluate(() => localStorage.getItem('ig_pending:mba-engineers')) === '{}', 'pending cleared after both confirmed');
  const waHref = await page.getAttribute('#wa-thanks', 'href');
  ok(waHref.includes(encodeURIComponent('السلام عليكم، أنا مهندس مدني وأبغى أعرف الفرق بين MBA والماجستير الهندسي.')), 'WhatsApp thank-you message prefilled with specialty');
  ok(!/501234567|محمد/.test(page.url()) && !/501234567/.test(waHref), 'no customer data in any URL');
  await page.click('#wa-thanks').catch(() => {});
  await flushEvents(page); await page.waitForTimeout(400);
  ok(page.log.events.some((e) => e.event === 'generate_lead' && e.lead_id === L.lead_id), 'generate_lead event with lead_id');
  ok(page.log.events.some((e) => e.event === 'whatsapp_click' && e.lead_id === L.lead_id), 'whatsapp_click carries lead_id');

  // 3) Same phone again (new page load, same browser) -> same lead_id, pixels not refired
  const page2 = await setup(browser, { ctx: page.context() });
  await fill(page2);
  await page2.click('#lead-form button[type=submit]');
  await page2.waitForSelector('#lead-thanks:not([hidden])');
  ok(page2.log.lead[0].lead_id === L.lead_id, 'same phone -> same lead_id');
  ok((await pixels(page2)).length === 0, 'pixels not fired twice for the same lead');
  await page.context().close();

  // 4) DB down, sheet OK -> success; DB retried 3 times; DB stays pending for background
  page = await setup(browser, { mode: { db: 500, sheet: 200 } });
  await fill(page, '1012345678');
  await page.selectOption('select[name=code]', '+20');
  const t0 = Date.now();
  await page.click('#lead-form button[type=submit]');
  await page.waitForSelector('#lead-thanks:not([hidden])', { timeout: 15000 });
  ok(page.log.lead.length === 3, 'DB tried 3 times', { tries: page.log.lead.length, ms: Date.now() - t0 });
  ok(Date.now() - t0 >= 2900, '1.5 s between tries');
  const pend = await page.evaluate(() => JSON.parse(localStorage.getItem('ig_pending:mba-engineers')));
  const pid = Object.keys(pend)[0];
  ok(pid && pend[pid].need.db === true && pend[pid].need.sheet === false, 'lead kept for DB only', pend[pid] && pend[pid].need);
  page._mode.db = 200;
  await page.waitForTimeout(16000);
  ok(page.log.lead.length === 4 && await page.evaluate(() => localStorage.getItem('ig_pending:mba-engineers')) === '{}', 'background retry after 15 s delivered it to DB');
  await page.context().close();

  // 5) Both down -> error message, lead kept; connection back -> delivered, thank-you shown
  page = await setup(browser, { mode: { db: 'abort', sheet: 'abort' } });
  await fill(page);
  await page.click('#lead-form button[type=submit]');
  await page.waitForSelector('#err-submit:not([hidden])', { timeout: 15000 });
  ok(await page.evaluate(() => !document.getElementById('lead-thanks').hidden) === false, 'both failed -> error, no thank-you');
  ok((await pixels(page)).length === 0, 'no pixel on failed submit');
  ok(Object.keys(await page.evaluate(() => JSON.parse(localStorage.getItem('ig_pending:mba-engineers')))).length === 1, 'failed lead kept in localStorage');
  await flushEvents(page); await page.waitForTimeout(300);
  ok(page.log.events.some((e) => e.event === 'form_error'), 'form_error event', page.log.events.filter((e) => e.event === 'form_error').map((e) => e.detail));
  page._mode.db = 200; page._mode.sheet = 200;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.waitForSelector('#lead-thanks:not([hidden])', { timeout: 10000 });
  ok(true, 'connection back -> delivered and thank-you shown');
  ok((await pixels(page)).filter((p) => p[0] === 'fbq').length === 1, 'pixel fired once after the late success');
  const ctxKeep = page.context();

  // 6) Next visit delivers a lead left pending
  await page.evaluate(() => {
    const id = '11111111-2222-4333-8444-555555555555';
    localStorage.setItem('ig_pending:mba-engineers', JSON.stringify({ [id]: { lead: { lead_id: id, name: 'x y z', phone: '+20100', page: 'mba-engineers' }, need: { db: true, sheet: false }, at: Date.now() } }));
    const other = '99999999-2222-4333-8444-555555555555';
    localStorage.setItem('ig_pending:other-page', JSON.stringify({ [other]: { lead: { lead_id: other, name: 'other page', phone: '+20111', page: 'other-page' }, need: { db: true, sheet: true }, at: Date.now() } }));
  });
  const page3 = await setup(browser, { ctx: ctxKeep, sheet: false });
  await page3.waitForTimeout(1500);
  ok(page3.log.lead.some((l) => l.lead_id === '11111111-2222-4333-8444-555555555555') && await page3.evaluate(() => localStorage.getItem('ig_pending:mba-engineers')) === '{}', 'pending lead delivered on next visit');
  ok(!page3.log.lead.some((l) => l.page === 'other-page') && await page3.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('ig_pending:other-page'))).length) === 1, 'a lead waiting from another page is left alone');
  await ctxKeep.close();

  // 7) 400 = rejected, not retried
  page = await setup(browser, { mode: { db: 400, sheet: 400 } });
  await fill(page);
  await page.click('#lead-form button[type=submit]');
  await page.waitForSelector('#err-submit:not([hidden])', { timeout: 10000 });
  ok(page.log.lead.length === 1 && page.log.sheet.length === 1 && await page.evaluate(() => localStorage.getItem('ig_pending:mba-engineers')) === '{}', '400 -> rejected once, not kept, not retried');
  await page.context().close();

  // 8) Behaviour events on a mobile visit
  page = await setup(browser, { w: 390 });
  await page.click('.sticky a');
  await page.waitForTimeout(400);
  await page.click('#faq details:nth-of-type(2) summary');
  await page.focus('#f-name'); await page.fill('#f-name', 'سارة'); await page.press('#f-name', 'Tab');
  for (let y = 0; y <= 7000; y += 700) { await page.evaluate((v) => window.scrollTo(0, v), y); await page.waitForTimeout(250); }
  await page.mouse.click(200, 400); await page.mouse.click(200, 400); await page.mouse.click(200, 400);
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(800);
  const ev = page.log.events, names = new Set(ev.map((e) => e.event));
  const want = ['page_view', 'section_view', 'scroll_depth', 'cta_click', 'faq_open', 'form_start', 'form_field', 'rage_click', 'section_time', 'form_abandon'];
  ok(want.every((n) => names.has(n)), 'events captured', [...names]);
  ok(ev.find((e) => e.event === 'cta_click').detail === 'sticky', 'cta_click from sticky bar');
  ok(ev.filter((e) => e.event === 'scroll_depth').map((e) => e.value).join() === '25,50,75,100', 'scroll depth 25/50/75/100 once each');
  ok(new Set(ev.filter((e) => e.event === 'section_view').map((e) => e.detail)).size === 9, 'all 9 sections seen', ev.filter((e) => e.event === 'section_view').map((e) => e.detail));
  ok(ev.find((e) => e.event === 'faq_open').detail === 'دوامي في الموقع طويل وفيه سفر، كيف أدرس؟', 'faq_open names the question');
  const c = ev[0]._ctx;
  ok(c.page === 'mba-engineers' && c.device === 'mobile' && c.wd === true && c.utm_campaign === 'eng-dec', 'event context', c);
  await page.context().close();

  await browser.close();
  console.log(failures ? `\n${failures} FAILED` : '\nALL PASSED');
})();
