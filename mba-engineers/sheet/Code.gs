/**
 * Innovation Gate · landing page leads → Google Sheet for sales.
 * Two ways to install it:
 *  - Standalone (use this when the sheet already has its own Apps Script, e.g. another page's form):
 *    script.google.com → New project, paste this file, put the sheet's ID in SHEET_ID below.
 *    The sheet's own script is not touched.
 *  - Bound: Extensions → Apps Script of the sheet, and leave SHEET_ID empty.
 * Run setup() once, then Deploy → New deployment → Web app (Execute as: Me, Who has access: Anyone).
 * The script only ever writes to its own tabs («طلبات · <page>»); it never reads or changes any other tab.
 * The page POSTs each lead here as JSON. Nothing in this file is secret.
 *
 * Several landing pages can share this sheet: every page gets its OWN tab, named after its IG.PAGE value.
 * Add each page name to PAGES. A lead from a page that is not in PAGES goes to the tab «طلبات · غير معروف».
 */
// The sheet's ID: the part of its link between /d/ and /edit. Empty = the sheet this script is bound to.
var SHEET_ID = '12tkcedMWVVAyVlqfiA72F3VC1nLNbjKaO-DqMcZt4IE';
var PAGES = ['mba-engineers'];
var UNKNOWN_TAB = 'طلبات · غير معروف';
var TZ = 'Africa/Cairo';
var STATUSES = ['جديد', 'اتكلمنا', 'ماردش', 'عرض متحدد', 'اتباع', 'مش مهتم'];
var HEADERS = ['التاريخ والوقت', 'الاسم', 'الموبايل', 'واتساب', 'التخصص', 'سنوات الخبرة',
  'جه منين', 'الحملة', 'الإعلان', 'رقم الطلب', 'الحالة', 'المسؤول', 'ملاحظات'];
var COL = { date: 1, name: 2, phone: 3, wa: 4, spec: 5, years: 6, source: 7, campaign: 8, ad: 9, id: 10, status: 11, owner: 12, notes: 13 };

/** Run once by hand: asks Google for permission and creates one tab per page in PAGES. */
function setup() {
  return PAGES.map(function (p) { return sheet_(p).getName(); }).join(' | ');
}

function tabName_(page) {
  return PAGES.indexOf(page) >= 0 ? 'طلبات · ' + page : UNKNOWN_TAB;
}

/** Headers, formats and the status list for a new tab. */
function prepare_(sh) {
  sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold').setBackground('#1b3563').setFontColor('#ffffff');
  sh.setFrozenRows(1);
  sh.setRightToLeft(true);
  // Text columns, so 0 at the start of a phone and the date text are kept as typed.
  [COL.date, COL.phone, COL.id].forEach(function (c) { sh.getRange(2, c, sh.getMaxRows() - 1, 1).setNumberFormat('@'); });
  sh.getRange(2, COL.status, sh.getMaxRows() - 1, 1).setDataValidation(statusRule_());
  sh.setColumnWidth(COL.date, 150); sh.setColumnWidth(COL.name, 170); sh.setColumnWidth(COL.phone, 140);
  sh.setColumnWidth(COL.id, 290); sh.setColumnWidth(COL.notes, 260);
}

/** Health check: open the Web app URL in a browser and you see which sheet it writes to. */
function doGet() {
  var ss = ss_();
  return out_({ ok: true, spreadsheet: ss.getName(), tabs: PAGES.map(tabName_) });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
  } catch (err) {
    return out_({ ok: false, error: 'busy' }); // the page tries again
  }
  try {
    var d = parse_(e);
    var name = clean_(d.name), phone = clean_(d.phone);
    if (!name || !phone) return out_({ ok: false, rejected: true, error: 'name and phone are required' });
    var id = clean_(d.lead_id) || Utilities.getUuid();

    var sh = sheet_(clean_(d.page)), ss = ss_();
    // Never the same lead_id twice.
    var last = sh.getLastRow();
    if (last > 1 && sh.getRange(2, COL.id, last - 1, 1).createTextFinder(id).matchEntireCell(true).findNext()) {
      return out_({ ok: true, duplicate: true, lead_id: id, spreadsheet: ss.getName(), sheet: sh.getName() });
    }

    var p = phone_(phone, clean_(d.country_code));
    var row = [];
    row[COL.date - 1] = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd · HH:mm');
    row[COL.name - 1] = name;
    row[COL.phone - 1] = p.display;
    row[COL.wa - 1] = 'فتح واتساب';
    row[COL.spec - 1] = clean_(d.specialty);
    row[COL.years - 1] = clean_(d.experience);
    row[COL.source - 1] = clean_(d.utm_source) || host_(d.page_referrer) || 'direct';
    row[COL.campaign - 1] = clean_(d.utm_campaign);
    row[COL.ad - 1] = clean_(d.utm_content);
    row[COL.id - 1] = id;
    row[COL.status - 1] = STATUSES[0];
    row[COL.owner - 1] = '';
    row[COL.notes - 1] = '';
    // Visitor-typed values that start with = + - @ become text. The phone is built here from digits
    // and goes into a plain-text cell, so its + stays as typed.
    row = row.map(function (v, i) { return i === COL.phone - 1 ? v : safe_(v); });

    var r = last + 1;
    var range = sh.getRange(r, 1, 1, HEADERS.length);
    sh.getRange(r, COL.date, 1, 1).setNumberFormat('@');
    sh.getRange(r, COL.phone, 1, 1).setNumberFormat('@');
    sh.getRange(r, COL.id, 1, 1).setNumberFormat('@');
    range.setValues([row]);
    sh.getRange(r, COL.wa).setRichTextValue(
      SpreadsheetApp.newRichTextValue().setText('فتح واتساب').setLinkUrl('https://wa.me/' + p.wa).build());
    sh.getRange(r, COL.status).setDataValidation(statusRule_());
    SpreadsheetApp.flush();
    return out_({ ok: true, lead_id: id, row: r, spreadsheet: ss.getName(), sheet: sh.getName() });
  } catch (err) {
    console.error(err);
    return out_({ ok: false, error: String(err).slice(0, 200) });
  } finally {
    lock.releaseLock();
  }
}

// ---------- helpers ----------
function ss_() {
  return SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
}

// The page's own tab; created with its headers the first time it is needed.
function sheet_(page) {
  var ss = ss_(), name = tabName_(page);
  var sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); prepare_(sh); }
  return sh;
}
function statusRule_() {
  return SpreadsheetApp.newDataValidation().requireValueInList(STATUSES, true).setAllowInvalid(false).build();
}
function parse_(e) {
  var raw = e && e.postData && e.postData.contents;
  if (raw) { try { var o = JSON.parse(raw); if (o && typeof o === 'object') return o; } catch (x) {} }
  return (e && e.parameter) || {};
}
function clean_(v) {
  if (v === undefined || v === null) return '';
  return String(v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 300);
}
// Anything that starts with = + - @ is written as text, never as a formula.
function safe_(v) {
  v = v === undefined || v === null ? '' : String(v);
  return /^[=+\-@]/.test(v) ? "'" + v : v;
}
function host_(url) {
  var m = String(url || '').match(/^[a-z]+:\/\/([^\/:?#]+)/i);
  return m ? m[1].replace(/^www\./i, '').toLowerCase() : '';
}
// Egypt: 010 1234 5678. Other countries: +966 5 0123 4567. A 0 typed after the country code is dropped.
function phone_(phone, code) {
  var digits = String(phone).replace(/\D/g, ''), cc = String(code || '').replace(/\D/g, '');
  var national = cc && digits.indexOf(cc) === 0 ? digits.slice(cc.length) : digits;
  national = national.replace(/^0+/, '');
  var wa = (cc || '') + national;
  var display;
  if (cc === '20') {
    var local = '0' + national;
    display = local.length === 11 ? local.slice(0, 3) + ' ' + local.slice(3, 7) + ' ' + local.slice(7) : local;
  } else {
    var head = national.length > 8 ? national.slice(0, national.length - 8) : '';
    var rest = national.slice(head.length);
    display = (cc ? '+' + cc + ' ' : '') + (head ? head + ' ' : '') + (rest.length > 4 ? rest.slice(0, rest.length - 4) + ' ' + rest.slice(-4) : rest);
  }
  return { display: display, wa: wa };
}
function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
