import React, { useEffect, useState } from 'react';
import { Minus, Plus, Users, Layers, Lock, ClipboardList, CalendarX2, X } from 'lucide-react';
import type { SystemSettings } from '../../types';
import { SALES_CAPACITY_LIMITS, DEFAULT_MAX_JOBS_PER_DAY, normalizeSalesCapacityConfig } from '../../utils/salesCapacity';
import { toPersianDigits, formatJalali, localDateKey } from '../../utils/jalali';

interface Props {
  settings: SystemSettings;
  /** فقط مدیر QC مجاز به تغییر ظرفیت است؛ بقیه فقط مقدار فعلی را می‌بینند */
  canEdit: boolean;
  onSave: (next: SystemSettings) => void;
  /** تعداد اکیپ‌هایی که در «پرسنل و اکیپ‌ها» تعریف شده‌اند */
  definedTeamCount?: number;
}

interface StepperProps {
  id: string;
  label: string;
  unit: string;
  icon: React.ReactNode;
  value: number;
  min: number;
  max: number;
  disabled: boolean;
  onChange: (n: number) => void;
}

const Stepper: React.FC<StepperProps> = ({ id, label, unit, icon, value, min, max, disabled, onChange }) => (
  <div className="rounded-xl bg-sunken border border-line p-3">
    <label htmlFor={id} className="flex items-center gap-1.5 text-xs font-bold text-ink-2 mb-2">
      {icon}
      {label}
    </label>
    <div className="flex items-center gap-2">
      <button
        type="button"
        aria-label={`کم کردن ${label}`}
        disabled={disabled || value <= min}
        onClick={() => onChange(value - 1)}
        className="w-11 h-11 shrink-0 rounded-lg bg-raised hover:bg-hover border border-line-strong text-ink flex items-center justify-center cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        <Minus className="w-4 h-4" />
      </button>
      <div className="flex-1 flex items-baseline justify-center gap-1.5">
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          value={value}
          disabled={disabled}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, Math.round(n))));
          }}
          className="w-16 text-center text-2xl font-black tabular-nums bg-transparent text-ink outline-none disabled:opacity-70"
        />
        <span className="text-xs font-bold text-ink-3">{unit}</span>
      </div>
      <button
        type="button"
        aria-label={`افزودن ${label}`}
        disabled={disabled || value >= max}
        onClick={() => onChange(value + 1)}
        className="w-11 h-11 shrink-0 rounded-lg bg-raised hover:bg-hover border border-line-strong text-ink flex items-center justify-center cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        <Plus className="w-4 h-4" />
      </button>
    </div>
  </div>
);

/**
 * تنظیم ظرفیت روزانه نصب: تعداد اکیپ × لت هر اکیپ = سقف کل روزانه.
 * همین اعداد مبنای تقویم ظرفیت فروش و پیشنهاد تخصیص اکیپ‌ها هستند.
 */
export const CapacitySettingsCard: React.FC<Props> = ({ settings, canEdit, onSave, definedTeamCount }) => {
  const saved = normalizeSalesCapacityConfig({
    teamCount: settings.installationTeamCount,
    lathsPerTeam: settings.lathsPerTeamPerDay,
  });
  const savedMode: 'LATHS' | 'JOBS' = settings.salesCapacityMode === 'JOBS' ? 'JOBS' : 'LATHS';
  const savedJobs = Math.min(
    SALES_CAPACITY_LIMITS.maxJobs,
    Math.max(SALES_CAPACITY_LIMITS.minJobs, Math.round(settings.maxInstallationsPerDay || DEFAULT_MAX_JOBS_PER_DAY)),
  );
  const [teamCount, setTeamCount] = useState(saved.teamCount);
  const [lathsPerTeam, setLathsPerTeam] = useState(saved.lathsPerTeam);
  const [mode, setMode] = useState<'LATHS' | 'JOBS'>(savedMode);
  const [maxJobs, setMaxJobs] = useState(savedJobs);

  // اگر تنظیمات از سرور یا دستگاه دیگری تغییر کرد، فرم هم به‌روز شود
  useEffect(() => {
    setTeamCount(saved.teamCount);
    setLathsPerTeam(saved.lathsPerTeam);
  }, [saved.teamCount, saved.lathsPerTeam]);
  useEffect(() => {
    setMode(savedMode);
    setMaxJobs(savedJobs);
  }, [savedMode, savedJobs]);

  const dirty =
    teamCount !== saved.teamCount || lathsPerTeam !== saved.lathsPerTeam || mode !== savedMode || maxJobs !== savedJobs;
  const total = teamCount * lathsPerTeam;
  const todayKey = localDateKey(new Date());
  const closedDays = Object.entries(settings.salesClosedDates || {})
    .filter(([d]) => d >= todayKey)
    .sort((a, b) => a[0].localeCompare(b[0]));
  const reopenDay = (date: string) => {
    const next = { ...(settings.salesClosedDates || {}) };
    delete next[date];
    onSave({ ...settings, salesClosedDates: next });
  };

  return (
    <section className="bg-surface rounded-2xl p-4 sm:p-6 border border-line space-y-4" aria-labelledby="capacity-settings-title">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 id="capacity-settings-title" className="font-bold text-sm text-ink flex items-center gap-2">
            <Layers className="w-4 h-4 text-brand-ink" aria-hidden="true" />
            ظرفیت روزانه نصب
          </h3>
          <p className="text-xs text-ink-3 mt-1">مبنای تقویم فروش و تخصیص خودکار اکیپ‌ها به رزروها.</p>
        </div>
        {!canEdit && (
          <span className="flex items-center gap-1 text-xs font-bold text-ink-3 bg-raised px-2 py-1 rounded-lg shrink-0">
            <Lock className="w-3.5 h-3.5" />
            فقط مدیر QC
          </span>
        )}
      </div>

      {/* مبنای ظرفیت تقویم رزرو فروش */}
      <div>
        <div className="text-xs font-bold text-ink-2 mb-2">ظرفیت تقویم رزرو فروش بر چه اساسی حساب شود؟</div>
        <div role="radiogroup" aria-label="مبنای ظرفیت رزرو" className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {(
            [
              { id: 'JOBS', title: 'تعداد نصب در روز', hint: 'مثلاً روزی ۵ نصب؛ تعداد لت مهم نیست', icon: ClipboardList },
              { id: 'LATHS', title: 'تعداد لت', hint: 'تعداد اکیپ × لت هر اکیپ (روش قبلی)', icon: Layers },
            ] as const
          ).map((o) => {
            const Icon = o.icon;
            const on = mode === o.id;
            return (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={!canEdit}
                onClick={() => setMode(o.id)}
                className={`text-right rounded-xl border p-3 flex items-start gap-2.5 cursor-pointer transition disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                  on ? 'border-brand/70 bg-brand/10 ring-1 ring-brand/40' : 'border-line bg-sunken hover:border-line-strong'
                }`}
              >
                <span className={`mt-0.5 w-4 h-4 rounded-full border-2 shrink-0 ${on ? 'border-brand bg-brand' : 'border-line-strong'}`} />
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-sm font-bold text-ink">
                    <Icon className="w-4 h-4 text-brand-ink" /> {o.title}
                  </span>
                  <span className="block text-[12px] text-ink-3 mt-0.5">{o.hint}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {mode === 'JOBS' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Stepper
            id="capacity-max-jobs"
            label="سقف نصب در هر روز"
            unit="نصب"
            icon={<ClipboardList className="w-3.5 h-3.5" />}
            value={maxJobs}
            min={SALES_CAPACITY_LIMITS.minJobs}
            max={SALES_CAPACITY_LIMITS.maxJobs}
            disabled={!canEdit}
            onChange={setMaxJobs}
          />
          <p className="text-[12px] text-ink-3 leading-6 self-center">
            وقتی رزروهای یک روز به این عدد برسد، آن روز برای کارشناسان فروش «پر» می‌شود. کاری که چند روز طول می‌کشد، در هر روزش یک نصب حساب می‌شود
            (کارشناس فروش تعداد روز را در فرم رزرو می‌زند).
          </p>
        </div>
      )}

      <div className={`grid grid-cols-1 sm:grid-cols-3 gap-3 ${mode === 'JOBS' ? 'hidden' : ''}`}>
        <Stepper
          id="capacity-team-count"
          label="تعداد اکیپ"
          unit="اکیپ"
          icon={<Users className="w-3.5 h-3.5" />}
          value={teamCount}
          min={SALES_CAPACITY_LIMITS.minTeams}
          max={SALES_CAPACITY_LIMITS.maxTeams}
          disabled={!canEdit}
          onChange={setTeamCount}
        />
        <Stepper
          id="capacity-laths-per-team"
          label="ظرفیت هر اکیپ در روز"
          unit="لت"
          icon={<Layers className="w-3.5 h-3.5" />}
          value={lathsPerTeam}
          min={SALES_CAPACITY_LIMITS.minLaths}
          max={SALES_CAPACITY_LIMITS.maxLaths}
          disabled={!canEdit}
          onChange={setLathsPerTeam}
        />
        <div className="rounded-xl bg-brand/10 border border-brand/30 p-3 flex flex-col justify-between" aria-live="polite">
          <span className="text-xs font-bold text-ink-2">ظرفیت کل روزانه</span>
          <span className="text-3xl font-black tabular-nums text-brand-ink mt-1">
            {toPersianDigits(total)} <span className="text-sm">لت</span>
          </span>
          <span className="text-[12px] text-ink-3 mt-1">
            {toPersianDigits(teamCount)} اکیپ × {toPersianDigits(lathsPerTeam)} لت
          </span>
        </div>
      </div>

      {definedTeamCount !== undefined && definedTeamCount > 0 && definedTeamCount !== teamCount && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
          <span>
            در بخش «پرسنل و اکیپ‌ها» {toPersianDigits(definedTeamCount)} اکیپ تعریف شده، ولی ظرفیت با{' '}
            {toPersianDigits(teamCount)} اکیپ حساب می‌شود.
          </span>
          {canEdit && (
            <button
              type="button"
              onClick={() =>
                setTeamCount(
                  Math.min(SALES_CAPACITY_LIMITS.maxTeams, Math.max(SALES_CAPACITY_LIMITS.minTeams, definedTeamCount)),
                )
              }
              className="font-black underline underline-offset-2 cursor-pointer"
            >
              هماهنگ کن
            </button>
          )}
        </div>
      )}

      {canEdit && (
        <div className="flex items-center justify-end gap-2">
          {dirty && (
            <button
              type="button"
              onClick={() => {
                setTeamCount(saved.teamCount);
                setLathsPerTeam(saved.lathsPerTeam);
                setMode(savedMode);
                setMaxJobs(savedJobs);
              }}
              className="px-3 py-2 text-xs font-bold text-ink-2 hover:text-ink cursor-pointer"
            >
              انصراف
            </button>
          )}
          <button
            type="button"
            disabled={!dirty}
            onClick={() =>
              onSave({
                ...settings,
                installationTeamCount: teamCount,
                lathsPerTeamPerDay: lathsPerTeam,
                salesCapacityMode: mode,
                maxInstallationsPerDay: maxJobs,
              })
            }
            className="px-4 py-2.5 rounded-lg bg-brand hover:bg-brand-hover text-on-brand text-xs font-black cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand min-h-[44px]"
          >
            ذخیره ظرفیت
          </button>
        </div>
      )}

      {/* روزهای بسته‌ی دستی برای رزرو فروش */}
      <div className="border-t border-line pt-4 space-y-2">
        <h4 className="text-sm font-bold text-ink flex items-center gap-2">
          <CalendarX2 className="w-4 h-4 text-brand-ink" aria-hidden="true" />
          روزهای بسته برای رزرو فروش
        </h4>
        <p className="text-[12px] text-ink-3 leading-6">
          برای بستن یک روز، در «فروش و ظرفیت» روی همان روز در تقویم بزنید و «بستن این روز» را انتخاب کنید. تقویم نصب با این کار بسته نمی‌شود.
        </p>
        {closedDays.length === 0 ? (
          <p className="text-xs text-ink-3">هیچ روزی دستی بسته نشده است.</p>
        ) : (
          <ul className="divide-y divide-line rounded-xl border border-line overflow-hidden">
            {closedDays.map(([date, reason]) => (
              <li key={date} className="flex items-center justify-between gap-3 px-3 py-2.5 bg-sunken">
                <span className="min-w-0">
                  <span className="text-sm font-bold text-ink tabular-nums">{formatJalali(date)}</span>
                  {reason && <span className="text-[12px] text-ink-3 mr-2">{reason}</span>}
                </span>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => reopenDay(date)}
                    className="shrink-0 inline-flex items-center gap-1 h-9 px-3 rounded-lg border border-line-strong bg-raised text-xs font-bold text-ink hover:bg-hover cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" /> باز کردن
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};
