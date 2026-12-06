import React from 'react';
import type { DetailEvent, EventTone } from '../../utils/projectDetail';
import { formatEventTime } from '../../utils/projectDetail';
import { toPersianDigits } from '../../utils/jalali';

const DOT: Record<EventTone, string> = {
  info: 'bg-ink-3',
  ok: 'bg-emerald-500',
  warn: 'bg-amber-500',
  bad: 'bg-rose-500',
};

/** رویدادهای پروژه، جدیدترین بالا */
export const EventTimeline: React.FC<{ events: DetailEvent[]; limit?: number; showPhase?: boolean }> = ({ events, limit, showPhase }) => {
  const list = [...events].reverse();
  const shown = limit ? list.slice(0, limit) : list;
  if (shown.length === 0) return <p className="text-xs text-ink-3 py-2">هنوز رویدادی ثبت نشده است.</p>;
  return (
    <ol className="relative">
      {shown.map((e, i) => (
        <li key={`${e.at}-${i}`} className="relative flex gap-3 pb-3.5 last:pb-0">
          {/* خط عمودی */}
          {i < shown.length - 1 && <span aria-hidden className="absolute right-[5px] top-3 bottom-0 w-px bg-line" />}
          <span aria-hidden className={`relative mt-1.5 w-[11px] h-[11px] rounded-full ring-4 ring-surface shrink-0 ${DOT[e.tone]}`} />
          <div className="min-w-0 grow">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <span className="text-[13px] font-bold text-ink leading-6">{e.title}</span>
              <span className="text-[11.5px] text-ink-3 tabular-nums whitespace-nowrap">
                {toPersianDigits(formatEventTime(e.at))}
                {showPhase && e.phase ? ` · مرحله ${toPersianDigits(e.phase)}` : ''}
              </span>
            </div>
            {e.detail && <p className="text-xs text-ink-2 leading-6 mt-0.5 break-words">{e.detail}</p>}
            {e.who && <p className="text-[11.5px] text-ink-3 mt-0.5">{e.who}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
};
