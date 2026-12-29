// mba-engineers-sheet: writes one lead from the mba-engineers page into its own tab of the sales sheet.
// Google access is the service account in the Edge Function secret GOOGLE_SERVICE_ACCOUNT_JSON
// (the whole key file). The sheet must be shared with that account's client_email as Editor.
// It replaces the Apps Script web app and answers the page the same way:
//   {ok:true, lead_id, row} | {ok:true, duplicate:true} | {ok:false, rejected:true} | {ok:false, error} (HTTP 502)
// It only ever writes to the tab «طلبات · mba-engineers»; it never changes any other tab.
// GET ?audit=1 = read-only: every mba-engineers lead in the database, and where it is in the sheet (any tab),
//   matched by lead_id, phone or email. Returns positions only, no names, phones or emails.
// GET ?where=<lead_id>,… = read-only search of every tab for those lead_ids; returns tab and row only.
// GET = health check (can it reach the sheet and the tab?).
// GET ?find=<lead_id> = where that lead's row is: row number, which columns are filled, and the header row.
//   It returns no customer data (no names, phones or emails), only positions and the header titles.
// GET ?repair=1 = moves rows that landed in N:AA (A:M empty, a lead_id in W) back to A:N. Changes nothing else.
// GET ?cleanup_tests=1 = deletes only Claude's test rows (name starts with «اختبار Claude» and source is claude_test).
// GET ?layout=1 = shape of the tab (header titles, which columns hold something per run of rows, tab names). No values.
// GET ?restore_headers=1 = writes the titles of K:M (الحالة، المسؤول، ملاحظات) where they are empty.
// GET ?restore=<lead_id>,<lead_id> = puts leads from the database (page mba-engineers only) back into the tab,
//   in date order above the existing rows, with their original time. Skips any lead already in column J.
//   Status stays empty and column M says the row was put back, so the sales team can tell.
// GET ?delete=<lead_id>,… = deletes only the rows of this tab whose J is one of those lead_ids (test leads).
// GET ?compact=1 = moves lead rows up into empty A:N rows above them (A:N only; other columns stay).
// Writing: into the row right under the last row with something in A:N (so a formula column running down the
// sheet does not push leads to the bottom), checked by reading J back; if two leads collide, appendCells.
// values.append was dropped on 2026-12-27: after the headers of K:M were emptied it guessed a different "table"
// and wrote leads into N:AA.
// Column N «الإيميل» was added on 2026-12-27 at the end, so columns A–M stay where the sales team has them.

const SHEET_ID = "12tkcedMWVVAyVlqfiA72F3VC1nLNbjKaO-DqMcZt4IE";
const PAGE = "mba-engineers";
const TAB = "طلبات · mba-engineers";
const TZ = "Africa/Cairo";
const STATUS_NEW = "جديد";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const API = "https://sheets.googleapis.com/v4/spreadsheets/" + SHEET_ID;
const RANGE = (a1: string) => encodeURIComponent(`'${TAB}'!${a1}`);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Max-Age": "86400",
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// ---------- Google auth (service account JWT -> access token, cached) ----------
let token: { value: string; until: number } | null = null;

function b64url(data: ArrayBuffer | string): string {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function serviceAccount(): { client_email: string; private_key: string } {
  let raw = (Deno.env.get("GOOGLE_SERVICE_ACCOUNT_JSON") ?? "").trim();
  if (!raw) throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON is not set");
  let sa = JSON.parse(raw);
  if (typeof sa === "string") sa = JSON.parse(sa); // pasted as a quoted JSON string
  if (!sa.client_email || !sa.private_key) throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON is not a service account key");
  return sa;
}

async function accessToken(): Promise<string> {
  if (token && token.until > Date.now() + 60_000) return token.value;
  const sa = serviceAccount();
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(JSON.stringify({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/spreadsheets",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }));
  const pem = sa.private_key.replace(/\\n/g, "\n").replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(head + "." + claims));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: head + "." + claims + "." + b64url(sig),
    }),
  });
  const j = await r.json();
  if (!r.ok || !j.access_token) throw new Error("google token: " + (j.error_description || j.error || r.status));
  token = { value: j.access_token, until: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return token.value;
}

async function google(path: string, init: RequestInit = {}): Promise<any> {
  const r = await fetch(API + path, {
    ...init,
    headers: { Authorization: "Bearer " + (await accessToken()), "Content-Type": "application/json" },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("google sheets " + r.status + ": " + (j?.error?.message ?? "").slice(0, 160));
  return j;
}

// ---------- the same formatting as the Apps Script ----------
function clean(v: unknown): string {
  if (v === undefined || v === null) return "";
  return String(v).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 300);
}
function host(url: string): string {
  const m = String(url || "").match(/^[a-z]+:\/\/([^\/:?#]+)/i);
  return m ? m[1].replace(/^www\./i, "").toLowerCase() : "";
}
// Egypt: 010 1234 5678. Other countries: +966 5 0123 4567. A 0 typed after the country code is dropped.
function phoneOf(phone: string, code: string): { display: string; wa: string } {
  const digits = String(phone).replace(/\D/g, ""), cc = String(code || "").replace(/\D/g, "");
  let national = cc && digits.startsWith(cc) ? digits.slice(cc.length) : digits;
  national = national.replace(/^0+/, "");
  const wa = (cc || "") + national;
  let display: string;
  if (cc === "20") {
    const local = "0" + national;
    display = local.length === 11 ? local.slice(0, 3) + " " + local.slice(3, 7) + " " + local.slice(7) : local;
  } else {
    const head = national.length > 8 ? national.slice(0, national.length - 8) : "";
    const rest = national.slice(head.length);
    display = (cc ? "+" + cc + " " : "") + (head ? head + " " : "") +
      (rest.length > 4 ? rest.slice(0, rest.length - 4) + " " + rest.slice(-4) : rest);
  }
  return { display, wa };
}
function cairoNow(at: Date = new Date()): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(at).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} · ${p.hour}:${p.minute}`;
}

// Header of column N, written once (bold, navy, like the other headers) if the tab does not have it yet.
let emailHeaderOk = false;
async function ensureEmailHeader(): Promise<void> {
  if (emailHeaderOk) return;
  const h = await google("/values/" + RANGE("N1"));
  if (!h.values?.[0]?.[0]) {
    await google(":batchUpdate", {
      method: "POST",
      body: JSON.stringify({
        requests: [{
          updateCells: {
            range: { sheetId: await tabSheetId(), startRowIndex: 0, endRowIndex: 1, startColumnIndex: 13, endColumnIndex: 14 },
            rows: [{
              values: [{
                userEnteredValue: { stringValue: "الإيميل" },
                userEnteredFormat: {
                  backgroundColor: { red: 27 / 255, green: 53 / 255, blue: 99 / 255 },
                  textFormat: { bold: true, foregroundColor: { red: 1, green: 1, blue: 1 } },
                },
              }],
            }],
            fields: "userEnteredValue,userEnteredFormat(backgroundColor,textFormat)",
          },
        }],
      }),
    });
  }
  emailHeaderOk = true;
}

let tabId: number | null = null;
async function tabSheetId(): Promise<number> {
  if (tabId !== null) return tabId;
  const j = await google("?fields=sheets.properties(sheetId,title)");
  const s = (j.sheets ?? []).find((x: any) => x.properties?.title === TAB);
  if (!s) throw new Error("tab not found: " + TAB);
  tabId = s.properties.sheetId;
  return tabId!;
}

const str = (v: string) => ({ userEnteredValue: { stringValue: v } });
const waCell = (wa: string) => ({
  userEnteredValue: { stringValue: "فتح واتساب" },
  textFormatRuns: [{ startIndex: 0, format: { link: { uri: "https://wa.me/" + wa.replace(/\D/g, "") } } }],
});
// WhatsApp number from the shown phone: "+966 5 0123 4567" -> 966501234567, Egypt "010 1234 5678" -> 201012345678.
function waFromDisplay(display: string): string {
  const d = String(display).replace(/\D/g, "");
  if (String(display).trim().startsWith("+")) return d;
  return d.length === 11 && d.startsWith("0") ? "20" + d.slice(1) : "";
}

async function repairShifted(): Promise<number[]> {
  const all = await google("/values/" + RANGE("A1:AA"));
  const rows: string[][] = all.values ?? [];
  const fixed: number[] = [];
  const requests: unknown[] = [];
  rows.forEach((r, i) => {
    if (i === 0) return;
    const aToM = r.slice(0, 13).every((v) => !v);
    if (!aToM || !UUID.test(r[22] ?? "")) return;
    const moved = Array.from({ length: 14 }, (_, j) => r[13 + j] ?? "");
    const wa = waFromDisplay(moved[2]);
    const cells = moved.map((v, j) => (j === 3 && wa ? waCell(wa) : str(v)));
    for (let j = 14; j < 27; j++) cells.push({}); // clear O:AA
    requests.push({
      updateCells: {
        range: { sheetId: tabId, startRowIndex: i, endRowIndex: i + 1, startColumnIndex: 0, endColumnIndex: 27 },
        rows: [{ values: cells }],
        fields: "userEnteredValue,textFormatRuns",
      },
    });
    fixed.push(i + 1);
  });
  if (requests.length) await google(":batchUpdate", { method: "POST", body: JSON.stringify({ requests }) });
  return fixed;
}

async function cleanupTests(): Promise<number[]> {
  const all = await google("/values/" + RANGE("A1:N"));
  const rows: string[][] = all.values ?? [];
  const del: number[] = [];
  rows.forEach((r, i) => {
    if (i > 0 && String(r[1] ?? "").startsWith("اختبار Claude") && r[6] === "claude_test") del.push(i);
  });
  if (del.length) {
    await google(":batchUpdate", {
      method: "POST",
      body: JSON.stringify({
        requests: del.reverse().map((i) => ({
          deleteDimension: { range: { sheetId: tabId, dimension: "ROWS", startIndex: i, endIndex: i + 1 } },
        })),
      }),
    });
  }
  return del.map((i) => i + 1).reverse();
}

const HEADER_FORMAT = {
  backgroundColor: { red: 27 / 255, green: 53 / 255, blue: 99 / 255 },
  textFormat: { bold: true, foregroundColor: { red: 1, green: 1, blue: 1 } },
};
async function restoreHeaders(): Promise<string[]> {
  const h = await google("/values/" + RANGE("K1:M1"));
  const cur: string[] = h.values?.[0] ?? [];
  const titles = ["الحالة", "المسؤول", "ملاحظات"];
  const written: string[] = [];
  const requests = titles.flatMap((t, j) => {
    if (cur[j]) return [];
    written.push(String.fromCharCode(75 + j) + ": " + t);
    return [{
      updateCells: {
        range: { sheetId: tabId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 10 + j, endColumnIndex: 11 + j },
        rows: [{ values: [{ userEnteredValue: { stringValue: t }, userEnteredFormat: HEADER_FORMAT }] }],
        fields: "userEnteredValue,userEnteredFormat(backgroundColor,textFormat)",
      },
    }];
  });
  if (requests.length) await google(":batchUpdate", { method: "POST", body: JSON.stringify({ requests }) });
  return written;
}

async function restoreLeads(ids: string[]): Promise<{ restored: number; skipped: number; not_found: number }> {
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("database access is not available");
  const list = ids.filter((x) => UUID.test(x)).slice(0, 50);
  if (!list.length) return { restored: 0, skipped: 0, not_found: 0 };
  const r = await fetch(url + "/rest/v1/leads?select=lead_id,name,phone,country_code,specialty,experience,utm_source," +
    "utm_campaign,utm_content,page_referrer,email,created_at&page=eq." + PAGE + "&lead_id=in.(" + list.join(",") + ")" +
    "&order=created_at.asc", { headers: { apikey: key, Authorization: "Bearer " + key } });
  if (!r.ok) throw new Error("database " + r.status);
  const leads: Record<string, string>[] = await r.json();
  const have = await google("/values/" + RANGE("J1:J") + "?majorDimension=COLUMNS");
  const inSheet = new Set<string>(have.values?.[0] ?? []);
  const todo = leads.filter((l) => !inSheet.has(l.lead_id));
  if (todo.length) {
    const rows = todo.map((l) => {
      const p = phoneOf(clean(l.phone), clean(l.country_code));
      const v = [
        cairoNow(new Date(l.created_at)), clean(l.name), p.display, "فتح واتساب", clean(l.specialty), clean(l.experience),
        clean(l.utm_source) || host(clean(l.page_referrer)) || "direct", clean(l.utm_campaign), clean(l.utm_content),
        l.lead_id, "", "", "اترجّع من قاعدة البيانات " + cairoNow().slice(0, 10), clean(l.email).toLowerCase(),
      ];
      return { values: v.map((x, j) => (j === 3 && p.wa ? waCell(p.wa) : str(x))) };
    });
    await google(":batchUpdate", {
      method: "POST",
      body: JSON.stringify({
        requests: [
          { insertDimension: { range: { sheetId: tabId, dimension: "ROWS", startIndex: 1, endIndex: 1 + rows.length }, inheritFromBefore: false } },
          {
            updateCells: {
              range: { sheetId: tabId, startRowIndex: 1, endRowIndex: 1 + rows.length, startColumnIndex: 0, endColumnIndex: 14 },
              rows,
              fields: "userEnteredValue,textFormatRuns",
            },
          },
        ],
      }),
    });
  }
  return { restored: todo.length, skipped: leads.length - todo.length, not_found: list.length - leads.length };
}

// Deletes the rows of this tab whose J (رقم الطلب) is one of the given lead_ids. Nothing else is touched.
async function deleteLeads(ids: string[]): Promise<number[]> {
  const want = new Set(ids.filter((x) => UUID.test(x)).slice(0, 50));
  const col = await google("/values/" + RANGE("J1:J") + "?majorDimension=COLUMNS");
  const del: number[] = [];
  (col.values?.[0] ?? []).forEach((v: string, i: number) => { if (i > 0 && want.has(v)) del.push(i); });
  if (del.length) {
    await google(":batchUpdate", {
      method: "POST",
      body: JSON.stringify({
        requests: [...del].reverse().map((i) => ({
          deleteDimension: { range: { sheetId: tabId, dimension: "ROWS", startIndex: i, endIndex: i + 1 } },
        })),
      }),
    });
  }
  return del.map((i) => i + 1);
}

// Moves lead rows (a lead_id in J) up into the empty A:N rows above them, in order, with cutPaste
// (values, formats and links move together). Only A:N is moved; other columns, such as a formula in Y, stay.
async function compactRows(): Promise<{ from: number; to: number }[]> {
  const all = await google("/values/" + RANGE("A1:N"));
  const rows: string[][] = all.values ?? [];
  const moves: { from: number; to: number }[] = [];
  let t = 1;
  rows.forEach((r, i) => {
    if (i === 0 || !UUID.test(r[9] ?? "")) return;
    if (i !== t) moves.push({ from: i, to: t });
    t++;
  });
  if (moves.length) {
    await google(":batchUpdate", {
      method: "POST",
      body: JSON.stringify({
        requests: moves.map((m) => ({
          cutPaste: {
            source: { sheetId: tabId, startRowIndex: m.from, endRowIndex: m.from + 1, startColumnIndex: 0, endColumnIndex: 14 },
            destination: { sheetId: tabId, rowIndex: m.to, columnIndex: 0 },
            pasteType: "PASTE_NORMAL",
          },
        })),
      }),
    });
  }
  return moves.map((m) => ({ from: m.from + 1, to: m.to + 1 }));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  try {
    if (req.method === "GET") {
      await tabSheetId();
      const q = new URL(req.url).searchParams;
      if (q.get("repair") === "1") return reply(200, { ok: true, repaired_rows: await repairShifted() });
      if (q.get("restore_headers") === "1") return reply(200, { ok: true, written: await restoreHeaders() });
      if (q.get("restore")) return reply(200, { ok: true, ...(await restoreLeads(String(q.get("restore")).split(","))) });
      if (q.get("delete")) return reply(200, { ok: true, deleted_rows: await deleteLeads(String(q.get("delete")).split(",")) });
      if (q.get("compact") === "1") return reply(200, { ok: true, moved: await compactRows() });
      if (q.get("cleanup_tests") === "1") return reply(200, { ok: true, deleted_rows: await cleanupTests() });
      if (q.get("layout") === "1") {
        // Shape of the tab only: header titles and, for runs of rows, which columns hold something
        // and whether J holds lead_ids. No cell values are returned.
        const all = await google("/values/" + RANGE("A1:AZ"));
        const rows: string[][] = all.values ?? [];
        const col = (i: number) => (i < 26 ? "" : String.fromCharCode(64 + Math.floor(i / 26))) + String.fromCharCode(65 + (i % 26));
        const runs: { from: number; to: number; columns: string; j_uuid: boolean }[] = [];
        rows.forEach((r, i) => {
          if (i === 0) return;
          const columns = r.map((v, j) => (v ? col(j) : "")).filter(Boolean).join(",");
          const j_uuid = UUID.test(r[9] ?? "");
          const last = runs[runs.length - 1];
          if (last && last.columns === columns && last.j_uuid === j_uuid && last.to === i) last.to = i + 1;
          else runs.push({ from: i + 1, to: i + 1, columns, j_uuid });
        });
        const meta = await google("?fields=sheets.properties(sheetId,title,gridProperties)");
        return reply(200, {
          ok: true, rows_with_values: rows.length,
          header: (rows[0] ?? []).map((v, j) => col(j) + ": " + v),
          runs: runs.filter((x) => x.columns),
          tabs: (meta.sheets ?? []).map((x: any) => x.properties.title + " (" + x.properties.gridProperties?.rowCount + " rows)"),
        });
      }
      if (q.get("where")) {
        // Read-only: in which tab and row each lead_id appears, across all tabs. Returns positions only.
        const ids = String(q.get("where")).split(",").filter((x) => UUID.test(x)).slice(0, 100);
        const meta = await google("?fields=sheets.properties(title)");
        const titles: string[] = (meta.sheets ?? []).map((x: any) => x.properties.title);
        const out: Record<string, { tab: string; row: number }[]> = Object.fromEntries(ids.map((x) => [x, []]));
        for (const t of titles) {
          const v = await google("/values/" + encodeURIComponent(`'${t}'!A1:AZ`));
          (v.values ?? []).forEach((r: string[], i: number) => r.forEach((c) => { if (out[c]) out[c].push({ tab: t, row: i + 1 }); }));
        }
        return reply(200, { ok: true, where: out });
      }
      if (q.get("audit") === "1") {
        // Read-only: is every mba-engineers lead in the database somewhere in the sheet?
        // Matches by lead_id, phone (last 9 digits) or email, in any tab. Returns lead_ids, dates, tab/row and
        // what matched, plus each tab's header titles. No names, phones or emails are returned.
        const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
        const r = await fetch(url + "/rest/v1/leads?select=lead_id,phone,email,created_at,utm_source&page=eq." + PAGE +
          "&order=created_at.asc", { headers: { apikey: key!, Authorization: "Bearer " + key } });
        const leads: Record<string, string>[] = await r.json();
        const meta = await google("?fields=sheets.properties(title)");
        const titles: string[] = (meta.sheets ?? []).map((x: any) => x.properties.title);
        const tabs: Record<string, string[][]> = {};
        for (const t of titles) tabs[t] = (await google("/values/" + encodeURIComponent(`'${t}'!A1:AZ`))).values ?? [];
        const tail = (v: string) => String(v ?? "").replace(/\D/g, "").slice(-9);
        const report = leads.map((l) => {
          const hits: { tab: string; row: number; by: string }[] = [];
          for (const t of titles) tabs[t].forEach((row, i) => {
            if (i === 0) return;
            const by = row.some((c) => c === l.lead_id) ? "lead_id"
              : (tail(l.phone).length === 9 && row.some((c) => tail(c) === tail(l.phone))) ? "phone"
              : (l.email && row.some((c) => String(c).trim().toLowerCase() === l.email)) ? "email" : "";
            if (by) hits.push({ tab: t, row: i + 1, by });
          });
          return { lead_id: l.lead_id, created_at: l.created_at, test: l.utm_source === "claude_test", in_sheet: hits };
        });
        return reply(200, {
          ok: true,
          missing: report.filter((x) => !x.in_sheet.length).length,
          leads: report,
          headers: Object.fromEntries(titles.map((t) => [t, (tabs[t][0] ?? []).filter(Boolean)])),
        });
      }
      const find = q.get("find") ?? "";
      if (!find) return reply(200, { ok: true, tab: TAB });
      if (!UUID.test(find)) return reply(200, { ok: false, error: "find must be a lead_id" });
      const all = await google("/values/" + RANGE("A1:Z"));
      const rows: string[][] = all.values ?? [];
      const col = (i: number) => String.fromCharCode(65 + i);
      const hits = rows.flatMap((r, i) => r.map((v, j) => (v === find ? { row: i + 1, column: col(j) } : null)).filter(Boolean));
      const at = hits[0] as { row: number } | undefined;
      return reply(200, {
        ok: true, tab: TAB, rows_in_tab: rows.length, found: hits,
        header: (rows[0] ?? []).map((v, j) => col(j) + ": " + v),
        filled_columns: at ? (rows[at.row - 1] ?? []).map((v, j) => (v ? col(j) : "")).filter(Boolean) : [],
        last_row_filled_columns: (rows[rows.length - 1] ?? []).map((v, j) => (v ? col(j) : "")).filter(Boolean),
      });
    }
    if (req.method !== "POST") return reply(405, { ok: false, error: "method" });

    let d: Record<string, unknown> = {};
    try {
      d = JSON.parse(await req.text());
    } catch {
      return reply(200, { ok: false, rejected: true, error: "bad json" });
    }
    const name = clean(d.name), phone = clean(d.phone), id = clean(d.lead_id);
    if (!name || !phone) return reply(200, { ok: false, rejected: true, error: "name and phone are required" });
    if (!UUID.test(id)) return reply(200, { ok: false, rejected: true, error: "lead_id" });
    if (clean(d.page) !== PAGE) return reply(200, { ok: false, rejected: true, error: "page" });

    // Never the same lead_id twice (column J = رقم الطلب).
    const ids = await google("/values/" + RANGE("J2:J") + "?majorDimension=COLUMNS");
    if ((ids.values?.[0] ?? []).includes(id)) return reply(200, { ok: true, duplicate: true, lead_id: id });

    try {
      await ensureEmailHeader();
    } catch (e) {
      console.error("email header", e); // not fatal: the lead is still written
    }
    const p = phoneOf(phone, clean(d.country_code));
    const row = [
      cairoNow(), name, p.display, "فتح واتساب", clean(d.specialty), clean(d.experience),
      clean(d.utm_source) || host(clean(d.page_referrer)) || "direct", clean(d.utm_campaign), clean(d.utm_content),
      id, STATUS_NEW, "", "", clean(d.email).toLowerCase(),
    ];
    // Every value is written as text exactly as sent (stringValue), never read as a formula.
    // The row goes right under the last row that has something in A:N, even when other columns (such as a
    // formula in Y) run further down. Then J of that row is read back: if another lead took the same row at the
    // same moment, this one is written with appendCells instead (always column A, after the last row with data).
    const cells = row.map((v, j) => (j === 3 && p.wa ? waCell(p.wa) : str(v)));
    const used = await google("/values/" + RANGE("A1:N"));
    const at = (used.values ?? []).length; // 0-based index of the first row after the last A:N row with data
    await google(":batchUpdate", {
      method: "POST",
      body: JSON.stringify({
        requests: [{
          updateCells: {
            range: { sheetId: await tabSheetId(), startRowIndex: at, endRowIndex: at + 1, startColumnIndex: 0, endColumnIndex: 14 },
            rows: [{ values: cells }],
            fields: "userEnteredValue,textFormatRuns",
          },
        }],
      }),
    });
    let r = at + 1;
    const check = await google("/values/" + RANGE("J" + r));
    if (check.values?.[0]?.[0] !== id) {
      await google(":batchUpdate", {
        method: "POST",
        body: JSON.stringify({ requests: [{ appendCells: { sheetId: tabId, rows: [{ values: cells }], fields: "userEnteredValue,textFormatRuns" } }] }),
      });
      r = 0;
      try {
        const after = await google("/values/" + RANGE("J1:J") + "?majorDimension=COLUMNS");
        r = (after.values?.[0] ?? []).lastIndexOf(id) + 1;
      } catch (e) {
        console.error("row number", e);
      }
    }
    return reply(200, { ok: true, lead_id: id, row: r });
  } catch (e) {
    console.error(e);
    return reply(502, { ok: false, error: String((e as Error)?.message ?? e).slice(0, 200) });
  }
});
