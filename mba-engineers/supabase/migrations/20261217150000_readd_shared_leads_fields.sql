-- Applied live by another session (copied here so this repo matches the project).
-- Shared columns used by other pages: ig-mba-saudi sends job_title.
alter table public.leads
  add column if not exists current_position text,
  add column if not exists job_title text,
  add column if not exists best_time text;
create or replace view public.report_leads with (security_invoker = on) as
select page,
  ((created_at at time zone 'Africa/Cairo'))::date as day,
  to_char((created_at at time zone 'Africa/Cairo'), 'YYYY-MM-DD · HH24:MI') as created_cairo,
  lead_id, name, phone, country_code, specialty, experience,
  public.lp_whatsapp(phone, country_code) as whatsapp_url,
  public.lp_source(utm_source, page_referrer) as source,
  utm_medium, utm_campaign, utm_content, utm_term,
  first_utm_source, first_utm_campaign, click_id, visit_no, created_at,
  current_position, job_title, best_time
from public.leads
where not is_bot;
revoke all on public.report_leads from anon, authenticated;
