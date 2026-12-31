import React, { useMemo, useState } from 'react';
import { Calendar, Clock, AlertTriangle, Users, Layers, X, CheckCircle2 } from 'lucide-react';
import type { InstallationTeam, Project, SystemSettings, TeamMember, User } from '../../types';
import { Portal } from '../ui/Portal';
import { Button } from '../ui/Button';
import { SegmentedControl } from '../ui/SegmentedControl';
import { ScheduleDaysPicker } from './ScheduleDaysPicker';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { formatJalali, getUpcomingDays, localDateKey, toPersianDigits } from '../../utils/jalali';
import { detectScheduleConflicts } from '../../utils/capacity';
import { getDisplayName } from '../../utils/technicianName';
import { resolveProjectTeamName, resolveTeamDisplayName } from '../../utils/teamNaming';
import { buildContinuationPhasePatch, getProjectPhaseNumber } from '../../utils/workPhases';
import { isTeamActive } from '../../utils/coordinatorScope';
import { getProjectScheduleDays, isContiguousDays } from '../../utils/multiDay';

interface Props {
  project: Project;
  users: User[];
  teams: InstallationTeam[];
  teamMembers: TeamMember[];
  settings: SystemSettings;
  projects: Project[];
  currentUser: User;
  onClose: () => void;
  onConfirm: (projectId: string, patch: Record<string, unknown>, successMessage: string) => Promise<void>;
  /** تاریخ پیش‌فرض (مثلاً روزی که در تقویم نصب انتخاب شد) */
  initialDate?: string;
  /** اکیپ پیش‌فرض (ستون اکیپی که در تقویم انتخاب شد) */
  initialTeamId?: string;
}

export const ContinuationPhaseModal: React.FC<Props> = ({
  project,
  users,
  teams,
  teamMembers,
  settings,
  projects,
  currentUser,
  onClose,
  onConfirm,
  initialDate,
  initialTeamId,
}) => {
  useEscapeKey(onClose);

  const currentPhase = getProjectPhaseNumber(project);
  const nextPhase = currentPhase + 1;
  const activeTeams = useMemo(() => teams.filter(isTeamActive), [teams]);
  const upcomingDays = useMemo(() => getUpcomingDays(60), []);
  const todayKey = localDateKey();
  const startKey = initialDate && initialDate >= todayKey ? initialDate : todayKey;

  const defaultTeam =
    (initialTeamId && activeTeams.find((t) => t.id === initialTeamId)) ||
    activeTeams.find((t) => t.id === project.assignedTeamId) ||
    activeTeams[0] ||
    teams[0];

  const [phaseNotes, setPhaseNotes] = useState('');
  const [scheduleMode, setScheduleMode] = useState<'SINGLE' | 'MULTI' | 'CUSTOM'>('SINGLE');
  const [scheduledDate, setScheduledDate] = useState(startKey);
  const [endDate, setEndDate] = useState(startKey);
  const [customDays, setCustomDays] = useState<string[]>([startKey]);
  const [scheduledTime, setScheduledTime] = useState(project.scheduledTime || '09:30');
  const [durationHours, setDurationHours] = useState<number>(project.requiredDurationHours || 3);
  const [assignedTeamId, setAssignedTeamId] = useState(defaultTeam?.id || '');
  const [leadTechnicianId, setLeadTechnicianId] = useState(() => {
    if (defaultTeam?.supervisorId) return defaultTeam.supervisorId;
    return project.leadTechnicianId || '';
  });
  const [assignedTechnicianIds, setAssignedTechnicianIds] = useState<string[]>(() => {
    if (!defaultTeam) return project.assignedTechnicianIds || [];
    const members = teamMembers.filter((m) => m.teamId === defaultTeam.id).map((m) => m.userId);
    if (defaultTeam.supervisorId && !members.includes(defaultTeam.supervisorId)) {
      return [defaultTeam.supervisorId, ...members];
    }
    return members.length ? members : project.assignedTechnicianIds || [];
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleTeamChange = (newTeamId: string) => {
    setAssignedTeamId(newTeamId);
    const team = activeTeams.find((t) => t.id === newTeamId);
    const members = teamMembers.filter((m) => m.teamId === newTeamId);
    const leadFromMembers = members.find((m) => m.roleInTeam === 'LEAD')?.userId;
    const nextLead = leadFromMembers || team?.supervisorId || '';
    setLeadTechnicianId(nextLead);
    const memberIds = members.map((m) => m.userId);
    if (nextLead && !memberIds.includes(nextLead)) {
      setAssignedTechnicianIds([nextLead, ...memberIds]);
    } else {
      setAssignedTechnicianIds(memberIds);
    }
  };

  const effectiveDates = useMemo(() => {
    if (scheduleMode === 'CUSTOM') {
      const sorted = [...customDays].sort();
      return {
        start: sorted[0] || todayKey,
        end: sorted.length > 1 ? sorted[sorted.length - 1] : undefined,
        days: sorted.length > 1 && !isContiguousDays(sorted) ? sorted : null,
      };
    }
    if (scheduleMode === 'MULTI' && endDate > scheduledDate) {
      return { start: scheduledDate, end: endDate, days: null };
    }
    return { start: scheduledDate, end: undefined, days: null };
  }, [scheduleMode, scheduledDate, endDate, customDays, todayKey]);

  const conflicts = useMemo(() => {
    if (!assignedTeamId || !effectiveDates.start) return [];
    const candidate: Project = {
      ...project,
      status: 'SCHEDULED',
      assignedTeamId,
      scheduledDate: effectiveDates.start,
      endDate: effectiveDates.end,
      scheduledDays: effectiveDates.days,
      scheduledTime,
      requiredDurationHours: durationHours,
    };
    const candidateDays = new Set(getProjectScheduleDays(candidate));
    const simulated = [...projects.filter((p) => p.id !== project.id), candidate];
    return detectScheduleConflicts(simulated, teams, settings).filter(
      (c) => (c.projectId === candidate.id || c.teamId === assignedTeamId) && candidateDays.has(c.dateKey),
    );
  }, [assignedTeamId, effectiveDates, scheduledTime, durationHours, project, projects, teams, settings]);

  const selectedTeam = activeTeams.find((t) => t.id === assignedTeamId) || teams.find((t) => t.id === assignedTeamId);
  const selectableTechs = useMemo(
    () =>
      users.filter(
        (u) => u.active !== false && (u.role === 'LEAD_TECHNICIAN' || u.role === 'TECHNICIAN'),
      ),
    [users],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phaseNotes.trim()) {
      setError('شرح یا علت ادامه کار در این مرحله را بنویسید.');
      return;
    }
    if (!assignedTeamId) {
      setError('اکیپ مجری را انتخاب کنید.');
      return;
    }
    if (scheduleMode === 'CUSTOM' && customDays.length === 0) {
      setError('حداقل یک روز را از تقویم انتخاب کنید.');
      return;
    }

    const finalTechIds = [...assignedTechnicianIds];
    if (leadTechnicianId && !finalTechIds.includes(leadTechnicianId)) {
      finalTechIds.unshift(leadTechnicianId);
    }

    setError('');
    setSaving(true);
    try {
      const resolvedTeamName =
        resolveProjectTeamName(
          {
            assignedTeamId,
            assignedTeamName: selectedTeam?.name || project.assignedTeamName,
            leadTechnicianId: leadTechnicianId || undefined,
          },
          teams,
          users,
          teamMembers
        ) ||
        resolveTeamDisplayName(selectedTeam, users, teamMembers);
      const { patch } = buildContinuationPhasePatch(
        project,
        {
          scheduledDate: effectiveDates.start,
          endDate: effectiveDates.end,
          scheduledDays: effectiveDates.days,
          scheduledTime,
          assignedTeamId,
          assignedTeamName: resolvedTeamName,
          leadTechnicianId: leadTechnicianId || undefined,
          assignedTechnicianIds: finalTechIds,
          requiredDurationHours: durationHours,
          phaseNotes: phaseNotes.trim(),
        },
        currentUser,
      );
      await onConfirm(
        project.id,
        patch,
        `مرحله ${toPersianDigits(nextPhase)} پروژه «${project.code}» به برنامه روزانه (${formatJalali(effectiveDates.start)}) اضافه شد.`,
      );
      onClose();
    } catch (err: any) {
      setError(err?.message || 'خطا در ثبت مرحله جدید. لطفاً دوباره تلاش کنید.');
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'w-full rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand';

  return (
    <Portal>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="continuation-phase-title"
        dir="rtl"
        className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto"
      >
        <form
          onSubmit={handleSubmit}
          className="w-full max-w-2xl bg-surface border border-line rounded-2xl shadow-2xl overflow-hidden my-auto flex flex-col max-h-[92vh]"
        >
          {/* Header */}
          <div className="bg-canvas px-4 sm:px-6 py-4 border-b border-line flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs font-black bg-surface text-brand-ink border border-brand/30 px-2 py-0.5 rounded">
                  {project.code}
                </span>
                <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-brand-soft text-brand-ink border border-brand/30">
                  مرحله {toPersianDigits(currentPhase)} ← مرحله {toPersianDigits(nextPhase)}
                </span>
              </div>
              <h2 id="continuation-phase-title" className="text-base font-black text-ink truncate">
                افزودن ادامه کار به برنامه روزانه
              </h2>
              <p className="text-xs text-ink-2 truncate">
                {project.title} — {project.customerName}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن"
              className="p-2 rounded-xl text-ink-2 hover:text-ink hover:bg-raised transition cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body */}
          <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2.5 leading-relaxed">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
              <div>
                <strong>حفظ کامل سوابق و شناسنامه:</strong> تمام عکس‌ها، امضای مشتری، گزارش‌های روزانه و امتیاز QC مرحله‌های قبلی در همین شناسنامه بایگانی و حفظ می‌شوند و پس از پایان مرحله {toPersianDigits(nextPhase)} یکجا در شناسنامه نمایش داده می‌شوند.
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="phase-notes" className="block text-xs font-bold text-ink">
                شرح کار مرحله {toPersianDigits(nextPhase)} <span className="text-rose-500">*</span>
              </label>
              <textarea
                id="phase-notes"
                rows={2}
                value={phaseNotes}
                onChange={(e) => setPhaseNotes(e.target.value)}
                placeholder="مثلاً: نصب بخش باقی‌مانده سالن طبقه بالا، تنظیم موتور و تحویل نهایی"
                className={inputCls}
                required
              />
            </div>

            {/* Schedule Mode & Dates */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-bold text-ink flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-brand-ink" /> زمان‌بندی اجرا
                </span>
                <SegmentedControl<'SINGLE' | 'MULTI' | 'CUSTOM'>
                  ariaLabel="حالت روزهای اجرا"
                  value={scheduleMode}
                  onChange={(m) => {
                    setScheduleMode(m);
                    if (m === 'CUSTOM' && customDays.length === 0) {
                      setCustomDays([scheduledDate]);
                    }
                  }}
                  options={[
                    { value: 'SINGLE', label: 'تک‌روزه' },
                    { value: 'MULTI', label: 'چندروزه پیوسته' },
                    { value: 'CUSTOM', label: 'روزهای انتخابی' },
                  ]}
                />
              </div>

              {scheduleMode === 'CUSTOM' ? (
                <ScheduleDaysPicker value={customDays} onChange={setCustomDays} />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 block text-xs">
                    <span className="font-bold text-ink-2">تاریخ شروع</span>
                    <select
                      className={inputCls}
                      value={scheduledDate}
                      onChange={(e) => {
                        setScheduledDate(e.target.value);
                        if (endDate < e.target.value) setEndDate(e.target.value);
                      }}
                    >
                      {upcomingDays.map((d) => (
                        <option key={d.dateKey} value={d.dateKey}>
                          {d.persianDayName} {d.persianDayNum} {d.persianMonthName} ({toPersianDigits(d.persianDateStr)})
                        </option>
                      ))}
                    </select>
                  </label>

                  {scheduleMode === 'MULTI' ? (
                    <label className="space-y-1 block text-xs">
                      <span className="font-bold text-ink-2">تاریخ پایان</span>
                      <select
                        className={inputCls}
                        value={endDate}
                        onChange={(e) => setEndDate(e.target.value)}
                      >
                        {upcomingDays
                          .filter((d) => d.dateKey >= scheduledDate)
                          .map((d) => (
                            <option key={d.dateKey} value={d.dateKey}>
                              {d.persianDayName} {d.persianDayNum} {d.persianMonthName} ({toPersianDigits(d.persianDateStr)})
                            </option>
                          ))}
                      </select>
                    </label>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1 block text-xs">
                        <span className="font-bold text-ink-2 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" /> ساعت
                        </span>
                        <input
                          type="time"
                          className={inputCls}
                          value={scheduledTime}
                          onChange={(e) => setScheduledTime(e.target.value)}
                        />
                      </label>
                      <label className="space-y-1 block text-xs">
                        <span className="font-bold text-ink-2">تخمین (ساعت)</span>
                        <input
                          type="number"
                          min="0.5"
                          max="16"
                          step="0.5"
                          className={inputCls}
                          value={durationHours}
                          onChange={(e) => setDurationHours(Number(e.target.value) || 2)}
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}

              {scheduleMode !== 'SINGLE' && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1 block text-xs">
                    <span className="font-bold text-ink-2">ساعت شروع روزانه</span>
                    <input
                      type="time"
                      className={inputCls}
                      value={scheduledTime}
                      onChange={(e) => setScheduledTime(e.target.value)}
                    />
                  </label>
                  <label className="space-y-1 block text-xs">
                    <span className="font-bold text-ink-2">تخمین کل ساعات</span>
                    <input
                      type="number"
                      min="0.5"
                      max="48"
                      step="0.5"
                      className={inputCls}
                      value={durationHours}
                      onChange={(e) => setDurationHours(Number(e.target.value) || 3)}
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Team & Crew */}
            <div className="space-y-3 pt-2 border-t border-line">
              <div className="text-xs font-bold text-ink flex items-center gap-1.5">
                <Users className="w-4 h-4 text-brand-ink" /> اکیپ و نفرات اجرایی
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 block text-xs">
                  <span className="font-bold text-ink-2">اکیپ نصب</span>
                  <select
                    className={inputCls}
                    value={assignedTeamId}
                    onChange={(e) => handleTeamChange(e.target.value)}
                  >
                    {activeTeams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {resolveTeamDisplayName(t, users, teamMembers)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 block text-xs">
                  <span className="font-bold text-ink-2">سرپرست اکیپ</span>
                  <select
                    className={inputCls}
                    value={leadTechnicianId}
                    onChange={(e) => {
                      const nextLead = e.target.value;
                      setLeadTechnicianId(nextLead);
                      if (nextLead && !assignedTechnicianIds.includes(nextLead)) {
                        setAssignedTechnicianIds((prev) => [nextLead, ...prev]);
                      }
                    }}
                  >
                    <option value="">— انتخاب سرپرست —</option>
                    {selectableTechs.map((u) => (
                      <option key={u.id} value={u.id}>
                        {getDisplayName(u.name)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            {conflicts.length > 0 && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-500" />
                  هشدار تداخل/ظرفیت اکیپ:
                </div>
                {conflicts.map((c, idx) => (
                  <p key={idx} className="leading-relaxed">
                    • {c.message}
                  </p>
                ))}
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-bold text-rose-600 dark:text-rose-300">
                {error}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="bg-canvas px-4 sm:px-6 py-3.5 border-t border-line flex items-center justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
              انصراف
            </Button>
            <Button
              type="submit"
              icon={<Layers className="w-4 h-4" />}
              disabled={saving || !activeTeams.length}
            >
              {saving ? 'در حال ثبت…' : `ثبت مرحله ${toPersianDigits(nextPhase)} در برنامه روزانه`}
            </Button>
          </div>
        </form>
      </div>
    </Portal>
  );
};
