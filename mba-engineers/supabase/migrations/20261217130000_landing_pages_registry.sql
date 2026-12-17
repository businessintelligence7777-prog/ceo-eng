-- Who owns what in the shared "landing" project.
-- The tables, views, helper functions and Edge Functions are SHARED by every landing page;
-- each page's rows are told apart by the `page` column. This registry lists the pages and who looks after each one.

create table if not exists public.landing_pages (
  page        text primary key,            -- the page's IG.PAGE value, used in leads.page and events.page
  title       text not null,
  owner       text not null,               -- the agent / session that builds this page
  repo_path   text,                        -- where its code lives
  sheet_tab   text,                        -- its tab in the sales sheet
  notes       text,
  created_at  timestamptz not null default now()
);
alter table public.landing_pages enable row level security;
revoke all on table public.landing_pages from anon, authenticated, public;
grant all on table public.landing_pages to service_role;

insert into public.landing_pages (page, title, owner, repo_path, sheet_tab, notes) values
  ('mba-engineers', 'ماجستير إدارة الأعمال للمهندسين · Innovation Gate',
   'mba-engineers agent (Claude Code session on repo businessintelligence7777-prog/ceo-eng)',
   'businessintelligence7777-prog/ceo-eng: mba-engineers/',
   'طلبات · mba-engineers',
   'Built the shared tables, views and the lead / track / report Edge Functions.')
on conflict (page) do nothing;

comment on table public.landing_pages is
  'Registry of the landing pages in this project and who owns each. Add your page here before sending data.';
comment on table public.leads is
  'SHARED by all landing pages. Rows are separated by `page` (see landing_pages). Never drop, rename or truncate. Never delete or update without `where page = ''<your page>''`. Add columns, never remove or rename them. Created by the mba-engineers agent.';
comment on table public.events is
  'SHARED by all landing pages. Rows are separated by `page` (see landing_pages). Never drop, rename or truncate. Never delete or update without `where page = ''<your page>''`. Created by the mba-engineers agent.';
comment on view public.report_daily is 'SHARED report view (all pages, filter by page). Keep columns: add, never remove.';
comment on view public.report_sources is 'SHARED report view (all pages, filter by page). Keep columns: add, never remove.';
comment on view public.report_sections is 'SHARED report view (all pages, filter by page). Keep columns: add, never remove.';
comment on view public.report_leads is 'SHARED report view (all pages, filter by page). Keep columns: add, never remove.';
comment on view public.report_form_abandon is 'SHARED report view (all pages, filter by page). Keep columns: add, never remove.';
comment on function public.lp_source(text, text) is 'SHARED helper for the report views. Do not change its output.';
comment on function public.lp_whatsapp(text, text) is 'SHARED helper for the report views. Do not change its output.';
