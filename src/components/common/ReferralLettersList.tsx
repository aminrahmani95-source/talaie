import React, { useMemo, useState } from 'react';
import { ChevronLeft, FileText, Search } from 'lucide-react';
import type { Project } from '../../types';
import {
  issuedLetterText,
  letterSearchText,
  letterSourceForEntry,
  type ReferralLetterEntry,
} from '../../utils/referralLetters';
import { faDigits } from '../../utils/clientLetter';
import { ClientReferralLetter } from './ClientReferralLetter';
import { EmptyState } from '../ui/EmptyState';

interface Props {
  entries: ReferralLetterEntry[];
  projects: Project[];
  /** فهرست کلی: نام پروژه روی هر نامه + جستجو */
  showProject?: boolean;
  onOpenProject?: (project: Project) => void;
  emptyText?: string;
  /** وقتی نامه باز/بسته می‌شود (پنجره‌ی چاپی والد باید هنگام چاپ نامه کنار برود) */
  onOpenChange?: (open: boolean) => void;
}

/** فهرست نامه‌های ارجاع به کارفرما؛ هر نامه همان‌طور که صادر شد باز و PDF می‌شود */
export const ReferralLettersList: React.FC<Props> = ({ entries, projects, showProject = false, onOpenProject, emptyText, onOpenChange }) => {
  const [openId, setOpenIdState] = useState<string | null>(null);
  const setOpenId = (id: string | null) => {
    setOpenIdState(id);
    onOpenChange?.(Boolean(id));
  };
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<'ALL' | 'TICKET' | 'STUCK'>('ALL');
  const byId = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const shown = entries.filter((e) => {
    if (kind !== 'ALL' && e.kind !== kind) return false;
    const s = q.trim();
    return !s || letterSearchText(e).includes(s) || letterSearchText(e).includes(faDigits(s));
  });
  const opened = entries.find((e) => e.id === openId);
  const openedProject = opened ? byId.get(opened.projectId) : undefined;

  return (
    <div className="space-y-3">
      {showProject && (
        <div className="flex flex-wrap items-center gap-2">
          <div role="tablist" className="flex items-center gap-1 p-1 rounded-xl bg-sunken border border-line">
            {(
              [
                ['ALL', 'همه', entries.length],
                ['TICKET', 'از تیکت', entries.filter((e) => e.kind === 'TICKET').length],
                ['STUCK', 'از توقف کار', entries.filter((e) => e.kind === 'STUCK').length],
              ] as const
            ).map(([k, label, n]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={kind === k}
                onClick={() => setKind(k)}
                className={`px-3 min-h-[36px] rounded-lg text-xs font-bold ${kind === k ? 'bg-surface text-ink border border-line shadow-sm' : 'text-ink-2'}`}
              >
                {label} <span className="tabular-nums text-ink-3">{n}</span>
              </button>
            ))}
          </div>
          <label className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-ink-3" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="جستجوی شماره نامه، کد پروژه، کارفرما یا موضوع"
              className="w-full min-h-[44px] pr-9 pl-3 rounded-lg border border-line bg-surface text-sm"
            />
          </label>
        </div>
      )}

      {shown.length === 0 ? (
        showProject ? (
          <EmptyState
            title={entries.length === 0 ? 'هنوز نامه‌ای صادر نشده است' : 'نامه‌ای با این جستجو پیدا نشد'}
            description="نامه‌هایی که از روی تیکت یا توقف کار به کارفرما ارجاع و ثبت می‌شوند، این‌جا جمع می‌شوند."
          />
        ) : (
          <p className="text-xs text-ink-3">{emptyText || 'برای این پروژه نامه‌ی ارجاعی صادر نشده است.'}</p>
        )
      ) : (
        <div className={`grid gap-2 ${showProject ? 'sm:grid-cols-2' : ''}`}>
          {shown.map((e) => {
            const p = byId.get(e.projectId);
            return (
              <div key={e.id} className="rounded-xl border border-line bg-surface p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-black text-sm text-ink">
                    <FileText className="w-4 h-4 text-brand-ink" />
                    نامه‌ی {faDigits(e.record.letterNo)}
                  </span>
                  <span className="text-[11px] text-ink-3 tabular-nums">{faDigits(e.record.letterDate)}</span>
                </div>
                {showProject && (
                  <div className="text-xs text-ink-2">
                    <span className="font-mono font-bold text-brand-ink">{e.projectCode}</span> · {e.projectTitle}
                    {e.customerName && e.customerName !== e.projectTitle ? ` · ${e.customerName}` : ''}
                  </div>
                )}
                <div className="text-xs text-ink line-clamp-2">{e.record.subject}</div>
                {e.record.actions.length > 0 && (
                  <ul className="text-[12px] text-ink-2 space-y-0.5">
                    {e.record.actions.slice(0, 3).map((a, i) => (
                      <li key={i} className="line-clamp-1">
                        • {a}
                      </li>
                    ))}
                    {e.record.actions.length > 3 && <li className="text-ink-3">و {faDigits(e.record.actions.length - 3)} مورد دیگر</li>}
                  </ul>
                )}
                <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                  <span className="px-2 py-0.5 rounded-full bg-raised border border-line text-ink-2">
                    {e.kind === 'TICKET' ? 'از تیکت' : 'از توقف کار'}
                  </span>
                  {e.record.deadline && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-800 dark:text-amber-300">
                      مهلت: {faDigits(e.record.deadline)}
                    </span>
                  )}
                  {e.record.byUserName && <span className="text-ink-3">صادرکننده: {e.record.byUserName}</span>}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setOpenId(e.id)}
                    className="flex-1 min-h-[44px] rounded-lg border border-brand/50 text-brand-ink hover:bg-brand/10 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <FileText className="w-4 h-4" />
                    مشاهده‌ی نامه و PDF
                  </button>
                  {showProject && onOpenProject && p && (
                    <button
                      type="button"
                      onClick={() => onOpenProject(p)}
                      className="min-h-[44px] px-3 rounded-lg border border-line text-ink-2 hover:text-ink text-xs font-bold inline-flex items-center gap-1"
                    >
                      پروژه
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {opened && (
        <ClientReferralLetter
          source={letterSourceForEntry(opened, openedProject)}
          issued={issuedLetterText(opened, openedProject)}
          issuedNote={`صادرشده ${opened.record.letterDate}${opened.record.byUserName ? ` توسط ${opened.record.byUserName}` : ''} — ${
            opened.kind === 'TICKET' ? 'از روی تیکت' : 'از روی توقف کار'
          }`}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  );
};

export default ReferralLettersList;
