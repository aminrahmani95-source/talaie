-- Migration 031: Align projects INSERT RLS with current warehouse-only handover gate
-- ثبت پروژه‌ی جدید در وضعیت زمان‌بندی (SCHEDULED / PENDING_HANDOVER) پیش از تایید ورود کالا به انبار مجاز است؛
-- تنها اعزام و شروع کار (EN_ROUTE / IN_PROGRESS / PAUSED) نیازمند تایید ورود کالا به انبار است.

drop policy if exists "QC Managers insert projects" on public.projects;
drop policy if exists "Managers and Coordinators insert projects" on public.projects;
create policy "Managers and Coordinators insert projects"
  on public.projects for insert to authenticated
  with check (
    public.is_coordinator_or_manager() and
    ((data->'technicalHandover'->>'isHistoricalMigration') is distinct from 'true') and
    case when (data->>'status') in ('EN_ROUTE', 'IN_PROGRESS', 'PAUSED')
         then coalesce((data->'technicalHandover'->'warehouseConfirmation'->>'confirmed')::boolean, false)
         else true
    end
  );

create or replace function public.talaie_schema_version()
returns int language sql stable as $$ select 31 $$;
grant execute on function public.talaie_schema_version() to authenticated;
