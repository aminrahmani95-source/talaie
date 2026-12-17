import React, { useMemo, useState } from 'react';
import { BarChart3, CheckCircle2, Printer, ShieldAlert, Star, Users } from 'lucide-react';
import type { MaterialRequest, Project, Ticket } from '../../types';
import { computeExecutiveAnalytics, type AnalyticsPeriod } from '../../utils/executiveAnalytics';
import { toPersianDigits, getTodayPersianString } from '../../utils/jalali';
import { SegmentedControl } from '../ui/SegmentedControl';
import { StatTile } from '../ui/StatTile';
import { Section } from '../ui/Section';
import { Button } from '../ui/Button';

interface Props {
  projects: Project[];
  tickets: Ticket[];
  materialRequests: MaterialRequest[];
}

const PERIOD_LABELS: Record<AnalyticsPeriod, string> = {
  '30D': '۳۰ روز اخیر',
  '90D': '۹۰ روز اخیر',
  ALL: 'کل سوابق',
};

/**
 * داشبورد تحلیلی و گزارش خلاصه‌ی مدیریتی (مدیرعامل و مدیر QC):
 * مقایسه‌ی عملکرد اکیپ‌ها، پرتکرارترین علت‌های توقف، رضایت کارفرما و SLA تیکت‌ها، با امکان چاپ یک‌صفحه‌ای.
 */
export const ExecutiveAnalytics: React.FC<Props> = ({ projects, tickets, materialRequests }) => {
  const [period, setPeriod] = useState<AnalyticsPeriod>('30D');

  const data = useMemo(
    () => computeExecutiveAnalytics(projects, tickets, materialRequests, period),
    [projects, tickets, materialRequests, period]
  );

  const maxTeamCompleted = useMemo(
    () => Math.max(1, ...data.teams.map((t) => t.completedProjects)),
    [data.teams]
  );

  return (
    <div className="@container space-y-4">
      {/* سربرگ کنترلی (بازه زمانی + دکمه چاپ) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink">تحلیل عملکرد و گزارش مدیریتی</h2>
          <p className="text-xs text-ink-3 mt-0.5">
            بازه: {PERIOD_LABELS[period]} · تاریخ گزارش: {getTodayPersianString()}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <SegmentedControl
            ariaLabel="بازه‌ی زمانی تحلیل"
            size="sm"
            value={period}
            onChange={(val) => setPeriod(val as AnalyticsPeriod)}
            options={[
              { id: '30D', label: '۳۰ روز' },
              { id: '90D', label: '۹۰ روز' },
              { id: 'ALL', label: 'همه' },
            ]}
          />
          <Button
            variant="secondary"
            size="sm"
            icon={<Printer className="w-4 h-4" />}
            onClick={() => window.print()}
          >
            چاپ گزارش
          </Button>
        </div>
      </div>

      {/* چهار شاخص کلیدی */}
      <div className="grid grid-cols-2 @min-[800px]:grid-cols-4 gap-3">
        <StatTile
          label="نرخ تأیید QC"
          value={`${toPersianDigits(data.qcApprovalRate)}٪`}
          hint={`${toPersianDigits(data.qcApprovedCount)} از ${toPersianDigits(data.completedProjects)} تمام‌شده`}
          muted={data.completedProjects === 0}
        />
        <StatTile
          label="رضایت کارفرما"
          value={data.avgSatisfaction !== null ? `${toPersianDigits(data.avgSatisfaction)} از ۵` : '—'}
          hint={data.ratedCount > 0 ? `${toPersianDigits(data.ratedCount)} نظرسنجی ثبت‌شده` : 'هنوز امتیازی ثبت نشده'}
          muted={data.avgSatisfaction === null}
        />
        <StatTile
          label="اجرای بدون توقف"
          value={`${toPersianDigits(data.cleanRunRate)}٪`}
          hint={
            data.totalStuckIncidents > 0
              ? `${toPersianDigits(data.totalStuckIncidents)} مورد توقف در ${toPersianDigits(data.stuckProjectsCount)} پروژه`
              : 'بدون توقف کارگاه'
          }
          tone={data.cleanRunRate < 75 && data.totalProjects > 0 ? 'danger' : 'neutral'}
          muted={data.totalProjects === 0}
        />
        <StatTile
          label="حل تیکت در مهلت"
          value={`${toPersianDigits(data.ticketOnTimeRate)}٪`}
          hint={
            data.overdueTickets > 0
              ? `${toPersianDigits(data.openTickets)} باز · ${toPersianDigits(data.overdueTickets)} عقب‌افتاده`
              : `${toPersianDigits(data.openTickets)} تیکت باز · ${toPersianDigits(data.resolvedTickets)} حل‌شده`
          }
          tone={data.overdueTickets > 0 ? 'danger' : 'neutral'}
        />
      </div>

      {/* دو ستون تحلیلی: عملکرد اکیپ‌ها + علت‌های توقف */}
      <div className="grid grid-cols-1 @min-[900px]:grid-cols-2 gap-4 items-start">
        <Section
          title="مقایسه‌ی عملکرد اکیپ‌ها"
          icon={<Users className="w-4 h-4" />}
          description="تعداد نصب تکمیل‌شده، نرخ تأیید QC، توقف‌ها و میانگین رضایت هر اکیپ"
        >
          {data.teams.length === 0 ? (
            <p className="text-sm text-ink-3 py-4">در این بازه‌ی زمانی پروژه‌ای ثبت نشده است.</p>
          ) : (
            <div className="space-y-3.5">
              {data.teams.map((t) => {
                const barPct = Math.round((t.completedProjects / maxTeamCompleted) * 100);
                return (
                  <div key={t.teamName} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="font-medium text-ink truncate">{t.teamName}</span>
                      <div className="flex items-center gap-3 text-xs text-ink-2 shrink-0 tabular-nums">
                        <span>{toPersianDigits(t.completedProjects)} نصب</span>
                        <span className="text-ink-3">·</span>
                        <span>QC {toPersianDigits(t.qcRate)}٪</span>
                        {t.avgSatisfaction !== null && (
                          <>
                            <span className="text-ink-3">·</span>
                            <span className="inline-flex items-center gap-0.5 text-brand-ink font-medium">
                              <Star className="w-3 h-3 fill-current" aria-hidden="true" />
                              {toPersianDigits(t.avgSatisfaction)}
                            </span>
                          </>
                        )}
                        {t.stuckCount > 0 && (
                          <>
                            <span className="text-ink-3">·</span>
                            <span className="text-rose-700 dark:text-[#EE8C7E]">
                              {toPersianDigits(t.stuckCount)} توقف
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="h-2 rounded-full bg-raised overflow-hidden">
                      <div
                        className="h-full rounded-full bg-brand transition-all duration-300"
                        style={{ width: `${Math.max(4, barPct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Section>

        <Section
          title="پرتکرارترین علت‌های توقف کارگاه"
          icon={<ShieldAlert className="w-4 h-4" />}
          description="ریشه‌یابی توقف‌های ثبت‌شده برای کاهش دوباره‌کاری"
        >
          {data.stuckCauses.length === 0 ? (
            <div className="flex items-center gap-2.5 py-4 text-sm text-ink-2">
              <CheckCircle2 className="w-5 h-5 text-[#6FC29A] shrink-0" />
              <span>در این بازه‌ی زمانی هیچ توقف کارگاهی ثبت نشده است.</span>
            </div>
          ) : (
            <div className="space-y-3.5">
              {data.stuckCauses.map((c) => (
                <div key={c.category} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="text-ink truncate">{c.label}</span>
                    <span className="text-xs text-ink-2 shrink-0 tabular-nums">
                      {toPersianDigits(c.count)} مورد ({toPersianDigits(c.percent)}٪)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-raised overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#E0705F] transition-all duration-300"
                      style={{ width: `${Math.max(6, c.percent)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Section>
      </div>

      {/* نوار خلاصه‌ی لجستیک و پروژه‌های فعال */}
      <div className="rounded-2xl border border-line bg-surface px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-ink-2">
        <span className="inline-flex items-center gap-2 font-medium text-ink">
          <BarChart3 className="w-4 h-4 text-ink-3" aria-hidden="true" />
          خلاصه‌ی عملیات در {PERIOD_LABELS[period]}
        </span>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums">
          <span>کل پروژه‌ها: <strong className="text-ink">{toPersianDigits(data.totalProjects)}</strong></span>
          <span>در جریان: <strong className="text-ink">{toPersianDigits(data.inProgressProjects)}</strong></span>
          <span>متریال تحویل‌شده: <strong className="text-ink">{toPersianDigits(data.materialsDelivered)}</strong></span>
          <span>درخواست متریال باز: <strong className="text-ink">{toPersianDigits(data.materialsOpen)}</strong></span>
        </div>
      </div>
    </div>
  );
};
