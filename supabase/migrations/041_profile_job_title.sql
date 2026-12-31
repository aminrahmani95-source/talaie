-- ==============================================================================
-- گالری طلایی | مایگریشن ۰۴۱: افزودن عنوان سمت اختصاصی (job_title) برای پرسنل
--
-- هدف: تفکیک «سطح دسترسی سیستمی (role)» از «عنوان سمت نمایشی (job_title)»
-- تا مدیران با سطح دسترسی یکسان (مثلاً مدیرعامل و معاونت مدیرعامل) هر کدام با
-- عنوان دقیق خود در هدر، منو، پرسنل، دستورات و امضای گزارش رسمی کارفرما نمایش داده شوند.
-- ==============================================================================

alter table public.profiles
  add column if not exists job_title text;

-- تابع اختصاصی برای ثبت یا پاک‌کردن عنوان سمت نمایشی توسط مدیر QC / مدیرعامل
create or replace function public.admin_set_job_title(
  target_id uuid,
  new_job_title text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean text;
begin
  if not public.is_qc_or_ceo() then
    raise exception 'فقط مدیر QC یا مدیرعامل مجاز به تغییر عنوان سمت پرسنل است.';
  end if;

  v_clean := nullif(trim(coalesce(new_job_title, '')), '');
  if v_clean is not null and length(v_clean) > 80 then
    raise exception 'عنوان سمت نمی‌تواند بیشتر از ۸۰ کاراکتر باشد.';
  end if;

  update public.profiles
  set job_title = v_clean,
      updated_at = now()
  where id = target_id;

  if not found then
    raise exception 'کاربر مورد نظر یافت نشد.';
  end if;

  return jsonb_build_object('success', true, 'job_title', v_clean);
end;
$$;

revoke execute on function public.admin_set_job_title(uuid, text) from anon, public;
grant execute on function public.admin_set_job_title(uuid, text) to authenticated;

-- تنظیم عنوان سمت اختصاصی آقای حسن قلی‌پور
update public.profiles
set job_title = 'معاونت مدیرعامل',
    updated_at = now()
where id = '256d20d8-f461-43bf-8a32-2994d77381fc';

create or replace function public.talaie_schema_version()
returns int language sql stable as $$ select 41 $$;
grant execute on function public.talaie_schema_version() to authenticated;
