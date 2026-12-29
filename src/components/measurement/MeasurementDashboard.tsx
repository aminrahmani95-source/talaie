import React, { useState } from 'react';
import { FigureLine } from '../ui/FigureLine';
import { DashboardTitle } from '../ui/DashboardTitle';
import { NavigateSheet } from '../common/NavigateSheet';
import { Project, User } from '../../types';
import {
  Ruler,
  CheckCircle2,
  Phone,
  Navigation,
  FileText,
  Loader2,
  Clock,
  MapPin,
} from 'lucide-react';
import { compressImageFile, snapshotImageFiles } from '../../utils/imageCompressor';
import { PhotoSourceButtons } from '../ui/PhotoSourceButtons';
import { toPersianDigits } from '../../utils/jalali';
import { CloudImage } from '../common/CloudImage';

interface Props {
  currentUser: User;
  projects: Project[];
  onSaveMeasurement: (
    projectId: string,
    details: {
      verifiedDimensions: string;
      siteReadinessNotes?: string;
      photos?: string[];
      isReadinessApproved: boolean;
    }
  ) => Promise<void>;
  onViewProposal?: (project: Project) => void;
}

export const MeasurementDashboard: React.FC<Props> = ({
  currentUser: _currentUser,
  projects,
  onSaveMeasurement,
  onViewProposal,
}) => {
  const [viewTab, setViewTab] = useState<'PENDING' | 'COMPLETED'>('PENDING');
  const [navigateProject, setNavigateProject] = useState<Project | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [verifiedDimensions, setVerifiedDimensions] = useState('');
  const [siteReadinessNotes, setSiteReadinessNotes] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [isDrywallOk, setIsDrywallOk] = useState(true);
  const [isElectricalOk, setIsElectricalOk] = useState(true);
  const [isAccessOk, setIsAccessOk] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Pending visits: either MEASUREMENT_PENDING or not yet verified (strictly active, excluding completed/cancelled)
  const pendingVisits = projects.filter((p) => p.status === 'MEASUREMENT_PENDING');

  const completedVisits = projects.filter(
    (p) => Boolean(p.secondMeasurementDetails?.isReadinessApproved)
  );

  const READINESS_TAG_RE = /\n?\[سقف و کناف:[^\]]*\]/g;

  const handleOpenForm = (proj: Project) => {
    setSelectedProjectId(proj.id);
    setVerifiedDimensions(proj.secondMeasurementDetails?.verifiedDimensions || '');
    const rawNotes = proj.secondMeasurementDetails?.siteReadinessNotes || '';
    const cleanedNotes = rawNotes.replace(READINESS_TAG_RE, '').trim();
    setSiteReadinessNotes(cleanedNotes);
    const details = proj.secondMeasurementDetails;
    if (!details) {
      setIsDrywallOk(true);
      setIsElectricalOk(true);
      setIsAccessOk(true);
    } else {
      const tagMatches = rawNotes.match(READINESS_TAG_RE);
      const lastTag = tagMatches ? tagMatches[tagMatches.length - 1] : '';
      const approved = Boolean(details.isReadinessApproved);
      setIsDrywallOk(lastTag ? lastTag.includes('سقف و کناف: تایید') : approved);
      setIsElectricalOk(lastTag ? lastTag.includes('برق 220 ولت: تایید') : approved);
      setIsAccessOk(lastTag ? lastTag.includes('دسترسی فضا: تایید') : approved);
    }
    setPhotos(proj.secondMeasurementDetails?.photos || []);
    setError('');
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsUploading(true);
    setError('');

    try {
      const snapped = await snapshotImageFiles(files);
      const newUrls: string[] = [];
      for (let i = 0; i < snapped.length; i++) {
        const compressed = await compressImageFile(snapped[i], {
          maxWidth: 1600,
          maxHeight: 1600,
          quality: 0.8,
        });
        newUrls.push(compressed);
      }
      setPhotos((prev) => [...prev, ...newUrls]);
    } catch (err: any) {
      setError(err.message || 'خطا در بارگذاری عکس‌ها.');
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (projectId: string) => {
    if (!verifiedDimensions.trim()) {
      setError('ثبت ابعاد قطعی اندازه‌گیری دوم الزامی است.');
      return;
    }

    setIsSubmitting(true);
    setError('');

    try {
      const isApproved = isDrywallOk && isElectricalOk && isAccessOk;
      const cleanNotes = siteReadinessNotes.replace(READINESS_TAG_RE, '').trim();
      const readinessTag = `[سقف و کناف: ${isDrywallOk ? 'تایید' : 'دارای نقص'} | برق 220 ولت: ${isElectricalOk ? 'تایید' : 'دارای نقص'} | دسترسی فضا: ${isAccessOk ? 'تایید' : 'دارای نقص'}]`;
      await onSaveMeasurement(projectId, {
        verifiedDimensions: verifiedDimensions.trim(),
        siteReadinessNotes: cleanNotes ? `${cleanNotes}\n${readinessTag}` : readinessTag,
        photos,
        isReadinessApproved: isApproved,
      });

      setSelectedProjectId(null);
    } catch (err: any) {
      setError(err.message || 'خطا در ثبت اندازه‌گیری.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* سربرگ: نام صفحه و تاریخ؛ زیرش دو عدد که زبانه هم هستند */}
      <DashboardTitle title="اندازه‌گیری دوم" meta="متراژ و تأیید بستر" />

      <FigureLine
        ariaLabel="بخش‌های اندازه‌گیری"
        className="-mt-1"
        items={[
          {
            key: 'PENDING',
            value: toPersianDigits(pendingVisits.length),
            label: 'منتظر متراژ',
            muted: pendingVisits.length === 0,
            selected: viewTab === 'PENDING',
            onClick: () => setViewTab('PENDING'),
          },
          {
            key: 'COMPLETED',
            value: toPersianDigits(completedVisits.length),
            label: 'تأییدشده',
            muted: completedVisits.length === 0,
            selected: viewTab === 'COMPLETED',
            onClick: () => setViewTab('COMPLETED'),
          },
        ]}
      />

      {/* Main List */}
      <div className="space-y-3">
        {(viewTab === 'PENDING' ? pendingVisits : completedVisits).length === 0 ? (
          <div className="bg-surface rounded-2xl p-10 text-center border border-dashed border-line space-y-2">
            {viewTab === 'PENDING' ? (
              <CheckCircle2 className="w-8 h-8 text-ink-3 mx-auto" />
            ) : (
              <Clock className="w-8 h-8 text-ink-3 mx-auto" />
            )}
            <p className="text-sm text-ink-2">
              {viewTab === 'PENDING'
                ? 'تمامی پروژه‌ها اندازه‌گیری و تایید شده‌اند. موردی در صف انتظار نیست.'
                : 'هنوز سابقه‌ای از متراژهای تاییدشده ثبت نشده است.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3 cv-auto">
            {(viewTab === 'PENDING' ? pendingVisits : completedVisits).map((proj) => {
              const isSelected = selectedProjectId === proj.id;

              return (
                <div
                  key={proj.id}
                  className={`bg-surface rounded-2xl p-5 border transition-colors space-y-4 ${
                    isSelected ? 'border-brand ring-1 ring-brand/30' : 'border-line hover:border-line-strong'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-semibold bg-raised text-ink-2 border border-line px-2 py-0.5 rounded-lg">
                          {proj.code}
                        </span>
                        {proj.isForceMajeure && (
                          <span className="text-xs bg-rose-500/15 text-rose-300 font-semibold px-2 py-0.5 rounded-lg border border-rose-500/30">
                            فورس‌ماژور
                          </span>
                        )}
                        <h4 className="text-[15px] font-semibold text-ink">{proj.title}</h4>
                      </div>
                      <p className="text-xs text-ink-2 mt-1.5 flex items-center gap-1.5 flex-wrap">
                        <span className="font-medium text-ink">{proj.customerName}</span>
                        <span className="text-ink-3">·</span>
                        <MapPin className="w-3.5 h-3.5 text-ink-3 shrink-0" />
                        <span>{proj.address}</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {proj.customerPhone && (
                        <a
                          href={`tel:${proj.customerPhone}`}
                          className="size-10 rounded-xl bg-raised text-ink-2 hover:text-ink hover:bg-hover border border-line flex items-center justify-center transition-colors"
                          title="تماس"
                          aria-label={`تماس با ${proj.customerName}`}
                        >
                          <Phone className="w-4 h-4" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => setNavigateProject(proj)}
                        className="size-10 rounded-xl bg-raised text-ink-2 hover:text-ink hover:bg-hover border border-line flex items-center justify-center transition-colors cursor-pointer"
                        title="مسیریابی"
                        aria-label="مسیریابی"
                      >
                        <Navigation className="w-4 h-4" />
                      </button>
                      {onViewProposal && proj.proposalImages?.length > 0 && (
                        <button
                          type="button"
                          onClick={() => onViewProposal(proj)}
                          className="h-10 px-3 rounded-xl bg-raised text-xs font-medium text-ink hover:bg-hover border border-line flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5 text-ink-3" />
                          <span>پروپوزال</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Verified Details preview if already completed */}
                  {!isSelected && proj.secondMeasurementDetails?.isReadinessApproved && (
                    <div className="bg-canvas p-3 rounded-xl border border-emerald-500/30 text-xs space-y-1.5">
                      <div className="flex items-center justify-between text-emerald-400 font-bold">
                        <span className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>ابعاد و بستر کارگاه تایید شده است</span>
                        </span>
                      </div>
                      <p className="text-ink font-mono text-[12px] whitespace-pre-line leading-relaxed">
                        {proj.secondMeasurementDetails.verifiedDimensions}
                      </p>
                      {proj.secondMeasurementDetails.siteReadinessNotes && (
                        <p className="text-ink-2 text-[12px]">
                          {proj.secondMeasurementDetails.siteReadinessNotes}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Toggle Form Button */}
                  {!isSelected ? (
                    <button
                      type="button"
                      onClick={() => handleOpenForm(proj)}
                      className="w-full py-2.5 px-4 bg-brand hover:bg-brand-hover text-on-brand rounded-xl text-xs font-black transition flex items-center justify-center gap-2 cursor-pointer shadow-md"
                    >
                      <Ruler className="w-4 h-4" />
                      <span>
                        {proj.secondMeasurementDetails?.isReadinessApproved
                          ? 'ویرایش یا بازنگری متراژ و تایید بستر'
                          : 'ثبت متراژ نهایی و تایید بستر فضا'}
                      </span>
                    </button>
                  ) : (
                    /* Active Inspection Form */
                    <div className="p-4 bg-canvas rounded-xl border border-line space-y-4 animate-in fade-in">
                      {/* Dimensions Input */}
                      <div>
                        <label className="block text-xs font-bold text-ink mb-1.5">
                          ابعاد دقیق و قطعی اندازه‌گیری دوم (عرض × ارتفاع به تفکیک پنجره‌ها): *
                        </label>
                        <textarea
                          rows={3}
                          value={verifiedDimensions}
                          onChange={(e) => setVerifiedDimensions(e.target.value)}
                          placeholder="مثال:&#10;پنجره سالن 1: عرض 2.45 متر در ارتفاع 2.80 متر (شید برقی)&#10;پنجره خواب مستر: عرض 1.80 متر در ارتفاع 2.60 متر"
                          className="w-full text-xs p-3 rounded-xl border border-line bg-sunken text-ink focus:border-brand outline-none leading-relaxed"
                          required
                        />
                      </div>

                      {/* Site Readiness Checks */}
                      <div className="space-y-2">
                        <label className="block text-xs font-bold text-ink-2">
                          بررسی چک‌لیست بستر کارگاه:
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                          <label className={`p-2.5 rounded-xl border cursor-pointer flex items-center gap-2 ${
                            isDrywallOk ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 font-bold' : 'bg-surface border-line text-ink-2'
                          }`}>
                            <input
                              type="checkbox"
                              checked={isDrywallOk}
                              onChange={(e) => setIsDrywallOk(e.target.checked)}
                              className="hidden"
                            />
                            <span>{isDrywallOk ? '✓' : '✗'} استحکام کناف / سقف</span>
                          </label>

                          <label className={`p-2.5 rounded-xl border cursor-pointer flex items-center gap-2 ${
                            isElectricalOk ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 font-bold' : 'bg-surface border-line text-ink-2'
                          }`}>
                            <input
                              type="checkbox"
                              checked={isElectricalOk}
                              onChange={(e) => setIsElectricalOk(e.target.checked)}
                              className="hidden"
                            />
                            <span>{isElectricalOk ? '✓' : '✗'} سیم‌کشی برق 220 ولت</span>
                          </label>

                          <label className={`p-2.5 rounded-xl border cursor-pointer flex items-center gap-2 ${
                            isAccessOk ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 font-bold' : 'bg-surface border-line text-ink-2'
                          }`}>
                            <input
                              type="checkbox"
                              checked={isAccessOk}
                              onChange={(e) => setIsAccessOk(e.target.checked)}
                              className="hidden"
                            />
                            <span>{isAccessOk ? '✓' : '✗'} تخلیه و دسترسی فضا</span>
                          </label>
                        </div>
                      </div>

                      {/* Photos */}
                      <div>
                        <label className="block text-xs font-bold text-ink-2 mb-1.5">
                          عکس‌های اندازه‌گیری پنجره‌ها و کناف:
                        </label>
                        <div className="flex items-center gap-2">
<PhotoSourceButtons onChange={handlePhotoUpload} busy={isUploading} />
                          <span className="text-[12px] text-ink-3">
                            {photos.length > 0 ? `${toPersianDigits(photos.length)} عکس پیوست شد` : 'اختیاری اما مستند'}
                          </span>
                        </div>

                        {photos.length > 0 && (
                          <div className="flex items-center gap-2 mt-2 overflow-x-auto pb-1">
                            {photos.map((p, i) => (
                              <div key={i} className="w-14 h-14 rounded-lg overflow-hidden shrink-0 border border-line">
                                <CloudImage
                                  src={p}
                                  alt="عکس کارگاه"
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Notes */}
                      <div>
                        <label className="block text-xs font-bold text-ink-2 mb-1.5">
                          یادداشت فنی کارگاه (اختیاری):
                        </label>
                        <input
                          type="text"
                          value={siteReadinessNotes}
                          onChange={(e) => setSiteReadinessNotes(e.target.value)}
                          placeholder="نکات خاص بستر، نیاز به پایه دوبل، فاصله قرنیز..."
                          className="w-full text-xs p-2.5 rounded-xl border border-line bg-sunken text-ink outline-none"
                        />
                      </div>

                      {error && <p className="text-xs font-bold text-rose-400">{error}</p>}

                      {/* Form Actions */}
                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
                        <button
                          type="button"
                          onClick={() => setSelectedProjectId(null)}
                          className="px-4 py-2 rounded-xl text-xs font-bold bg-raised text-ink-2 hover:bg-hover cursor-pointer transition"
                        >
                          انصراف
                        </button>
                        <button
                          type="button"
                          disabled={isSubmitting || isUploading}
                          onClick={() => handleSubmit(proj.id)}
                          className="px-5 py-2 rounded-xl text-xs font-black bg-brand hover:bg-brand-hover text-on-brand flex items-center gap-1.5 shadow-md cursor-pointer transition active:scale-95"
                        >
                          {isSubmitting ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4" />
                          )}
                          <span>تایید نهایی متراژ و ارجاع به تقویم نصب</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
      <NavigateSheet
        isOpen={Boolean(navigateProject)}
        onClose={() => setNavigateProject(null)}
        address={navigateProject?.address}
        locationUrl={navigateProject?.locationUrl}
        title={navigateProject ? `${navigateProject.code} • ${navigateProject.title}` : undefined}
      />
    </div>
  );
};
