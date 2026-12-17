-- Landing pages: leads + behaviour events + report views.
-- Shared by every landing page; the `page` column tells pages apart.
-- Writes come only from Edge Functions (service role). anon / authenticated have no access at all.

-- ============ 1) Leads ============
create table if not exists public.leads (
  id                 bigint generated always as identity primary key,
  lead_id            uuid        not null,
  page               text        not null,
  -- form fields
  name               text        not null,
  phone              text        not null,      -- as sent by the page: country code + number
  country_code       text,
  specialty          text,
  experience         text,
  consent            boolean     not null default false,
  utm                text,                      -- raw query string from the hidden utm field
  -- attribution
  utm_source         text,
  utm_medium         text,
  utm_campaign       text,
  utm_content        text,
  utm_term           text,
  first_utm_source   text,
  first_utm_campaign text,
  click_id           text,
  page_referrer      text,
  -- visitor
  visitor_id         text,
  session_id         text,
  visit_no           integer,
  submitted_at       timestamptz,
  user_agent         text,
  is_bot             boolean     not null default false,
  created_at         timestamptz not null default now(),
  constraint leads_lead_id_key unique (lead_id)
);
create index if not exists leads_page_created_idx on public.leads (page, created_at desc);
create index if not exists leads_session_idx      on public.leads (session_id);

-- ============ 2) Events ============
create table if not exists public.events (
  id                 bigint generated always as identity primary key,
  event              text        not null,
  detail             text,
  value              numeric,
  seconds            numeric,
  visitor_id         text,
  session_id         text,
  visit_no           integer,
  lead_id            uuid,
  utm_source         text,
  utm_medium         text,
  utm_campaign       text,
  utm_content        text,
  utm_term           text,
  first_utm_source   text,
  first_utm_campaign text,
  click_id           text,
  referrer           text,
  device             text,
  screen_w           integer,
  lang               text,
  is_bot             boolean     not null default false,
  page               text        not null,
  created_at         timestamptz not null default now()
);
create index if not exists events_page_created_idx on public.events (page, created_at desc);
create index if not exists events_session_idx      on public.events (session_id);
create index if not exists events_event_page_idx   on public.events (event, page);

-- ============ 3) Lock the tables ============
alter table public.leads  enable row level security;
alter table public.events enable row level security;
-- RLS on and NO policy: nobody but the service role can read or write.
revoke all on table public.leads, public.events from anon, authenticated, public;
revoke all on sequence public.leads_id_seq, public.events_id_seq from anon, authenticated, public;
grant all on table public.leads, public.events to service_role;
grant usage, select on sequence public.leads_id_seq, public.events_id_seq to service_role;

-- ============ 4) Helpers ============
-- Where a visit came from: utm_source, else the referring site, else direct.
create or replace function public.lp_source(p_utm_source text, p_referrer text)
returns text language sql immutable set search_path = '' as $$
  select coalesce(
    nullif(lower(trim(p_utm_source)), ''),
    nullif(regexp_replace(lower(substring(p_referrer from '^[a-zA-Z]+://([^/:?#]+)')), '^www\.', ''), ''),
    'direct')
$$;

-- wa.me link from country code + number (drops a leading 0 typed after the country code).
create or replace function public.lp_whatsapp(p_phone text, p_country_code text)
returns text language sql immutable set search_path = '' as $$
  select 'https://wa.me/' ||
    case
      when coalesce(regexp_replace(p_country_code, '\D', '', 'g'), '') <> ''
       and regexp_replace(p_phone, '\D', '', 'g') like regexp_replace(p_country_code, '\D', '', 'g') || '%'
      then regexp_replace(p_country_code, '\D', '', 'g')
           || regexp_replace(substring(regexp_replace(p_phone, '\D', '', 'g')
                             from length(regexp_replace(p_country_code, '\D', '', 'g')) + 1), '^0+', '')
      else regexp_replace(p_phone, '\D', '', 'g')
    end
$$;
revoke all on function public.lp_source(text, text), public.lp_whatsapp(text, text) from anon, authenticated, public;
grant execute on function public.lp_source(text, text), public.lp_whatsapp(text, text) to service_role;

-- ============ 5) Report views (Cairo time, bots excluded) ============

-- Daily: visitors, sessions, engagement, form starts, leads, conversion.
create or replace view public.report_daily with (security_invoker = on) as
with e as (
  select page,
         (created_at at time zone 'Africa/Cairo')::date as day,
         count(distinct visitor_id) filter (where event = 'page_view')      as visitors,
         count(distinct session_id) filter (where event = 'page_view')      as sessions,
         count(*)                   filter (where event = 'page_view')      as page_views,
         coalesce(sum(seconds)      filter (where event = 'engaged'), 0)    as engaged_seconds,
         count(distinct session_id) filter (where event = 'form_start')     as form_starts,
         count(*)                   filter (where event = 'cta_click')      as cta_clicks,
         count(*)                   filter (where event = 'whatsapp_click') as whatsapp_clicks
  from public.events
  where not is_bot
  group by 1, 2
), l as (
  select page, (created_at at time zone 'Africa/Cairo')::date as day, count(*) as leads
  from public.leads
  where not is_bot
  group by 1, 2
)
select coalesce(e.page, l.page)                                         as page,
       coalesce(e.day, l.day)                                           as day,
       coalesce(e.visitors, 0)                                          as visitors,
       coalesce(e.sessions, 0)                                          as sessions,
       coalesce(e.page_views, 0)                                        as page_views,
       round(coalesce(e.engaged_seconds, 0) / nullif(e.sessions, 0))    as avg_engaged_seconds,
       coalesce(e.form_starts, 0)                                       as form_starts,
       coalesce(e.cta_clicks, 0)                                        as cta_clicks,
       coalesce(e.whatsapp_clicks, 0)                                   as whatsapp_clicks,
       coalesce(l.leads, 0)                                             as leads,
       round(100.0 * coalesce(l.leads, 0) / nullif(e.sessions, 0), 2)   as conversion_pct
from e
full join l on l.page = e.page and l.day = e.day;

-- Sources: sessions and leads per source / medium / campaign, per day.
create or replace view public.report_sources with (security_invoker = on) as
with s as (
  select page,
         (created_at at time zone 'Africa/Cairo')::date as day,
         public.lp_source(utm_source, referrer)          as source,
         coalesce(nullif(utm_medium, ''), '')            as medium,
         coalesce(nullif(utm_campaign, ''), '')          as campaign,
         count(distinct session_id)                      as sessions,
         count(distinct visitor_id)                      as visitors
  from public.events
  where event = 'page_view' and not is_bot
  group by 1, 2, 3, 4, 5
), l as (
  select page,
         (created_at at time zone 'Africa/Cairo')::date as day,
         public.lp_source(utm_source, page_referrer)     as source,
         coalesce(nullif(utm_medium, ''), '')            as medium,
         coalesce(nullif(utm_campaign, ''), '')          as campaign,
         count(*)                                        as leads
  from public.leads
  where not is_bot
  group by 1, 2, 3, 4, 5
)
select coalesce(s.page, l.page)         as page,
       coalesce(s.day, l.day)           as day,
       coalesce(s.source, l.source)     as source,
       coalesce(s.medium, l.medium)     as medium,
       coalesce(s.campaign, l.campaign) as campaign,
       coalesce(s.sessions, 0)          as sessions,
       coalesce(s.visitors, 0)          as visitors,
       coalesce(l.leads, 0)             as leads
from s
full join l on l.page = s.page and l.day = s.day and l.source = s.source
           and l.medium = s.medium and l.campaign = s.campaign;

-- Sections: how many sessions saw each section and how long they stayed on it.
create or replace view public.report_sections with (security_invoker = on) as
select page,
       (created_at at time zone 'Africa/Cairo')::date                       as day,
       detail                                                               as section,
       count(distinct session_id) filter (where event = 'section_view')     as sessions,
       coalesce(sum(seconds)      filter (where event = 'section_time'), 0) as total_seconds
from public.events
where event in ('section_view', 'section_time') and not is_bot and detail is not null
group by 1, 2, 3;

-- Leads, ready for the sales cards.
create or replace view public.report_leads with (security_invoker = on) as
select page,
       (created_at at time zone 'Africa/Cairo')::date                                 as day,
       to_char(created_at at time zone 'Africa/Cairo', 'YYYY-MM-DD · HH24:MI')         as created_cairo,
       lead_id, name, phone, country_code, specialty, experience,
       public.lp_whatsapp(phone, country_code)                                         as whatsapp_url,
       public.lp_source(utm_source, page_referrer)                                     as source,
       utm_medium, utm_campaign, utm_content, utm_term,
       first_utm_source, first_utm_campaign, click_id, visit_no,
       created_at
from public.leads
where not is_bot;

-- Abandoned forms: sessions that started the form and never sent a lead.
create or replace view public.report_form_abandon with (security_invoker = on) as
with f as (
  select page, session_id,
         min(visitor_id)                                                        as visitor_id,
         min(created_at)                                                        as started_at,
         (array_agg(detail order by created_at desc) filter (where event = 'form_field'))[1]   as last_field,
         count(distinct detail) filter (where event = 'form_field')            as fields_filled,
         (array_agg(detail order by created_at desc) filter (where event = 'form_invalid'))[1] as last_invalid,
         bool_or(event = 'form_error')                                          as had_error,
         bool_or(event = 'generate_lead')                                       as converted,
         min(public.lp_source(utm_source, referrer))                            as source,
         min(nullif(utm_campaign, ''))                                          as campaign
  from public.events
  where not is_bot and session_id is not null
    and event in ('form_start', 'form_field', 'form_invalid', 'form_error', 'form_abandon', 'generate_lead')
  group by 1, 2
)
select f.page,
       (f.started_at at time zone 'Africa/Cairo')::date                         as day,
       to_char(f.started_at at time zone 'Africa/Cairo', 'YYYY-MM-DD · HH24:MI') as started_cairo,
       f.session_id, f.visitor_id, f.last_field, f.fields_filled, f.last_invalid, f.had_error,
       f.source, f.campaign
from f
where not f.converted
  and not exists (select 1 from public.leads l where l.session_id = f.session_id and l.page = f.page);

-- Views are locked too: service role only.
revoke all on public.report_daily, public.report_sources, public.report_sections,
              public.report_leads, public.report_form_abandon from anon, authenticated, public;
grant select on public.report_daily, public.report_sources, public.report_sections,
                public.report_leads, public.report_form_abandon to service_role;
