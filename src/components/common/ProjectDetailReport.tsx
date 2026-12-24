import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertOctagon, ChevronLeft, ChevronRight, ClipboardList, Image as ImageIcon, MessageSquareWarning, Printer, Send, X, ZoomIn } from 'lucide-react';
import type { MaterialRequest, Project, ProjectSalesShare, Ticket, User } from '../../types';
import { LOGO_GOLD } from '../../assets/logo';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { getTodayPersianString } from '../../utils/jalali';
import { faDigits } from '../../utils/clientLetter';
import { buildProjectDetail, formatEventTime, type EventTone, type ReportAudience } from '../../utils/projectDetail';
import { getDisplayName } from '../../utils/technicianName';
import { CloudImage } from './CloudImage';
import { InstallationReportSection } from './InstallationReportSection';
import { ReferralLettersList } from './ReferralLettersList';
import { collectReferralLetters } from '../../utils/referralLetters';
import { ISSUE_CATEGORY_LABELS } from '../../utils/sla';
import { STUCK_CATEGORY_LABELS } from '../../utils/projectsReport';

interface Props {
  project: Project;
  tickets?: Ticket[];
  materialRequests?: MaterialRequest[];
  users?: User[];
  audience: ReportAudience;
  onClose: () => void;
  /** فقط مدیر: ارجاع گزارش به کارشناسان فروش */
  onShareWithSales?: (shares: ProjectSalesShare[]) => void | Promise<void | boolean>;
  currentUserName?: string;
  /** تیکت‌ها و نامه‌های ارجاع به کارفرما (قابل مشاهده و PDF) بالای گزارش */
  showTicketsAndLetters?: boolean;
  /** کارشناس فروش: ثبت بازخورد یا ایراد کارفرما برای همین پروژه */
  onReportFeedback?: () => void;
  /** فقط مدیر QC (امین رحمانی) اجازه‌ی خروجی گرفتن از گزارش ۷ ستونی نصب را دارد */
  canExportInstallationReport?: boolean;
}

const TONE: Record<EventTone, { dot: string; text: string; bg: string }> = {
  info: { dot: '#8a8f98', text: '#333', bg: '#f6f6f6' },
  ok: { dot: '#1f9d55', text: '#14532d', bg: '#eefaf2' },
  warn: { dot: '#c58a12', text: '#78350f', bg: '#fdf6e7' },
  bad: { dot: '#d23b3b', text: '#7f1d1d', bg: '#fdeeee' },
};

const sectionTitle: React.CSSProperties = {
  fontWeight: 800,
  fontSize: '11.5pt',
  margin: '7mm 0 2.5mm',
  paddingBottom: '1mm',
  borderBottom: '1px solid #e5dcc5',
  color: '#6b5214',
};

/**
 * گزارش کامل پروژه (همه‌ی رویدادها، مراحل، پیشرفت اقلام، کارهای مانده) با سربرگ گالری طلایی.
 * روی صفحه همان برگه‌ای دیده می‌شود که چاپ یا PDF می‌شود.
 */
export const ProjectDetailReport: React.FC<Props> = ({
  project,
  tickets,
  materialRequests,
  users = [],
  audience,
  onClose,
  onShareWithSales,
  currentUserName,
  showTicketsAndLetters = false,
  onReportFeedback,
  canExportInstallationReport = false,
}) => {
  const [letterOpen, setLetterOpen] = useState(false);
  const [lightbox, setLightbox] = useState<{ items: { src: string; caption: string }[]; index: number } | null>(null);
  useEscapeKey(onClose, !letterOpen && !lightbox);
  useEscapeKey(() => setLightbox(null), Boolean(lightbox));

  const projectTickets = useMemo(
    () => (tickets || []).filter((t) => t.projectId === project.id).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
    [tickets, project.id]
  );
  const projectStuckIncidents = useMemo(() => {
    const list = project.stuckIncidents?.length
      ? project.stuckIncidents
      : project.stuckIncident
        ? [project.stuckIncident]
        : [];
    return [...list].sort((a, b) => (b.stuckAt || '').localeCompare(a.stuckAt || ''));
  }, [project.stuckIncidents, project.stuckIncident]);
  const letters = useMemo(
    () => (showTicketsAndLetters ? collectReferralLetters([project], tickets || [], project.id) : []),
    [showTicketsAndLetters, project, tickets]
  );
  const d = useMemo(
    () => buildProjectDetail(project, { tickets, materialRequests, users, audience }),
    [project, tickets, materialRequests, users, audience]
  );
  const photoGroups = useMemo(() => {
    const groups: { title: string; photos: string[] }[] = [
      { title: 'قبل از نصب', photos: d.beforePhotos.filter(Boolean) },
      { title: 'بعد از نصب', photos: d.afterPhotos.filter(Boolean) },
      { title: 'تکمیل کار', photos: (project.completionPhotos || []).filter(Boolean) },
      {
        title: 'طرح و پروپوزال',
        photos: (project.proposalImages || [])
          .map((img) => (typeof img === 'string' ? img : img?.url))
          .filter((u): u is string => Boolean(u)),
      },
      {
        title: 'عکس‌های تیکت‌ها',
        photos: projectTickets.flatMap((t) => (t.photos || []).filter(Boolean)),
      },
      {
        title: 'عکس‌های توقف‌ها (استاکی‌ها)',
        photos: projectStuckIncidents.flatMap((inc) => (inc.photos || []).filter(Boolean)),
      },
    ];
    return groups.filter((g) => g.photos.length > 0);
  }, [d.beforePhotos, d.afterPhotos, project.completionPhotos, project.proposalImages, projectTickets, projectStuckIncidents]);
  const allGalleryItems = useMemo(
    () => photoGroups.flatMap((g) => g.photos.map((src) => ({ src, caption: g.title }))),
    [photoGroups]
  );
  const openPhoto = (src: string, caption?: string) => {
    const idx = allGalleryItems.findIndex((i) => i.src === src);
    if (idx >= 0) {
      setLightbox({ items: allGalleryItems, index: idx });
    } else {
      setLightbox({ items: [{ src, caption: caption || 'عکس پروژه' }], index: 0 });
    }
  };
  const [withPhotos, setWithPhotos] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const salesUsers = useMemo(
    () => users.filter((u) => u.role === 'SALES_REP' && u.active !== false).sort((a, b) => a.name.localeCompare(b.name, 'fa')),
    [users]
  );
  const existing = project.salesShares || [];
  const [picked, setPicked] = useState<string[]>(() => existing.map((s) => s.userId));
  const [shareNote, setShareNote] = useState('');
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    document.body.classList.add('printing-referral-open');
    return () => document.body.classList.remove('printing-referral-open');
  }, []);

  const handlePrint = () => {
    const prev = document.title;
    document.title = `گزارش-کامل-${project.code}`;
    const restore = () => {
      document.title = prev;
      window.removeEventListener('afterprint', restore);
    };
    window.addEventListener('afterprint', restore);
    window.print();
    setTimeout(restore, 4000);
  };

  const submitShare = async () => {
    if (!onShareWithSales) return;
    const at = new Date().toISOString();
    const keep = existing.filter((s) => picked.includes(s.userId));
    const added = picked
      .filter((id) => !existing.some((s) => s.userId === id))
      .map((id) => ({
        userId: id,
        userName: users.find((u) => u.id === id)?.name || '',
        note: shareNote.trim() || undefined,
        at,
        byUserName: currentUserName ? getDisplayName(currentUserName) : undefined,
      }));
    setSharing(true);
    try {
      await onShareWithSales([...keep, ...added]);
      setShareOpen(false);
      setShareNote('');
    } finally {
      setSharing(false);
    }
  };

  const content = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="گزارش کامل پروژه"
      className={
        letterOpen
          ? 'hidden'
          : 'referral-print-overlay fixed inset-0 z-[70] flex justify-center items-start bg-black/80 backdrop-blur-sm p-2 sm:p-4 overflow-y-auto'
      }
    >
      <div className="referral-print-container bg-surface text-ink rounded-2xl w-full max-w-5xl shadow-2xl border border-line overflow-hidden my-auto">
        <div className="no-print sticky top-0 z-10 bg-raised px-4 py-3 border-b border-line flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <ClipboardList className="w-5 h-5 text-brand-ink shrink-0" />
            <div className="min-w-0">
              <h3 className="font-black text-sm sm:text-base truncate">گزارش کامل پروژه {project.code}</h3>
              <p className="text-[11px] text-ink-3">
                {audience === 'SALES' ? 'نسخه‌ی کارشناس فروش (بدون موارد داخلی)' : 'همه‌ی جزئیات، به ترتیب زمان'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {(d.beforePhotos.length > 0 || d.afterPhotos.length > 0) && (
              <label className="flex items-center gap-1.5 text-xs font-bold cursor-pointer min-h-[44px] px-2">
                <input type="checkbox" className="w-4 h-4" checked={withPhotos} onChange={(e) => setWithPhotos(e.target.checked)} />
                با عکس‌ها
              </label>
            )}
            {onShareWithSales && (
              <button
                type="button"
                onClick={() => setShareOpen((v) => !v)}
                className="min-h-[44px] px-3 rounded-lg border border-brand/50 text-brand-ink font-bold text-sm inline-flex items-center gap-1.5"
              >
                <Send className="w-4 h-4" />
                ارجاع به کارشناس فروش
                {existing.length > 0 && <span className="text-[11px] px-1.5 rounded-full bg-brand/15">{existing.length}</span>}
              </button>
            )}
            <button
              type="button"
              onClick={handlePrint}
              className="min-h-[44px] px-4 rounded-lg bg-brand text-white font-bold text-sm inline-flex items-center gap-2"
            >
              <Printer className="w-4 h-4" /> PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن"
              className="min-h-[44px] min-w-[44px] rounded-lg border border-line inline-flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {shareOpen && onShareWithSales && (
          <div className="no-print px-4 py-3 border-b border-line bg-sunken space-y-2">
            <p className="text-xs text-ink-2">
              کارشناس‌های انتخاب‌شده این پروژه را در «پروژه‌های من» می‌بینند (بدون امتیاز و یادداشت‌های داخلی QC). کارشناسی که
              پروژه را ثبت کرده، خودش آن را می‌بیند و لازم نیست انتخاب شود.
            </p>
            {salesUsers.length === 0 ? (
              <p className="text-xs text-ink-3">کارشناس فروش فعالی پیدا نشد.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {salesUsers.map((u) => {
                  const on = picked.includes(u.id);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setPicked((p) => (on ? p.filter((x) => x !== u.id) : [...p, u.id]))}
                      className={`min-h-[40px] px-3 rounded-full text-xs font-bold border ${
                        on ? 'bg-brand text-white border-brand' : 'border-line text-ink-2 hover:bg-raised'
                      }`}
                    >
                      {getDisplayName(u.name)}
                    </button>
                  );
                })}
              </div>
            )}
            <input
              className="w-full text-sm p-2.5 rounded-md border border-line bg-surface"
              placeholder="توضیح برای کارشناس (اختیاری)، مثلاً: لطفاً با کارفرما درباره‌ی کناف هماهنگ کنید"
              value={shareNote}
              onChange={(e) => setShareNote(e.target.value)}
            />
            <button
              type="button"
              disabled={sharing}
              onClick={submitShare}
              className="min-h-[44px] px-4 rounded-lg bg-emerald-600 text-white font-bold text-sm disabled:opacity-60"
            >
              ذخیره‌ی ارجاع
            </button>
          </div>
        )}

        {(showTicketsAndLetters || onReportFeedback) && (
          <div className="no-print px-3 sm:px-4 py-3 border-b border-line space-y-3">
            {onReportFeedback && (
              <button
                type="button"
                onClick={onReportFeedback}
                className="w-full min-h-[48px] rounded-xl bg-brand text-[#14110B] font-black text-sm inline-flex items-center justify-center gap-2"
              >
                <MessageSquareWarning className="w-4 h-4" />
                ثبت بازخورد یا ایراد کارفرما برای این پروژه
              </button>
            )}
            {showTicketsAndLetters && (
              <>
                {/* گالری کامل عکس‌های پروژه (فقط‌خواندنی و قابل باز شدن تمام‌صفحه) */}
                {photoGroups.length > 0 && (
                  <section className="space-y-2.5">
                    <h4 className="text-sm font-black text-ink flex items-center gap-1.5">
                      <ImageIcon className="w-4 h-4 text-brand-ink" />
                      <span>عکس‌های ثبت‌شده‌ی پروژه ({faDigits(allGalleryItems.length)})</span>
                    </h4>
                    <div className="space-y-3">
                      {photoGroups.map((g) => (
                        <div key={g.title} className="space-y-1.5">
                          <div className="text-xs font-bold text-ink-2">
                            {g.title} ({faDigits(g.photos.length)})
                          </div>
                          <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2">
                            {g.photos.map((src, idx) => (
                              <button
                                key={`${g.title}-${idx}`}
                                type="button"
                                onClick={() => openPhoto(src, g.title)}
                                aria-label={`بزرگ‌نمایی ${g.title} ${idx + 1}`}
                                className="group relative aspect-square rounded-lg overflow-hidden border border-line bg-sunken cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                              >
                                <CloudImage src={src} alt={g.title} className="w-full h-full object-cover" />
                                <span className="absolute inset-0 bg-black/0 group-hover:bg-black/35 transition-colors flex items-center justify-center">
                                  <ZoomIn className="w-5 h-5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* توقف‌ها و موانع پروژه (استاکی‌ها) — فقط‌خواندنی */}
                <section className="space-y-2">
                  <h4 className="text-sm font-black text-ink flex items-center gap-1.5">
                    <AlertOctagon className="w-4 h-4 text-rose-500" />
                    <span>توقف‌ها و استاکی‌های پروژه ({faDigits(projectStuckIncidents.length)})</span>
                  </h4>
                  {projectStuckIncidents.length === 0 ? (
                    <p className="text-xs text-ink-3">برای این پروژه توقف یا مانعی ثبت نشده است.</p>
                  ) : (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {projectStuckIncidents.map((inc, idx) => {
                        const isOpen = inc.resolutionStatus !== 'RESOLVED';
                        return (
                          <div
                            key={inc.id || `stuck-${idx}`}
                            className={`rounded-lg border p-2.5 space-y-1.5 text-xs ${
                              isOpen
                                ? 'border-rose-500/40 bg-rose-500/5'
                                : 'border-line bg-sunken'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-ink line-clamp-1">
                                {STUCK_CATEGORY_LABELS[inc.category] || 'توقف کار'}
                              </span>
                              <span
                                className={`shrink-0 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                  isOpen
                                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                    : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                }`}
                              >
                                {isOpen ? 'متوقف / باز' : 'رفع شده'}
                              </span>
                            </div>
                            {inc.description && <p className="text-ink-2 leading-relaxed">{inc.description}</p>}
                            {inc.resolutionNote && (
                              <p className="text-emerald-700 dark:text-emerald-300">
                                رفع توقف: {inc.resolutionNote}
                              </p>
                            )}
                            {(inc.photos || []).filter(Boolean).length > 0 && (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {(inc.photos || []).filter(Boolean).map((src, pi) => (
                                  <button
                                    key={pi}
                                    type="button"
                                    onClick={() => openPhoto(src, `عکس توقف: ${STUCK_CATEGORY_LABELS[inc.category] || 'توقف کار'}`)}
                                    className="w-12 h-12 rounded-md overflow-hidden border border-line bg-canvas cursor-pointer"
                                  >
                                    <CloudImage src={src} alt="عکس توقف" className="w-full h-full object-cover" />
                                  </button>
                                ))}
                              </div>
                            )}
                            <p className="text-[11px] text-ink-3">
                              {getDisplayName(inc.reportedBy)} · {formatEventTime(inc.stuckAt)}
                              {inc.resolvedAt ? ` · رفع: ${formatEventTime(inc.resolvedAt)}` : ''}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                <section className="space-y-2">
                  <h4 className="text-sm font-black text-ink">تیکت‌ها ({faDigits(projectTickets.length)})</h4>
                  {projectTickets.length === 0 ? (
                    <p className="text-xs text-ink-3">برای این پروژه تیکتی ثبت نشده است.</p>
                  ) : (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {projectTickets.map((t) => (
                        <div key={t.id} className="rounded-lg border border-line bg-sunken p-2.5 space-y-1.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-ink line-clamp-1">
                              {t.category ? ISSUE_CATEGORY_LABELS[t.category].replace(/^\d+\.\s*/, '') : 'تیکت'}
                            </span>
                            <span
                              className={`shrink-0 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                t.status === 'OPEN'
                                  ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                  : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              }`}
                            >
                              {t.status === 'OPEN' ? 'در حال پیگیری' : t.clientReferral ? 'ارجاع به کارفرما' : 'رسیدگی شد'}
                            </span>
                          </div>
                          <p className="text-ink-2">{t.description}</p>
                          {t.salesReferral && (
                            <div className="rounded bg-amber-500/10 border border-amber-500/30 px-2 py-1 text-[11px] text-amber-900 dark:text-amber-200 space-y-0.5">
                              <div className="font-bold flex items-center gap-1">
                                <Send className="w-3 h-3 shrink-0" />
                                <span>
                                  ارجاع به فروش
                                  {t.salesReferral.salesRepNames.length ? `: ${t.salesReferral.salesRepNames.join('، ')}` : ''}
                                </span>
                              </div>
                              {t.salesReferral.note && <p>{t.salesReferral.note}</p>}
                            </div>
                          )}
                          {(t.photos || []).filter(Boolean).length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {(t.photos || []).filter(Boolean).map((src, pi) => (
                                <button
                                  key={pi}
                                  type="button"
                                  onClick={() => openPhoto(src, `عکس تیکت`)}
                                  className="w-12 h-12 rounded-md overflow-hidden border border-line bg-canvas cursor-pointer"
                                >
                                  <CloudImage src={src} alt="عکس تیکت" className="w-full h-full object-cover" />
                                </button>
                              ))}
                            </div>
                          )}
                          {t.status !== 'OPEN' && t.resolutionNote && <p className="text-ink-3">اقدام: {t.resolutionNote}</p>}
                          <p className="text-[11px] text-ink-3">
                            {getDisplayName(t.authorName)} · {formatEventTime(t.createdAt)}
                            {t.source === 'SALES_FEEDBACK' ? ' · بازخورد کارفرما' : ''}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
                <section className="space-y-2">
                  <h4 className="text-sm font-black text-ink">نامه‌های ارجاع به کارفرما ({faDigits(letters.length)})</h4>
                  <ReferralLettersList entries={letters} projects={[project]} onOpenChange={setLetterOpen} />
                </section>
              </>
            )}
          </div>
        )}

        <div className="no-print px-3 sm:px-4 pt-3">
          <InstallationReportSection
            project={project}
            canExport={canExportInstallationReport}
            issuerName={currentUserName}
          />
        </div>

        <div className="p-2 sm:p-4">
          <div
            className="report-a4-sheet mx-auto bg-white text-black shadow-lg"
            style={{ maxWidth: '210mm', width: '100%', padding: '12mm 14mm', boxSizing: 'border-box', fontFamily: "'Vazirmatn', sans-serif", fontSize: '10pt', lineHeight: 1.8 }}
            dir="rtl"
          >
            {/* سربرگ */}
            <div className="flex items-center justify-between gap-4 pb-3" style={{ borderBottom: '2px solid #C5A059' }}>
              <div className="flex items-center gap-3">
                <img src={LOGO_GOLD} alt="" style={{ width: '15mm', height: '15mm', objectFit: 'contain' }} />
                <div>
                  <div style={{ fontSize: '17pt', fontWeight: 900, color: '#8a6a1f', lineHeight: 1.2 }}>گالری طلایی</div>
                  <div style={{ fontSize: '9pt', color: '#555' }}>گزارش کامل پروژه</div>
                </div>
              </div>
              <div style={{ fontSize: '9.5pt', textAlign: 'left', lineHeight: 1.9 }}>
                <div style={{ fontWeight: 800, fontSize: '12pt' }}>{project.code}</div>
                <div>تاریخ گزارش: {faDigits(getTodayPersianString())}</div>
              </div>
            </div>

            {/* خلاصه */}
            <div style={sectionTitle}>مشخصات</div>
            <div className="grid grid-cols-2" style={{ columnGap: '6mm', rowGap: '0.5mm' }}>
              {d.summary.map((r) => (
                <div key={r.label} style={{ display: 'flex', gap: '2mm', fontSize: '9.5pt' }}>
                  <span style={{ color: '#777', minWidth: '24mm' }}>{r.label}:</span>
                  <span style={{ fontWeight: 600 }}>{faDigits(r.value)}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap" style={{ gap: '2mm', marginTop: '3mm', fontSize: '9pt' }}>
              {[
                d.overallPercent !== null ? `پیشرفت: ${d.overallPercent}٪` : '',
                `تیکت باز: ${d.counts.ticketsOpen}`,
                `تیکت بسته: ${d.counts.ticketsClosed}`,
                `توقف: ${d.counts.stuck}`,
                `عکس قبل: ${d.counts.beforePhotos}`,
                `عکس بعد: ${d.counts.afterPhotos}`,
              ]
                .filter(Boolean)
                .map((c) => (
                  <span key={c} style={{ padding: '0.5mm 2.5mm', borderRadius: '10mm', background: '#f4efe2', border: '1px solid #e5dcc5' }}>
                    {faDigits(c)}
                  </span>
                ))}
            </div>

            {/* کارهای مانده */}
            <div style={sectionTitle}>کارهای مانده و موارد باز</div>
            {d.openItems.length === 0 ? (
              <div style={{ color: '#1f9d55', fontWeight: 700 }}>موردی باز نیست؛ پروژه کامل و تأیید شده است.</div>
            ) : (
              <div style={{ display: 'grid', gap: '1.5mm' }}>
                {d.openItems.map((o, i) => (
                  <div key={i} style={{ padding: '1.5mm 3mm', borderRadius: '1.5mm', background: TONE[o.tone].bg, color: TONE[o.tone].text, breakInside: 'avoid' }}>
                    <span style={{ fontWeight: 800 }}>{faDigits(o.title)}</span>
                    {o.detail && <span> — {faDigits(o.detail)}</span>}
                  </div>
                ))}
              </div>
            )}

            {/* مراحل */}
            {d.phases.length > 0 && (
              <>
                <div style={sectionTitle}>مراحل اجرا</div>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9pt' }}>
                  <thead>
                    <tr style={{ background: '#f4efe2' }}>
                      {['مرحله', 'تاریخ', 'اکیپ', 'وضعیت', 'کنترل کیفیت'].map((h) => (
                        <th key={h} style={{ padding: '1.5mm', border: '1px solid #e5dcc5', textAlign: 'right' }}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {d.phases.map((p) => (
                      <tr key={p.number} style={{ fontWeight: p.isCurrent ? 700 : 400 }}>
                        <td style={{ padding: '1.5mm', border: '1px solid #eee' }}>
                          {faDigits(p.label)}
                          {p.isCurrent ? ' (فعلی)' : ''}
                        </td>
                        <td style={{ padding: '1.5mm', border: '1px solid #eee' }}>{faDigits(p.dates)}</td>
                        <td style={{ padding: '1.5mm', border: '1px solid #eee' }}>{p.team}</td>
                        <td style={{ padding: '1.5mm', border: '1px solid #eee' }}>{p.status}</td>
                        <td style={{ padding: '1.5mm', border: '1px solid #eee' }}>{p.qc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}

            {/* پیشرفت اقلام */}
            {d.activities.length > 0 && (
              <>
                <div style={sectionTitle}>پیشرفت اقلام</div>
                <div style={{ display: 'grid', gap: '1.5mm' }}>
                  {d.activities.map((a, i) => (
                    <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 34mm 30mm', alignItems: 'center', gap: '3mm', fontSize: '9pt' }}>
                      <span>{a.title}</span>
                      <span style={{ height: '2.2mm', background: '#eee', borderRadius: '2mm', overflow: 'hidden', display: 'block' }}>
                        <span style={{ display: 'block', height: '100%', width: `${a.percent}%`, background: a.percent >= 100 ? '#1f9d55' : '#C5A059' }} />
                      </span>
                      <span style={{ color: '#555' }}>
                        {faDigits(`${a.done} از ${a.planned} ${a.unit}`)}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}

            {/* رویدادها */}
            <div style={sectionTitle}>رویدادهای پروژه، به ترتیب زمان</div>
            <div style={{ display: 'grid', gap: '0' }}>
              {d.events.map((e, i) => (
                <div key={i} style={{ display: 'grid', gridTemplateColumns: '30mm 3mm 1fr', gap: '2.5mm', padding: '1.4mm 0', borderBottom: '1px dashed #eee', breakInside: 'avoid' }}>
                  <span style={{ color: '#777', fontSize: '8.5pt' }}>{faDigits(formatEventTime(e.at))}</span>
                  <span style={{ width: '2.4mm', height: '2.4mm', borderRadius: '50%', background: TONE[e.tone].dot, marginTop: '1.8mm' }} />
                  <span>
                    <span style={{ fontWeight: 700, color: TONE[e.tone].text }}>{faDigits(e.title)}</span>
                    {e.phase && e.phase > 1 ? <span style={{ color: '#8a6a1f', fontSize: '8.5pt' }}> (مرحله‌ی {faDigits(e.phase)})</span> : null}
                    {e.who && <span style={{ color: '#777', fontSize: '8.5pt' }}> — {e.who}</span>}
                    {e.detail && <div style={{ color: '#444', fontSize: '9pt' }}>{faDigits(e.detail)}</div>}
                  </span>
                </div>
              ))}
            </div>

            {withPhotos && (
              <>
                {[
                  { title: 'عکس‌های قبل از نصب', list: d.beforePhotos },
                  { title: 'عکس‌های بعد از نصب', list: d.afterPhotos },
                ]
                  .filter((g) => g.list.length > 0)
                  .map((g) => (
                    <div key={g.title} style={{ breakInside: 'avoid' }}>
                      <div style={sectionTitle}>{g.title}</div>
                      <div className="grid grid-cols-3" style={{ gap: '2mm' }}>
                        {g.list.slice(0, 9).map((src, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => openPhoto(src, g.title)}
                            style={{ height: '40mm', border: '1px solid #ddd', borderRadius: '1.5mm', overflow: 'hidden' }}
                            className="block w-full cursor-pointer"
                          >
                            <CloudImage src={src} alt={g.title} className="w-full h-full object-cover" />
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
              </>
            )}

            <div style={{ marginTop: '8mm', paddingTop: '2mm', borderTop: '1px solid #e5dcc5', fontSize: '8pt', color: '#888', textAlign: 'center' }}>
              گالری طلایی | talaei.ir | پروژه‌ی {project.code}
            </div>
          </div>
        </div>
      </div>

      {/* لایت‌باکس نمایش تمام‌صفحه‌ی عکس‌ها */}
      {lightbox && lightbox.items[lightbox.index] && (
        <div
          className="no-print fixed inset-0 z-[90] bg-black/95 flex flex-col items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="نمایش کامل عکس"
          onClick={() => setLightbox(null)}
        >
          <div className="absolute top-4 inset-x-4 flex items-center justify-between gap-2 text-white">
            <div className="text-sm font-bold truncate">
              {lightbox.items[lightbox.index].caption} ·{' '}
              <span className="tabular-nums">
                {faDigits(lightbox.index + 1)} از {faDigits(lightbox.items.length)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setLightbox(null)}
              aria-label="بستن نمایش عکس"
              className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-6 h-6" />
            </button>
          </div>

          <div
            className="relative w-full max-w-4xl max-h-[82vh] flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            {lightbox.items.length > 1 && (
              <button
                type="button"
                aria-label="عکس قبلی"
                onClick={() =>
                  setLightbox((prev) =>
                    prev ? { ...prev, index: (prev.index - 1 + prev.items.length) % prev.items.length } : null
                  )
                }
                className="absolute right-2 z-10 w-11 h-11 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}
            <CloudImage
              src={lightbox.items[lightbox.index].src}
              alt={lightbox.items[lightbox.index].caption}
              className="max-w-full max-h-[82vh] object-contain rounded-lg"
            />
            {lightbox.items.length > 1 && (
              <button
                type="button"
                aria-label="عکس بعدی"
                onClick={() =>
                  setLightbox((prev) =>
                    prev ? { ...prev, index: (prev.index + 1) % prev.items.length } : null
                  )
                }
                className="absolute left-2 z-10 w-11 h-11 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );

  return createPortal(content, document.body);
};

export default ProjectDetailReport;
