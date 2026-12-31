-- ==============================================================================
-- گالری طلایی | مایگریشن ۰۳۹: دستورات و پیگیری‌های مدیریتی مدیرعامل (CEO Directives)
--
-- قواعد امنیتی (RLS):
--   1. مشاهده (SELECT):
--      - مدیرعامل (CEO)، مدیر عملیات (QC_MANAGER) و هماهنگ‌کننده (SCHEDULING_COORDINATOR): همه دستورات.
--      - سرپرست اکیپ (LEAD_TECHNICIAN): فقط دستورات پروژه‌های واگذارشده به خودش/تیمش.
--      - سایر نقش‌ها (فروش، انبار، تکنسین، اندازه‌گیری): عدم دسترسی.
--   2. ثبت (INSERT): منحصراً مدیرعامل (CEO) به نام خودش (resolved_at خالی).
--   3. بروزرسانی (UPDATE - ثبت انجام شد / یادداشت پاسخ):
--      - مدیر عملیات (QC_MANAGER)، هماهنگ‌کننده (SCHEDULING_COORDINATOR) و مدیرعامل (CEO).
--   4. حذف (DELETE): مدیرعامل (فقط دستور خودش) یا مدیر عملیات (QC_MANAGER).
-- ==============================================================================

create table if not exists public.ceo_directives (
  id text primary key,
  project_id text not null references public.projects(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  author_name text not null,
  message text not null check (length(trim(message)) > 0),
  priority text not null default 'NORMAL' check (priority in ('NORMAL', 'URGENT')),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles(id) on delete set null,
  resolved_by_name text,
  resolution_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_ceo_directives_project_created
  on public.ceo_directives (project_id, created_at desc);

create index if not exists idx_ceo_directives_open
  on public.ceo_directives (created_at desc)
  where resolved_at is null;

alter table public.ceo_directives enable row level security;

revoke all on public.ceo_directives from anon, public;
grant select, insert, update, delete on public.ceo_directives to authenticated;

-- 1. SELECT
drop policy if exists ceo_directives_select_policy on public.ceo_directives;
create policy ceo_directives_select_policy
  on public.ceo_directives
  for select
  to authenticated
  using (
    public.is_active_user()
    and (
      public.talaie_my_role() in ('CEO', 'QC_MANAGER', 'SCHEDULING_COORDINATOR')
      or (
        public.talaie_my_role() = 'LEAD_TECHNICIAN'
        and exists (
          select 1 from public.projects p
          where p.id = ceo_directives.project_id
            and public.talaie_is_assigned(p.data)
        )
      )
    )
  );

-- 2. INSERT (منحصراً مدیرعامل)
drop policy if exists ceo_directives_insert_policy on public.ceo_directives;
create policy ceo_directives_insert_policy
  on public.ceo_directives
  for insert
  to authenticated
  with check (
    public.is_active_user()
    and public.talaie_my_role() = 'CEO'
    and author_id = (select auth.uid())
    and resolved_at is null
    and resolved_by is null
  );

-- 3. UPDATE (بستن دستور / ثبت پاسخ توسط مدیر عملیات، هماهنگ‌کننده یا مدیرعامل)
drop policy if exists ceo_directives_update_policy on public.ceo_directives;
create policy ceo_directives_update_policy
  on public.ceo_directives
  for update
  to authenticated
  using (
    public.is_active_user()
    and public.talaie_my_role() in ('QC_MANAGER', 'SCHEDULING_COORDINATOR', 'CEO')
  )
  with check (
    public.is_active_user()
    and public.talaie_my_role() in ('QC_MANAGER', 'SCHEDULING_COORDINATOR', 'CEO')
  );

-- 4. DELETE (حذف دستور اشتباه توسط مدیرعامل یا مدیر عملیات)
drop policy if exists ceo_directives_delete_policy on public.ceo_directives;
create policy ceo_directives_delete_policy
  on public.ceo_directives
  for delete
  to authenticated
  using (
    public.is_active_user()
    and (
      (public.talaie_my_role() = 'CEO' and author_id = (select auth.uid()))
      or public.talaie_my_role() = 'QC_MANAGER'
    )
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
        and tablename = 'ceo_directives'
    ) then
      alter publication supabase_realtime add table public.ceo_directives;
    end if;
  end if;
end $$;

create or replace function public.talaie_schema_version()
returns int language sql stable as $$ select 39 $$;
grant execute on function public.talaie_schema_version() to authenticated;
