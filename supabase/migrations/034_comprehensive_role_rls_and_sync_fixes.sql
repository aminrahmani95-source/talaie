-- ==============================================================================
-- گالری طلایی | مایگریشن ۰۳۴: اصلاح جامع دسترسی‌های RLS، RPCها و همگام‌سازی نقش‌ها
--
-- شامل اصلاحات:
--  1. یکسان‌سازی نقش قدیمی SALES با SALES_REP در جدول profiles
--  2. پر کردن ستون‌های converted_to_project_id در sales_bookings از روی JSONB
--     و اصلاح تابع talaie_sales_owns برای رفع خطای 42501 فروشندگان
--  3. محدود کردن SELECT روی sales_bookings به کاربران فعال (is_active_user)
--  4. مجاز کردن انتقال وضعیت MEASUREMENT_PENDING -> SCHEDULED توسط MEASUREMENT_LEAD
--     هنگام تایید آمادگی بستر (isReadinessApproved = true)
--  5. مجاز کردن لغو درخواست متریال توسط خودِ تکنسین ثبت‌کننده در patch_material_request
--  6. اصلاح is_qc_manager() (حذف CEO از آن، مطابق مایگریشن 017) و دادن صریح
--     is_qc_or_ceo() به مشاهده‌ی تاریخچه/خطاها و حذف پروژه (هماهنگ با کلاینت)
--  7. حذف سیاست‌های قدیمی و ناامن talaie_sync و اطمینان از فعال بودن can_access_project روی projects
--  8. ارتقای نسخه اسکیما به ۳۴
--
-- کاملاً مستقل و چندبارقابل‌اجرا (idempotent). در Supabase → SQL Editor یک‌جا Run کنید.
-- ==============================================================================

-- ۱. یکسان‌سازی نقش قدیمی SALES با SALES_REP
update public.profiles
set role = 'SALES_REP'
where role = 'SALES';

-- ۲. بک‌فیل ستون‌های تکمیلی sales_bookings و اصلاح talaie_sales_owns + RLS خواندن
update public.sales_bookings
set
  converted_to_project_id = coalesce(converted_to_project_id, data->>'convertedToProjectId'),
  scheduled_installation_date = coalesce(scheduled_installation_date, data->>'scheduledInstallationDate'),
  assigned_installation_team_id = coalesce(assigned_installation_team_id, data->>'assignedInstallationTeamId')
where data is not null
  and (
    (converted_to_project_id is null and data ? 'convertedToProjectId')
    or (scheduled_installation_date is null and data ? 'scheduledInstallationDate')
    or (assigned_installation_team_id is null and data ? 'assignedInstallationTeamId')
  );

create or replace function public.talaie_sales_owns(p_id text, p_data jsonb)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles pr
    where pr.id = auth.uid()
      and pr.active = true
      and (
        nullif(trim(coalesce(p_data->>'salesRepName', '')), '') = trim(pr.name)
        or (
          jsonb_typeof(p_data->'salesShares') = 'array'
          and exists (
            select 1 from jsonb_array_elements(p_data->'salesShares') s
            where s->>'userId' = auth.uid()::text
          )
        )
        or exists (
          select 1 from public.sales_bookings b
          where b.sales_rep_id = auth.uid()::text
            and coalesce(b.converted_to_project_id, b.data->>'convertedToProjectId') = p_id
        )
      )
  );
$$;
revoke execute on function public.talaie_sales_owns(text, jsonb) from public, anon;
grant execute on function public.talaie_sales_owns(text, jsonb) to authenticated;

drop policy if exists "sales_bookings_select_policy" on public.sales_bookings;
create policy "sales_bookings_select_policy"
  on public.sales_bookings for select to authenticated
  using (public.is_active_user());

-- ۳. اجازه انتقال وضعیت به SCHEDULED توسط MEASUREMENT_LEAD هنگام تایید آمادگی بستر
create or replace function public.talaie_role_patch_ok(patch jsonb)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  v_role text := public.talaie_my_role();
  k text;
begin
  if v_role = 'WAREHOUSE' then
    for k in select jsonb_object_keys(patch) loop
      if k not in ('warehousePrep', 'technicalHandover', 'updatedAt') then
        raise exception 'دسترسی غیرمجاز: مسئول انبار اجازه تغییر فیلد «%» را ندارد.', k;
      end if;
    end loop;
    return true;
  end if;
  if v_role = 'MEASUREMENT_LEAD' then
    for k in select jsonb_object_keys(patch) loop
      if k = 'status' then
        if (patch->>'status') is distinct from 'SCHEDULED'
           or coalesce((patch->'secondMeasurementDetails'->>'isReadinessApproved')::boolean, false) = false then
          raise exception 'دسترسی غیرمجاز: مسئول اندازه‌گیری فقط پس از تایید آمادگی بستر مجاز به تغییر وضعیت به زمان‌بندی شده است.';
        end if;
        continue;
      end if;
      if k not in ('secondMeasurementDetails', 'siteReadiness', 'notes', 'updatedAt') then
        raise exception 'دسترسی غیرمجاز: مسئول اندازه‌گیری اجازه تغییر فیلد «%» را ندارد.', k;
      end if;
    end loop;
    return true;
  end if;
  if v_role in ('SALES_REP', 'SALES') then
    for k in select jsonb_object_keys(patch) loop
      if k not in (
        'customerAcceptance', 'customerSignature', 'customerSatisfaction',
        'representativeName', 'representativeRole', 'representativePhone', 'updatedAt'
      ) then
        raise exception 'دسترسی غیرمجاز: کارشناس فروش اجازه تغییر فیلد «%» را ندارد.', k;
      end if;
    end loop;
    return true;
  end if;
  return false;
end;
$$;
revoke execute on function public.talaie_role_patch_ok(jsonb) from anon, public;
grant execute on function public.talaie_role_patch_ok(jsonb) to authenticated;

-- ۴. به‌روزرسانی patch_material_request: امکان لغو درخواست خودِ تکنسین پیش از تحویل قطعی
CREATE OR REPLACE FUNCTION public.patch_material_request(id text, patch jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_current record;
  v_updated_data jsonb;
  v_new_status text;
  v_project jsonb;
  patch_key text;
  v_old_dispatches jsonb;
  v_new_dispatches jsonb;
  v_old_d jsonb;
  v_new_d jsonb;
  i int;
  j int;
  d_found boolean;
  v_all_dispatches_confirmed boolean := true;
  v_history jsonb;
  v_receipt_event jsonb;
  v_cancel_event jsonb;
  v_user_name text;
begin
  if not public.is_active_user() then
    raise exception 'Unauthorized: user is not active';
  end if;

  if jsonb_typeof(patch) is distinct from 'object' then
    raise exception 'Patch must be a valid JSON object';
  end if;

  select * into v_current
  from public.material_requests
  where public.material_requests.id = patch_material_request.id
  for update;

  if not found then
    raise exception 'درخواست متریال مورد نظر یافت نشد: %', patch_material_request.id;
  end if;

  select data into v_project
  from public.projects
  where public.projects.id = v_current.project_id;

  if not public.is_coordinator_or_manager() and coalesce(public.talaie_my_role(), '') not in ('WAREHOUSE', 'CEO') then
    if v_project is null or not public.talaie_is_assigned(v_project) then
      raise exception 'دسترسی غیرمجاز: شما به این پروژه دسترسی ندارید.';
    end if;

    for patch_key in select jsonb_object_keys(patch) loop
      if patch_key not in ('status', 'dispatches', 'updatedAt') then
        raise exception 'دسترسی غیرمجاز: تکنسین اجازه ویرایش فیلد «%» را در درخواست متریال ندارد.', patch_key;
      end if;
    end loop;

    if patch ? 'dispatches' then
      if jsonb_typeof(patch->'dispatches') is distinct from 'array' then
        raise exception 'دسترسی غیرمجاز: مشخصات ارسال باید آرایه معتبر باشد.';
      end if;

      v_old_dispatches := coalesce(v_current.data->'dispatches', '[]'::jsonb);
      v_new_dispatches := patch->'dispatches';

      if jsonb_array_length(v_new_dispatches) != jsonb_array_length(v_old_dispatches) then
        raise exception 'دسترسی غیرمجاز: تکنسین اجازه افزودن یا حذف محموله‌های ارسالی را ندارد.';
      end if;

      for i in 0 .. (jsonb_array_length(v_old_dispatches) - 1) loop
        v_old_d := v_old_dispatches->i;
        d_found := false;

        for j in 0 .. (jsonb_array_length(v_new_dispatches) - 1) loop
          v_new_d := v_new_dispatches->j;
          if v_new_d->>'id' = v_old_d->>'id' then
            d_found := true;

            if (v_new_d->>'courierInfo') is distinct from (v_old_d->>'courierInfo') or
               (v_new_d->>'trackingCode') is distinct from (v_old_d->>'trackingCode') or
               (v_new_d->>'dispatchedByUserId') is distinct from (v_old_d->>'dispatchedByUserId') or
               (v_new_d->>'dispatchedAt') is distinct from (v_old_d->>'dispatchedAt') or
               (v_new_d->'items') is distinct from (v_old_d->'items') then
              raise exception 'دسترسی غیرمجاز: مشخصات محموله ارسالی توسط تکنسین قابل تغییر نیست.';
            end if;

            if (v_new_d->>'isManagementOverride')::boolean = true then
              raise exception 'دسترسی غیرمجاز: ثبت مجوز مدیریتی منحصراً در صلاحیت مدیر ارشد است.';
            end if;

            if (v_old_d->>'receivedAtSiteConfirmed')::boolean = true and
               (v_new_d->>'receivedAtSiteConfirmed')::boolean != true then
              raise exception 'دسترسی غیرمجاز: وضعیت تحویل تاییدشده قبلی قابل بازگشت نیست.';
            end if;

            if (v_new_d->>'receivedAtSiteConfirmed')::boolean = true and
               coalesce((v_old_d->>'receivedAtSiteConfirmed')::boolean, false) = false then
              if (v_new_d->>'receivedAtSiteConfirmedByUserId') is distinct from auth.uid()::text then
                raise exception 'دسترسی غیرمجاز: تایید تحویل فقط با هویت خودتان مجاز است.';
              end if;
            end if;

            exit;
          end if;
        end loop;

        if not d_found then
          raise exception 'دسترسی غیرمجاز: دستکاری یا جایگزینی شناسه‌های محموله مجاز نیست.';
        end if;
      end loop;
    end if;

    if patch ? 'status' then
      if patch->>'status' in ('DISPATCHED', 'PARTIALLY_DISPATCHED', 'IN_PROCUREMENT', 'REJECTED', 'SUBMITTED') then
        raise exception 'دسترسی غیرمجاز: تکنسین امکان تغییر وضعیت به «%» را ندارد.', patch->>'status';
      end if;

      if patch->>'status' = 'CANCELLED' then
        if (v_current.data->>'requestedByUserId') is distinct from auth.uid()::text then
          raise exception 'دسترسی غیرمجاز: فقط ثبت‌کننده‌ی درخواست مجاز به لغو آن است.';
        end if;
        if v_current.status in ('DELIVERED_CONFIRMED', 'DISPATCHED') then
          raise exception 'امکان لغو درخواست ارسال‌شده یا تحویل‌شده وجود ندارد.';
        end if;
      elsif patch->>'status' = 'DELIVERED_CONFIRMED' then
        if v_current.status not in ('DISPATCHED', 'PARTIALLY_DISPATCHED') then
          raise exception 'دسترسی غیرمجاز: تایید تحویل فقط برای درخواست‌هایی که حداقل بخشی از اقلام آن‌ها ارسال شده است مجاز می‌باشد.';
        end if;

        v_new_dispatches := coalesce(patch->'dispatches', v_current.data->'dispatches', '[]'::jsonb);
        if jsonb_array_length(v_new_dispatches) = 0 then
          raise exception 'دسترسی غیرمجاز: این درخواست فاقد محموله ارسالی است.';
        end if;

        for i in 0 .. (jsonb_array_length(v_new_dispatches) - 1) loop
          if coalesce((v_new_dispatches->i->>'receivedAtSiteConfirmed')::boolean, false) != true then
            v_all_dispatches_confirmed := false;
            exit;
          end if;
        end loop;

        if not v_all_dispatches_confirmed then
          raise exception 'امکان ثبت تحویل قطعی وجود ندارد: هنوز برخی محموله‌های ارسالی سر کارگاه تایید دریافت نشده‌اند.';
        end if;
      else
        raise exception 'دسترسی غیرمجاز: تغییر وضعیت درخواستی برای تکنسین مجاز نیست.';
      end if;
    end if;
  end if;

  v_updated_data := v_current.data || patch;
  v_new_status := coalesce(v_updated_data->>'status', v_current.status);

  -- ثبت رویداد لغو در تاریخچه سرور
  if v_new_status = 'CANCELLED' and v_current.status is distinct from 'CANCELLED' then
    v_history := coalesce(v_updated_data->'history', '[]'::jsonb);
    select name into v_user_name from public.profiles where public.profiles.id = auth.uid();
    v_cancel_event := jsonb_build_object(
      'id', 'mat-act-' || patch_material_request.id || '-cancel-' || extract(epoch from now())::bigint::text,
      'timestamp', now()::text,
      'serverRecordedAt', now()::text,
      'action', 'CANCELLED',
      'byUserId', auth.uid()::text,
      'byUserName', coalesce(nullif(trim(v_user_name), ''), 'کاربر احرازشده'),
      'note', 'لغو درخواست متریال توسط ' || coalesce(nullif(trim(v_user_name), ''), 'کاربر احرازشده')
    );
    v_history := v_history || jsonb_build_array(v_cancel_event);
    v_updated_data := jsonb_set(v_updated_data, '{history}', v_history);
  end if;

  if patch ? 'dispatches' then
    v_old_dispatches := coalesce(v_current.data->'dispatches', '[]'::jsonb);
    v_new_dispatches := patch->'dispatches';
    v_history := coalesce(v_updated_data->'history', '[]'::jsonb);

    if jsonb_typeof(v_new_dispatches) = 'array' then
      for j in 0 .. (jsonb_array_length(v_new_dispatches) - 1) loop
        v_new_d := v_new_dispatches->j;
        v_old_d := null;

        for i in 0 .. (jsonb_array_length(v_old_dispatches) - 1) loop
          if v_old_dispatches->i->>'id' = v_new_d->>'id' then
            v_old_d := v_old_dispatches->i;
            exit;
          end if;
        end loop;

        if (v_new_d->>'receivedAtSiteConfirmed')::boolean = true and
           coalesce((v_old_d->>'receivedAtSiteConfirmed')::boolean, false) = false then

          select name into v_user_name
          from public.profiles
          where public.profiles.id = auth.uid();

          v_receipt_event := jsonb_build_object(
            'id', 'mat-act-' || (v_new_d->>'id') || '-recv',
            'timestamp', coalesce(v_new_d->>'receivedAtSiteConfirmedAt', now()::text),
            'serverRecordedAt', now()::text,
            'action', 'CONFIRMED_RECEIPT',
            'byUserId', auth.uid()::text,
            'byUserName', coalesce(nullif(trim(v_user_name), ''), 'کاربر احرازشده'),
            'note', 'تایید دریافت محموله پیک «' || coalesce(v_new_d->>'courierInfo', v_old_d->>'courierInfo', '') || '» سر کارگاه توسط ' || coalesce(nullif(trim(v_user_name), ''), 'کاربر احرازشده')
          );

          if not exists (
            select 1
            from jsonb_array_elements(v_history) elem
            where elem->>'id' = ('mat-act-' || (v_new_d->>'id') || '-recv')
          ) then
            v_history := v_history || jsonb_build_array(v_receipt_event);
          end if;
        end if;
      end loop;

      v_updated_data := jsonb_set(v_updated_data, '{history}', v_history);
    end if;
  end if;

  update public.material_requests
  set
    data = v_updated_data,
    status = v_new_status,
    urgency = coalesce(v_updated_data->>'urgency', v_current.urgency),
    updated_at = now()
  where public.material_requests.id = patch_material_request.id;

  return v_updated_data;
end;
$function$;

revoke execute on function public.patch_material_request(text, jsonb) from anon, public;
grant execute on function public.patch_material_request(text, jsonb) to authenticated;

-- ۵. تابع کمکی is_qc_or_ceo و اصلاح is_qc_manager (حذف CEO از is_qc_manager)
create or replace function public.is_qc_or_ceo()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('QC_MANAGER', 'CEO') and active = true
  );
$$;
revoke execute on function public.is_qc_or_ceo() from anon, public;
grant execute on function public.is_qc_or_ceo() to authenticated;

create or replace function public.is_qc_manager()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'QC_MANAGER' and active = true
  );
$$;
revoke execute on function public.is_qc_manager() from anon, public;
grant execute on function public.is_qc_manager() to authenticated;

-- حفظ دسترسی خواندن تاریخچه پروژه و گزارش خطاها برای CEO و QC_MANAGER
do $$
begin
  if exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'project_audit') then
    execute 'drop policy if exists "QC Managers read project audit" on public.project_audit';
    execute 'create policy "QC and CEO read project audit" on public.project_audit for select to authenticated using (public.is_qc_or_ceo())';
  end if;
  if exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'client_error_reports') then
    execute 'drop policy if exists "QC managers read error reports" on public.client_error_reports';
    execute 'create policy "QC and CEO read error reports" on public.client_error_reports for select to authenticated using (public.is_qc_or_ceo())';
  end if;
end $$;

-- هماهنگ‌سازی حذف پروژه با UI و roleGuards (QC_MANAGER و CEO)
create or replace function public.admin_delete_project(
  p_id text,
  p_reason text default null,
  p_delete_tickets boolean default false
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  proj_rec record;
begin
  if not public.is_qc_or_ceo() then
    raise exception 'دسترسی غیرمجاز: فقط مدیرعامل (CEO) یا مدیر QC مجاز به حذف کامل پروژه است.';
  end if;

  select id, data into proj_rec
  from public.projects
  where id = p_id;

  if not found then
    raise exception 'پروژه مورد نظر جهت حذف یافت نشد: %', p_id;
  end if;

  perform set_config('talaie.audit_reason', coalesce(p_reason, ''), true);

  update public.schedule_change_requests
  set
    project_code = coalesce(project_code, proj_rec.data->>'code', ''),
    project_title = coalesce(project_title, proj_rec.data->>'title', ''),
    customer_name = coalesce(customer_name, proj_rec.data->>'customerName', ''),
    duration_hours = coalesce(duration_hours, (proj_rec.data->>'requiredDurationHours')::numeric, 0),
    project_id = null
  where project_id = p_id;

  if p_delete_tickets then
    delete from public.tickets where data->>'projectId' = p_id;
  end if;

  delete from public.projects where id = p_id;
end;
$$;
revoke execute on function public.admin_delete_project(text, text, boolean) from anon, public;
grant execute on function public.admin_delete_project(text, text, boolean) to authenticated;

drop policy if exists "QC Managers delete projects" on public.projects;
drop policy if exists "CEO delete projects" on public.projects;
drop policy if exists "QC and CEO delete projects" on public.projects;
create policy "QC and CEO delete projects"
  on public.projects for delete
  to authenticated
  using (public.is_qc_or_ceo());

-- ۶. حذف سیاست‌های قدیمی و ناامن روی talaie_sync و اطمینان از فعال بودن can_access_project روی projects
drop policy if exists "Active users write projects and tickets" on public.talaie_sync;
drop policy if exists "Active users update projects and tickets" on public.talaie_sync;

do $$
begin
  if exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'can_access_project') then
    execute 'drop policy if exists "Active users read projects" on public.projects';
    execute 'drop policy if exists "Authorized users read projects" on public.projects';
    execute 'create policy "Authorized users read projects" on public.projects for select to authenticated using (public.can_access_project(data))';
  end if;
end $$;

-- ۷. ارتقای نسخه اسکیما به ۳۴
create or replace function public.talaie_schema_version()
returns int language sql stable as $$ select 34 $$;
grant execute on function public.talaie_schema_version() to authenticated;
