import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Building2,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  History,
  Landmark,
  Layers,
  Loader2,
  PauseCircle,
  PenTool,
  Upload,
  X,
} from 'lucide-react';
import type {
  HandoverSigneeType,
  InstallationReportData,
  InstallationReportProjectType,
  InstallationReportStatus,
  Project,
} from '../../types';
import { Portal } from '../ui/Portal';
import { CloudImage } from '../common/CloudImage';
import { SignaturePad } from '../SignaturePad';
import { triggerToast } from '../Toast';
import { compressImageFile, snapshotImageFiles } from '../../utils/imageCompressor';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { toPersianDigits } from '../../utils/jalali';
import {
  buildDefaultInstalledItem,
  buildDefaultProjectType,
  extractProjectInstallationReports,
  getMultiDayReportContext,
  INSTALLATION_ITEM_PRESETS,
  INSTALLATION_REPORT_STATUS_LABELS,
  INSTALLATION_REPORT_TYPE_LABELS,
} from '../../utils/installationReport';

export interface InstallationReportSubmitPayload {
  report: InstallationReportData;
  beforePhotos: string[];
  afterPhotos: string[];
  handoverSigneeType?: HandoverSigneeType;
  customerSignature?: string;
  representativeName?: string;
  unavailabilityReason?: string;
}

interface Props {
  project: Project;
  initialStatus?: InstallationReportStatus;
  onClose: () => void;
  onSubmit: (payload: InstallationReportSubmitPayload) => Promise<void> | void;
}

export const InstallationReportModal: React.FC<Props> = ({
  project,
  initialStatus,
  onClose,
  onSubmit,
}) => {
  useEscapeKey(onClose, true);

  const multiDayCtx = useMemo(() => getMultiDayReportContext(project), [project]);
  const previousReports = useMemo(() => extractProjectInstallationReports(project), [project]);
  const [showPrevReports, setShowPrevReports] = useState<boolean>(previousReports.length > 0);
  const [confirmEarlyComplete, setConfirmEarlyComplete] = useState<boolean>(false);

  // ۷ فیلد اصلی جدول گزارش نصب (+ طبقه/واحد اختیاری برای ساختمان‌های چندواحدی)
  const [reportStatus, setReportStatus] = useState<InstallationReportStatus>(
    initialStatus ?? multiDayCtx.defaultStatus
  );
  const [projectType, setProjectType] = useState<InstallationReportProjectType>(() =>
    buildDefaultProjectType(project)
  );
  const [unitOrFloor, setUnitOrFloor] = useState<string>('');
  const [installedItem, setInstalledItem] = useState<string>(() =>
    buildDefaultInstalledItem(project)
  );
  const [actionsTaken, setActionsTaken] = useState<string>('');
  const [projectIssues, setProjectIssues] = useState<string>('');
  const [leftoverItems, setLeftoverItems] = useState<string>('');
  const [nextActions, setNextActions] = useState<string>('');

  // عکس‌های قبل و بعد نصب (الزامی)
  const [beforePhotos, setBeforePhotos] = useState<string[]>(() =>
    (project.beforePhotos || []).filter(Boolean)
  );
  const [afterPhotos, setAfterPhotos] = useState<string[]>(() =>
    (project.afterPhotos || []).filter(Boolean)
  );
  const [uploadingType, setUploadingType] = useState<'BEFORE' | 'AFTER' | null>(null);

  // امضای کارفرما (فقط در صورت «تمام شد»)
  const isSalesSignoff = Boolean(project.salesSignoffRequired);
  const [customerAbsent, setCustomerAbsent] = useState<boolean>(false);
  const [representativeName, setRepresentativeName] = useState<string>(
    project.representativeName || ''
  );
  const [unavailabilityReason, setUnavailabilityReason] = useState<string>(
    project.unavailabilityReason || ''
  );
  const [signature, setSignature] = useState<string | undefined>(project.customerSignature);

  const [errorMsg, setErrorMsg] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // اگر پروژه تمام نشده (ادامه دارد یا متوقف شد)، مشکلات + موارد جامانده + اقدامات بعدی الزامی است
  const needsContinuationDetails = reportStatus !== 'COMPLETED';

  const selectedPresets = useMemo(() => {
    const cur = installedItem.trim();
    return new Set(INSTALLATION_ITEM_PRESETS.filter((p) => cur.includes(p)));
  }, [installedItem]);

  const togglePreset = (preset: string) => {
    setErrorMsg('');
    const currentParts = installedItem
      .split(/\s*\/\s*|\s*،\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (currentParts.includes(preset)) {
      setInstalledItem(currentParts.filter((p) => p !== preset).join(' / '));
    } else {
      setInstalledItem([...currentParts, preset].join(' / '));
    }
  };

  const handlePhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    type: 'BEFORE' | 'AFTER'
  ) => {
    setErrorMsg('');
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploadingType(type);
    try {
      const snapshotted = await snapshotImageFiles(files);
      for (const file of snapshotted) {
        try {
          const compressed = await compressImageFile(file, 1280, 1280, 0.75);
          if (type === 'BEFORE') {
            setBeforePhotos((prev) => [...prev, compressed]);
          } else {
            setAfterPhotos((prev) => [...prev, compressed]);
          }
        } catch (err) {
          triggerToast(
            'error',
            err instanceof Error && err.message ? err.message : 'عکس آماده نشد؛ دوباره امتحان کنید.'
          );
        }
      }
    } finally {
      setUploadingType(null);
      e.target.value = '';
    }
  };

  const handleRemovePhoto = (index: number, type: 'BEFORE' | 'AFTER') => {
    if (type === 'BEFORE') {
      setBeforePhotos((prev) => prev.filter((_, i) => i !== index));
    } else {
      setAfterPhotos((prev) => prev.filter((_, i) => i !== index));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg('');

    if (!installedItem.trim()) {
      setErrorMsg('لطفاً «آیتم نصب‌شده» را انتخاب یا وارد کنید.');
      return;
    }
    if (!actionsTaken.trim()) {
      setErrorMsg('لطفاً «اقدامات انجام‌شده» را بنویسید.');
      return;
    }

    if (needsContinuationDetails) {
      if (!projectIssues.trim()) {
        setErrorMsg('چون پروژه تمام نشده، نوشتن «مشکلات پروژه» الزامی است.');
        return;
      }
      if (!leftoverItems.trim()) {
        setErrorMsg('چون پروژه تمام نشده، نوشتن «موارد جا مانده در پروژه» الزامی است (اگر موردی نیست خط تیره یا «ندارد» بنویسید).');
        return;
      }
      if (!nextActions.trim()) {
        setErrorMsg('چون پروژه تمام نشده، نوشتن «اقدامات بعدی پروژه» الزامی است.');
        return;
      }
    }

    if (beforePhotos.length === 0) {
      setErrorMsg('حداقل یک عکس «قبل از نصب» الزامی است.');
      return;
    }
    if (afterPhotos.length === 0) {
      setErrorMsg('حداقل یک عکس «بعد از نصب / پایان کار امروز» الزامی است.');
      return;
    }

    if (multiDayCtx.isBeforeFinalDay && reportStatus === 'COMPLETED' && !confirmEarlyComplete) {
      setErrorMsg(
        `هنوز ${toPersianDigits(multiDayCtx.remainingDaysAfterToday)} روز از برنامه‌ی این پروژه‌ی چندروزه باقی مانده؛ لطفاً تیک تأیید «اتمام کامل کل پروژه» را بزنید یا وضعیت را روی «ادامه دارد» بگذارید.`
      );
      return;
    }

    if (reportStatus === 'COMPLETED' && !isSalesSignoff) {
      if (customerAbsent) {
        if (!unavailabilityReason.trim()) {
          setErrorMsg('لطفاً علت عدم حضور کارفرما برای امضا را کوتاه بنویسید.');
          return;
        }
      } else if (!signature) {
        setErrorMsg('برای ثبت اتمام کار، امضای کارفرما (یا انتخاب گزینه عدم حضور کارفرما) الزامی است.');
        return;
      }
    }

    const report: InstallationReportData = {
      ...(unitOrFloor.trim() ? { unitOrFloor: unitOrFloor.trim() } : {}),
      installedItem: installedItem.trim(),
      actionsTaken: actionsTaken.trim(),
      projectIssues: projectIssues.trim() || '-',
      leftoverItems: leftoverItems.trim() || '-',
      nextActions: nextActions.trim() || '-',
      reportStatus,
      projectType,
    };

    const handoverSigneeType: HandoverSigneeType | undefined =
      reportStatus === 'COMPLETED'
        ? isSalesSignoff
          ? 'SALES_REP_SIGNOFF'
          : customerAbsent
            ? 'UNAVAILABLE_EXEMPT'
            : 'RESIDENTIAL_CUSTOMER'
        : undefined;

    setIsSubmitting(true);
    try {
      await onSubmit({
        report,
        beforePhotos,
        afterPhotos,
        handoverSigneeType,
        customerSignature: reportStatus === 'COMPLETED' && !isSalesSignoff && !customerAbsent ? signature : undefined,
        representativeName: reportStatus === 'COMPLETED' ? representativeName.trim() || undefined : undefined,
        unavailabilityReason: reportStatus === 'COMPLETED' && customerAbsent ? unavailabilityReason.trim() : undefined,
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'ثبت گزارش انجام نشد. دوباره تلاش کنید.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const submitButtonLabel =
    reportStatus === 'COMPLETED'
      ? 'ثبت گزارش و ارسال به QC'
      : reportStatus === 'CONTINUING'
        ? 'ثبت گزارش (پروژه ادامه دارد)'
        : 'ثبت گزارش توقف پروژه';

  const submitButtonClass =
    reportStatus === 'COMPLETED'
      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
      : reportStatus === 'CONTINUING'
        ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
        : 'bg-rose-600 hover:bg-rose-700 text-white';

  return (
    <Portal>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="ثبت گزارش نصب"
        className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget && !isSubmitting) onClose();
        }}
      >
        <form
          onSubmit={handleSubmit}
          className="bg-surface text-ink w-full sm:max-w-xl max-h-[94dvh] sm:max-h-[90vh] rounded-t-2xl sm:rounded-2xl border border-line shadow-2xl flex flex-col overflow-hidden"
        >
          {/* سربرگ ساده و ثابت */}
          <div className="px-4 py-3.5 border-b border-line bg-raised flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-brand/15 text-brand-ink flex items-center justify-center shrink-0">
                <ClipboardCheck className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-black text-ink truncate">
                  {multiDayCtx.isMultiDay
                    ? `ثبت گزارش نصب — روز ${toPersianDigits(multiDayCtx.currentDayIndex)} از ${toPersianDigits(multiDayCtx.totalDays)}`
                    : 'ثبت گزارش نصب'}
                </h3>
                <p className="text-xs text-ink-3 truncate">
                  {project.title} {project.code ? `· ${project.code}` : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              aria-label="بستن"
              className="p-2 rounded-lg text-ink-3 hover:text-ink hover:bg-sunken cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* بدنه اسکرول‌دار یکپارچه و خلوت */}
          <div className="p-4 space-y-4 overflow-y-auto flex-1">
            {/* راهنمای هوشمند پروژه چندروزه */}
            {multiDayCtx.isBeforeFinalDay && reportStatus === 'CONTINUING' && (
              <div className="rounded-xl border border-indigo-500/35 bg-indigo-500/10 p-3 text-xs text-indigo-900 dark:text-indigo-200 flex items-start gap-2 leading-relaxed">
                <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                <span>
                  این پروژه <strong>چندروزه</strong> است (روز {toPersianDigits(multiDayCtx.currentDayIndex)} از{' '}
                  {toPersianDigits(multiDayCtx.totalDays)}). وضعیت به‌صورت پیش‌فرض روی <strong>«ادامه دارد»</strong> قرار گرفته تا در روزهای بعدی هم بتوانید گزارش و ایرادات جدید ثبت کنید.
                </span>
              </div>
            )}

            {/* خلاصه‌ی گزارش‌های روزهای قبل همین پروژه */}
            {previousReports.length > 0 && (
              <div className="rounded-xl border border-line bg-sunken/70 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowPrevReports((v) => !v)}
                  className="w-full px-3 py-2.5 flex items-center justify-between text-xs font-bold text-ink hover:bg-raised/60 cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <History className="w-4 h-4 text-brand-ink" />
                    <span>گزارش‌های روزهای قبل همین پروژه ({toPersianDigits(previousReports.length)} ثبت)</span>
                  </span>
                  {showPrevReports ? <ChevronUp className="w-4 h-4 text-ink-3" /> : <ChevronDown className="w-4 h-4 text-ink-3" />}
                </button>
                {showPrevReports && (
                  <div className="px-3 pb-3 space-y-2 border-t border-line pt-2.5 max-h-44 overflow-y-auto">
                    {previousReports.map((prev, idx) => (
                      <div key={prev.id} className="rounded-lg bg-surface border border-line p-2.5 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-ink-3">
                          <span className="font-bold text-ink">
                            روز {toPersianDigits(idx + 1)} · {prev.dateJalali}
                            {prev.report.unitOrFloor ? ` (${prev.report.unitOrFloor})` : ''}
                          </span>
                          <span>{INSTALLATION_REPORT_STATUS_LABELS[prev.report.reportStatus]}</span>
                        </div>
                        <p className="text-ink leading-relaxed">
                          <strong className="text-ink-2">انجام‌شده:</strong> {prev.report.actionsTaken}
                        </p>
                        {prev.report.projectIssues && prev.report.projectIssues !== '-' && (
                          <p className="text-rose-700 dark:text-rose-300 leading-relaxed">
                            <strong>مشکلات:</strong> {prev.report.projectIssues}
                          </p>
                        )}
                        {prev.report.nextActions && prev.report.nextActions !== '-' && (
                          <p className="text-amber-800 dark:text-amber-300 leading-relaxed">
                            <strong>اقدام بعدی:</strong> {prev.report.nextActions}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* وضعیت پروژه */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-ink block">
                وضعیت پروژه <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    {
                      id: 'COMPLETED' as InstallationReportStatus,
                      icon: CheckCircle2,
                      active: 'bg-emerald-600 text-white border-emerald-600',
                    },
                    {
                      id: 'CONTINUING' as InstallationReportStatus,
                      icon: PauseCircle,
                      active: 'bg-indigo-600 text-white border-indigo-600',
                    },
                    {
                      id: 'STOPPED' as InstallationReportStatus,
                      icon: AlertOctagon,
                      active: 'bg-rose-600 text-white border-rose-600',
                    },
                  ]
                ).map(({ id, icon: Icon, active }) => {
                  const isSelected = reportStatus === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setReportStatus(id);
                        setConfirmEarlyComplete(false);
                        setErrorMsg('');
                      }}
                      className={`min-h-[46px] px-2 py-2 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                        isSelected
                          ? active
                          : 'bg-canvas text-ink-2 border-line hover:border-line-strong'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{INSTALLATION_REPORT_STATUS_LABELS[id]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* هشدار ضد بستن اشتباهی در روزهای میانی پروژه چندروزه */}
            {multiDayCtx.isBeforeFinalDay && reportStatus === 'COMPLETED' && (
              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-amber-500/45 bg-amber-500/10 text-xs text-amber-950 dark:text-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmEarlyComplete}
                  onChange={(e) => {
                    setConfirmEarlyComplete(e.target.checked);
                    setErrorMsg('');
                  }}
                  className="mt-0.5 w-4 h-4 accent-amber-600 shrink-0"
                />
                <span className="leading-relaxed">
                  <AlertTriangle className="w-3.5 h-3.5 inline-block ml-1 text-amber-600 dark:text-amber-400" />
                  هنوز <strong>{toPersianDigits(multiDayCtx.remainingDaysAfterToday)} روز</strong> از برنامه‌ی این پروژه باقی مانده است. تأیید می‌کنم <strong>کل پروژه امروز کامل تمام شده</strong> و برای QC ارسال شود (در غیر این صورت بالا «ادامه دارد» را بزنید).
                </span>
              </label>
            )}

            {/* نوع پروژه */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-ink block">
                نوع پروژه <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['NORMAL', 'CORRECTIVE', 'COMPLEMENTARY'] as InstallationReportProjectType[]).map(
                  (t) => {
                    const isSelected = projectType === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setProjectType(t)}
                        className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs sm:text-sm font-bold transition cursor-pointer ${
                          isSelected
                            ? 'bg-brand text-on-brand border-brand'
                            : 'bg-canvas text-ink-2 border-line hover:border-line-strong'
                        }`}
                      >
                        {INSTALLATION_REPORT_TYPE_LABELS[t]}
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            {/* طبقه / واحد (اختیاری — برای پروژه‌های چندواحدی) */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-ink flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-brand-ink" />
                  <span>طبقه / واحد</span>
                </span>
                <span className="text-[11px] font-normal text-ink-3">(اختیاری — برای ساختمان‌های چندواحدی)</span>
              </label>
              <input
                type="text"
                value={unitOrFloor}
                onChange={(e) => setUnitOrFloor(e.target.value)}
                placeholder="مثلاً: طبقه ۲ - واحد ۴"
                className="w-full text-sm px-3 py-2 rounded-xl border border-line bg-canvas text-ink placeholder-ink-3 focus:border-brand focus:outline-none"
              />
            </div>

            {/* ۱. آیتم نصب‌شده */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-ink block">
                آیتم نصب شده <span className="text-rose-500">*</span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                {INSTALLATION_ITEM_PRESETS.map((preset) => {
                  const active = selectedPresets.has(preset);
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => togglePreset(preset)}
                      className={`px-2.5 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                        active
                          ? 'bg-brand/15 text-brand-ink border-brand'
                          : 'bg-canvas text-ink-2 border-line hover:border-line-strong'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}
                      {preset}
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                value={installedItem}
                onChange={(e) => setInstalledItem(e.target.value)}
                placeholder="مثلاً: ریل و پرده / شید"
                className="w-full text-sm px-3 py-2.5 rounded-xl border border-line bg-canvas text-ink placeholder-ink-3 focus:border-brand focus:outline-none"
              />
            </div>

            {/* ۲. اقدامات انجام‌شده */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-ink block">
                اقدامات انجام شده <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={3}
                value={actionsTaken}
                onChange={(e) => setActionsTaken(e.target.value)}
                placeholder="مثلاً: نصب ۴ عدد ریل هلندی و برشکاری / چین‌کشی و هوکس ۳ تخته پرده / آرایش ۲ تخته تور"
                className="w-full text-sm px-3 py-2.5 rounded-xl border border-line bg-canvas text-ink placeholder-ink-3 focus:border-brand focus:outline-none leading-relaxed"
              />
            </div>

            {/* ۳. مشکلات پروژه */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-ink flex items-center justify-between">
                <span>
                  مشکلات پروژه{' '}
                  {needsContinuationDetails ? (
                    <span className="text-rose-500">*</span>
                  ) : (
                    <span className="text-[11px] font-normal text-ink-3">(اختیاری)</span>
                  )}
                </span>
              </label>
              <textarea
                rows={2}
                value={projectIssues}
                onChange={(e) => setProjectIssues(e.target.value)}
                placeholder={
                  needsContinuationDetails
                    ? 'علت ناتمام ماندن یا مشکل پروژه را بنویسید...'
                    : 'اگر مشکلی وجود داشت بنویسید (در غیر این صورت خالی بگذارید)'
                }
                className="w-full text-sm px-3 py-2.5 rounded-xl border border-line bg-canvas text-ink placeholder-ink-3 focus:border-brand focus:outline-none leading-relaxed"
              />
            </div>

            {/* ۴. موارد جا مانده در پروژه */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-ink flex items-center justify-between">
                <span>
                  موارد جا مانده در پروژه{' '}
                  {needsContinuationDetails ? (
                    <span className="text-rose-500">*</span>
                  ) : (
                    <span className="text-[11px] font-normal text-ink-3">(اختیاری)</span>
                  )}
                </span>
              </label>
              <input
                type="text"
                value={leftoverItems}
                onChange={(e) => setLeftoverItems(e.target.value)}
                placeholder={
                  needsContinuationDetails
                    ? 'مثلاً: ۲ عدد پایه ریل / یا بنویسید «ندارد»'
                    : 'ابزار یا متریال جامانده در محل (خالی = -)'
                }
                className="w-full text-sm px-3 py-2.5 rounded-xl border border-line bg-canvas text-ink placeholder-ink-3 focus:border-brand focus:outline-none"
              />
            </div>

            {/* ۵. اقدامات بعدی پروژه */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-ink flex items-center justify-between">
                <span>
                  اقدامات بعدی پروژه{' '}
                  {needsContinuationDetails ? (
                    <span className="text-rose-500">*</span>
                  ) : (
                    <span className="text-[11px] font-normal text-ink-3">(اختیاری)</span>
                  )}
                </span>
              </label>
              <textarea
                rows={2}
                value={nextActions}
                onChange={(e) => setNextActions(e.target.value)}
                placeholder={
                  needsContinuationDetails
                    ? 'مثلاً: نصب یک تخته پرده دکوری پس از آماده شدن و اتوکشی نهایی'
                    : 'در صورت نیاز به پیگیری بعدی بنویسید (خالی = -)'
                }
                className="w-full text-sm px-3 py-2.5 rounded-xl border border-line bg-canvas text-ink placeholder-ink-3 focus:border-brand focus:outline-none leading-relaxed"
              />
            </div>

            {/* عکس‌های نصب (الزامی) */}
            <div className="rounded-xl border border-line bg-sunken/60 p-3 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-black text-ink flex items-center gap-1.5">
                  <Camera className="w-4 h-4 text-brand-ink" />
                  <span>عکس‌های نصب (الزامی)</span>
                </div>
                <span className="text-[11px] text-ink-3">
                  قبل: {toPersianDigits(beforePhotos.length)} · بعد: {toPersianDigits(afterPhotos.length)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* قبل از نصب */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-ink-2">
                      قبل از نصب <span className="text-rose-500">*</span>
                    </span>
                    <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-surface border border-line hover:border-brand text-xs font-bold text-ink cursor-pointer">
                      {uploadingType === 'BEFORE' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5 text-brand-ink" />
                      )}
                      <span>افزودن عکس</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={(e) => void handlePhotoUpload(e, 'BEFORE')}
                      />
                    </label>
                  </div>
                  {beforePhotos.length > 0 ? (
                    <div className="grid grid-cols-3 gap-1.5">
                      {beforePhotos.map((src, idx) => (
                        <div key={`b-${idx}`} className="relative aspect-square rounded-lg overflow-hidden border border-line bg-canvas">
                          <CloudImage src={src} alt="قبل از نصب" className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => handleRemovePhoto(idx, 'BEFORE')}
                            aria-label="حذف عکس"
                            className="absolute top-1 left-1 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300">
                      حداقل ۱ عکس قبل از نصب اضافه کنید.
                    </p>
                  )}
                </div>

                {/* بعد از نصب */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-ink-2">
                      بعد از نصب / پایان کار <span className="text-rose-500">*</span>
                    </span>
                    <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-surface border border-line hover:border-brand text-xs font-bold text-ink cursor-pointer">
                      {uploadingType === 'AFTER' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5 text-brand-ink" />
                      )}
                      <span>افزودن عکس</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={(e) => void handlePhotoUpload(e, 'AFTER')}
                      />
                    </label>
                  </div>
                  {afterPhotos.length > 0 ? (
                    <div className="grid grid-cols-3 gap-1.5">
                      {afterPhotos.map((src, idx) => (
                        <div key={`a-${idx}`} className="relative aspect-square rounded-lg overflow-hidden border border-line bg-canvas">
                          <CloudImage src={src} alt="بعد از نصب" className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => handleRemovePhoto(idx, 'AFTER')}
                            aria-label="حذف عکس"
                            className="absolute top-1 left-1 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300">
                      حداقل ۱ عکس از نتیجه کار امروز اضافه کنید.
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* امضای کارفرما — فقط در صورت «تمام شد» */}
            {reportStatus === 'COMPLETED' && (
              <div className="rounded-xl border border-line bg-sunken/60 p-3 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-black text-ink flex items-center gap-1.5">
                    <PenTool className="w-4 h-4 text-brand-ink" />
                    <span>امضای تحویل کارفرما</span>
                  </div>
                  {!isSalesSignoff && (
                    <label className="flex items-center gap-1.5 text-xs text-ink-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={customerAbsent}
                        onChange={(e) => setCustomerAbsent(e.target.checked)}
                        className="w-4 h-4 accent-brand"
                      />
                      <span>عدم حضور کارفرما</span>
                    </label>
                  )}
                </div>

                {isSalesSignoff ? (
                  <div className="flex items-start gap-2 text-xs text-ink-2 bg-surface border border-line rounded-lg p-2.5">
                    <Landmark className="w-4 h-4 text-brand-ink shrink-0 mt-0.5" />
                    <span>
                      پروژه‌ی دولتی/اداری: دریافت امضای تحویل بر عهده کارشناس فروش است و در محل نیازی به امضا نیست.
                    </span>
                  </div>
                ) : customerAbsent ? (
                  <input
                    type="text"
                    value={unavailabilityReason}
                    onChange={(e) => setUnavailabilityReason(e.target.value)}
                    placeholder="علت عدم حضور کارفرما (مثلاً: تحویل به سرایدار با هماهنگی تلفنی کارفرما)"
                    className="w-full text-sm px-3 py-2 rounded-xl border border-line bg-canvas text-ink placeholder-ink-3 focus:border-brand focus:outline-none"
                  />
                ) : (
                  <div className="space-y-2.5">
                    <input
                      type="text"
                      value={representativeName}
                      onChange={(e) => setRepresentativeName(e.target.value)}
                      placeholder={`نام تحویل‌گیرنده (پیش‌فرض: ${project.customerName || 'کارفرما'})`}
                      className="w-full text-xs px-3 py-2 rounded-lg border border-line bg-canvas text-ink placeholder-ink-3 focus:border-brand focus:outline-none"
                    />
                    <SignaturePad
                      value={signature}
                      onChange={(sig) => setSignature(sig || undefined)}
                    />
                  </div>
                )}
              </div>
            )}

            {/* پیام خطای اعتبارسنجی */}
            {errorMsg && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/35 px-3 py-2.5 text-xs font-bold text-rose-700 dark:text-rose-300">
                {errorMsg}
              </div>
            )}
          </div>

          {/* نوار دکمه ثبت */}
          <div className="px-4 py-3 border-t border-line bg-raised flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="min-h-[46px] px-4 rounded-xl border border-line bg-surface hover:bg-sunken text-ink-2 text-sm font-bold cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={isSubmitting || uploadingType !== null}
              className={`flex-1 min-h-[46px] px-4 rounded-xl text-sm font-black flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60 ${submitButtonClass}`}
            >
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              <span>{isSubmitting ? 'در حال ثبت...' : submitButtonLabel}</span>
            </button>
          </div>
        </form>
      </div>
    </Portal>
  );
};
