import React, { useMemo, useState } from 'react';
import {
  Search,
  X,
  CalendarDays,
  Phone,
  FileOutput,
  AlertOctagon,
  CheckCircle2,
  Clock,
  Sparkles,
  ChevronLeft,
  Wrench,
  MessageSquareText,
  ArrowUpLeft,
} from 'lucide-react';
import type { CeoDirective, Project, Ticket, User } from '../../types';
import {
  formatJalali,
  getDayInfoFromDateKey,
  localDateKey,
  toPersianDigits,
} from '../../utils/jalali';
import {
  getCeoAttentionItems,
  getCeoFriendlyStatus,
  groupProjectsByScheduleDate,
  searchCeoProjects,
  type CeoStatusTone,
} from '../../utils/ceoExecutive';
import { getDisplayName } from '../../utils/technicianName';
import { LOGO_GOLD } from '../../assets/logo';

interface Props {
  currentUser: User;
  projects: Project[];
  tickets: Ticket[];
  directives: CeoDirective[];
  onOpenProject: (project: Project) => void;
  onExportReport: (project: Project) => void;
  onNavigateTab: (tab: 'ceo_calendar' | 'ceo_projects' | 'ceo_insights', projectFilter?: 'ALL' | 'IN_PROGRESS' | 'SCHEDULED' | 'APPROVED' | 'ATTENTION') => void;
}

const TONE_BADGE: Record<CeoStatusTone, string> = {
  emerald: 'bg-emerald-500/12 text-emerald-400 border-emerald-500/25',
  brand: 'bg-brand/15 text-brand-ink border-brand/30',
  sky: 'bg-sky-500/12 text-sky-400 border-sky-500/25',
  amber: 'bg-amber-500/12 text-amber-400 border-amber-500/25',
  rose: 'bg-rose-500/12 text-rose-400 border-rose-500/25',
  neutral: 'bg-raised text-ink-3 border-line',
};

export const CeoExecutiveHome: React.FC<Props> = ({
  currentUser,
  projects,
  tickets,
  directives,
  onOpenProject,
  onExportReport,
  onNavigateTab,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const todayKey = localDateKey();
  const todayInfo = useMemo(() => getDayInfoFromDateKey(todayKey), [todayKey]);

  const activeProjects = useMemo(
    () => projects.filter((p) => p.status !== 'CANCELLED'),
    [projects]
  );

  const byDate = useMemo(() => groupProjectsByScheduleDate(activeProjects), [activeProjects]);
  const todayProjects = useMemo(() => byDate.get(todayKey) || [], [byDate, todayKey]);

  const attentionItems = useMemo(
    () => getCeoAttentionItems(activeProjects, tickets, directives),
    [activeProjects, tickets, directives]
  );

  const openDirectives = useMemo(
    () => directives.filter((d) => !d.resolvedAt),
    [directives]
  );

  const pulse = useMemo(() => {
    let inProgress = 0;
    let approved = 0;
    for (const p of activeProjects) {
      const st = getCeoFriendlyStatus(p);
      if (st.group === 'IN_PROGRESS') inProgress++;
      if (st.group === 'APPROVED') approved++;
    }
    return {
      today: todayProjects.length,
      inProgress,
      attention: attentionItems.length,
      approved,
    };
  }, [activeProjects, todayProjects.length, attentionItems.length]);

  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    return searchCeoProjects(activeProjects, searchQuery).slice(0, 8);
  }, [activeProjects, searchQuery]);

  const projectById = useMemo(
    () => new Map(activeProjects.map((p) => [p.id, p])),
    [activeProjects]
  );

  const firstName = getDisplayName(currentUser.name || 'مدیرعامل').split(' ')[0] || 'مدیرعامل';

  return (
    <div className="space-y-6 pb-8">
      {/* ================= Executive Hero + Instant Client Spotlight Search ================= */}
      <section className="relative overflow-hidden rounded-3xl border border-brand/25 bg-surface p-5 sm:p-7 shadow-xl shadow-black/15">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 h-64 w-64 rounded-full bg-brand/10 blur-3xl"
        />

        <div className="relative flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-brand/30 bg-brand/10 p-2">
                <img src={LOGO_GOLD} alt="گالری طلایی" className="h-full w-full object-contain" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-ink tracking-tight">
                  سلام {firstName} عزیز
                </h1>
                <p className="text-xs sm:text-sm text-ink-2 mt-0.5">
                  {todayInfo
                    ? `${todayInfo.persianDayName}، ${toPersianDigits(todayInfo.persianDayNum)} ${todayInfo.persianMonthName} ${toPersianDigits(todayInfo.persianDateStr.slice(0, 4))}`
                    : ''}
                  {' · '}
                  نمای زنده و یکپارچه پروژه‌های گالری طلایی
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigateTab('ceo_calendar')}
                className="inline-flex items-center gap-2 rounded-xl border border-line-strong bg-raised px-3.5 py-2.5 text-xs font-bold text-ink hover:bg-hover transition cursor-pointer"
              >
                <CalendarDays className="w-4 h-4 text-brand-ink" />
                <span>تقویم گذشته و آینده</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('ceo_insights')}
                className="inline-flex items-center gap-2 rounded-xl border border-brand/35 bg-brand/12 px-3.5 py-2.5 text-xs font-bold text-brand-ink hover:bg-brand/20 transition cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>گزارش مدیریت</span>
              </button>
            </div>
          </div>

          {/* جستجوی فوری کارفرما و پروژه — قانون ۳ ثانیه */}
          <div className="relative">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute right-4 h-5 w-5 text-brand-ink" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جستجوی فوری نام کارفرما، شماره تماس، کد پروژه یا آدرس..."
                aria-label="جستجوی فوری کارفرما یا پروژه"
                className="w-full rounded-2xl border border-line-strong bg-sunken py-3.5 pr-12 pl-12 text-sm text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="پاک کردن جستجو"
                  className="absolute left-3 rounded-lg p-1.5 text-ink-3 hover:bg-hover hover:text-ink transition cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {searchQuery.trim().length > 0 && (
              <div className="mt-2.5 overflow-hidden rounded-2xl border border-line-strong bg-sunken shadow-2xl">
                {searchResults.length === 0 ? (
                  <div className="px-4 py-6 text-center text-sm text-ink-3">
                    پروژه یا کارفرمایی با عبارت «{searchQuery}» پیدا نشد.
                  </div>
                ) : (
                  <ul className="divide-y divide-line">
                    {searchResults.map((p) => {
                      const st = getCeoFriendlyStatus(p);
                      return (
                        <li
                          key={p.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-hover/60 transition"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setSearchQuery('');
                              onOpenProject(p);
                            }}
                            className="flex-1 min-w-[200px] text-right cursor-pointer"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-sm text-ink">{p.customerName || p.title}</span>
                              <span className="rounded-md bg-raised px-2 py-0.5 text-[11px] font-mono text-brand-ink border border-line">
                                {p.code}
                              </span>
                              <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${TONE_BADGE[st.tone]}`}>
                                {st.shortLabel}
                              </span>
                            </div>
                            <p className="text-xs text-ink-2 mt-1 truncate">
                              {p.title}
                              {p.scheduledDate ? ` · ${formatJalali(p.scheduledDate)}` : ''}
                              {p.assignedTeamName ? ` · ${p.assignedTeamName}` : ''}
                            </p>
                          </button>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setSearchQuery('');
                                onExportReport(p);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-brand/30 bg-brand/10 px-3 py-1.5 text-xs font-bold text-brand-ink hover:bg-brand/20 transition cursor-pointer"
                            >
                              <FileOutput className="w-3.5 h-3.5" />
                              <span>گزارش</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSearchQuery('');
                                onOpenProject(p);
                              }}
                              className="inline-flex items-center gap-1 rounded-xl bg-raised border border-line px-3 py-1.5 text-xs font-bold text-ink hover:bg-hover transition cursor-pointer"
                            >
                              <span>پرونده</span>
                              <ChevronLeft className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ================= 4 Executive Pulse Cards ================= */}
      <section aria-label="نبض امروز شرکت" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <PulseCard
          label="برنامه امروز"
          value={pulse.today}
          hint="پروژه در تقویم امروز"
          icon={<CalendarDays className="w-5 h-5" />}
          accent="brand"
          onClick={() => onNavigateTab('ceo_calendar')}
        />
        <PulseCard
          label="در حال اجرا"
          value={pulse.inProgress}
          hint="فعال یا در مرحله نصب"
          icon={<Wrench className="w-5 h-5" />}
          accent="sky"
          onClick={() => onNavigateTab('ceo_projects', 'IN_PROGRESS')}
        />
        <PulseCard
          label="نیازمند پیگیری"
          value={pulse.attention}
          hint="توقف، تیکت فوری یا دستور باز"
          icon={<AlertOctagon className="w-5 h-5" />}
          accent={pulse.attention > 0 ? 'rose' : 'neutral'}
          onClick={() => onNavigateTab('ceo_projects', 'ATTENTION')}
        />
        <PulseCard
          label="تکمیل و تأییدشده"
          value={pulse.approved}
          hint="آماده ارائه و تحویل قطعی"
          icon={<CheckCircle2 className="w-5 h-5" />}
          accent="emerald"
          onClick={() => onNavigateTab('ceo_projects', 'APPROVED')}
        />
      </section>

      {/* ================= Main 2-Column Workspace ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* ستون اصلی: برنامه نصب امروز */}
        <section className="lg:col-span-7 rounded-3xl border border-line bg-surface p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-line">
            <div>
              <h2 className="text-base font-bold text-ink">برنامه نصب امروز</h2>
              <p className="text-xs text-ink-3 mt-0.5">
                {todayProjects.length > 0
                  ? `${toPersianDigits(todayProjects.length)} پروژه در برنامه امروز به ترتیب ساعت`
                  : 'برای امروز پروژه‌ای در تقویم ثبت نشده است'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('ceo_calendar')}
              className="inline-flex items-center gap-1 text-xs font-bold text-brand-ink hover:underline cursor-pointer"
            >
              <span>مشاهده کل تقویم</span>
              <ArrowUpLeft className="w-3.5 h-3.5" />
            </button>
          </div>

          {todayProjects.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <CalendarDays className="w-9 h-9 text-ink-3/60 mx-auto" />
              <p className="text-sm font-medium text-ink-2">امروز نصب زمان‌بندی‌شده‌ای نداریم.</p>
              <p className="text-xs text-ink-3">برای مشاهده روزهای گذشته یا آینده، به بخش تقویم بروید.</p>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {todayProjects.map((project) => {
                const st = getCeoFriendlyStatus(project);
                const hasOpenDirective = openDirectives.some((d) => d.projectId === project.id);
                return (
                  <div
                    key={project.id}
                    className="group rounded-2xl border border-line bg-sunken/70 p-4 hover:border-brand/40 transition"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onOpenProject(project)}
                        className="flex-1 min-w-[200px] text-right cursor-pointer"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          {project.scheduledTime && (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-brand/15 px-2 py-0.5 text-xs font-bold text-brand-ink font-mono">
                              <Clock className="w-3 h-3" />
                              {toPersianDigits(project.scheduledTime)}
                            </span>
                          )}
                          <h3 className="text-sm sm:text-base font-bold text-ink group-hover:text-brand-ink transition">
                            {project.customerName || project.title}
                          </h3>
                          <span className="text-[11px] font-mono text-ink-3">{project.code}</span>
                        </div>
                        <p className="text-xs text-ink-2 mt-1.5 leading-relaxed">
                          {project.title}
                          {project.assignedTeamName ? ` · ${project.assignedTeamName}` : ''}
                        </p>
                      </button>

                      <div className="flex flex-col items-end gap-2">
                        <span className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${TONE_BADGE[st.tone]}`}>
                          {st.shortLabel}
                        </span>
                        {hasOpenDirective && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-brand/15 border border-brand/30 px-2 py-0.5 text-[10px] font-bold text-brand-ink">
                            <MessageSquareText className="w-3 h-3" />
                            دارای دستور باز شما
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 pt-3 border-t border-line/70 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {project.customerPhone && (
                          <a
                            href={`tel:${project.customerPhone}`}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-bold text-ink-2 hover:text-ink hover:border-line-strong transition"
                          >
                            <Phone className="w-3.5 h-3.5 text-emerald-400" />
                            <span className="font-mono">{project.customerPhone}</span>
                          </a>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onExportReport(project)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-brand/30 bg-brand/10 px-3 py-1.5 text-xs font-bold text-brand-ink hover:bg-brand/20 transition cursor-pointer"
                        >
                          <FileOutput className="w-3.5 h-3.5" />
                          <span>خروجی گزارش</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenProject(project)}
                          className="inline-flex items-center gap-1 rounded-xl bg-raised border border-line-strong px-3 py-1.5 text-xs font-bold text-ink hover:bg-hover transition cursor-pointer"
                        >
                          <span>پرونده کامل</span>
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

        {/* ستون دوم: موارد نیازمند توجه + دستورات باز مدیرعامل */}
        <div className="lg:col-span-5 space-y-5">
          {/* دستورات باز مدیرعامل */}
          <section className="rounded-3xl border border-brand/25 bg-surface p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-line">
              <div className="flex items-center gap-2">
                <MessageSquareText className="w-4 h-4 text-brand-ink" />
                <h2 className="text-sm sm:text-base font-bold text-ink">دستورات پیگیری باز شما</h2>
              </div>
              <span className="rounded-full bg-brand/15 px-2.5 py-0.5 text-xs font-bold text-brand-ink">
                {toPersianDigits(openDirectives.length)}
              </span>
            </div>

            {openDirectives.length === 0 ? (
              <p className="py-5 text-xs text-ink-3 leading-relaxed">
                در حال حاضر دستور پیگیری باز ندارید. داخل پرونده هر پروژه می‌توانید دستور جدید برای تیم عملیات ثبت کنید.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {openDirectives.slice(0, 5).map((dir) => {
                  const proj = projectById.get(dir.projectId);
                  return (
                    <button
                      key={dir.id}
                      type="button"
                      onClick={() => proj && onOpenProject(proj)}
                      className="w-full rounded-2xl border border-brand/25 bg-brand/5 p-3.5 text-right hover:bg-brand/10 transition cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-ink truncate">
                          {proj ? `${proj.customerName || proj.title} (${proj.code})` : dir.projectId}
                        </span>
                        {dir.priority === 'URGENT' && (
                          <span className="shrink-0 rounded-full bg-rose-500/15 border border-rose-500/30 px-2 py-0.5 text-[10px] font-bold text-rose-400">
                            فوری
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-xs text-ink-2 leading-relaxed line-clamp-2">{dir.message}</p>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* موارد نیازمند توجه (توقف‌ها و تیکت‌های مهم) */}
          <section className="rounded-3xl border border-line bg-surface p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-line">
              <div className="flex items-center gap-2">
                <AlertOctagon className="w-4 h-4 text-rose-400" />
                <h2 className="text-sm sm:text-base font-bold text-ink">موارد نیازمند توجه</h2>
              </div>
              <span className="rounded-full bg-raised px-2.5 py-0.5 text-xs font-bold text-ink-2 border border-line">
                {toPersianDigits(attentionItems.length)}
              </span>
            </div>

            {attentionItems.length === 0 ? (
              <div className="py-6 text-center space-y-1.5">
                <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto opacity-80" />
                <p className="text-xs font-bold text-ink-2">همه پروژه‌ها در وضعیت پایدار هستند</p>
                <p className="text-[11px] text-ink-3">پروژه متوقف یا تیکت مسدودکننده‌ای ثبت نشده است.</p>
              </div>
            ) : (
              <div className="mt-3 space-y-2.5">
                {attentionItems.slice(0, 6).map((item) => (
                  <button
                    key={item.project.id}
                    type="button"
                    onClick={() => onOpenProject(item.project)}
                    className="w-full rounded-2xl border border-line bg-sunken/80 p-3.5 text-right hover:border-rose-500/40 transition cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs sm:text-sm font-bold text-ink truncate">
                        {item.project.customerName || item.project.title}
                      </span>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                          item.severity === 'high'
                            ? 'bg-rose-500/12 text-rose-400 border-rose-500/25'
                            : 'bg-amber-500/12 text-amber-400 border-amber-500/25'
                        }`}
                      >
                        {item.kind === 'STUCK'
                          ? 'متوقف'
                          : item.kind === 'BLOCKING_TICKET'
                            ? 'تیکت فوری'
                            : item.kind === 'QC_REJECTED'
                              ? 'اصلاحی'
                              : 'دستور باز'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-ink-2 line-clamp-2 leading-relaxed">{item.reason}</p>
                    <p className="mt-1.5 text-[11px] text-ink-3">
                      {item.project.code}
                      {item.project.assignedTeamName ? ` · ${item.project.assignedTeamName}` : ''}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};

interface PulseCardProps {
  label: string;
  value: number;
  hint: string;
  icon: React.ReactNode;
  accent: 'brand' | 'sky' | 'rose' | 'emerald' | 'neutral';
  onClick: () => void;
}

const ACCENT_STYLES: Record<PulseCardProps['accent'], { ring: string; icon: string }> = {
  brand: { ring: 'border-brand/30 hover:border-brand/60', icon: 'bg-brand/15 text-brand-ink' },
  sky: { ring: 'border-line hover:border-sky-500/40', icon: 'bg-sky-500/12 text-sky-400' },
  rose: { ring: 'border-rose-500/30 hover:border-rose-500/60', icon: 'bg-rose-500/12 text-rose-400' },
  emerald: { ring: 'border-line hover:border-emerald-500/40', icon: 'bg-emerald-500/12 text-emerald-400' },
  neutral: { ring: 'border-line hover:border-line-strong', icon: 'bg-raised text-ink-2' },
};

const PulseCard: React.FC<PulseCardProps> = ({ label, value, hint, icon, accent, onClick }) => {
  const styles = ACCENT_STYLES[accent];
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-2xl border bg-surface p-4 text-right transition cursor-pointer shadow-sm ${styles.ring}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-ink-2">{label}</span>
        <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${styles.icon}`}>
          {icon}
        </div>
      </div>
      <div className="mt-3 text-2xl sm:text-3xl font-bold text-ink font-mono">
        {toPersianDigits(value)}
      </div>
      <p className="mt-1 text-[11px] text-ink-3 truncate">{hint}</p>
    </button>
  );
};
