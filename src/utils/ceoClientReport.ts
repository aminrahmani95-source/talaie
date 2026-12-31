import type { CeoDirective, Project, Ticket } from '../types';
import { LOGO_GOLD } from '../assets/logo';
import {
  formatJalali,
  getTodayPersianString,
  toPersianDigits,
} from './jalali';
import { getCeoFriendlyStatus } from './ceoExecutive';
import {
  INSTALLATION_REPORT_STATUS_LABELS,
  extractProjectInstallationReports,
} from './installationReport';
import { formatProductCounts, projectProductCounts } from './productCounts';
import { stuckIncidentsOf } from './projectsReport';
import { getCombinedProjectPhotos } from './workPhases';
import { getDisplayName } from './technicianName';
import { SupabaseSyncService } from './supabase';

export type CeoReportAudience = 'CLIENT' | 'INTERNAL';

export interface CeoReportOptions {
  project: Project;
  tickets?: Ticket[];
  directives?: CeoDirective[];
  audience: CeoReportAudience;
  issuerName: string;
  issuerTitle?: string;
  customNote?: string;
  includePhotos?: boolean;
  maxPhotos?: number;
}

export interface CeoReportInstallationEntry {
  dateJalali: string;
  installedItem: string;
  workDone: string;
  nextActions: string;
  issues?: string;
  remainingItems?: string;
  statusLabel: string;
}

export interface CeoReportPayload {
  audience: CeoReportAudience;
  reportTitle: string;
  issueDateJalali: string;
  projectCode: string;
  customerName: string;
  customerPhone: string;
  projectTitle: string;
  address: string;
  scheduledDateJalali: string;
  teamName: string;
  productSummary: string;
  statusLabel: string;
  satisfactionScore: number | null;
  customNote: string;
  issuerName: string;
  issuerTitle: string;
  installations: CeoReportInstallationEntry[];
  photoSources: { label: string; src: string }[];
  // فقط در نسخه داخلی پر می‌شوند (در نسخه کارفرما همیشه خالی)
  internalTickets: { title: string; status: string; priority: string }[];
  internalDirectives: { message: string; resolved: boolean; resolutionNote?: string }[];
  internalStuckReason: string;
}

export const DEFAULT_CLIENT_GREETING =
  'کارفرمای گرامی، خلاصه وضعیت و گزارش مراحل انجام‌شده پروژه جهت استحضار تقدیم می‌گردد.';

/**
 * استخراج داده ساختاریافته و امن برای گزارش مدیرعامل.
 * در حالت CLIENT هیچ‌گونه تیکت داخلی، ایراد QC، علت توقف یا دستور داخلی در خروجی قرار نمی‌گیرد.
 */
export function buildCeoReportPayload(opts: CeoReportOptions): CeoReportPayload {
  const { project, audience } = opts;
  const isInternal = audience === 'INTERNAL';
  const friendlyStatus = getCeoFriendlyStatus(project);
  const rawReports = extractProjectInstallationReports(project);

  const installations: CeoReportInstallationEntry[] = rawReports.map((r) => ({
    dateJalali: r.dateJalali,
    installedItem: r.report.installedItem || 'عملیات نصب',
    workDone: r.report.actionsTaken || '—',
    nextActions: r.report.nextActions || '',
    issues: isInternal ? r.report.projectIssues || '' : undefined,
    remainingItems: isInternal ? r.report.leftoverItems || '' : undefined,
    statusLabel: INSTALLATION_REPORT_STATUS_LABELS[r.report.reportStatus] || 'ثبت‌شده',
  }));

  const maxPhotos = opts.maxPhotos ?? 4;
  const photoSources: { label: string; src: string }[] = [];
  if (opts.includePhotos !== false) {
    const combined = getCombinedProjectPhotos(project);
    const afters = (combined.afterPhotos || []).filter(Boolean);
    const befores = (combined.beforePhotos || []).filter(Boolean);
    // اولویت با عکس‌های پس از نصب (نتیجه کار برای کارفرما جذاب‌تر است)
    for (const src of afters.slice(-Math.min(3, maxPhotos))) {
      photoSources.push({ label: 'پس از نصب', src });
    }
    const remainingSlots = Math.max(0, maxPhotos - photoSources.length);
    if (remainingSlots > 0) {
      for (const src of befores.slice(-remainingSlots)) {
        photoSources.push({ label: 'پیش از نصب', src });
      }
    }
  }

  const projectTickets = isInternal
    ? (opts.tickets || [])
        .filter((t) => t.projectId === project.id)
        .map((t) => ({
          title: t.blockingReason || t.description || 'تیکت ثبت‌شده',
          status: t.status === 'RESOLVED' ? 'حل‌شده' : 'باز',
          priority: t.isBlocking ? 'مسدودکننده' : 'عادی',
        }))
    : [];

  const projectDirectives = isInternal
    ? (opts.directives || [])
        .filter((d) => d.projectId === project.id)
        .map((d) => ({
          message: d.message,
          resolved: Boolean(d.resolvedAt),
          resolutionNote: d.resolutionNote,
        }))
    : [];

  return {
    audience,
    reportTitle: isInternal ? 'گزارش جامع مدیریتی پروژه (نسخه داخلی)' : 'گزارش رسمی وضعیت و پیشرفت پروژه',
    issueDateJalali: toPersianDigits(getTodayPersianString()),
    projectCode: project.code || '',
    customerName: project.customerName || project.title || 'کارفرمای گرامی',
    customerPhone: project.customerPhone || '',
    projectTitle: project.title || '',
    address: project.address || '',
    scheduledDateJalali: project.scheduledDate ? toPersianDigits(formatJalali(project.scheduledDate)) : 'تعیین‌نشده',
    teamName: project.assignedTeamName || 'اکیپ رسمی گالری طلایی',
    productSummary: formatProductCounts(projectProductCounts(project)) || '',
    statusLabel: friendlyStatus.label,
    satisfactionScore:
      typeof project.customerSatisfaction === 'number' && project.customerSatisfaction > 0
        ? project.customerSatisfaction
        : null,
    customNote: (opts.customNote ?? '').trim(),
    issuerName: getDisplayName(opts.issuerName || 'مدیریت عامل'),
    issuerTitle: (opts.issuerTitle || 'مدیرعامل گالری طلایی').trim(),
    installations,
    photoSources,
    internalTickets: projectTickets,
    internalDirectives: projectDirectives,
    internalStuckReason: isInternal
      ? stuckIncidentsOf(project).find((s) => s.resolutionStatus !== 'RESOLVED')?.description ||
        stuckIncidentsOf(project)[0]?.description ||
        ''
      : '',
  };
}

async function resolvePhotoUrlForExport(src: string): Promise<string | null> {
  const trimmed = String(src || '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return trimmed;
  try {
    const signed = await SupabaseSyncService.getSignedPhotoUrl(trimmed);
    return signed || (trimmed.startsWith('http') ? trimmed : null);
  } catch {
    return trimmed.startsWith('http') ? trimmed : null;
  }
}

async function loadDrawableImage(url: string): Promise<{ img: HTMLImageElement; revoke?: () => void } | null> {
  if (!url) return null;
  // برای data: مستقیم لود می‌کنیم؛ برای http/https ابتدا به Blob تبدیل می‌کنیم تا Canvas tainted نشود
  try {
    if (url.startsWith('data:') || url.startsWith('blob:')) {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('load failed'));
        el.src = url;
      });
      return { img };
    }
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('img load failed'));
        el.src = objUrl;
      });
      return { img, revoke: () => URL.revokeObjectURL(objUrl) };
    } catch {
      URL.revokeObjectURL(objUrl);
      return null;
    }
  } catch {
    return null;
  }
}

function wrapRtlText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const paragraphs = String(text || '').split(/\r?\n/);
  const result: string[] = [];
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      if (result.length > 0) result.push('');
      continue;
    }
    let line = words[0];
    for (let i = 1; i < words.length; i++) {
      const test = `${line} ${words[i]}`;
      if (ctx.measureText(test).width <= maxWidth) {
        line = test;
      } else {
        result.push(line);
        line = words[i];
      }
    }
    result.push(line);
  }
  return result.length > 0 ? result : ['—'];
}

/**
 * تولید تصویر باکیفیت PNG آماده ارسال در واتساپ و تلگرام با سربرگ و امضای مدیرعامل
 */
export async function renderCeoReportPngBlob(opts: CeoReportOptions): Promise<Blob> {
  const payload = buildCeoReportPayload(opts);

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font loading timeout
    }
  }

  const fontStack = "'Vazirmatn', Tahoma, Arial, sans-serif";
  const W = 1080;
  const PAD = 52;
  const INNER = W - PAD * 2;
  const SCALE = 2;

  // آماده‌سازی لوگو و عکس‌ها
  const logoLoaded = await loadDrawableImage(LOGO_GOLD);
  const loadedPhotos: { label: string; img: HTMLImageElement; revoke?: () => void }[] = [];
  for (const p of payload.photoSources) {
    const resolved = await resolvePhotoUrlForExport(p.src);
    if (!resolved) continue;
    const loaded = await loadDrawableImage(resolved);
    if (loaded) loadedPhotos.push({ label: p.label, ...loaded });
  }

  // محاسبه دقیق ارتفاع داینامیک قبل از رندر نهایی
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d')!;
  mctx.direction = 'rtl';

  const noteLines = payload.customNote
    ? (() => {
        mctx.font = `500 22px ${fontStack}`;
        return wrapRtlText(mctx, payload.customNote, INNER - 56);
      })()
    : [];

  const installBlocks = payload.installations.map((entry) => {
    mctx.font = `500 20px ${fontStack}`;
    const workLines = wrapRtlText(mctx, `اقدامات انجام‌شده: ${entry.workDone}`, INNER - 56);
    const nextLines = entry.nextActions
      ? wrapRtlText(mctx, `برنامه بعدی: ${entry.nextActions}`, INNER - 56)
      : [];
    const issueLines = entry.issues
      ? wrapRtlText(mctx, `موانع/ایرادات داخلی: ${entry.issues}`, INNER - 56)
      : [];
    const h = 68 + workLines.length * 30 + (nextLines.length ? nextLines.length * 28 + 8 : 0) + (issueLines.length ? issueLines.length * 28 + 8 : 0) + 22;
    return { entry, workLines, nextLines, issueLines, height: h };
  });

  const HEADER_H = 166;
  const SUMMARY_H = payload.productSummary ? 226 : 190;
  const NOTE_H = noteLines.length > 0 ? 44 + noteLines.length * 34 + 24 : 0;
  const INSTALL_SECTION_H =
    installBlocks.length > 0
      ? 54 + installBlocks.reduce((acc, b) => acc + b.height + 16, 0)
      : 112;
  const PHOTO_ROWS = loadedPhotos.length > 0 ? Math.ceil(loadedPhotos.length / 2) : 0;
  const PHOTOS_H = PHOTO_ROWS > 0 ? 54 + PHOTO_ROWS * 276 : 0;
  const INTERNAL_H =
    payload.audience === 'INTERNAL' &&
    (payload.internalTickets.length > 0 || payload.internalDirectives.length > 0 || payload.internalStuckReason)
      ? 68 +
        (payload.internalStuckReason ? 52 : 0) +
        payload.internalTickets.slice(0, 4).length * 36 +
        payload.internalDirectives.slice(0, 4).length * 36 +
        28
      : 0;
  const FOOTER_H = 148;

  const totalHeight =
    PAD +
    HEADER_H +
    24 +
    SUMMARY_H +
    (NOTE_H ? 20 + NOTE_H : 0) +
    24 +
    INSTALL_SECTION_H +
    (PHOTOS_H ? 24 + PHOTOS_H : 0) +
    (INTERNAL_H ? 24 + INTERNAL_H : 0) +
    28 +
    FOOTER_H +
    PAD;

  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE;
  canvas.height = Math.ceil(totalHeight) * SCALE;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(SCALE, SCALE);
  ctx.direction = 'rtl';

  try {
    // پس‌زمینه عاجی گرم لوکس
    ctx.fillStyle = '#FAF7F0';
    ctx.fillRect(0, 0, W, totalHeight);

    // نوار طلایی باریک بالای صفحه
    const topGrad = ctx.createLinearGradient(0, 0, W, 0);
    topGrad.addColorStop(0, '#A8823B');
    topGrad.addColorStop(0.5, '#D4B062');
    topGrad.addColorStop(1, '#A8823B');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, W, 10);

    let y = PAD;

    // 1. سربرگ رسمی تیره-طلایی
    ctx.fillStyle = '#11141B';
    ctx.beginPath();
    ctx.roundRect(PAD, y, INNER, HEADER_H, 24);
    ctx.fill();
    ctx.strokeStyle = '#C9A45C';
    ctx.lineWidth = 2;
    ctx.stroke();

    if (logoLoaded) {
      ctx.drawImage(logoLoaded.img, PAD + INNER - 122, y + 34, 92, 92);
    }

    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#E6C882';
    ctx.font = `700 30px ${fontStack}`;
    ctx.fillText('گالری طلایی', PAD + INNER - 142, y + 38);

    ctx.fillStyle = '#F3EFE6';
    ctx.font = `600 22px ${fontStack}`;
    ctx.fillText(payload.reportTitle, PAD + INNER - 142, y + 84);

    // متادیتای سمت چپ سربرگ
    ctx.textAlign = 'left';
    ctx.fillStyle = '#C9A45C';
    ctx.font = `700 20px ${fontStack}`;
    ctx.fillText(`کد پرونده: ${payload.projectCode || '—'}`, PAD + 28, y + 46);
    ctx.fillStyle = '#B8B2A6';
    ctx.font = `500 18px ${fontStack}`;
    ctx.fillText(`تاریخ صدور: ${payload.issueDateJalali}`, PAD + 28, y + 86);

    y += HEADER_H + 24;

    // 2. کارت مشخصات کارفرما و پروژه
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(PAD, y, INNER, SUMMARY_H, 20);
    ctx.fill();
    ctx.strokeStyle = '#E5DEC9';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'right';
    ctx.fillStyle = '#8A6A24';
    ctx.font = `700 17px ${fontStack}`;
    ctx.fillText('مشخصات کارفرما و پروژه', PAD + INNER - 28, y + 22);

    ctx.fillStyle = '#18181B';
    ctx.font = `700 26px ${fontStack}`;
    ctx.fillText(payload.customerName, PAD + INNER - 28, y + 54);

    ctx.fillStyle = '#3F3F46';
    ctx.font = `500 19px ${fontStack}`;
    ctx.fillText(`پروژه: ${payload.projectTitle}`, PAD + INNER - 28, y + 96);
    ctx.fillText(
      `تاریخ اجرا: ${payload.scheduledDateJalali}  |  اکیپ اجرایی: ${payload.teamName}`,
      PAD + INNER - 28,
      y + 130
    );
    if (payload.productSummary) {
      ctx.fillStyle = '#52525B';
      ctx.fillText(`اقلام: ${payload.productSummary}`, PAD + INNER - 28, y + 166);
    }

    // نشان وضعیت سمت چپ کارت
    ctx.textAlign = 'left';
    ctx.fillStyle = '#F6EFE0';
    ctx.beginPath();
    ctx.roundRect(PAD + 24, y + 24, 270, 44, 12);
    ctx.fill();
    ctx.strokeStyle = '#D4B062';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#7A5B1A';
    ctx.font = `700 17px ${fontStack}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(payload.statusLabel, PAD + 24 + 135, y + 46);
    ctx.textBaseline = 'top';

    y += SUMMARY_H;

    // 3. پیام مدیرعامل (در صورت وجود)
    if (noteLines.length > 0) {
      y += 20;
      ctx.fillStyle = '#FBF5E6';
      ctx.beginPath();
      ctx.roundRect(PAD, y, INNER, NOTE_H, 18);
      ctx.fill();
      ctx.strokeStyle = '#DFC487';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = 'right';
      ctx.fillStyle = '#8A6A24';
      ctx.font = `700 17px ${fontStack}`;
      ctx.fillText(`پیام ${payload.issuerTitle}:`, PAD + INNER - 28, y + 18);

      ctx.fillStyle = '#27272A';
      ctx.font = `500 21px ${fontStack}`;
      noteLines.forEach((line, i) => {
        ctx.fillText(line, PAD + INNER - 28, y + 48 + i * 34);
      });

      y += NOTE_H;
    }

    // 4. گزارش‌های نصب و روند پیشرفت
    y += 24;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#18181B';
    ctx.font = `700 22px ${fontStack}`;
    ctx.fillText('روند اجرا و گزارش‌های نصب', PAD + INNER, y);
    y += 42;

    if (installBlocks.length === 0) {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(PAD, y, INNER, 70, 16);
      ctx.fill();
      ctx.strokeStyle = '#E5DEC9';
      ctx.stroke();
      ctx.fillStyle = '#71717A';
      ctx.font = `500 19px ${fontStack}`;
      ctx.fillText('پروژه در وضعیت فعلی ثبت شده و گزارش نصب روزانه هنوز تکمیل نشده است.', PAD + INNER - 24, y + 22);
      y += 70;
    } else {
      for (const blk of installBlocks) {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.roundRect(PAD, y, INNER, blk.height, 18);
        ctx.fill();
        ctx.strokeStyle = '#E5DEC9';
        ctx.lineWidth = 1.25;
        ctx.stroke();

        ctx.textAlign = 'right';
        ctx.fillStyle = '#18181B';
        ctx.font = `700 20px ${fontStack}`;
        ctx.fillText(`${blk.entry.installedItem}  ·  ${blk.entry.dateJalali}`, PAD + INNER - 26, y + 18);

        ctx.textAlign = 'left';
        ctx.fillStyle = '#8A6A24';
        ctx.font = `700 17px ${fontStack}`;
        ctx.fillText(blk.entry.statusLabel, PAD + 26, y + 20);

        let by = y + 58;
        ctx.textAlign = 'right';
        ctx.fillStyle = '#27272A';
        ctx.font = `500 19px ${fontStack}`;
        for (const line of blk.workLines) {
          ctx.fillText(line, PAD + INNER - 26, by);
          by += 30;
        }
        if (blk.nextLines.length > 0) {
          by += 6;
          ctx.fillStyle = '#52525B';
          ctx.font = `500 18px ${fontStack}`;
          for (const line of blk.nextLines) {
            ctx.fillText(line, PAD + INNER - 26, by);
            by += 28;
          }
        }
        if (blk.issueLines.length > 0) {
          by += 6;
          ctx.fillStyle = '#B91C1C';
          ctx.font = `500 18px ${fontStack}`;
          for (const line of blk.issueLines) {
            ctx.fillText(line, PAD + INNER - 26, by);
            by += 28;
          }
        }

        y += blk.height + 16;
      }
    }

    // 5. مستندات تصویری
    if (loadedPhotos.length > 0) {
      y += 16;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#18181B';
      ctx.font = `700 22px ${fontStack}`;
      ctx.fillText('تصاویر مستند پروژه', PAD + INNER, y);
      y += 42;

      const gap = 20;
      const cellW = (INNER - gap) / 2;
      const cellH = 256;

      loadedPhotos.forEach((p, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const px = col === 0 ? PAD + INNER - cellW : PAD;
        const py = y + row * (cellH + 20);

        ctx.save();
        ctx.beginPath();
        ctx.roundRect(px, py, cellW, cellH, 16);
        ctx.clip();

        // cover crop
        const iw = p.img.naturalWidth || p.img.width || 1;
        const ih = p.img.naturalHeight || p.img.height || 1;
        const scale = Math.max(cellW / iw, cellH / ih);
        const dw = iw * scale;
        const dh = ih * scale;
        ctx.drawImage(p.img, px + (cellW - dw) / 2, py + (cellH - dh) / 2, dw, dh);

        // برچسب پایین عکس
        ctx.fillStyle = 'rgba(17, 20, 27, 0.78)';
        ctx.fillRect(px, py + cellH - 38, cellW, 38);
        ctx.fillStyle = '#F3E2B8';
        ctx.font = `700 16px ${fontStack}`;
        ctx.textAlign = 'right';
        ctx.fillText(p.label, px + cellW - 14, py + cellH - 28);
        ctx.restore();

        ctx.strokeStyle = '#DFC487';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(px, py, cellW, cellH, 16);
        ctx.stroke();
      });

      y += PHOTO_ROWS * (cellH + 20);
    }

    // 6. بخش ویژه نسخه داخلی (در نسخه کارفرما کاملاً حذف است)
    if (INTERNAL_H > 0) {
      y += 20;
      ctx.fillStyle = '#FFF5F5';
      ctx.beginPath();
      ctx.roundRect(PAD, y, INNER, INTERNAL_H, 18);
      ctx.fill();
      ctx.strokeStyle = '#FECACA';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      let iy = y + 20;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#991B1B';
      ctx.font = `700 19px ${fontStack}`;
      ctx.fillText('جزئیات داخلی (تیکت‌ها، توقف‌ها و دستورات مدیریتی)', PAD + INNER - 24, iy);
      iy += 38;

      ctx.fillStyle = '#27272A';
      ctx.font = `500 18px ${fontStack}`;
      if (payload.internalStuckReason) {
        ctx.fillText(`علت توقف: ${payload.internalStuckReason}`, PAD + INNER - 24, iy);
        iy += 38;
      }
      for (const t of payload.internalTickets.slice(0, 4)) {
        ctx.fillText(`• تیکت (${t.status}): ${t.title}`, PAD + INNER - 24, iy);
        iy += 34;
      }
      for (const d of payload.internalDirectives.slice(0, 4)) {
        ctx.fillText(`• دستور مدیرعامل (${d.resolved ? 'انجام شد' : 'باز'}): ${d.message}`, PAD + INNER - 24, iy);
        iy += 34;
      }

      y += INTERNAL_H;
    }

    // 7. فوتر رسمی و امضای مدیرعامل
    y += 28;
    ctx.fillStyle = '#11141B';
    ctx.beginPath();
    ctx.roundRect(PAD, y, INNER, FOOTER_H, 20);
    ctx.fill();
    ctx.strokeStyle = '#C9A45C';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'right';
    ctx.fillStyle = '#B8B2A6';
    ctx.font = `500 17px ${fontStack}`;
    ctx.fillText('با احترام و تقدیم بهترین آرزوها', PAD + INNER - 30, y + 28);

    ctx.fillStyle = '#E6C882';
    ctx.font = `700 25px ${fontStack}`;
    ctx.fillText(payload.issuerName, PAD + INNER - 30, y + 60);

    ctx.fillStyle = '#F3EFE6';
    ctx.font = `500 18px ${fontStack}`;
    ctx.fillText(payload.issuerTitle, PAD + INNER - 30, y + 100);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#8F897B';
    ctx.font = `500 16px ${fontStack}`;
    ctx.fillText('گالری طلایی · سامانه هوشمند مدیریت پروژه', PAD + 30, y + 102);

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('تولید تصویر گزارش ناموفق بود.'));
      }, 'image/png');
    });
  } finally {
    logoLoaded?.revoke?.();
    for (const p of loadedPhotos) p.revoke?.();
  }
}

function esc(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * چاپ / ذخیره PDF رسمی A4 با استفاده از iframe ایزوله (سازگار با دسکتاپ و PWA موبایل)
 */
export async function printCeoReportHtml(opts: CeoReportOptions): Promise<boolean> {
  const payload = buildCeoReportPayload(opts);

  const resolvedPhotos: { label: string; url: string }[] = [];
  for (const p of payload.photoSources) {
    const url = await resolvePhotoUrlForExport(p.src);
    if (url) resolvedPhotos.push({ label: p.label, url });
  }

  const installationsHtml = payload.installations.length
    ? payload.installations
        .map(
          (r) => `
      <div class="card">
        <div class="card-head">
          <strong>${esc(r.installedItem)} · ${esc(r.dateJalali)}</strong>
          <span class="pill">${esc(r.statusLabel)}</span>
        </div>
        <p><strong>اقدامات انجام‌شده:</strong> ${esc(r.workDone)}</p>
        ${r.nextActions ? `<p class="muted"><strong>برنامه بعدی:</strong> ${esc(r.nextActions)}</p>` : ''}
        ${r.issues ? `<p class="danger"><strong>موانع داخلی:</strong> ${esc(r.issues)}</p>` : ''}
      </div>`
        )
        .join('')
    : `<div class="card muted">پروژه در وضعیت فعلی ثبت شده و گزارش نصب روزانه هنوز تکمیل نشده است.</div>`;

  const photosHtml = resolvedPhotos.length
    ? `<h2>تصاویر مستند پروژه</h2>
       <div class="photos">
         ${resolvedPhotos
           .map(
             (p) => `
           <figure class="photo-card">
             <img src="${esc(p.url)}" alt="${esc(p.label)}" />
             <figcaption>${esc(p.label)}</figcaption>
           </figure>`
           )
           .join('')}
       </div>`
    : '';

  const internalHtml =
    payload.audience === 'INTERNAL' &&
    (payload.internalStuckReason || payload.internalTickets.length > 0 || payload.internalDirectives.length > 0)
      ? `<div class="internal-box">
           <h2>جزئیات داخلی مدیریتی (محرمانه · صرفاً داخلی)</h2>
           ${payload.internalStuckReason ? `<p><strong>علت توقف:</strong> ${esc(payload.internalStuckReason)}</p>` : ''}
           ${
             payload.internalTickets.length > 0
               ? `<p><strong>تیکت‌ها:</strong></p><ul>${payload.internalTickets
                   .map((t) => `<li>${esc(t.title)} (${esc(t.status)} · ${esc(t.priority)})</li>`)
                   .join('')}</ul>`
               : ''
           }
           ${
             payload.internalDirectives.length > 0
               ? `<p><strong>دستورات مدیرعامل:</strong></p><ul>${payload.internalDirectives
                   .map(
                     (d) =>
                       `<li>${esc(d.message)} — <em>${d.resolved ? 'انجام شد' : 'باز'}</em>${
                         d.resolutionNote ? ` (${esc(d.resolutionNote)})` : ''
                       }</li>`
                   )
                   .join('')}</ul>`
               : ''
           }
         </div>`
      : '';

  const html = `<!DOCTYPE html>
<html dir="rtl" lang="fa">
<head>
  <meta charset="utf-8" />
  <title>${esc(payload.reportTitle)} - ${esc(payload.projectCode)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: Vazirmatn, Tahoma, Arial, sans-serif;
      color: #18181b;
      background: #fff;
      margin: 0;
      font-size: 12px;
      line-height: 1.7;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2.5px solid #c9a45c;
      padding-bottom: 12px;
      margin-bottom: 16px;
    }
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand img { width: 52px; height: 52px; object-fit: contain; }
    .brand h1 { margin: 0; font-size: 18px; color: #11141b; }
    .brand p { margin: 2px 0 0; font-size: 11px; color: #7a5b1a; font-weight: 700; }
    .meta { text-align: left; font-size: 11px; color: #52525b; }
    .meta strong { color: #18181b; }
    .summary {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px 18px;
      background: #faf7f0;
      border: 1px solid #e5dec9;
      border-radius: 12px;
      padding: 12px 16px;
      margin-bottom: 14px;
    }
    .summary .label { font-size: 10px; color: #7a5b1a; font-weight: 700; display: block; }
    .summary .val { font-size: 13px; font-weight: 700; color: #18181b; }
    .note {
      background: #fbf5e6;
      border-right: 4px solid #c9a45c;
      border-radius: 8px;
      padding: 10px 14px;
      margin-bottom: 16px;
      font-size: 12px;
    }
    h2 { font-size: 14px; margin: 16px 0 8px; color: #11141b; border-bottom: 1px solid #eee; padding-bottom: 4px; }
    .card {
      border: 1px solid #e4e4e7;
      border-radius: 10px;
      padding: 10px 14px;
      margin-bottom: 10px;
      page-break-inside: avoid;
    }
    .card-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
    .pill {
      background: #f6efe0;
      color: #7a5b1a;
      border: 1px solid #dfc487;
      border-radius: 999px;
      padding: 2px 10px;
      font-size: 10px;
      font-weight: 700;
    }
    .card p { margin: 4px 0; }
    .muted { color: #52525b; }
    .danger { color: #b91c1c; }
    .photos { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 8px; }
    .photo-card {
      margin: 0;
      border: 1px solid #e5dec9;
      border-radius: 10px;
      overflow: hidden;
      page-break-inside: avoid;
    }
    .photo-card img { width: 100%; height: 170px; object-fit: cover; display: block; }
    .photo-card figcaption { padding: 5px 10px; font-size: 10px; background: #faf7f0; color: #52525b; font-weight: 700; }
    .internal-box {
      margin-top: 16px;
      background: #fff5f5;
      border: 1px solid #fecaca;
      border-radius: 10px;
      padding: 12px 16px;
      page-break-inside: avoid;
    }
    .footer {
      margin-top: 24px;
      border-top: 2px solid #c9a45c;
      padding-top: 14px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      page-break-inside: avoid;
    }
    .sig-name { font-size: 15px; font-weight: 700; color: #11141b; }
    .sig-title { font-size: 11px; color: #7a5b1a; font-weight: 700; }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">
      <img src="${LOGO_GOLD}" alt="گالری طلایی" />
      <div>
        <h1>گالری طلایی</h1>
        <p>${esc(payload.reportTitle)}</p>
      </div>
    </div>
    <div class="meta">
      <div>شماره پرونده: <strong>${esc(payload.projectCode || '—')}</strong></div>
      <div>تاریخ صدور: <strong>${esc(payload.issueDateJalali)}</strong></div>
      <div>وضعیت فعلی: <strong>${esc(payload.statusLabel)}</strong></div>
    </div>
  </div>

  <div class="summary">
    <div><span class="label">کارفرما</span><span class="val">${esc(payload.customerName)}</span></div>
    <div><span class="label">عنوان پروژه</span><span class="val">${esc(payload.projectTitle)}</span></div>
    <div><span class="label">تاریخ اجرا</span><span class="val">${esc(payload.scheduledDateJalali)}</span></div>
    <div><span class="label">اکیپ اجرایی</span><span class="val">${esc(payload.teamName)}</span></div>
    ${payload.address ? `<div style="grid-column:1/-1"><span class="label">نشانی پروژه</span><span>${esc(payload.address)}</span></div>` : ''}
    ${payload.productSummary ? `<div style="grid-column:1/-1"><span class="label">اقلام پروژه</span><span>${esc(payload.productSummary)}</span></div>` : ''}
  </div>

  ${payload.customNote ? `<div class="note">${esc(payload.customNote)}</div>` : ''}

  <h2>روند اجرا و گزارش‌های نصب</h2>
  ${installationsHtml}

  ${photosHtml}
  ${internalHtml}

  <div class="footer">
    <div>
      <div style="font-size:11px;color:#52525b;">با احترام،</div>
      <div class="sig-name">${esc(payload.issuerName)}</div>
      <div class="sig-title">${esc(payload.issuerTitle)}</div>
    </div>
    <div style="font-size:10px;color:#71717a;">گالری طلایی · گزارش رسمی سامانه مدیریت پروژه</div>
  </div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.cssText = 'position:fixed;left:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument;
  if (!doc || !iframe.contentWindow) {
    iframe.remove();
    return false;
  }
  doc.open();
  doc.write(html);
  doc.close();
  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => iframe.remove(), 3000);
    }
  }, 450);
  return true;
}
