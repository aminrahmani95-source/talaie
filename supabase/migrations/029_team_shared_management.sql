-- ==============================================================================
-- گالری طلایی | مایگریشن ۰۲۹: حالت اشتراکی («هر دو») و تفکیک واقعی اکیپ‌ها (به همراه پیش‌نیازهای ۰۲۸)
--
-- قاعده (درخواست مدیر QC):
--   برای هر اکیپ در تنظیمات یکی از سه حالت تعریف می‌شود:
--   1. QC_ONLY          (coordinator_id = null) : فقط مدیران QC؛ هماهنگ‌کننده دسترسی ندارد.
--   2. COORDINATOR_ONLY (coordinator_id = uuid) : کارهای روزانه، برنامه‌ریزی و QC فقط با آن هماهنگ‌کننده است.
--   3. BOTH             (coordinator_id = uuid یا null) : هم مدیران QC و هم هماهنگ‌کننده
--      (یک نفر مشخص یا همه‌ی هماهنگ‌کننده‌ها وقتی coordinator_id خالی است) هم‌زمان دسترسی دارند.
--
--   مدیر QC در هر حالت برای گزارش کلی و پشتیبان‌گیری حق خواندن و حذف مدیریتی را دارد.
--
-- این فایل کاملاً مستقل و چندبارقابل‌اجرا (idempotent) است؛
-- در Supabase → SQL Editor کل فایل را یک‌جا کپی و Run کنید.
-- ==============================================================================

-- ۱. ستون‌های هماهنگ‌کننده، حالت مدیریت و فعال/غیرفعال روی installation_teams ------
alter table public.installation_teams
  add column if not exists coordinator_id uuid references public.profiles(id) on delete set null;

alter table public.installation_teams
  add column if not exists active boolean not null default true;

create index if not exists idx_installation_teams_coordinator on public.installation_teams (coordinator_id);

alter table public.installation_teams
  add column if not exists management_mode text not null default 'QC_ONLY';

alter table public.installation_teams
  drop constraint if exists installation_teams_management_mode_check;

alter table public.installation_teams
  add constraint installation_teams_management_mode_check
  check (management_mode in ('QC_ONLY', 'COORDINATOR_ONLY', 'BOTH'));

-- ارتقای داده‌های قبلی (۰۲۸): اکیپ‌هایی که قبلاً coordinator_id داشتند به BOTH می‌روند
-- تا پیش از انتخاب صریح «فقط هماهنگ‌کننده»، دسترسی مدیر QC به‌طور ناخواسته قطع نشود.
update public.installation_teams
set management_mode = 'BOTH'
where coordinator_id is not null
  and management_mode = 'QC_ONLY';

-- ۲. توابع کمکی محدوده‌ی هماهنگ‌کننده و مدیر QC ---------------------------------
create or replace function public.talaie_coordinator_owns(project_data jsonb)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(
    public.talaie_my_role() = 'SCHEDULING_COORDINATOR'
    and project_data is not null
    and exists (
      select 1 from public.installation_teams t
      where t.id::text = project_data->>'assignedTeamId'
        and (
          (t.management_mode = 'COORDINATOR_ONLY' and t.coordinator_id = auth.uid())
          or (t.management_mode = 'BOTH' and (t.coordinator_id is null or t.coordinator_id = auth.uid()))
        )
    ),
    false
  );
$$;

create or replace function public.talaie_qc_owns_team(project_data jsonb)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(
    public.is_qc_manager()
    and (
      project_data is null
      or coalesce(project_data->>'assignedTeamId', '') = ''
      or not exists (
        select 1 from public.installation_teams t
        where t.id::text = project_data->>'assignedTeamId'
          and t.management_mode = 'COORDINATOR_ONLY'
      )
    ),
    false
  );
$$;

create or replace function public.talaie_can_qc(project_data jsonb)
returns boolean language sql stable security definer set search_path = public as $$
  select public.talaie_qc_owns_team(project_data) or public.talaie_coordinator_owns(project_data);
$$;

create or replace function public.talaie_qc_can_touch_ticket(ticket_data jsonb)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_qc_manager() and (
    coalesce(ticket_data->>'assignedRole', '') = 'WAREHOUSE'
    or not exists (
      select 1 from public.projects p
      where p.id = ticket_data->>'projectId'
        and not public.talaie_qc_owns_team(p.data)
    )
  );
$$;

revoke execute on function public.talaie_coordinator_owns(jsonb) from anon, public;
revoke execute on function public.talaie_qc_owns_team(jsonb) from anon, public;
revoke execute on function public.talaie_can_qc(jsonb) from anon, public;
revoke execute on function public.talaie_qc_can_touch_ticket(jsonb) from anon, public;
grant execute on function public.talaie_coordinator_owns(jsonb) to authenticated;
grant execute on function public.talaie_qc_owns_team(jsonb) to authenticated;
grant execute on function public.talaie_can_qc(jsonb) to authenticated;
grant execute on function public.talaie_qc_can_touch_ticket(jsonb) to authenticated;

-- ۳. اطمینان از به‌روز بودن patch_project (با $$ استاندارد) -------------------------
do $$
declare
  fn regprocedure := to_regprocedure('public.patch_project(text, jsonb)');
  def text;
begin
  if fn is null then
    raise exception 'تابع patch_project روی سرور نیست؛ اول مایگریشن ۰۲۵ باید اجرا شده باشد.';
  end if;
  def := pg_get_functiondef(fn);

  if position('talaie_can_qc' in def) = 0 then
    def := regexp_replace(def,
      '(patch->>''qcStatus'' = ''APPROVED'' then\s+if not )public\.is_qc_manager\(\)',
      '\1public.talaie_can_qc(current_data)');
    def := regexp_replace(def,
      '(if patch \? ''qcInspections'' then\s+if not )public\.is_qc_manager\(\)',
      '\1public.talaie_can_qc(current_data)');
    def := regexp_replace(def,
      'if public\.is_scheduling_coordinator\(\) then(\s+if patch \? ''qcStatus'')',
      'if public.is_scheduling_coordinator() and not public.talaie_coordinator_owns(current_data) then\1');

    if (length(def) - length(replace(def, 'talaie_can_qc(current_data)', ''))) / length('talaie_can_qc(current_data)') < 2
       or position('talaie_coordinator_owns(current_data)' in def) = 0 then
      raise exception 'به‌روزرسانی patch_project انجام نشد. لطفاً نسخه تابع patch_project روی سرور را بررسی کنید.';
    end if;
    execute def;
  end if;
end;
$$;

-- ۴. دیدن پروژه: هماهنگ‌کننده فقط پروژه‌های در محدوده‌اش؛ مدیر QC همه‌ی پروژه‌ها (گزارش و بکاپ)
create or replace function public.can_access_project(project_data jsonb)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_active_user() then
    return false;
  end if;
  if coalesce(public.talaie_my_role(), '') in ('CEO', 'QC_MANAGER', 'WAREHOUSE', 'MEASUREMENT_LEAD', 'SALES_REP', 'SALES') then
    return true;
  end if;
  if public.talaie_my_role() = 'SCHEDULING_COORDINATOR' then
    return public.talaie_coordinator_owns(project_data);
  end if;
  return public.talaie_is_assigned(project_data);
end;
$$;

-- ۵. تریگر محدوده روی projects: برای هماهنگ‌کننده و مدیر QC (در حالت COORDINATOR_ONLY)
create or replace function public.talaie_enforce_coordinator_scope()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  if auth.uid() is null then
    return coalesce(new, old);
  end if;

  v_role := coalesce(public.talaie_my_role(), '');

  if v_role = 'SCHEDULING_COORDINATOR' then
    if tg_op = 'DELETE' then
      raise exception 'هماهنگ‌کننده اجازه‌ی حذف پروژه را ندارد.' using errcode = '42501';
    end if;

    if tg_op = 'UPDATE' and not public.talaie_coordinator_owns(old.data) then
      raise exception 'این پروژه به اکیپ‌های شما سپرده نشده است؛ فقط پروژه‌های اکیپ‌های خودتان را می‌توانید تغییر دهید.'
        using errcode = '42501';
    end if;

    if not public.talaie_coordinator_owns(new.data) then
      raise exception 'پروژه باید به یکی از اکیپ‌های خودتان سپرده شود.' using errcode = '42501';
    end if;

    return new;
  end if;

  if v_role = 'QC_MANAGER' then
    if tg_op = 'DELETE' then
      return old;
    end if;

    if tg_op = 'UPDATE' and not public.talaie_qc_owns_team(old.data) then
      raise exception 'این اکیپ فقط در اختیار هماهنگ‌کننده است؛ برای تغییر یا تایید، حالت اکیپ را در تنظیمات روی «هر دو» یا «مدیران QC» بگذارید.'
        using errcode = '42501';
    end if;

    if not public.talaie_qc_owns_team(new.data) then
      raise exception 'این اکیپ فقط در اختیار هماهنگ‌کننده است؛ برای ثبت پروژه روی آن، حالت اکیپ را در تنظیمات روی «هر دو» یا «مدیران QC» بگذارید.'
        using errcode = '42501';
    end if;

    return new;
  end if;

  return coalesce(new, old);
end;
$$;

revoke execute on function public.talaie_enforce_coordinator_scope() from public, anon;

drop trigger if exists trg_talaie_coordinator_scope on public.projects;
create trigger trg_talaie_coordinator_scope
  before insert or update or delete on public.projects
  for each row
  execute function public.talaie_enforce_coordinator_scope();

-- ۶. تیکت‌ها: تفکیک تیکت‌های غیرامبار بین مدیر QC و اکیپ‌های اختصاصی هماهنگ‌کننده ------
drop policy if exists "Authorized users read tickets" on public.tickets;
create policy "Authorized users read tickets" on public.tickets for select to authenticated
  using (
    public.is_qc_manager()
    or coalesce(public.talaie_my_role(), '') in ('CEO', 'WAREHOUSE')
    or public.can_access_project_id(data->>'projectId')
  );

drop policy if exists "Authorized users insert tickets" on public.tickets;
create policy "Authorized users insert tickets" on public.tickets for insert to authenticated
  with check (
    public.talaie_qc_can_touch_ticket(tickets.data)
    or coalesce(public.talaie_my_role(), '') = 'WAREHOUSE'
    or exists (select 1 from public.projects p where p.id = tickets.data->>'projectId' and public.talaie_coordinator_owns(p.data))
    or (
      public.is_active_user()
      and (data->>'status') is distinct from 'RESOLVED'
      and exists (select 1 from public.projects p where p.id = tickets.data->>'projectId' and public.talaie_is_assigned(p.data))
    )
  );

drop policy if exists "Authorized users update tickets" on public.tickets;
create policy "Authorized users update tickets" on public.tickets for update to authenticated
  using (
    public.talaie_qc_can_touch_ticket(tickets.data)
    or coalesce(public.talaie_my_role(), '') = 'WAREHOUSE'
    or exists (select 1 from public.projects p where p.id = tickets.data->>'projectId' and public.talaie_coordinator_owns(p.data))
    or (
      public.is_active_user()
      and exists (select 1 from public.projects p where p.id = tickets.data->>'projectId' and public.talaie_is_assigned(p.data))
    )
  )
  with check (
    public.talaie_qc_can_touch_ticket(tickets.data)
    or coalesce(public.talaie_my_role(), '') = 'WAREHOUSE'
    or exists (select 1 from public.projects p where p.id = tickets.data->>'projectId' and public.talaie_coordinator_owns(p.data))
    or (
      public.is_active_user()
      and (data->>'status') is distinct from 'RESOLVED'
      and exists (select 1 from public.projects p where p.id = tickets.data->>'projectId' and public.talaie_is_assigned(p.data))
    )
  );

-- ۷. درخواست متریال: هماهنگ‌کننده فقط می‌بیند ---------------------------------------
create or replace function public.talaie_block_coordinator_material_writes()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and coalesce(public.talaie_my_role(), '') = 'SCHEDULING_COORDINATOR' then
    raise exception 'هماهنگ‌کننده فقط وضعیت انبار را می‌بیند و درخواست متریال ثبت یا تغییر نمی‌دهد.' using errcode = '42501';
  end if;
  return coalesce(new, old);
end;
$$;

revoke execute on function public.talaie_block_coordinator_material_writes() from public, anon;

do $$
begin
  if to_regclass('public.material_requests') is not null then
    drop trigger if exists trg_talaie_coordinator_material_readonly on public.material_requests;
    create trigger trg_talaie_coordinator_material_readonly
      before insert or update or delete on public.material_requests
      for each row execute function public.talaie_block_coordinator_material_writes();
  end if;
end;
$$;

-- ۸. گزارش خطای گوشی‌ها فقط برای مدیر QC ------------------------------------------
do $$
begin
  if to_regclass('public.client_error_reports') is not null then
    drop policy if exists "Managers read error reports" on public.client_error_reports;
    create policy "Managers read error reports"
      on public.client_error_reports for select to authenticated
      using (public.is_qc_manager());
  end if;
end;
$$;

-- ۹. نسخه‌ی سرور ------------------------------------------------------------------
create or replace function public.talaie_schema_version()
returns int language sql stable as $$ select 29 $$;
grant execute on function public.talaie_schema_version() to authenticated;
