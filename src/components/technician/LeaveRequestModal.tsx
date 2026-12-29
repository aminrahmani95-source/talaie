import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  CalendarOff,
  AlertTriangle,
  CheckCircle2,
  Clock,
  XCircle,
  Lock,
  Send,
  Loader2,
  FileText,
} from 'lucide-react';
import { LeaveRequest, LeaveType, SystemSettings, User } from '../../types';
import { getUpcomingDays, localDateKey, toPersianDigits } from '../../utils/jalali';
import {
  LEAVE_STATUS_LABELS,
  LEAVE_TYPE_LABELS,
  formatLeaveDateRangeJalali,
  getJalaliMonthKeyFromDateKey,
  getLeaveMinNoticeDays,
  getUserMonthlyRegularLeaveUsage,
  validateLeaveRequestSubmission,
} from '../../utils/leaveRequests';
import { useEscapeKey } from '../../hooks/useEscapeKey';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User;
  settings: SystemSettings;
  leaveRequests: LeaveRequest[];
  onSubmitLeave: (payload: {
    leaveType: LeaveType;
    startDate: string;
    endDate: string;
    daysCount: number;
    jalaliMonthKey: string;
    reason: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onCancelPendingLeave: (leaveId: string) => Promise<{ ok: boolean; error?: string }>;
}

export const LeaveRequestModal: React.FC<Props> = ({
  isOpen,
  onClose,
  currentUser,
  settings,
  leaveRequests,
  onSubmitLeave,
  onCancelPendingLeave,
}) => {
  useEscapeKey(onClose, isOpen);

  const todayKey = useMemo(() => localDateKey(new Date()), [isOpen]);
  const minNoticeDays = getLeaveMinNoticeDays(settings);

  // Upcoming 60 days in Shamsi (recomputed whenever modal opens so midnight never causes stale dates)
  const upcomingDays = useMemo(() => getUpcomingDays(60), [todayKey]);
  const defaultStart = useMemo(() => {
    const idx = Math.min(minNoticeDays, upcomingDays.length - 1);
    return upcomingDays[idx]?.dateKey || todayKey;
  }, [upcomingDays, minNoticeDays, todayKey]);

  const [activeTab, setActiveTab] = useState<'new' | 'history'>('new');
  const [leaveType, setLeaveType] = useState<LeaveType>('REGULAR');
  const [startDate, setStartDate] = useState<string>(defaultStart);
  const [endDate, setEndDate] = useState<string>(defaultStart);
  const [reason, setReason] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Reset date defaults whenever modal opens or minNoticeDays loads from server
  useEffect(() => {
    if (!isOpen) return;
    setStartDate(defaultStart);
    setEndDate(defaultStart);
    setSubmitError(null);
  }, [isOpen, defaultStart]);

  const ownRequests = useMemo(
    () =>
      leaveRequests
        .filter((r) => r.userId === currentUser.id)
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
    [leaveRequests, currentUser.id]
  );

  const selectedMonthKey = useMemo(
    () => getJalaliMonthKeyFromDateKey(startDate || todayKey),
    [startDate, todayKey]
  );

  const quota = useMemo(
    () => getUserMonthlyRegularLeaveUsage(ownRequests, currentUser.id, selectedMonthKey, settings),
    [ownRequests, currentUser.id, selectedMonthKey, settings]
  );

  const validation = useMemo(
    () =>
      validateLeaveRequestSubmission({
        userId: currentUser.id,
        leaveType,
        startDate,
        endDate,
        reason,
        existingRequests: ownRequests,
        settings,
        todayKey,
      }),
    [currentUser.id, leaveType, startDate, endDate, reason, ownRequests, settings, todayKey]
  );

  // Auto-switch leaveType when monthly quota state flips (exhausted -> EMERGENCY, available -> REGULAR)
  useEffect(() => {
    if (quota.isQuotaExhausted && leaveType === 'REGULAR') {
      setLeaveType('EMERGENCY');
    } else if (!quota.isQuotaExhausted && leaveType !== 'REGULAR') {
      setLeaveType('REGULAR');
    }
  }, [quota.isQuotaExhausted, leaveType]);

  const handleStartDateChange = (nextStart: string) => {
    setStartDate(nextStart);
    if (endDate < nextStart) {
      setEndDate(nextStart);
    }
    setSubmitError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.ok) {
      setSubmitError(validation.error || 'لطفاً اطلاعات فرم را بررسی کنید.');
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await onSubmitLeave({
        leaveType,
        startDate,
        endDate,
        daysCount: validation.daysCount,
        jalaliMonthKey: validation.jalaliMonthKey,
        reason: reason.trim(),
      });
      if (!res.ok) {
        setSubmitError(res.error || 'خطا در ثبت درخواست.');
        return;
      }
      setReason('');
      setActiveTab('history');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (leaveId: string) => {
    setCancellingId(leaveId);
    try {
      await onCancelPendingLeave(leaveId);
    } finally {
      setCancellingId(null);
    }
  };

  if (!isOpen) return null;

  const endDateOptions = upcomingDays.filter((d) => d.dateKey >= startDate).slice(0, 10);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      dir="rtl"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-surface border border-line rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-line bg-raised/50">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-brand/15 text-brand flex items-center justify-center">
              <CalendarOff className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-ink">درخواست و پیگیری مرخصی</h2>
              <p className="text-[11px] text-ink-muted">
                سهمیه {quota.monthLabel}:{' '}
                <span className="font-bold text-ink">
                  {toPersianDigits(quota.remainingDays)} از {toPersianDigits(quota.quotaDays)} روز
                </span>{' '}
                باقی‌مانده
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-ink-muted hover:text-ink hover:bg-raised transition"
            aria-label="بستن"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-2 gap-1.5 p-2.5 bg-canvas/50 border-b border-line">
          <button
            type="button"
            onClick={() => setActiveTab('new')}
            className={`py-2 px-3 rounded-xl text-xs font-bold transition ${
              activeTab === 'new'
                ? 'bg-brand text-canvas shadow-sm'
                : 'text-ink-muted hover:bg-raised hover:text-ink'
            }`}
          >
            ثبت درخواست جدید
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
              activeTab === 'history'
                ? 'bg-brand text-canvas shadow-sm'
                : 'text-ink-muted hover:bg-raised hover:text-ink'
            }`}
          >
            <span>سوابق و وضعیت</span>
            {ownRequests.length > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                  activeTab === 'history' ? 'bg-canvas/20 text-canvas' : 'bg-raised text-ink'
                }`}
              >
                {toPersianDigits(ownRequests.length)}
              </span>
            )}
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {activeTab === 'new' ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Monthly quota summary bar */}
              <div className="rounded-xl border border-line bg-raised/50 p-3 flex items-center justify-between gap-2">
                <div className="text-xs text-ink-muted space-y-0.5">
                  <div>
                    سهمیه‌ی عادی <span className="font-bold text-ink">{quota.monthLabel}</span>
                  </div>
                  <div className="text-[11px]">
                    تأییدشده: {toPersianDigits(quota.approvedDays)} روز · در انتظار:{' '}
                    {toPersianDigits(quota.pendingDays)} روز
                  </div>
                </div>
                <div
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                    quota.isQuotaExhausted
                      ? 'bg-amber-500/15 text-amber-500 border border-amber-500/30'
                      : 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                  }`}
                >
                  {quota.isQuotaExhausted
                    ? 'سهمیه ماه پر شده'
                    : `${toPersianDigits(quota.remainingDays)} روز باقی‌مانده`}
                </div>
              </div>

              {/* Leave Type selector */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-ink">نوع مرخصی</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['REGULAR', 'EMERGENCY', 'SICK'] as LeaveType[]).map((type) => {
                    const isExtra = type !== 'REGULAR';
                    const isDisabled = isExtra ? !quota.isQuotaExhausted : quota.isQuotaExhausted;
                    const isSelected = leaveType === type;
                    return (
                      <button
                        key={type}
                        type="button"
                        disabled={isDisabled}
                        onClick={() => {
                          setLeaveType(type);
                          setSubmitError(null);
                        }}
                        className={`relative px-2.5 py-2.5 rounded-xl border text-xs font-bold transition flex flex-col items-center justify-center gap-1 ${
                          isSelected
                            ? isExtra
                              ? 'bg-amber-500/15 border-amber-500 text-amber-400'
                              : 'bg-brand/15 border-brand text-brand'
                            : isDisabled
                              ? 'bg-canvas/40 border-line/60 text-ink-muted/50 cursor-not-allowed'
                              : 'bg-raised/40 border-line text-ink hover:border-line-strong'
                        }`}
                      >
                        <span className="flex items-center gap-1">
                          {isDisabled && <Lock className="w-3 h-3" />}
                          {LEAVE_TYPE_LABELS[type].replace('مرخصی ', '')}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-ink-muted">
                  {quota.isQuotaExhausted
                    ? 'سهمیه عادی این ماه تمام شده است؛ می‌توانید مرخصی اضطراری یا استعلاجی (با توضیحات) ثبت کنید.'
                    : `مرخصی اضطراری و استعلاجی فقط پس از اتمام سهمیه‌ی عادی (${toPersianDigits(quota.quotaDays)} روز در ماه) باز می‌شود.`}
                </p>
              </div>

              {/* Shamsi Date Pickers */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-ink">تاریخ شروع (شمسی)</label>
                  <select
                    value={startDate}
                    onChange={(e) => handleStartDateChange(e.target.value)}
                    className="w-full rounded-xl border border-line bg-canvas px-3 py-2.5 text-xs text-ink focus:outline-none focus:border-brand"
                  >
                    {upcomingDays.map((d) => {
                      const isFriday = d.date.getDay() === 5;
                      const label = `${d.persianDayName} ${toPersianDigits(d.persianDayNum)} ${d.persianMonthName}${d.isToday ? ' (امروز)' : ''}${isFriday ? ' · جمعه' : ''}`;
                      return (
                        <option key={d.dateKey} value={d.dateKey}>
                          {label}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-ink">تاریخ پایان (شمسی)</label>
                  <select
                    value={endDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      setSubmitError(null);
                    }}
                    className="w-full rounded-xl border border-line bg-canvas px-3 py-2.5 text-xs text-ink focus:outline-none focus:border-brand"
                  >
                    {endDateOptions.map((d) => {
                      const isFriday = d.date.getDay() === 5;
                      const label = `${d.persianDayName} ${toPersianDigits(d.persianDayNum)} ${d.persianMonthName}${d.dateKey === startDate ? ' (تک‌روزه)' : ''}${isFriday ? ' · جمعه' : ''}`;
                      return (
                        <option key={d.dateKey} value={d.dateKey}>
                          {label}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              {/* Selected range preview */}
              {validation.daysCount > 0 && (
                <div className="rounded-xl bg-canvas border border-line px-3 py-2 text-xs flex items-center justify-between">
                  <span className="text-ink-muted">بازه انتخابی:</span>
                  <span className="font-bold text-ink">
                    {formatLeaveDateRangeJalali(startDate, endDate)} ({toPersianDigits(validation.daysCount)} روز)
                  </span>
                </div>
              )}

              {/* Reason / Notes */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-ink">
                  توضیحات{' '}
                  {leaveType === 'REGULAR' ? (
                    <span className="text-ink-muted font-normal">(اختیاری)</span>
                  ) : (
                    <span className="text-rose-500">* (اجباری برای اضطراری/استعلاجی)</span>
                  )}
                </label>
                <textarea
                  value={reason}
                  onChange={(e) => {
                    setReason(e.target.value);
                    setSubmitError(null);
                  }}
                  rows={3}
                  placeholder={
                    leaveType === 'REGULAR'
                      ? 'در صورت نیاز توضیح کوتاه بنویسید...'
                      : 'علت مرخصی اضطراری یا استعلاجی را بنویسید...'
                  }
                  className="w-full rounded-xl border border-line bg-canvas px-3 py-2.5 text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:border-brand resize-none"
                />
              </div>

              {/* Validation / Rule feedback */}
              {(!validation.ok || submitError) && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 flex items-start gap-2 text-xs text-rose-400">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{submitError || validation.error}</span>
                </div>
              )}

              {leaveType === 'REGULAR' && (
                <p className="text-[11px] text-ink-muted">
                  قانون سیستم: درخواست مرخصی عادی حداقل{' '}
                  <strong className="text-ink">{toPersianDigits(minNoticeDays)} روز زودتر</strong> ثبت می‌شود و
                  پس از بررسی مدیریت تأیید یا رد خواهد شد.
                </p>
              )}

              <button
                type="submit"
                disabled={!validation.ok || submitting}
                className="w-full py-3 rounded-xl bg-brand text-canvas font-bold text-xs flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed hover:opacity-95 transition"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    در حال ثبت...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    ارسال درخواست مرخصی برای بررسی
                  </>
                )}
              </button>
            </form>
          ) : (
            <div className="space-y-3">
              {ownRequests.length === 0 ? (
                <div className="text-center py-10 text-ink-muted text-xs space-y-2">
                  <FileText className="w-8 h-8 mx-auto opacity-40" />
                  <p>هنوز درخواست مرخصی‌ای ثبت نکرده‌اید.</p>
                </div>
              ) : (
                ownRequests.map((req) => {
                  const statusColor =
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

                  return (
                    <div
                      key={req.id}
                      className="rounded-xl border border-line bg-raised/40 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold text-ink">
                              {formatLeaveDateRangeJalali(req.startDate, req.endDate)}
                            </span>
                            <span className="text-[11px] text-ink-muted">
                              ({toPersianDigits(req.daysCount)} روز)
                            </span>
                          </div>
                          <span
                            className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-md ${
                              req.leaveType === 'REGULAR'
                                ? 'bg-canvas text-ink-muted border border-line'
                                : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                            }`}
                          >
                            {LEAVE_TYPE_LABELS[req.leaveType]}
                          </span>
                        </div>

                        <span
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-bold shrink-0 ${statusColor}`}
                        >
                          <StatusIcon className="w-3.5 h-3.5" />
                          {LEAVE_STATUS_LABELS[req.status]}
                        </span>
                      </div>

                      {req.reason && (
                        <p className="text-xs text-ink-muted bg-canvas/60 rounded-lg px-2.5 py-2 border border-line/60">
                          {req.reason}
                        </p>
                      )}

                      {req.reviewNote && (
                        <div className="text-[11px] text-ink bg-brand/10 border border-brand/25 rounded-lg px-2.5 py-2">
                          <span className="font-bold text-brand">پاسخ مدیریت{req.reviewedByName ? ` (${req.reviewedByName})` : ''}: </span>
                          {req.reviewNote}
                        </div>
                      )}

                      {req.status === 'PENDING' && (
                        <div className="flex justify-end pt-1">
                          <button
                            type="button"
                            disabled={cancellingId === req.id}
                            onClick={() => handleCancel(req.id)}
                            className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-rose-400 border border-rose-500/30 hover:bg-rose-500/10 transition disabled:opacity-50"
                          >
                            {cancellingId === req.id ? 'در حال لغو...' : 'لغو درخواست'}
                          </button>
                        </div>
                      )}

                      {req.status === 'APPROVED' && (
                        <p className="text-[10px] text-ink-muted">
                          برای لغو مرخصی تأییدشده و بازگشت سهمیه، با مدیر هماهنگ کنید.
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
