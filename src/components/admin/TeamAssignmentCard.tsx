import React, { useState } from 'react';
import { Users, UserCog, Power } from 'lucide-react';
import type { InstallationTeamWithMembers, TeamManagementMode, User } from '../../types';
import { getDisplayName } from '../../utils/technicianName';
import { toPersianDigits } from '../../utils/jalali';
import {
  decodeTeamAssignmentOption,
  encodeTeamAssignmentOption,
  getTeamManagementMode,
} from '../../utils/coordinatorScope';

export type TeamAssignmentPatch = {
  coordinatorId?: string | null;
  managementMode?: TeamManagementMode;
  active?: boolean;
};

/**
 * «اکیپ‌ها و مسئول برنامه‌ریزی» (فقط مدیر QC / مدیرعامل):
 * برای هر اکیپ تعیین می‌شود برنامه‌ریزی و QC آن فقط با مدیران QC است، فقط با یک هماهنگ‌کننده،
 * یا هر دو هم‌زمان به آن دسترسی دارند (utils/coordinatorScope، مایگریشن‌های ۰۲۸ و ۰۲۹).
 * اکیپ غیرفعال در برنامه‌ریزی، فرم پروژه و تخصیص رزرو پیشنهاد نمی‌شود؛ پروژه‌های قبلی‌اش سر جایشان می‌مانند.
 */
export const TeamAssignmentCard: React.FC<{
  teams: InstallationTeamWithMembers[];
  coordinators: User[];
  onUpdate: (teamId: string, patch: TeamAssignmentPatch) => Promise<boolean>;
}> = ({ teams, coordinators, onUpdate }) => {
  const [busyId, setBusyId] = useState<string | null>(null);

  const run = async (teamId: string, patch: TeamAssignmentPatch) => {
    setBusyId(teamId);
    try {
      await onUpdate(teamId, patch);
    } finally {
      setBusyId(null);
    }
  };

  const fallbackLabel = (team: InstallationTeamWithMembers) => {
    const mode = getTeamManagementMode(team);
    const id = team.coordinatorId;
    if (!id) return mode === 'BOTH' ? 'هر دو (مدیران QC و همه هماهنگ‌کننده‌ها)' : 'فقط مدیران QC';
    const u = coordinators.find((c) => c.id === id);
    const name = u ? getDisplayName(u.name) : 'هماهنگ‌کننده (غیرفعال یا حذف‌شده)';
    return mode === 'BOTH' ? `هر دو: مدیران QC و ${name}` : `فقط ${name} (هماهنگ‌کننده)`;
  };

  return (
    <div className="bg-surface rounded-2xl p-5 sm:p-6 border border-line space-y-4">
      <div className="space-y-1">
        <h3 className="font-semibold text-base text-ink flex items-center gap-2">
          <UserCog className="w-5 h-5 text-brand-ink" aria-hidden="true" />
          اکیپ‌ها و مسئول برنامه‌ریزی
        </h3>
        <p className="text-xs text-ink-3 leading-6">
          برای هر اکیپ مشخص کنید برنامه‌ریزی و QC آن فقط با شما (مدیران QC) است، فقط با یک هماهنگ‌کننده است، یا هر دو
          هم‌زمان روی آن کار می‌کنند. در حالت «فقط هماهنگ‌کننده»، کارهای روزانه‌ی آن اکیپ فقط در کارتابل هماهنگ‌کننده دیده می‌شود.
        </p>
        {coordinators.length === 0 && (
          <p className="text-xs text-amber-700 dark:text-amber-400 font-bold">
            هنوز کاربری با نقش «هماهنگ‌کننده» ندارید؛ با انتخاب «هر دو (مدیران QC و همه هماهنگ‌کننده‌ها)» هر هماهنگ‌کننده‌ای که بعداً اضافه شود هم دسترسی خواهد داشت.
          </p>
        )}
      </div>

      {teams.length === 0 ? (
        <p className="text-xs text-ink-3">هنوز اکیپی تعریف نشده است.</p>
      ) : (
        <ul className="space-y-2">
          {teams.map((t) => {
            const active = t.active !== false;
            const busy = busyId === t.id;
            const selectedValue = encodeTeamAssignmentOption(t);
            const hasUnknownCoordinator =
              Boolean(t.coordinatorId) && !coordinators.some((c) => c.id === t.coordinatorId);
            const members = [
              ...(t.supervisor ? [`${getDisplayName(t.supervisor.name)} (سرپرست)`] : []),
              ...t.technicians.map((u) => getDisplayName(u.name)),
            ];
            return (
              <li
                key={t.id}
                className={`rounded-xl border p-3 space-y-2.5 ${active ? 'border-line bg-sunken/50' : 'border-dashed border-line bg-sunken/20 opacity-80'}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-extrabold text-sm text-ink flex items-center gap-2">
                      <Users className="w-4 h-4 text-ink-3" aria-hidden="true" />
                      <span className="truncate">{t.name}</span>
                      {!active && (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-raised text-ink-3 border border-line">
                          غیرفعال
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-ink-2 mt-0.5">
                      {members.length ? `${toPersianDigits(members.length)} نفر: ${members.join('، ')}` : 'بدون عضو'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => run(t.id, { active: !active })}
                    aria-pressed={active}
                    className={`min-h-[40px] px-3 rounded-full text-xs font-bold flex items-center gap-1.5 border cursor-pointer disabled:opacity-60 transition ${
                      active
                        ? 'border-emerald-500/50 text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20'
                        : 'border-line text-ink-2 bg-surface hover:bg-raised'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" aria-hidden="true" />
                    {active ? 'فعال' : 'غیرفعال — فعال کن'}
                  </button>
                </div>

                <label className="flex flex-wrap items-center gap-2.5 text-xs pt-0.5">
                  <span className="font-semibold text-ink-2 shrink-0">برنامه‌ریزی و QC با:</span>
                  <select
                    value={selectedValue}
                    disabled={busy}
                    onChange={(e) => run(t.id, decodeTeamAssignmentOption(e.target.value))}
                    className="h-10 w-full sm:w-auto sm:min-w-[18rem] sm:max-w-md rounded-xl border border-line-strong bg-canvas px-3 py-0 leading-normal text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand"
                  >
                    <option value="QC_ONLY">فقط مدیران QC</option>
                    <option value="BOTH_ALL">هر دو (مدیران QC و همه هماهنگ‌کننده‌ها)</option>
                    {coordinators.map((c) => {
                      const name = getDisplayName(c.name);
                      return (
                        <React.Fragment key={c.id}>
                          <option value={`ONLY:${c.id}`}>فقط {name} (هماهنگ‌کننده)</option>
                          <option value={`BOTH:${c.id}`}>هر دو: مدیران QC و {name}</option>
                        </React.Fragment>
                      );
                    })}
                    {hasUnknownCoordinator && (
                      <option value={selectedValue}>{fallbackLabel(t)}</option>
                    )}
                  </select>
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
