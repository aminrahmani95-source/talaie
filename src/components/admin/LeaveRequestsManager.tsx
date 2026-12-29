import React, { useMemo, useState } from 'react';
import {
  CalendarOff,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  Users,
  Search,
  RotateCcw,
  Loader2,
  Briefcase,
} from 'lucide-react';
import { LeaveRequest, LeaveStatus, Project, SystemSettings, User } from '../../types';
import { DashboardTitle } from '../ui/DashboardTitle';
import { localDateKey, toPersianDigits } from '../../utils/jalali';
import {
  LEAVE_STATUS_LABELS,
  LEAVE_TYPE_LABELS,
  formatLeaveDateRangeJalali,
  getApprovedLeavesOnDate,
  getCoWorkerLeavesOverlapping,
  getJalaliMonthKeyFromDateKey,
  getProjectConflictsForLeave,
  getUserMonthlyRegularLeaveUsage,
} from '../../utils/leaveRequests';

interface Props {
  currentUser: User;
  leaveRequests: LeaveRequest[];
  projects: Project[];
  settings: SystemSettings;
  onUpdateLeaveStatus: (
    leaveId: string,
    status: LeaveStatus,
    reviewNote?: string
  ) => Promise<{ ok: boolean; error?: string }>;
}

type FilterTab = 'PENDING' | 'APPROVED' | 'CLOSED' | 'ALL';

export const LeaveRequestsManager: React.FC<Props> = ({
  leaveRequests,
  projects,
  settings,
  onUpdateLeaveStatus,
}) => {
  const [filter, setFilter] = useState<FilterTab>('PENDING');
  const [search, setSearch] = useState('');
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const todayKey = useMemo(() => localDateKey(new Date()), []);
  const currentMonthKey = useMemo(() => getJalaliMonthKeyFromDateKey(todayKey), [todayKey]);

  const stats = useMemo(() => {
    const pending = leaveRequests.filter((r) => r.status === 'PENDING').length;
    const todayApproved = getApprovedLeavesOnDate(leaveRequests, todayKey);
    const monthApproved = leaveRequests.filter(
      (r) => r.status === 'APPROVED' && r.jalaliMonthKey === currentMonthKey
    ).length;
    return { pending, todayApproved, monthApproved };
  }, [leaveRequests, todayKey, currentMonthKey]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leaveRequests
      .filter((r) => {
        if (filter === 'PENDING') return r.status === 'PENDING';
        if (filter === 'APPROVED') return r.status === 'APPROVED';
        if (filter === 'CLOSED') return r.status === 'REJECTED' || r.status === 'CANCELLED';
        return true;
      })
      .filter((r) => {
        if (!q) return true;
        return (
          r.userName.toLowerCase().includes(q) ||
          (r.reason || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.status === 'PENDING' && b.status !== 'PENDING') return -1;
        if (b.status === 'PENDING' && a.status !== 'PENDING') return 1;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
  }, [leaveRequests, filter, search]);

  const handleAction = async (leaveId: string, nextStatus: LeaveStatus) => {
    setBusyId(leaveId);
    try {
      const note = (notesById[leaveId] || '').trim() || undefined;
      await onUpdateLeaveStatus(leaveId, nextStatus, note);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4 pb-8" dir="rtl">
      <DashboardTitle
        title="مدیریت مرخصی پرسنل نصب"
        meta="بررسی، تأیید یا رد درخواست‌های مرخصی سرپرستان و تکنسین‌ها با نمایش تداخل پروژه‌ها"
      />

      {/* Top KPI Cards */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl border border-line bg-surface p-3.5">
          <div className="text-[11px] text-ink-muted">در انتظار بررسی</div>
          <div className="text-xl font-black text-amber-400 mt-1">
            {toPersianDigits(stats.pending)}
          </div>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-3.5">
          <div className="text-[11px] text-ink-muted">مرخصی امروز</div>
          <div className="text-xl font-black text-brand mt-1">
            {toPersianDigits(stats.todayApproved.length)}
          </div>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-3.5">
          <div className="text-[11px] text-ink-muted">تأییدشده این ماه</div>
          <div className="text-xl font-black text-emerald-400 mt-1">
            {toPersianDigits(stats.monthApproved)}
          </div>
        </div>
      </div>

      {/* Who is on leave today */}
      {stats.todayApproved.length > 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 flex items-center gap-2.5 flex-wrap text-xs">
          <CalendarOff className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="font-bold text-amber-300">نفرات مرخصی امروز:</span>
          {stats.todayApproved.map((lv) => (
            <span
              key={lv.id}
              className="px-2 py-0.5 rounded-lg bg-canvas/70 border border-amber-500/30 text-ink font-bold"
            >
              {lv.userName} ({LEAVE_TYPE_LABELS[lv.leaveType].replace('مرخصی ', '')})
            </span>
          ))}
        </div>
      )}

      {/* Filter & Search bar */}
      <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { id: 'PENDING', label: `در انتظار (${toPersianDigits(stats.pending)})` },
              { id: 'APPROVED', label: 'تأییدشده' },
              { id: 'CLOSED', label: 'رد / لغوشده' },
              { id: 'ALL', label: 'همه' },
            ] as { id: FilterTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                filter === t.id
                  ? 'bg-brand text-canvas border-brand'
                  : 'bg-surface text-ink-muted border-line hover:text-ink'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative sm:w-64">
          <Search className="w-4 h-4 text-ink-muted absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جستجوی نام پرسنل یا توضیحات..."
            className="w-full pr-9 pl-3 py-2 rounded-xl border border-line bg-surface text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:border-brand"
          />
        </div>
      </div>

      {/* Request Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-10 text-center text-ink-muted text-xs space-y-2">
          <CalendarOff className="w-8 h-8 mx-auto opacity-40" />
          <p>موردی در این بخش وجود ندارد.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((req) => {
            const quota = getUserMonthlyRegularLeaveUsage(
              leaveRequests,
              req.userId,
              req.jalaliMonthKey,
              settings
            );
            const projectConflicts = getProjectConflictsForLeave(req, projects);
            const coworkerLeaves = getCoWorkerLeavesOverlapping(req, leaveRequests);

            const statusBadge =
              req.status === 'APPROVED'
                ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                : req.status === 'REJECTED'
                  ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                  : req.status === 'CANCELLED'
                    ? 'bg-raised text-ink-muted border-line'
                    : 'bg-amber-500/15 text-amber-400 border-amber-500/30';

            const StatusIcon =
              req.status === 'APPROVED'
                ? CheckCircle2
                : req.status === 'REJECTED' || req.status === 'CANCELLED'
                  ? XCircle
                  : Clock;

            const isExtraType = req.leaveType !== 'REGULAR';

            return (
              <div
                key={req.id}
                className={`rounded-2xl border p-4 space-y-3 bg-surface ${
                  req.status === 'PENDING' && isExtraType
                    ? 'border-amber-500/50'
                    : 'border-line'
                }`}
              >
                {/* Row 1: Person + Type + Status */}
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-ink">{req.userName}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-md bg-raised text-ink-muted border border-line">
                        {req.userRole === 'LEAD_TECHNICIAN' ? 'سرپرست اکیپ' : 'تکنسین نصب'}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                          isExtraType
                            ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                            : 'bg-canvas text-ink-muted border-line'
                        }`}
                      >
                        {LEAVE_TYPE_LABELS[req.leaveType]}
                      </span>
                    </div>

                    <div className="text-xs text-ink font-medium flex items-center gap-2 flex-wrap">
                      <span>{formatLeaveDateRangeJalali(req.startDate, req.endDate)}</span>
                      <span className="text-ink-muted">·</span>
                      <span className="font-bold text-brand">
                        {toPersianDigits(req.daysCount)} روز
                      </span>
                      <span className="text-ink-muted">·</span>
                      <span className="text-[11px] text-ink-muted">
                        مصرف عادی {quota.monthLabel}: {toPersianDigits(quota.approvedDays)} تأییدشده /{' '}
                        {toPersianDigits(quota.quotaDays)} روز
                      </span>
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border text-xs font-bold ${statusBadge}`}
                  >
                    <StatusIcon className="w-3.5 h-3.5" />
                    {LEAVE_STATUS_LABELS[req.status]}
                  </span>
                </div>

                {/* User reason */}
                {req.reason && (
                  <div className="rounded-xl bg-canvas border border-line px-3 py-2 text-xs text-ink">
                    <span className="text-ink-muted font-bold">توضیح متقاضی: </span>
                    {req.reason}
                  </div>
                )}

                {/* Conflicts: Projects & Co-workers */}
                {(projectConflicts.length > 0 || coworkerLeaves.length > 0) && (
                  <div className="space-y-1.5">
                    {projectConflicts.length > 0 && (
                      <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300 flex items-start gap-2">
                        <Briefcase className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                        <div>
                          <span className="font-bold">تداخل با پروژه‌های برنامه‌ریزی‌شده: </span>
                          {projectConflicts
                            .map((p) => `${p.code} (${p.title || p.customerName})`)
                            .join('، ')}
                        </div>
                      </div>
                    )}
                    {coworkerLeaves.length > 0 && (
                      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-300 flex items-start gap-2">
                        <Users className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                        <div>
                          <span className="font-bold">سایر مرخصی‌ها در این تاریخ: </span>
                          {coworkerLeaves
                            .map(
                              (c) =>
                                `${c.userName} (${c.status === 'APPROVED' ? 'تأییدشده' : 'در انتظار'})`
                            )
                            .join('، ')}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Previous review info */}
                {req.status !== 'PENDING' && (req.reviewedByName || req.reviewNote) && (
                  <div className="text-[11px] text-ink-muted bg-raised/50 rounded-xl px-3 py-2 border border-line/60 flex items-center justify-between gap-2 flex-wrap">
                    <span>
                      {req.reviewedByName ? `بررسی توسط ${req.reviewedByName}` : 'بررسی‌شده'}
                      {req.reviewNote ? ` — «${req.reviewNote}»` : ''}
                    </span>
                  </div>
                )}

                {/* Manager actions */}
                {req.status === 'PENDING' && (
                  <div className="pt-2 border-t border-line/60 space-y-2.5">
                    <input
                      type="text"
                      value={notesById[req.id] || ''}
                      onChange={(e) =>
                        setNotesById((prev) => ({ ...prev, [req.id]: e.target.value }))
                      }
                      placeholder="یادداشت مدیریت (اختیاری؛ مثلاً علت رد یا شرط تأیید)..."
                      className="w-full rounded-xl border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:border-brand"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => handleAction(req.id, 'APPROVED')}
                        className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                      >
                        {busyId === req.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4" />
                        )}
                        تأیید مرخصی
                      </button>
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => handleAction(req.id, 'REJECTED')}
                        className="flex-1 py-2.5 px-3 rounded-xl bg-rose-600/15 hover:bg-rose-600/25 text-rose-400 border border-rose-500/30 text-xs font-bold flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                      >
                        <XCircle className="w-4 h-4" />
                        رد درخواست
                      </button>
                    </div>
                  </div>
                )}

                {req.status === 'APPROVED' && (
                  <div className="pt-2 border-t border-line/60 flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[11px] text-ink-muted flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                      با لغو مرخصی تأییدشده، روزهای آن به سهمیه‌ی کاربر برمی‌گردد.
                    </span>
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => {
                        if (window.confirm(`مرخصی تأییدشده‌ی «${req.userName}» لغو شود؟`)) {
                          handleAction(req.id, 'CANCELLED');
                        }
                      }}
                      className="px-3 py-1.5 rounded-xl border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 text-xs font-bold inline-flex items-center gap-1.5 transition disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      لغو مرخصی
                    </button>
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
