import React from 'react';
import { ListChecks, Layers, History, Info, ChevronLeft } from 'lucide-react';
import type { ProjectDetail, EventTone } from '../../utils/projectDetail';
import { toPersianDigits } from '../../utils/jalali';
import { Section } from '../ui/Section';
import { EventTimeline } from './EventTimeline';

const ITEM_TONE: Record<EventTone, string> = {
  bad: 'border-r-rose-500 bg-rose-500/[0.06]',
  warn: 'border-r-amber-500 bg-amber-500/[0.06]',
  info: 'border-r-line-strong bg-sunken',
  ok: 'border-r-emerald-500 bg-emerald-500/[0.06]',
};

export interface ProjectOverviewProps {
  detail: ProjectDetail;
  /** مشخصات کناری (کارفرما، تلفن، …) */
  facts: { label: string; value: React.ReactNode }[];
  onShowAllEvents?: () => void;
  onShowPlan?: () => void;
}

/** زبانه‌ی «خلاصه»: کارهای مانده، مراحل، پیشرفت اقلام و آخرین رویدادها؛ مشخصات در ستون کنار */
export const ProjectOverview: React.FC<ProjectOverviewProps> = ({ detail, facts, onShowAllEvents, onShowPlan }) => {
  const multiPhase = detail.phases.length > 1;
  return (
    <div className="grid grid-cols-1 @min-[900px]:grid-cols-3 gap-4 items-start">
      <div className="@min-[900px]:col-span-2 space-y-4 min-w-0">
        <Section
          title="کارهای مانده و موارد باز"
          icon={<ListChecks className="w-4 h-4" />}
          actions={
            detail.openItems.length > 0 ? (
              <span className="text-[12px] font-bold text-ink-3 tabular-nums">{toPersianDigits(detail.openItems.length)} مورد</span>
            ) : undefined
          }
        >
          {detail.openItems.length === 0 ? (
            <p className="text-sm text-emerald-700 dark:text-emerald-300 font-bold py-1">مورد بازی نیست.</p>
          ) : (
            <ul className="space-y-2">
              {detail.openItems.map((it, i) => (
                <li key={i} className={`rounded-lg border border-line border-r-4 px-3 py-2.5 ${ITEM_TONE[it.tone]}`}>
                  <div className="text-[13px] font-bold text-ink leading-6">{it.title}</div>
                  {it.detail && <div className="text-xs text-ink-2 leading-6 break-words">{it.detail}</div>}
                </li>
              ))}
            </ul>
          )}
        </Section>

        {(detail.activities.length > 0 || multiPhase) && (
          <Section
            title={multiPhase ? 'مراحل و پیشرفت' : 'پیشرفت اقلام'}
            icon={<Layers className="w-4 h-4" />}
            actions={
              onShowPlan ? (
                <button type="button" onClick={onShowPlan} className="text-[12px] font-bold text-brand-ink hover:underline cursor-pointer flex items-center gap-0.5">
                  جزئیات طرح <ChevronLeft className="w-3.5 h-3.5" />
                </button>
              ) : undefined
            }
          >
            {multiPhase && (
              <div className="overflow-x-auto -mx-1 mb-3">
                <table className="w-full text-xs min-w-[460px]">
                  <thead>
                    <tr className="text-ink-3 text-right">
                      <th className="font-bold py-1.5 px-1">مرحله</th>
                      <th className="font-bold py-1.5 px-1">تاریخ</th>
                      <th className="font-bold py-1.5 px-1">اکیپ</th>
                      <th className="font-bold py-1.5 px-1">وضعیت</th>
                      <th className="font-bold py-1.5 px-1">QC</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.phases.map((ph) => (
                      <tr key={ph.number} className={`border-t border-line ${ph.isCurrent ? 'text-ink font-bold' : 'text-ink-2'}`}>
                        <td className="py-2 px-1 whitespace-nowrap">{ph.label}</td>
                        <td className="py-2 px-1 whitespace-nowrap tabular-nums">{toPersianDigits(ph.dates)}</td>
                        <td className="py-2 px-1">{ph.team}</td>
                        <td className="py-2 px-1">{ph.status}</td>
                        <td className="py-2 px-1">{ph.qc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {detail.activities.length > 0 && (
              <div className="space-y-2.5">
                {detail.activities.map((a) => (
                  <div key={a.title}>
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-bold text-ink">{a.title}</span>
                      <span className="text-ink-3 tabular-nums">
                        {toPersianDigits(a.done)} از {toPersianDigits(a.planned)} {a.unit}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-sunken overflow-hidden">
                      <div
                        className={`h-full rounded-full ${a.percent >= 100 ? 'bg-emerald-500' : 'bg-brand'}`}
                        style={{ width: `${Math.min(100, Math.max(0, a.percent))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Section>
        )}

        <Section
          title="آخرین رویدادها"
          icon={<History className="w-4 h-4" />}
          actions={
            onShowAllEvents && detail.events.length > 6 ? (
              <button type="button" onClick={onShowAllEvents} className="text-[12px] font-bold text-brand-ink hover:underline cursor-pointer flex items-center gap-0.5">
                همه ({toPersianDigits(detail.events.length)}) <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            ) : undefined
          }
        >
          <EventTimeline events={detail.events} limit={6} />
        </Section>
      </div>

      <Section title="مشخصات" icon={<Info className="w-4 h-4" />} className="min-w-0">
        <dl className="divide-y divide-line">
          {facts.map((f) => (
            <div key={f.label} className="flex items-start justify-between gap-3 py-2 text-[13px]">
              <dt className="text-ink-3 shrink-0">{f.label}</dt>
              <dd className="font-bold text-ink text-left break-words min-w-0">{f.value}</dd>
            </div>
          ))}
        </dl>
      </Section>
    </div>
  );
};
