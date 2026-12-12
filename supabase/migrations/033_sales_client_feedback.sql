-- ==============================================================================
-- گالری طلایی | مایگریشن ۰۳۳: ثبت بازخورد یا ایراد کارفرما توسط کارشناس فروش
--
-- بعد از تحویل کار، کارشناس فروش می‌تواند هر بازخورد یا ایرادی که کارفرما درباره‌ی
-- پروژه‌های خودش گفته را به‌صورت تیکت باز برای مدیریت ثبت کند. فقط:
--   • تیکت باز (OPEN) با منبع «SALES_FEEDBACK» و دسته‌ی «CLIENT_FEEDBACK»؛
--   • به نام خودش (authorId = خودش)؛
--   • روی پروژه‌ای که مال اوست (همان قاعده‌ی مایگریشن ۰۳۲: ثبت با نام او، از رزرو خودش، یا ارجاع مدیر).
-- رسیدگی و بستن تیکت مثل قبل با مدیریت است. بقیه‌ی قاعده‌ها عیناً همان مایگریشن ۰۲۹ است.
--
-- پیش‌نیاز: مایگریشن ۰۳۲ (تابع talaie_sales_owns). این فایل چندبارقابل‌اجراست و هیچ داده‌ای را تغییر نمی‌دهد؛
-- در Supabase → SQL Editor کل فایل را یک‌جا کپی و Run کنید.
-- ==============================================================================

do $$
begin
  if to_regprocedure('public.talaie_sales_owns(text, jsonb)') is null then
    raise exception 'اول مایگریشن ۰۳۲ (032_sales_signoff.sql) را اجرا کنید.';
  end if;
end $$;

-- ۱. آیا این تیکت، بازخورد مجاز کارشناس فروشِ واردشده است؟ ------------------------------
create or replace function public.talaie_sales_feedback_ok(ticket_data jsonb)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.talaie_my_role(), '') in ('SALES_REP', 'SALES')
    and coalesce(ticket_data->>'status', '') = 'OPEN'
    and coalesce(ticket_data->>'source', '') = 'SALES_FEEDBACK'
    and coalesce(ticket_data->>'category', '') = 'CLIENT_FEEDBACK'
    and coalesce(ticket_data->>'authorId', '') = auth.uid()::text
    and exists (
      select 1 from public.projects p
      where p.id = ticket_data->>'projectId'
        and public.talaie_sales_owns(p.id::text, p.data)
    );
$$;
revoke execute on function public.talaie_sales_feedback_ok(jsonb) from public, anon;
grant execute on function public.talaie_sales_feedback_ok(jsonb) to authenticated;

-- ۲. ثبت تیکت (همان قاعده‌ی ۰۲۹ + بازخورد کارشناس فروش) ---------------------------------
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
    or public.talaie_sales_feedback_ok(tickets.data)
  );

-- ۳. تغییر تیکت (همان قاعده‌ی ۰۲۹ + بازخورد باز خود کارشناس، مثلاً ارسال دوباره بعد از قطع اینترنت) ----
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
    or public.talaie_sales_feedback_ok(tickets.data)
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
    or public.talaie_sales_feedback_ok(tickets.data)
  );

-- ۴. نسخه‌ی پایگاه‌داده ---------------------------------------------------------------
create or replace function public.talaie_schema_version()
returns int language sql stable as $$ select 33 $$;
grant execute on function public.talaie_schema_version() to authenticated;
