# صفحة «MBA للمهندسين» · Innovation Gate

## للديفلوبر: إزاي ترفع الصفحة

1. ارفع **محتوى** فولدر `site/` على **الفولدر الرئيسي للدومين** (public_html أو root).
   بعد الرفع، الصفحة هتفتح على: `https://<الدومين>/ar/mba-engineers/`
2. ارفع الملفات دي بس:
   ```
   ar/mba-engineers/index.html
   ar/mba-engineers/assets/fonts/*.woff2
   ar/mba-engineers/assets/img/ig-logo-white.png
   ```
3. **ممنوع ترفع** أي حاجة من الفولدرات دي:
   - `supabase/`: كود السيرفر، وهو متركب على Supabase.
   - `sheet/`: كود الشيت، وهو متركب جوه Google Sheets.
   - `dashboard/`: صفحة التقارير، وبتتفتح من عندنا بس.
   - `source/`: الملفات الأصلية للمرجعة.
   - `tests/`: سكريبتات الاختبار.
4. ما تعدلش أي حاجة في `index.html`: ولا نص، ولا ستايل، ولا سكريبت.
   لو محتاج تغيّر حاجة، كلمنا الأول.
5. بعد الرفع ابعتلنا الرابط، وإحنا هنقارن النسخة اللي على الموقع بآخر نسخة اتسلمت (الحجم ووقت التعديل).

> مافيش أي مفتاح سري في ملفات الصفحة. الروابط اللي في السكريبت (Supabase Edge Functions و Google Apps Script) روابط عامة ومعمولة عشان المتصفح يكلمها.

## الفولدر فيه إيه

| الفولدر | فيه إيه |
|---|---|
| `site/` | الصفحة الجاهزة للرفع |
| `supabase/migrations/` | الجداول والـ Views (اتطبقت على مشروع Supabase «landing») |
| `supabase/functions/` | `lead` بيستقبل الطلبات، `track` بيستقبل الأحداث، `report` بيغذي صفحة التقارير |
| `sheet/` | كود Apps Script وخطوات تركيب الشيت |
| `dashboard/` | صفحة التقارير، بتتفتح بكلمة سر |
| `source/` | الملفات الأصلية زي ما اتسلمت (التصميم والمحتوى) |
| `tests/` | اختبارات Playwright: الشكل مقارنة بالتصميم، والفورم، والتتبع |

## الإعدادات اللي جوه الصفحة

كلها في أول السكريبت في `index.html`:

- `IG.WHATSAPP_NUMBER`: رقم الواتساب، أرقام بس ومعاه كود الدولة.
- `IG.LEAD_ENDPOINT`: رابط Edge Function `lead`.
- `IG.SHEET_URL`: رابط Web app بتاع الشيت (آخره `/exec`).
- `IG.TRACK_ENDPOINT`: رابط Edge Function `track`.
- `IG.PAGE`: اسم الصفحة في قاعدة البيانات والتقارير.
- `window.SU_TRACK` في الـ `<head>`: IDs بتاعة GA4 / Meta / Snap / Clarity / TikTok. أي أداة من غير ID مش بتتحمل خالص.

## صفحة التقارير

- افتح `dashboard/index.html` من على جهازك.
- كلمة السر بتتحط في Supabase: **Edge Functions ← Secrets** باسم `REPORT_PASSWORD`، وتكون 8 حروف على الأقل.
- كلمة السر مش مكتوبة في أي ملف.
