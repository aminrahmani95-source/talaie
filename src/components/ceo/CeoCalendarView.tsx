import React, { useMemo, useState } from 'react';
import {
  ChevronRight,
  ChevronLeft,
  CalendarDays,
  Clock,
  Phone,
  FileOutput,
  Layers,
  MapPin,
} from 'lucide-react';
import type { Project } from '../../types';
import {
  PERSIAN_MONTH_NAMES,
  getDayInfoFromDateKey,
  gregorianToJalali,
  localDateKey,
  toPersianDigits,
} from '../../utils/jalali';
import {
  getCeoFriendlyStatus,
  getJalaliMonthGrid,
  getJalaliMonthLabel,
  groupProjectsByScheduleDate,
  shiftJalaliMonth,
  type CeoStatusTone,
} from '../../utils/ceoExecutive';
import { getProjectScheduleDays, isProjectMultiDay } from '../../utils/multiDay';

interface Props {
  projects: Project[];
  onOpenProject: (project: Project) => void;
  onExportReport: (project: Project) => void;
}

const WEEKDAY_HEADERS = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه'];
const WEEKDAY_SHORT = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];

const TONE_BADGE: Record<CeoStatusTone, string> = {
  emerald: 'bg-emerald-500/12 text-emerald-400 border-emerald-500/25',
  brand: 'bg-brand/15 text-brand-ink border-brand/30',
  sky: 'bg-sky-500/12 text-sky-400 border-sky-500/25',
  amber: 'bg-amber-500/12 text-amber-400 border-amber-500/25',
  rose: 'bg-rose-500/12 text-rose-400 border-rose-500/25',
  neutral: 'bg-raised text-ink-3 border-line',
};

export const CeoCalendarView: React.FC<Props> = ({
  projects,
  onOpenProject,
  onExportReport,
}) => {
  const todayKey = localDateKey();
  const todayJ = useMemo(() => {
    const now = new Date();
    return gregorianToJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
  }, []);

  const [viewYear, setViewYear] = useState(todayJ.jy);
  const [viewMonth, setViewMonth] = useState(todayJ.jm);
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);

  const byDate = useMemo(() => groupProjectsByScheduleDate(projects), [projects]);

  const cells = useMemo(
    () => getJalaliMonthGrid(viewYear, viewMonth, todayKey),
    [viewYear, viewMonth, todayKey]
  );

  const monthProjectCount = useMemo(() => {
    const seen = new Set<string>();
    for (const c of cells) {
      if (!c.isCurrentMonth) continue;
      for (const p of byDate.get(c.dateKey) || []) {
        seen.add(p.id);
      }
    }
    return seen.size;
  }, [cells, byDate]);

  const selectedProjects = useMemo(
    () => byDate.get(selectedDateKey) || [],
    [byDate, selectedDateKey]
  );

  const selectedDayInfo = useMemo(
    () => getDayInfoFromDateKey(selectedDateKey),
    [selectedDateKey]
  );

  const handleShiftMonth = (delta: number) => {
    const next = shiftJalaliMonth(viewYear, viewMonth, delta);
    setViewYear(next.jy);
    setViewMonth(next.jm);
  };

  const handleGoToday = () => {
    setViewYear(todayJ.jy);
    setViewMonth(todayJ.jm);
    setSelectedDateKey(todayKey);
  };

  const yearOptions = useMemo(() => {
    const list: number[] = [];
    for (let y = todayJ.jy - 2; y <= todayJ.jy + 2; y++) {
      list.push(y);
    }
    return list;
  }, [todayJ.jy]);

  return (
    <div className="space-y-5 pb-8">
      {/* سربرگ تقویم */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink">تقویم پروژه‌های نصب</h1>
          <p className="text-xs text-ink-3 mt-0.5">
            مشاهده برنامه نصب‌های گذشته و آینده · {toPersianDigits(monthProjectCount)} پروژه در {getJalaliMonthLabel(viewYear, viewMonth)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleGoToday}
            className="rounded-xl border border-brand/35 bg-brand/12 px-3.5 py-2 text-xs font-bold text-brand-ink hover:bg-brand/20 transition cursor-pointer"
          >
            رفتن به امروز
          </button>

          <div className="flex items-center gap-1 rounded-xl border border-line-strong bg-surface p-1">
            <button
              type="button"
              onClick={() => handleShiftMonth(-1)}
              aria-label="ماه قبل"
              className="rounded-lg p-1.5 text-ink-2 hover:bg-hover hover:text-ink transition cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <select
              aria-label="انتخاب ماه شمسی"
              value={viewMonth}
              onChange={(e) => setViewMonth(Number(e.target.value))}
              className="bg-transparent px-1.5 py-1 text-xs font-bold text-ink focus:outline-none cursor-pointer"
            >
              {PERSIAN_MONTH_NAMES.map((mName, idx) => (
                <option key={mName} value={idx + 1} className="bg-surface text-ink">
                  {mName}
                </option>
              ))}
            </select>

            <select
              aria-label="انتخاب سال شمسی"
              value={viewYear}
              onChange={(e) => setViewYear(Number(e.target.value))}
              className="bg-transparent px-1.5 py-1 text-xs font-bold text-ink font-mono focus:outline-none cursor-pointer"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y} className="bg-surface text-ink">
                  {toPersianDigits(y)}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => handleShiftMonth(1)}
              aria-label="ماه بعد"
              className="rounded-lg p-1.5 text-ink-2 hover:bg-hover hover:text-ink transition cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* بدنه دو ستونی: تقویم ماهانه + لیست پروژه‌های روز انتخاب‌شده */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* شبکه تقویم شمسی */}
        <section className="lg:col-span-7 rounded-3xl border border-line bg-surface p-3.5 sm:p-5 shadow-sm">
          {/* هدر روزهای هفته */}
          <div className="grid grid-cols-7 gap-1.5 mb-2">
            {WEEKDAY_HEADERS.map((day, idx) => (
              <div
                key={day}
                className={`py-1.5 text-center text-[11px] font-bold ${
                  idx === 6 ? 'text-rose-400/80' : 'text-ink-3'
                }`}
              >
                <span className="hidden sm:inline">{day}</span>
                <span className="sm:hidden">{WEEKDAY_SHORT[idx]}</span>
              </div>
            ))}
          </div>

          {/* خانه‌های روزها */}
          <div className="grid grid-cols-7 gap-1.5">
            {cells.map((cell) => {
              const dayProjects = byDate.get(cell.dateKey) || [];
              const isSelected = cell.dateKey === selectedDateKey;
              let hasApproved = false;
              let hasActiveOrScheduled = false;
              let hasAttention = false;

              for (const p of dayProjects) {
                const st = getCeoFriendlyStatus(p);
                if (st.group === 'ATTENTION') hasAttention = true;
                else if (st.group === 'APPROVED') hasApproved = true;
                else hasActiveOrScheduled = true;
              }

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => {
                    setSelectedDateKey(cell.dateKey);
                    if (!cell.isCurrentMonth) {
                      setViewYear(cell.jy);
                      setViewMonth(cell.jm);
                    }
                  }}
                  className={`relative flex flex-col items-center justify-between min-h-[58px] sm:min-h-[72px] rounded-2xl border p-1.5 sm:p-2 transition cursor-pointer ${
                    isSelected
                      ? 'border-brand bg-brand/15 shadow-sm ring-1 ring-brand/40'
                      : cell.isToday
                        ? 'border-brand/50 bg-brand/5 hover:bg-brand/10'
                        : cell.isCurrentMonth
                          ? 'border-line bg-sunken/60 hover:border-line-strong hover:bg-hover/60'
                          : 'border-transparent bg-transparent opacity-35 hover:opacity-65'
                  }`}
                >
                  <span
                    className={`text-xs sm:text-sm font-bold font-mono ${
                      isSelected
                        ? 'text-brand-ink'
                        : cell.isToday
                          ? 'text-brand-ink'
                          : cell.isFriday
                            ? 'text-rose-400/90'
                            : 'text-ink'
                    }`}
                  >
                    {toPersianDigits(cell.jd)}
                  </span>

                  {dayProjects.length > 0 ? (
                    <div className="flex flex-col items-center gap-1">
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                          isSelected
                            ? 'bg-brand text-on-brand'
                            : 'bg-raised text-ink-2 border border-line'
                        }`}
                      >
                        {toPersianDigits(dayProjects.length)}
                      </span>
                      <div className="flex items-center gap-1">
                        {hasAttention && <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />}
                        {hasActiveOrScheduled && <span className="h-1.5 w-1.5 rounded-full bg-brand" />}
                        {hasApproved && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />}
                      </div>
                    </div>
                  ) : (
                    <span className="h-4" />
                  )}
                </button>
              );
            })}
          </div>

          {/* راهنمای رنگ‌ها */}
          <div className="mt-4 pt-3 border-t border-line flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-3">
            <div className="flex flex-wrap items-center gap-3.5">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-brand" /> برنامه‌ریزی / در حال اجرا
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-400" /> تکمیل و تأییدشده
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-rose-400" /> نیازمند پیگیری
              </span>
            </div>
          </div>
        </section>

        {/* پنل پروژه‌های روز انتخاب‌شده */}
        <section className="lg:col-span-5 rounded-3xl border border-line bg-surface p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-line">
            <div>
              <h2 className="text-base font-bold text-ink">
                {selectedDayInfo
                  ? `${selectedDayInfo.persianDayName}، ${toPersianDigits(selectedDayInfo.persianDayNum)} ${selectedDayInfo.persianMonthName}`
                  : 'پروژه‌های روز انتخاب‌شده'}
              </h2>
              <p className="text-xs text-ink-3 mt-0.5">
                {selectedDayInfo?.isToday ? 'امروز · ' : ''}
                {selectedProjects.length > 0
                  ? `${toPersianDigits(selectedProjects.length)} پروژه در این روز`
                  : 'پروژه‌ای در این روز ثبت نشده است'}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand/12 text-brand-ink border border-brand/25">
              <CalendarDays className="w-5 h-5" />
            </div>
          </div>

          {selectedProjects.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <CalendarDays className="w-9 h-9 text-ink-3/50 mx-auto" />
              <p className="text-sm font-medium text-ink-2">در این تاریخ نصبی ثبت نشده است.</p>
              <p className="text-xs text-ink-3">روی هر روز دارای عدد در تقویم کلیک کنید تا جزئیاتش نمایش داده شود.</p>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {selectedProjects.map((project) => {
                const st = getCeoFriendlyStatus(project);
                const multi = isProjectMultiDay(project);
                const days = multi ? getProjectScheduleDays(project) : [];
                const dayIndex = multi ? days.indexOf(selectedDateKey) + 1 : 0;

                return (
                  <div
                    key={project.id}
                    className="rounded-2xl border border-line bg-sunken/80 p-4 hover:border-brand/40 transition"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenProject(project)}
                      className="w-full text-right cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {project.scheduledTime && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-brand/15 px-1.5 py-0.5 text-[11px] font-bold text-brand-ink font-mono">
                                <Clock className="w-3 h-3" />
                                {toPersianDigits(project.scheduledTime)}
                              </span>
                            )}
                            <span className="text-sm font-bold text-ink truncate">
                              {project.customerName || project.title}
                            </span>
                          </div>
                          <p className="text-xs text-ink-2 mt-1">
                            {project.title} · <span className="font-mono text-ink-3">{project.code}</span>
                          </p>
                        </div>

                        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${TONE_BADGE[st.tone]}`}>
                          {st.shortLabel}
                        </span>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-ink-3">
                        {project.assignedTeamName && (
                          <span className="rounded-lg bg-raised px-2 py-0.5 border border-line text-ink-2">
                            {project.assignedTeamName}
                          </span>
                        )}
                        {multi && dayIndex > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-teal-500/12 border border-teal-500/25 px-2 py-0.5 text-teal-400 font-bold">
                            <Layers className="w-3 h-3" />
                            روز {toPersianDigits(dayIndex)} از {toPersianDigits(days.length)}
                          </span>
                        )}
                      </div>

                      {project.address && (
                        <p className="mt-2 flex items-start gap-1 text-[11px] text-ink-3 line-clamp-1">
                          <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-ink-3" />
                          <span>{project.address}</span>
                        </p>
                      )}
                    </button>

                    <div className="mt-3 pt-2.5 border-t border-line/70 flex items-center justify-between gap-2">
                      {project.customerPhone ? (
                        <a
                          href={`tel:${project.customerPhone}`}
                          className="inline-flex items-center gap-1 text-xs font-mono text-ink-2 hover:text-emerald-400 transition"
                        >
                          <Phone className="w-3.5 h-3.5 text-emerald-400" />
                          {project.customerPhone}
                        </a>
                      ) : (
                        <span />
                      )}

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onExportReport(project)}
                          className="inline-flex items-center gap-1 rounded-xl border border-brand/30 bg-brand/10 px-2.5 py-1.5 text-[11px] font-bold text-brand-ink hover:bg-brand/20 transition cursor-pointer"
                        >
                          <FileOutput className="w-3.5 h-3.5" />
                          <span>گزارش</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenProject(project)}
                          className="inline-flex items-center gap-1 rounded-xl bg-raised border border-line-strong px-2.5 py-1.5 text-[11px] font-bold text-ink hover:bg-hover transition cursor-pointer"
                        >
                          <span>پرونده</span>
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
