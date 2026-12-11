-- =============================================================================
-- SPV calculator: leads table and reporting views.
-- Paste this whole file into Supabase > SQL Editor > New query, then Run.
-- It's safe to run more than once.
-- =============================================================================

create table if not exists public.leads (
  id               uuid primary key default gen_random_uuid(),
  created_at       timestamptz not null default now(),

  -- Form answers
  name             text not null,
  email            text not null,
  role             text not null check (role in ('syndicate_lead', 'fund_manager', 'vc', 'other')),
  deal_timing      text not null check (deal_timing in ('lt_1m', '1_3m', '3_6m', 'not_sure')),
  consent          boolean not null check (consent = true),
  consent_text     text not null,  -- the exact wording the person agreed to

  -- Calculator inputs at the moment they submitted
  currency         text not null check (currency in ('GBP', 'USD')),
  jurisdiction     text not null check (jurisdiction in ('UK', 'US')),
  amount_raised    numeric not null,
  num_investors    integer not null,
  carry_pct        numeric not null,
  upfront_fee_pct  numeric not null,
  exit_multiple    numeric not null,

  -- Where they came from (from the page URL, may be empty)
  utm_source       text,
  utm_medium       text,
  utm_campaign     text
);

create index if not exists leads_created_at_idx on public.leads (created_at desc);

-- Lock the table down. Row level security is on with no policies, so the
-- public (anon) key can't read or write anything. Only the server function,
-- which uses the secret key, can insert rows.
alter table public.leads enable row level security;
revoke all on public.leads from anon, authenticated;

-- Let the server's secret key (the service_role) add and read leads.
-- Newer Supabase projects no longer grant this automatically.
grant select, insert, update, delete on public.leads to service_role;


-- -----------------------------------------------------------------------------
-- Reporting views. Open them in Table Editor, or run e.g.
--   select * from leads_by_role;
-- security_invoker means they follow the table's security, so they're not
-- readable with the public key either.
-- -----------------------------------------------------------------------------

create or replace view public.leads_by_role with (security_invoker = true) as
select
  case role
    when 'syndicate_lead' then 'Angel syndicate lead'
    when 'fund_manager'   then 'Emerging fund manager'
    when 'vc'             then 'VC'
    else 'Other'
  end as role,
  count(*) as leads
from public.leads
group by 1
order by leads desc;

create or replace view public.leads_by_deal_timing with (security_invoker = true) as
select
  case deal_timing
    when 'lt_1m' then '1. Within 1 month'
    when '1_3m'  then '2. 1–3 months'
    when '3_6m'  then '3. 3–6 months'
    else '4. Not sure'
  end as deal_timing,
  count(*) as leads
from public.leads
group by 1
order by 1;

create or replace view public.leads_by_utm_source with (security_invoker = true) as
select
  coalesce(utm_source, '(none)')   as utm_source,
  coalesce(utm_medium, '(none)')   as utm_medium,
  coalesce(utm_campaign, '(none)') as utm_campaign,
  count(*) as leads
from public.leads
group by 1, 2, 3
order by leads desc;

revoke all on public.leads_by_role, public.leads_by_deal_timing, public.leads_by_utm_source
  from anon, authenticated;
grant select on public.leads_by_role, public.leads_by_deal_timing, public.leads_by_utm_source
  to service_role;
