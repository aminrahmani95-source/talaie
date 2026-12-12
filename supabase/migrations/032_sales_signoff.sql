-- ==============================================================================
-- گالری طلایی | مایگریشن ۰۳۲: امضای تحویل کارهای دولتی/اداری توسط کارشناس فروش
--
-- در کارهای دولتی/اداری اکیپ نصب کار را تمام می‌کند و امضا و تاییدیه‌ی تحویل را
-- کارشناس فروش (معمولاً روز بعد) از کارفرما می‌گیرد. این فایل به کارشناس فروش اجازه می‌دهد
-- فقط همین امضا را ثبت کند، و فقط برای پروژه‌های خودش:
--   • پروژه‌ای که با نام او ثبت شده، از رزرو خودش ساخته شده، یا مدیر به او ارجاع داده؛
--   • نصبش تمام شده و سرپرست «امضا با کارشناس فروش» را زده و امضا هنوز ثبت نشده؛
--   • و فقط فیلدهای امضا و تحویل‌گیرنده (هیچ فیلد دیگری از پروژه تغییر نمی‌کند).
--
-- این فایل کاملاً مستقل و چندبارقابل‌اجرا (idempotent) است و هیچ داده‌ای را تغییر نمی‌دهد؛
-- در Supabase → SQL Editor کل فایل را یک‌جا کپی و Run کنید.
-- ==============================================================================

-- ۱. آیا این پروژه مال کارشناس فروشِ واردشده است؟ ---------------------------------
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
            and b.converted_to_project_id = p_id
        )
      )
  );
$$;
revoke execute on function public.talaie_sales_owns(text, jsonb) from public, anon;
grant execute on function public.talaie_sales_owns(text, jsonb) to authenticated;

-- ۲. کلیدهای مجاز پچ برای نقش‌های غیرمیدانی (انبار، اندازه‌گیری، و حالا فروش) ------------
--    (بخش انبار و اندازه‌گیری عیناً همان مایگریشن ۰۲۴ است)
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
    -- مالکیت پروژه و وضعیت «منتظر امضا» در تریگر بخش ۳ بررسی می‌شود
    return true;
  end if;
  return false;
end;
$$;
revoke execute on function public.talaie_role_patch_ok(jsonb) from anon, public;
grant execute on function public.talaie_role_patch_ok(jsonb) to authenticated;

-- ۳. نگهبان سرور: کارشناس فروش فقط امضای پروژه‌ی منتظرِ خودش را ثبت می‌کند --------------
create or replace function public.talaie_enforce_sales_signoff_scope()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_allowed text[] := array[
    'customerAcceptance', 'customerSignature', 'customerSatisfaction',
    'representativeName', 'representativeRole', 'representativePhone', 'updatedAt'
  ];
begin
  -- کارهای داخلی سرور / SQL Editor (بدون کاربر واردشده)
  if auth.uid() is null then
    return new;
  end if;

  v_role := coalesce(public.talaie_my_role(), '');
  if v_role not in ('SALES_REP', 'SALES') then
    return new;
  end if;

  if new.data is not distinct from old.data then
    return new;
  end if;

  if coalesce(old.data->>'handoverSigneeType', '') <> 'SALES_REP_SIGNOFF'
     or coalesce(old.data->>'status', '') <> 'COMPLETED' then
    raise exception 'این پروژه منتظر امضای کارفرما توسط کارشناس فروش نیست.' using errcode = '42501';
  end if;

  if coalesce(old.data->'customerAcceptance'->>'status', '') = 'ACCEPTED' then
    raise exception 'امضای تحویل این پروژه قبلاً ثبت شده است.' using errcode = '42501';
  end if;

  if not public.talaie_sales_owns(old.id::text, old.data) then
    raise exception 'این پروژه در کارتابل شما نیست؛ امضای آن را کارشناس فروش خودش ثبت می‌کند.' using errcode = '42501';
  end if;

  if (new.data - v_allowed) is distinct from (old.data - v_allowed) then
    raise exception 'کارشناس فروش فقط امضا و مشخصات تحویل‌گیرنده را ثبت می‌کند.' using errcode = '42501';
  end if;

  if coalesce(new.data->'customerAcceptance'->>'status', '') <> 'ACCEPTED'
     or coalesce(new.data->>'customerSignature', '') = '' then
    raise exception 'امضای تحویل‌گیرنده ثبت نشده است.' using errcode = '42501';
  end if;

  return new;
end;
$$;
revoke execute on function public.talaie_enforce_sales_signoff_scope() from public, anon;

drop trigger if exists trg_talaie_sales_signoff_scope on public.projects;
create trigger trg_talaie_sales_signoff_scope
  before update on public.projects
  for each row
  execute function public.talaie_enforce_sales_signoff_scope();

-- ۴. نسخه‌ی پایگاه‌داده (برنامه با این عدد می‌فهمد این فایل اجرا شده یا نه) -------------
create or replace function public.talaie_schema_version()
returns int language sql stable as $$ select 32 $$;
grant execute on function public.talaie_schema_version() to authenticated;
