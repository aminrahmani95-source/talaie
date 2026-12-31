import React, { useMemo, useState } from 'react';
import {
  Printer,
  Star,
  ShieldCheck,
  TrendingUp,
  Users,
  AlertOctagon,
  CheckCircle2,
  Package,
  MessageSquareText,
} from 'lucide-react';
import type { CeoDirective, InstallationTeamWithMembers, MaterialRequest, Project, TeamMember, Ticket, User } from '../../types';
import { computeExecutiveAnalytics, type AnalyticsPeriod } from '../../utils/executiveAnalytics';
import { computeMonthlyTrend } from '../../utils/ceoExecutive';
import { getTodayPersianString, toPersianDigits } from '../../utils/jalali';
import { LOGO_GOLD } from '../../assets/logo';

interface Props {
  projects: Project[];
  tickets: Ticket[];
  materialRequests: MaterialRequest[];
  directives: CeoDirective[];
  teams?: InstallationTeamWithMembers[];
  users?: User[];
  teamMembers?: TeamMember[];
}

const PERIOD_OPTIONS: { id: AnalyticsPeriod; label: string }[] = [
  { id: '30D', label: '۳۰ روز اخیر' },
  { id: '90D', label: '۹۰ روز اخیر' },
  { id: 'ALL', label: 'کل سوابق' },
];

export const CeoInsightsView: React.FC<Props> = ({
  projects,
  tickets,
  materialRequests,
  directives,
  teams = [],
  users = [],
  teamMembers = [],
}) => {
  const [period, setPeriod] = useState<AnalyticsPeriod>('30D');

  const data = useMemo(
    () =>
      computeExecutiveAnalytics(projects, tickets, materialRequests, period, Date.now(), {
        teams,
        users,
        teamMembers,
      }),
    [projects, tickets, materialRequests, period, teams, users, teamMembers]
  );

  const monthlyTrend = useMemo(() => computeMonthlyTrend(projects, 6), [projects]);
  const maxMonthVal = useMemo(
    () => Math.max(1, ...monthlyTrend.map((m) => m.total)),
    [monthlyTrend]
  );
  const maxTeamCompleted = useMemo(
    () => Math.max(1, ...data.teams.map((t) => t.completedProjects)),
    [data.teams]
  );
  const openDirectivesCount = useMemo(
    () => directives.filter((d) => !d.resolvedAt).length,
    [directives]
  );

  return (
    <div className="space-y-6 pb-8">
      {/* سربرگ ویترین گزارش مدیریت */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-brand/25 bg-surface p-5 shadow-sm">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-brand/30 bg-brand/10 p-2">
            <img src={LOGO_GOLD} alt="گالری طلایی" className="h-full w-full object-contain" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-ink">گزارش کلان و عملکرد مدیریت</h1>
            <p className="text-xs text-ink-3 mt-0.5">
              شاخص‌های کیفیت، رضایت کارفرمایان و عملکرد اکیپ‌ها · تاریخ گزارش: {toPersianDigits(getTodayPersianString())}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <div className="inline-flex rounded-xl border border-line-strong bg-sunken p-1">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  period === opt.id
                    ? 'bg-brand text-on-brand shadow-sm'
                    : 'text-ink-2 hover:text-ink'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl border border-brand/35 bg-brand/12 px-3.5 py-2 text-xs font-bold text-brand-ink hover:bg-brand/20 transition cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>چاپ گزارش مدیریتی</span>
          </button>
        </div>
      </div>

      {/* ۴ شاخص کلیدی */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <KpiCard
          title="نرخ تأیید کنترل کیفیت"
          value={`${toPersianDigits(data.qcApprovalRate)}٪`}
          sub={`${toPersianDigits(data.qcApprovedCount)} از ${toPersianDigits(data.completedProjects)} پروژه تکمیل‌شده`}
          icon={<ShieldCheck className="w-5 h-5 text-emerald-400" />}
        />
        <KpiCard
          title="رضایت کارفرمایان"
          value={data.avgSatisfaction !== null ? `${toPersianDigits(data.avgSatisfaction)} از ۵` : '—'}
          sub={
            data.ratedCount > 0
              ? `بر اساس ${toPersianDigits(data.ratedCount)} امتیاز ثبت‌شده`
              : 'هنوز امتیازی در این بازه ثبت نشده'
          }
          icon={<Star className="w-5 h-5 text-amber-400 fill-amber-400/20" />}
        />
        <KpiCard
          title="اجرای بدون توقف"
          value={`${toPersianDigits(data.cleanRunRate)}٪`}
          sub={
            data.totalStuckIncidents > 0
              ? `${toPersianDigits(data.totalStuckIncidents)} مورد توقف در ${toPersianDigits(data.stuckProjectsCount)} پروژه`
              : 'اجرای روان و بدون توقف'
          }
          icon={<TrendingUp className="w-5 h-5 text-brand-ink" />}
        />
        <KpiCard
          title="رسیدگی به‌موقع به تیکت‌ها"
          value={`${toPersianDigits(data.ticketOnTimeRate)}٪`}
          sub={`${toPersianDigits(data.resolvedTickets)} حل‌شده · ${toPersianDigits(data.openTickets)} باز`}
          icon={<CheckCircle2 className="w-5 h-5 text-sky-400" />}
        />
      </section>

      {/* نمودار روند ماهانه ۶ ماه اخیر */}
      <section className="rounded-3xl border border-line bg-surface p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-line">
          <div>
            <h2 className="text-base font-bold text-ink">روند ماهانه پروژه‌ها (۶ ماه اخیر)</h2>
            <p className="text-xs text-ink-3 mt-0.5">مقایسه کل پروژه‌های برنامه‌ریزی‌شده با پروژه‌های تکمیل و تأییدشده</p>
          </div>
          <div className="flex items-center gap-4 text-[11px] text-ink-2">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-brand/35 border border-brand/60" /> کل پروژه‌ها
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-brand" /> تکمیل‌شده
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" /> تأیید نهایی کیفیت
            </span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-6 gap-2 sm:gap-4 items-end h-48 pt-6">
          {monthlyTrend.map((m) => {
            const totalH = Math.max(m.total > 0 ? 12 : 4, Math.round((m.total / maxMonthVal) * 100));
            const compH = Math.max(m.completed > 0 ? 10 : 0, Math.round((m.completed / maxMonthVal) * 100));
            const qcH = Math.max(m.qcApproved > 0 ? 8 : 0, Math.round((m.qcApproved / maxMonthVal) * 100));

            return (
              <div key={m.key} className="flex flex-col items-center gap-2 h-full justify-end">
                <div className="text-[11px] font-mono font-bold text-ink-2">
                  {toPersianDigits(m.total)}
                </div>
                <div className="w-full max-w-[64px] flex-1 flex items-end justify-center gap-1">
                  <div
                    title={`کل پروژه‌ها: ${m.total}`}
                    style={{ height: `${totalH}%` }}
                    className="w-1/3 rounded-t-md bg-brand/30 border border-brand/40 transition-all"
                  />
                  <div
                    title={`تکمیل‌شده: ${m.completed}`}
                    style={{ height: `${compH}%` }}
                    className="w-1/3 rounded-t-md bg-brand transition-all"
                  />
                  <div
                    title={`تأیید نهایی: ${m.qcApproved}`}
                    style={{ height: `${qcH}%` }}
                    className="w-1/3 rounded-t-md bg-emerald-400 transition-all"
                  />
                </div>
                <div className="text-center">
                  <div className="text-[11px] font-bold text-ink">{m.label}</div>
                  <div className="text-[10px] font-mono text-ink-3">{toPersianDigits(m.year)}</div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* عملکرد اکیپ‌ها + علت‌های توقف */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-7 rounded-3xl border border-line bg-surface p-5 shadow-sm">
          <div className="flex items-center gap-2 pb-4 border-b border-line">
            <Users className="w-4 h-4 text-brand-ink" />
            <div>
              <h2 className="text-base font-bold text-ink">عملکرد و رتبه‌بندی اکیپ‌های نصب</h2>
              <p className="text-xs text-ink-3 mt-0.5">بر اساس تعداد نصب تکمیل‌شده، نرخ تأیید کیفیت و رضایت کارفرما</p>
            </div>
          </div>

          {data.teams.length === 0 ? (
            <p className="py-8 text-center text-xs text-ink-3">در این بازه زمانی پروژه‌ای ثبت نشده است.</p>
          ) : (
            <div className="mt-4 space-y-4">
              {data.teams.map((team) => {
                const widthPct = Math.max(8, Math.round((team.completedProjects / maxTeamCompleted) * 100));
                return (
                  <div key={team.teamName} className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-ink">{team.teamName}</span>
                      <div className="flex flex-wrap items-center gap-3 text-ink-2">
                        <span>
                          <strong className="text-ink font-mono">{toPersianDigits(team.completedProjects)}</strong> تکمیل‌شده
                        </span>
                        <span>
                          تأیید کیفیت: <strong className="text-emerald-400 font-mono">{toPersianDigits(team.qcRate)}٪</strong>
                        </span>
                        {team.avgSatisfaction !== null && (
                          <span className="inline-flex items-center gap-1 text-amber-400 font-bold">
                            <Star className="w-3 h-3 fill-current" />
                            {toPersianDigits(team.avgSatisfaction)}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-sunken border border-line">
                      <div
                        style={{ width: `${widthPct}%` }}
                        className="h-full rounded-full bg-gradient-to-l from-brand to-brand-hover"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <div className="lg:col-span-5 space-y-5">
          {/* علت‌های پرتکرار توقف */}
          <section className="rounded-3xl border border-line bg-surface p-5 shadow-sm">
            <div className="flex items-center gap-2 pb-4 border-b border-line">
              <AlertOctagon className="w-4 h-4 text-rose-400" />
              <h2 className="text-base font-bold text-ink">علت‌های پرتکرار توقف کارگاه</h2>
            </div>

            {data.stuckCauses.length === 0 ? (
              <p className="py-6 text-center text-xs text-ink-3">در این بازه توقفی ثبت نشده است.</p>
            ) : (
              <div className="mt-4 space-y-3">
                {data.stuckCauses.slice(0, 6).map((cause) => (
                  <div key={cause.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-ink">{cause.label}</span>
                      <span className="font-mono text-ink-2">
                        {toPersianDigits(cause.count)} مورد ({toPersianDigits(cause.percent)}٪)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-sunken border border-line">
                      <div
                        style={{ width: `${Math.max(6, cause.percent)}%` }}
                        className="h-full rounded-full bg-rose-400/80"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* خلاصه کلان تدارکات و پیگیری‌ها */}
          <section className="rounded-3xl border border-line bg-surface p-5 shadow-sm space-y-3">
            <h2 className="text-sm font-bold text-ink pb-2 border-b border-line">خلاصه وضعیت تدارکات و پیگیری</h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-line bg-sunken p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-ink-3">
                  <Package className="w-3.5 h-3.5 text-brand-ink" />
                  <span>متریال تحویل‌شده</span>
                </div>
                <div className="mt-1.5 text-lg font-bold font-mono text-ink">
                  {toPersianDigits(data.materialsDelivered)}
                </div>
              </div>
              <div className="rounded-2xl border border-line bg-sunken p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-ink-3">
                  <MessageSquareText className="w-3.5 h-3.5 text-brand-ink" />
                  <span>دستورات باز مدیرعامل</span>
                </div>
                <div className="mt-1.5 text-lg font-bold font-mono text-ink">
                  {toPersianDigits(openDirectivesCount)}
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

const KpiCard: React.FC<{ title: string; value: string; sub: string; icon: React.ReactNode }> = ({
  title,
  value,
  sub,
  icon,
}) => (
  <div className="rounded-2xl border border-line bg-surface p-4 shadow-sm">
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs font-bold text-ink-2">{title}</span>
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sunken border border-line">
        {icon}
      </div>
    </div>
    <div className="mt-3 text-2xl font-bold text-ink font-mono">{value}</div>
    <p className="mt-1 text-[11px] text-ink-3 leading-relaxed">{sub}</p>
  </div>
);
