-- ==============================================================================
-- گالری طلایی | مایگریشن ۰۳۶: سیستم درخواست و مدیریت مرخصی پرسنل نصب
--
-- قواعد امنیتی (RLS):
--   1. پرسنل نصب (LEAD_TECHNICIAN, TECHNICIAN):
--      - فقط درخواست‌های خود را می‌بینند.
--      - فقط به نام خود و با وضعیت PENDING ثبت می‌کنند.
--      - فقط درخواست PENDING خود را می‌توانند به CANCELLED تغییر دهند (لغو مرخصی تأییدشده فقط با مدیر است).
--   2. مدیران تأییدکننده (QC_MANAGER, CEO, SCHEDULING_COORDINATOR):
--      - همه‌ی درخواست‌ها را می‌بینند.
--      - می‌توانند درخواست‌ها را APPROVED / REJECTED / CANCELLED کنند.
-- ==============================================================================

create table if not exists public.leave_requests (
  id text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  user_name text not null,
  user_role text not null,
  team_id text,
  leave_type text not null default 'REGULAR'
    check (leave_type in ('REGULAR', 'EMERGENCY', 'SICK')),
  start_date text not null check (start_date ~ '^\d{4}-\d{2}-\d{2}$'),
  end_date text not null check (end_date ~ '^\d{4}-\d{2}-\d{2}$' and end_date >= start_date),
  days_count int not null check (days_count >= 1 and days_count <= 31),
  jalali_month_key text not null check (jalali_month_key ~ '^\d{4}-\d{2}$'),
  reason text not null default '',
  status text not null default 'PENDING'
    check (status in ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_by_name text,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_leave_requests_user_month
  on public.leave_requests (user_id, jalali_month_key);

create index if not exists idx_leave_requests_status_dates
  on public.leave_requests (status, start_date, end_date);

create index if not exists idx_leave_requests_created_at
  on public.leave_requests (created_at desc);

alter table public.leave_requests enable row level security;

revoke all on public.leave_requests from anon, public;
grant select, insert, update on public.leave_requests to authenticated;

-- 1. SELECT: مدیران همه را می‌بینند؛ سایر پرسنل فعال فقط درخواست‌های خود را
drop policy if exists leave_requests_select_policy on public.leave_requests;
create policy leave_requests_select_policy
  on public.leave_requests
  for select
  to authenticated
  using (
    public.is_active_user()
    and (
      public.talaie_my_role() in ('QC_MANAGER', 'CEO', 'SCHEDULING_COORDINATOR')
      or user_id = (select auth.uid())
    )
  );

-- 2. INSERT: تکنسین/سرپرست فقط به نام خودش و در وضعیت PENDING ثبت می‌کند
drop policy if exists leave_requests_insert_policy on public.leave_requests;
create policy leave_requests_insert_policy
  on public.leave_requests
  for insert
  to authenticated
  with check (
    public.is_active_user()
    and (
      (
        public.talaie_my_role() in ('LEAD_TECHNICIAN', 'TECHNICIAN')
        and user_id = (select auth.uid())
        and status = 'PENDING'
        and reviewed_by is null
      )
      or public.talaie_my_role() in ('QC_MANAGER', 'CEO', 'SCHEDULING_COORDINATOR')
    )
  );

-- 3. UPDATE (مدیران): تأیید، رد یا لغو مرخصی‌های ثبت‌شده
drop policy if exists leave_requests_manager_update_policy on public.leave_requests;
create policy leave_requests_manager_update_policy
  on public.leave_requests
  for update
  to authenticated
  using (
    public.is_active_user()
    and public.talaie_my_role() in ('QC_MANAGER', 'CEO', 'SCHEDULING_COORDINATOR')
  )
  with check (
    public.is_active_user()
    and public.talaie_my_role() in ('QC_MANAGER', 'CEO', 'SCHEDULING_COORDINATOR')
  );

-- 4. UPDATE (کاربر): فقط لغو درخواست PENDING خودش (لغو APPROVED ممنوع است)
drop policy if exists leave_requests_owner_cancel_policy on public.leave_requests;
create policy leave_requests_owner_cancel_policy
  on public.leave_requests
  for update
  to authenticated
  using (
    public.is_active_user()
    and user_id = (select auth.uid())
    and status = 'PENDING'
  )
  with check (
    public.is_active_user()
    and user_id = (select auth.uid())
    and status = 'CANCELLED'
  );

-- افزودن به انتشار Realtime (ایمن در برابر اجرای تکراری)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'leave_requests'
    ) then
      alter publication supabase_realtime add table public.leave_requests;
    end if;
  end if;
end $$;

create or replace function public.talaie_schema_version()
returns int
language sql
stable
as $$ select 36 $$;
