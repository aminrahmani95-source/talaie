import React, { useMemo, useState } from 'react';
import {
  MessageSquareText,
  Send,
  CheckCircle2,
  Trash2,
  Flame,
  Lock,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import type { CeoDirective, CeoDirectivePriority, User } from '../../types';
import { formatJalaliDateTime, toPersianDigits } from '../../utils/jalali';
import { getDisplayName } from '../../utils/technicianName';

interface Props {
  projectId: string;
  currentUser: User;
  directives: CeoDirective[];
  onCreateDirective?: (input: {
    projectId: string;
    message: string;
    priority: CeoDirectivePriority;
  }) => Promise<boolean> | boolean;
  onResolveDirective?: (
    directiveId: string,
    resolved: boolean,
    resolutionNote?: string
  ) => Promise<boolean> | boolean;
  onDeleteDirective?: (directiveId: string) => Promise<boolean> | boolean;
  /** نمایش فشرده برای کارت سرپرست اکیپ (فقط دستورات باز، فقط‌خواندنی) */
  compact?: boolean;
}

export const CeoDirectivesPanel: React.FC<Props> = ({
  projectId,
  currentUser,
  directives,
  onCreateDirective,
  onResolveDirective,
  onDeleteDirective,
  compact = false,
}) => {
  const [message, setMessage] = useState('');
  const [priority, setPriority] = useState<CeoDirectivePriority>('NORMAL');
  const [submitting, setSubmitting] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [resolutionNote, setResolutionNote] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const projectDirectives = useMemo(
    () =>
      directives
        .filter((d) => d.projectId === projectId)
        .sort((a, b) => {
          // دستورات باز بالاتر نمایش داده می‌شوند
          if (Boolean(a.resolvedAt) !== Boolean(b.resolvedAt)) {
            return a.resolvedAt ? 1 : -1;
          }
          return (b.createdAt || '').localeCompare(a.createdAt || '');
        }),
    [directives, projectId]
  );

  const openDirectives = useMemo(
    () => projectDirectives.filter((d) => !d.resolvedAt),
    [projectDirectives]
  );

  const isCeo = currentUser.role === 'CEO';
  const canResolve =
    (currentUser.role === 'QC_MANAGER' ||
      currentUser.role === 'SCHEDULING_COORDINATOR' ||
      currentUser.role === 'CEO') &&
    Boolean(onResolveDirective);

  // حالت فشرده برای کارت سرپرست: فقط اگر دستور بازی وجود دارد نشان داده می‌شود
  if (compact) {
    if (openDirectives.length === 0) return null;
    return (
      <div className="rounded-xl border border-brand/40 bg-brand/10 px-3 py-2.5 space-y-1.5">
        <div className="flex items-center gap-1.5 text-xs font-bold text-brand-ink">
          <MessageSquareText className="w-3.5 h-3.5 shrink-0" />
          <span>دستور پیگیری مدیرعامل ({toPersianDigits(openDirectives.length)})</span>
        </div>
        {openDirectives.map((d) => (
          <div key={d.id} className="text-xs text-ink leading-relaxed flex items-start gap-1.5">
            {d.priority === 'URGENT' && (
              <span className="shrink-0 rounded bg-rose-500/20 text-rose-400 px-1.5 py-0.5 text-[10px] font-bold">
                فوری
              </span>
            )}
            <span>{d.message}</span>
          </div>
        ))}
      </div>
    );
  }

  // برای غیرمدیرعامل، اگر هیچ دستوری روی پروژه ثبت نشده باشد بخش را نشان نده تا شلوغ نشود
  if (!isCeo && projectDirectives.length === 0) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateDirective || !message.trim() || submitting) return;
    setSubmitting(true);
    try {
      const ok = await onCreateDirective({
        projectId,
        message: message.trim(),
        priority,
      });
      if (ok) {
        setMessage('');
        setPriority('NORMAL');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmResolve = async (id: string) => {
    if (!onResolveDirective) return;
    setBusyId(id);
    try {
      const ok = await onResolveDirective(id, true, resolutionNote.trim() || undefined);
      if (ok) {
        setResolvingId(null);
        setResolutionNote('');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleReopen = async (id: string) => {
    if (!onResolveDirective) return;
    setBusyId(id);
    try {
      await onResolveDirective(id, false);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!onDeleteDirective) return;
    setBusyId(id);
    try {
      await onDeleteDirective(id);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="rounded-2xl border border-brand/30 bg-brand/[0.06] p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand/15 text-brand-ink border border-brand/30">
            <MessageSquareText className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-ink">دستورات و پیگیری‌های مدیرعامل</h3>
            <p className="text-[11px] text-ink-3 flex items-center gap-1">
              <Lock className="w-3 h-3" />
              <span>فقط برای تیم داخلی · در گزارش کارفرما نمایش داده نمی‌شود</span>
            </p>
          </div>
        </div>

        {openDirectives.length > 0 && (
          <span className="rounded-full bg-brand/20 border border-brand/35 px-2.5 py-0.5 text-[11px] font-bold text-brand-ink">
            {toPersianDigits(openDirectives.length)} مورد باز
          </span>
        )}
      </div>

      {/* فرم ثبت دستور جدید (منحصراً مدیرعامل) */}
      {isCeo && onCreateDirective && (
        <form onSubmit={handleSubmit} className="space-y-2.5">
          <textarea
            rows={2}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="دستور یا پیگیری مدیریتی برای تیم عملیات بنویسید... (مثلاً: کارفرما تماس گرفت، تا فردا وضعیت نصب اطلاع داده شود)"
            className="w-full rounded-xl border border-line-strong bg-sunken px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none resize-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setPriority((p) => (p === 'URGENT' ? 'NORMAL' : 'URGENT'))}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                priority === 'URGENT'
                  ? 'border-rose-500/40 bg-rose-500/15 text-rose-400'
                  : 'border-line bg-surface text-ink-2 hover:text-ink'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>{priority === 'URGENT' ? 'اولویت فوری انتخاب شد' : 'علامت‌گذاری به عنوان فوری'}</span>
            </button>

            <button
              type="submit"
              disabled={!message.trim() || submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand hover:bg-brand-hover text-on-brand px-4 py-2 text-xs font-bold transition shadow-sm cursor-pointer disabled:opacity-50"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>ثبت دستور برای تیم عملیات</span>
            </button>
          </div>
        </form>
      )}

      {/* فهرست دستورات ثبت‌شده */}
      {projectDirectives.length > 0 && (
        <div className="space-y-2.5 pt-1">
          {projectDirectives.map((d) => {
            const isResolved = Boolean(d.resolvedAt);
            const canDeleteThis =
              Boolean(onDeleteDirective) &&
              ((isCeo && d.authorId === currentUser.id) || currentUser.role === 'QC_MANAGER');

            return (
              <div
                key={d.id}
                className={`rounded-xl border p-3.5 space-y-2 transition ${
                  isResolved
                    ? 'border-line bg-surface/60 opacity-80'
                    : d.priority === 'URGENT'
                      ? 'border-rose-500/35 bg-surface'
                      : 'border-brand/30 bg-surface'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="font-bold text-brand-ink">{getDisplayName(d.authorName)}</span>
                      <span className="text-ink-3 font-mono">{formatJalaliDateTime(d.createdAt)}</span>
                      {d.priority === 'URGENT' && !isResolved && (
                        <span className="rounded-full bg-rose-500/15 border border-rose-500/30 px-2 py-0.5 text-[10px] font-bold text-rose-400">
                          فوری
                        </span>
                      )}
                      {isResolved && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/25 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                          <CheckCircle2 className="w-3 h-3" />
                          انجام شد
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-ink leading-relaxed whitespace-pre-wrap">{d.message}</p>
                  </div>

                  {canDeleteThis && (
                    <button
                      type="button"
                      disabled={busyId === d.id}
                      onClick={() => handleDelete(d.id)}
                      title="حذف دستور"
                      aria-label="حذف دستور"
                      className="rounded-lg p-1.5 text-ink-3 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {isResolved && (
                  <div className="rounded-lg bg-emerald-500/8 border border-emerald-500/20 px-3 py-2 text-xs text-ink-2 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        انجام‌شده توسط <strong className="text-ink">{getDisplayName(d.resolvedByName || 'مدیریت عملیات')}</strong>
                        {d.resolvedAt ? ` · ${formatJalaliDateTime(d.resolvedAt)}` : ''}
                      </span>
                      {canResolve && (
                        <button
                          type="button"
                          disabled={busyId === d.id}
                          onClick={() => handleReopen(d.id)}
                          className="inline-flex items-center gap-1 text-[11px] text-ink-3 hover:text-ink cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>بازگشایی</span>
                        </button>
                      )}
                    </div>
                    {d.resolutionNote && (
                      <p className="text-xs text-ink">پاسخ: {d.resolutionNote}</p>
                    )}
                  </div>
                )}

                {!isResolved && canResolve && (
                  <div className="pt-1">
                    {resolvingId === d.id ? (
                      <div className="space-y-2 rounded-xl bg-sunken border border-line p-2.5">
                        <input
                          type="text"
                          value={resolutionNote}
                          onChange={(e) => setResolutionNote(e.target.value)}
                          placeholder="توضیح کوتاه انجام کار (اختیاری)..."
                          className="w-full rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none"
                        />
                        <div className="flex items-center gap-2 justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              setResolvingId(null);
                              setResolutionNote('');
                            }}
                            className="rounded-lg px-2.5 py-1 text-xs text-ink-3 hover:text-ink cursor-pointer"
                          >
                            انصراف
                          </button>
                          <button
                            type="button"
                            disabled={busyId === d.id}
                            onClick={() => handleConfirmResolve(d.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1 text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            {busyId === d.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                            <span>ثبت انجام شد</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setResolvingId(d.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-400 hover:bg-emerald-500/20 transition cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>تیک «انجام شد»</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
