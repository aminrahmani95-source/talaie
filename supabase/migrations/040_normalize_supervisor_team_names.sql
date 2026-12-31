-- ==============================================================================
-- گالری طلایی | مایگریشن ۰۴۰: استانداردسازی دائمی نام تمام اکیپ‌ها بر اساس نام سرپرست
--
-- ۱. همگام‌سازی نام تمام رکوردهای جدول installation_teams با نام سرپرست فعلی هر اکیپ.
-- ۲. به‌روزرسانی تابع admin_assign_team_member تا هر زمان سرپرست اکیپ عوض شود،
--    نام جدول installation_teams نیز خودکار به «اکیپ نصب [نام سرپرست]» تغییر کند.
-- ۳. پاک‌سازی نام‌های عددی قدیمی (مثل «اکیپ نصب ۱»، «اکیپ نصب 5»، «اکیپ نصب 6»، «اکیپ نصب 7»)
--    یا مقادیر خالی در فیلد data->>'assignedTeamName' پروژه‌های موجود.
-- ==============================================================================

-- ۱. به‌روزرسانی نام رسمی تمام اکیپ‌ها در جدول installation_teams
update public.installation_teams t
set
  name = 'اکیپ نصب ' || trim(regexp_replace(p.name, '\s*\([^)]*\)\s*$', '')),
  updated_at = now()
from public.profiles p
where p.id = coalesce(
  (select tm.user_id from public.team_members tm where tm.team_id = t.id and tm.role_in_team = 'LEAD' limit 1),
  t.supervisor_id
)
and nullif(trim(p.name), '') is not null;

-- ۲. به‌روزرسانی تابع انتساب اعضای اکیپ تا با تعیین سرپرست، نام اکیپ هم خودکار آپدیت شود
create or replace function public.admin_assign_team_member(p_team_id uuid, p_user_id uuid, p_role_in_team text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_name text;
begin
  if not public.is_qc_or_ceo() then
    raise exception 'فقط مدیر QC یا مدیرعامل می‌تواند ترکیب اکیپ‌ها را تغییر دهد.';
  end if;
  if p_role_in_team not in ('LEAD', 'TECHNICIAN') then
    raise exception 'نقش در اکیپ نامعتبر است.';
  end if;
  if not exists (select 1 from public.installation_teams where id = p_team_id) then
    raise exception 'این اکیپ روی سرور پیدا نشد.';
  end if;

  select trim(regexp_replace(name, '\s*\([^)]*\)\s*$', ''))
  into v_user_name
  from public.profiles
  where id = p_user_id;

  if v_user_name is null then
    raise exception 'این فرد روی سرور پیدا نشد.';
  end if;

  if p_role_in_team = 'LEAD' and exists (
    select 1 from public.team_members where team_id = p_team_id and role_in_team = 'LEAD' and user_id <> p_user_id
  ) then
    raise exception 'هر اکیپ فقط یک سرپرست دارد.';
  end if;
  if p_role_in_team = 'TECHNICIAN' and (
    select count(*) from public.team_members
    where team_id = p_team_id and role_in_team = 'TECHNICIAN' and user_id <> p_user_id
  ) >= 2 then
    raise exception 'هر اکیپ حداکثر ۲ تکنسین دارد.';
  end if;

  -- پاک‌سازی سرپرستی قبلی (در صورت تنزل به TECHNICIAN حتی روی همان اکیپ)
  if p_role_in_team = 'TECHNICIAN' then
    update public.installation_teams set supervisor_id = null, updated_at = now()
    where supervisor_id = p_user_id;
  else
    update public.installation_teams set supervisor_id = null, updated_at = now()
    where supervisor_id = p_user_id and id <> p_team_id;
  end if;

  delete from public.team_members where user_id = p_user_id;
  insert into public.team_members (team_id, user_id, role_in_team, joined_at)
  values (p_team_id, p_user_id, p_role_in_team, now());

  if p_role_in_team = 'LEAD' then
    update public.installation_teams
    set
      supervisor_id = p_user_id,
      name = case when length(v_user_name) > 0 then 'اکیپ نصب ' || v_user_name else name end,
      updated_at = now()
    where id = p_team_id;

    update public.profiles set role = 'LEAD_TECHNICIAN', updated_at = now()
    where id = p_user_id and role = 'TECHNICIAN';
  elsif p_role_in_team = 'TECHNICIAN' then
    update public.profiles set role = 'TECHNICIAN', updated_at = now()
    where id = p_user_id and role = 'LEAD_TECHNICIAN';
  end if;

  return jsonb_build_object('success', true);
end;
$$;
revoke execute on function public.admin_assign_team_member(uuid, uuid, text) from anon, public;
grant execute on function public.admin_assign_team_member(uuid, uuid, text) to authenticated;

-- ۳. اصلاح نام‌های عددی یا خالی در پروژه‌های موجود بر اساس سرپرست واقعی یا اکیپ منتسب
update public.projects prj
set data = jsonb_set(
  prj.data,
  '{assignedTeamName}',
  to_jsonb(
    coalesce(
      (
        select 'اکیپ نصب ' || trim(regexp_replace(p.name, '\s*\([^)]*\)\s*$', ''))
        from public.profiles p
        where p.id::text = nullif(trim(coalesce(prj.data->>'leadTechnicianId', '')), '')
          and nullif(trim(p.name), '') is not null
        limit 1
      ),
      (
        select t.name
        from public.installation_teams t
        where t.id::text = nullif(trim(coalesce(prj.data->>'assignedTeamId', '')), '')
           or upper(t.code) = upper(nullif(trim(coalesce(prj.data->>'assignedTeamId', '')), ''))
        limit 1
      )
    )
  ),
  true
)
where (
  nullif(trim(coalesce(prj.data->>'assignedTeamName', '')), '') is null
  or trim(coalesce(prj.data->>'assignedTeamName', '')) ~ '^(اکیپ(\s+نصب)?\s*[0-9۰-۹]+|TEAM[_\s-]*[0-9]+)$'
)
and coalesce(
  (
    select 'اکیپ نصب ' || trim(regexp_replace(p.name, '\s*\([^)]*\)\s*$', ''))
    from public.profiles p
    where p.id::text = nullif(trim(coalesce(prj.data->>'leadTechnicianId', '')), '')
      and nullif(trim(p.name), '') is not null
    limit 1
  ),
  (
    select t.name
    from public.installation_teams t
    where t.id::text = nullif(trim(coalesce(prj.data->>'assignedTeamId', '')), '')
       or upper(t.code) = upper(nullif(trim(coalesce(prj.data->>'assignedTeamId', '')), ''))
    limit 1
  )
) is not null;

create or replace function public.talaie_schema_version()
returns int language sql stable as $$ select 40 $$;
grant execute on function public.talaie_schema_version() to authenticated;
