-- Additive only: a new nullable column. Pages that do not send an email are not affected.
alter table public.leads add column if not exists email text;
comment on column public.leads.email is 'Email from the form (mba-engineers since 2026-12-27). Null for pages that do not ask for it.';
