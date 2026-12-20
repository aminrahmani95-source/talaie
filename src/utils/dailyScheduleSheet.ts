import type { Project, User } from '../types';
import { formatJalali, getDayInfoFromDateKey, toPersianDigits } from './jalali';
import { getMultiDayProgress, isProjectScheduledOnDate } from './multiDay';
import { formatProductCounts, projectProductCounts } from './productCounts';
import { getDisplayName } from './technicianName';
import { getProjectPhaseNumber, getProjectTotalPhases } from './workPhases';
import { LOGO_GOLD } from '../assets/logo';

export interface DailyScheduleTechnicianCol {
  id: string;
  fullName: string;
  shortName: string;
  jobCount: number;
}

export interface DailyScheduleRow {
  projectId: string;
  code: string;
  title: string;
  customerName: string;
  multiDayBadge?: string;
  phaseBadge?: string;
  installType: string;
  installDetails: string;
  time: string;
  leadName: string;
  assignedIds: string[];
  defaultNote: string;
}

export interface DailyScheduleData {
  dateKey: string;
  dayName: string;
  jalaliDateLabel: string;
  jalaliDateNumeric: string;
  rows: DailyScheduleRow[];
  technicians: DailyScheduleTechnicianCol[];
  totals: {
    projects: number;
    shades: number;
    curtains: number;
    rails: number;
    activeTechs: number;
  };
}

/** نام کوتاه برای ستون‌های باریک ماتریس نفرات (نام خانوادگی یا نام کوتاه) */
export function shortTechnicianLabel(fullName: string): string {
  const clean = getDisplayName(fullName).trim();
  if (!clean) return '—';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0];
  // اگر دو کلمه است و اولی کوتاه یا رایج است، فامیلی را نشان بده؛ وگرنه هر دو را کوتاه نگه دار
  const last = parts[parts.length - 1];
  return last.length >= 3 ? last : clean;
}

/** تشخیص عنوان «مورد نصب» از روی اقلام و عنوان پروژه */
export function deriveInstallType(project: Project): string {
  const counts = projectProductCounts(project);
  const titleLower = `${project.title || ''} ${project.specialNotes || ''}`;
  if (/اصلاحی|اصلاح/.test(titleLower) && counts.shade + counts.curtain + counts.rail === 0) {
    return 'اصلاحی';
  }
  const items: string[] = [];
  if (counts.shade > 0) items.push('شید');
  if (counts.curtain > 0) items.push('پرده');
  if (counts.rail > 0) items.push('ریل');
  if (items.length === 0) {
    if (/کاست|کست/.test(titleLower)) return 'کاست';
    if (/کیس/.test(titleLower)) return 'کیس و ریل';
    if (/اصلاحی/.test(titleLower)) return 'نصب اصلاحی';
    return 'نصب';
  }
  return items.join(' و ');
}

/** ساخت شرح «توضیحات نصب» از تعداد اقلام و یادداشت فنی پروژه */
export function deriveInstallDetails(project: Project): string {
  const countText = formatProductCounts(projectProductCounts(project));
  const mech = project.mechanismType ? `(${project.mechanismType})` : '';
  const extra = (project.phaseNotes || project.specialNotes || '').trim();
  return [countText, mech, extra].filter(Boolean).join(' · ');
}

/**
 * استخراج داده‌ی ساختاریافته برای برگه‌ی برنامه‌ی نصب روزانه.
 * ستون‌های ماتریس نفرات به‌صورت خودکار از نفراتی ساخته می‌شود که برای پروژه‌های همین روز
 * انتخاب شده‌اند (حتی اگر تکنسین بین اکیپ‌ها جابه‌جا شده باشد).
 */
export function buildDailyScheduleData(
  projects: Project[],
  users: User[],
  dateKey: string,
  options?: { includeAllActiveTechnicians?: boolean }
): DailyScheduleData {
  const userById = new Map(users.map((u) => [u.id, u]));
  const dayInfo = getDayInfoFromDateKey(dateKey);

  const dayProjects = projects
    .filter((p) => p.status !== 'CANCELLED' && isProjectScheduledOnDate(p, dateKey))
    .sort((a, b) => {
      const ta = (a.scheduledTime || '99:99').padStart(5, '0');
      const tb = (b.scheduledTime || '99:99').padStart(5, '0');
      return ta.localeCompare(tb) || (a.code || '').localeCompare(b.code || '');
    });

  // جمع‌آوری خودکار همه‌ی نفراتی که در پروژه‌های این روز حضور دارند
  const assignedTechOrder: string[] = [];
  const seenTechIds = new Set<string>();
  const jobCountByTech = new Map<string, number>();

  const rows: DailyScheduleRow[] = dayProjects.map((p) => {
    const memberIds = new Set<string>();
    if (p.leadTechnicianId) memberIds.add(p.leadTechnicianId);
    for (const id of p.assignedTechnicianIds || []) {
      if (id) memberIds.add(id);
    }

    for (const id of memberIds) {
      if (!seenTechIds.has(id)) {
        seenTechIds.add(id);
        assignedTechOrder.push(id);
      }
      jobCountByTech.set(id, (jobCountByTech.get(id) || 0) + 1);
    }

    const leadUser = p.leadTechnicianId ? userById.get(p.leadTechnicianId) : undefined;
    const leadName = leadUser
      ? getDisplayName(leadUser.name)
      : p.assignedTeamName || '—';

    const multi = getMultiDayProgress(p, dateKey);
    const totalPhases = getProjectTotalPhases(p);
    const phaseNum = getProjectPhaseNumber(p);

    const timeClean = (p.scheduledTime || '').replace(/^0/, '').replace(/:00$/, '');

    return {
      projectId: p.id,
      code: p.code || '',
      title: p.title || p.customerName || 'بدون عنوان',
      customerName: p.customerName || '',
      multiDayBadge: multi && multi.totalDays > 1 ? multi.badgeText : undefined,
      phaseBadge: totalPhases > 1 ? `مرحله ${toPersianDigits(phaseNum)}` : undefined,
      installType: deriveInstallType(p),
      installDetails: deriveInstallDetails(p),
      time: timeClean || '—',
      leadName,
      assignedIds: [...memberIds],
      defaultNote: p.isForceMajeure ? 'فورس‌ماژور' : '',
    };
  });

  if (options?.includeAllActiveTechnicians) {
    const fieldUsers = users
      .filter(
        (u) =>
          u.active !== false &&
          (u.role === 'LEAD_TECHNICIAN' || u.role === 'TECHNICIAN')
      )
      .sort((a, b) => a.name.localeCompare(b.name, 'fa'));
    for (const u of fieldUsers) {
      if (!seenTechIds.has(u.id)) {
        seenTechIds.add(u.id);
        assignedTechOrder.push(u.id);
      }
    }
  }

  // ساخت ستون نفرات و حل تداخل نام‌های کوتاه یکسان
  const rawCols = assignedTechOrder.map((id) => {
    const u = userById.get(id);
    const fullName = u ? getDisplayName(u.name) : id;
    return {
      id,
      fullName,
      shortName: shortTechnicianLabel(fullName),
      jobCount: jobCountByTech.get(id) || 0,
    };
  });

  const shortCounts = new Map<string, number>();
  for (const c of rawCols) {
    shortCounts.set(c.shortName, (shortCounts.get(c.shortName) || 0) + 1);
  }
  const technicians: DailyScheduleTechnicianCol[] = rawCols.map((c) => ({
    ...c,
    shortName: (shortCounts.get(c.shortName) || 0) > 1 ? c.fullName : c.shortName,
  }));

  let shades = 0;
  let curtains = 0;
  let rails = 0;
  for (const p of dayProjects) {
    const c = projectProductCounts(p);
    shades += c.shade;
    curtains += c.curtain;
    rails += c.rail;
  }

  const jalaliDateLabel = dayInfo
    ? `${dayInfo.persianDayName} ${toPersianDigits(dayInfo.persianDayNum)} ${dayInfo.persianMonthName}`
    : dateKey;
  const jalaliDateNumeric = toPersianDigits(formatJalali(dateKey));

  return {
    dateKey,
    dayName: dayInfo?.persianDayName || '',
    jalaliDateLabel,
    jalaliDateNumeric,
    rows,
    technicians,
    totals: {
      projects: dayProjects.length,
      shades,
      curtains,
      rails,
      activeTechs: jobCountByTech.size,
    },
  };
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines = 3): string[] {
  const clean = (text || '').trim();
  if (!clean) return [];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const candidate = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(candidate).width <= maxWidth) {
      cur = candidate;
    } else {
      if (cur) lines.push(cur);
      cur = w;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
}

/**
 * رندر تصویر PNG باکیفیت (Retina 2x) از برنامه‌ی نصب روزانه با سربرگ رسمی گالری طلایی.
 * بدون هیچ وابستگی خارجی و کاملاً سازگار با فارسی RTL در موبایل و دسکتاپ.
 */
export async function renderDailySchedulePng(
  data: DailyScheduleData,
  customNotes: Record<string, string> = {},
  issuerName?: string
): Promise<Blob> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const techCount = data.technicians.length;
  const techColW = techCount > 12 ? 44 : techCount > 8 ? 50 : 58;
  const dateStripW = 76;
  const projectColW = 240;
  const typeColW = 128;
  const detailsColW = 290;
  const timeColW = 66;
  const leadColW = 136;
  const notesColW = 170;
  const paddingX = 36;
  const paddingTop = 28;
  const headerH = 112;
  const tableHeaderH = 56;
  const footerH = 44;

  const tableW =
    dateStripW +
    projectColW +
    typeColW +
    detailsColW +
    timeColW +
    leadColW +
    techCount * techColW +
    notesColW;
  const width = Math.max(1240, tableW + paddingX * 2);
  // اگر عرض کل بزرگ‌تر از جدول شد، فضای اضافه به ستون توضیحات نصب اضافه شود
  const extraW = width - paddingX * 2 - tableW;
  const finalDetailsColW = detailsColW + Math.max(0, extraW);

  // محاسبه ارتفاع هر ردیف بر اساس طول متن
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d')!;
  mctx.font = '500 13px Vazirmatn, Tahoma, sans-serif';
  const rowHeights = data.rows.map((r) => {
    const detailLines = wrapTextLines(mctx, r.installDetails, finalDetailsColW - 20, 4);
    const titleLines = wrapTextLines(mctx, r.title, projectColW - 20, 3);
    const noteText = (customNotes[r.projectId] ?? r.defaultNote).trim();
    const noteLines = wrapTextLines(mctx, noteText, notesColW - 18, 3);
    const maxLines = Math.max(detailLines.length, titleLines.length + (r.multiDayBadge ? 1 : 0), noteLines.length, 1);
    return Math.max(54, 24 + maxLines * 20);
  });

  const bodyH = data.rows.length > 0 ? rowHeights.reduce((a, b) => a + b, 0) : 84;
  const summaryRowH = data.rows.length > 0 ? 40 : 0;
  const height = paddingTop + headerH + 16 + tableHeaderH + bodyH + summaryRowH + footerH + 24;

  const dpr = 2;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  ctx.direction = 'rtl';
  ctx.textBaseline = 'middle';

  // پس‌زمینه‌ی کرِم بسیار ملایم
  ctx.fillStyle = '#FCFBF8';
  ctx.fillRect(0, 0, width, height);

  // نوار طلایی باریک بالای صفحه
  const goldGrad = ctx.createLinearGradient(0, 0, width, 0);
  goldGrad.addColorStop(0, '#A67C2E');
  goldGrad.addColorStop(0.5, '#D4AF37');
  goldGrad.addColorStop(1, '#A67C2E');
  ctx.fillStyle = goldGrad;
  ctx.fillRect(0, 0, width, 6);

  // کادر سربرگ
  const hY = paddingTop;
  const hX = paddingX;
  const hW = width - paddingX * 2;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#E5DCC5';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(hX, hY, hW, headerH, 14);
  ctx.fill();
  ctx.stroke();

  // لوگوی گالری طلایی در سمت راست سربرگ
  const logo = await loadImage(LOGO_GOLD);
  const logoSize = 68;
  const logoX = width - paddingX - 20 - logoSize;
  const logoY = hY + (headerH - logoSize) / 2;
  if (logo) {
    ctx.drawImage(logo, logoX, logoY, logoSize, logoSize);
  }

  // عنوان اصلی در کنار لوگو
  const titleX = logoX - 16;
  ctx.textAlign = 'right';
  ctx.fillStyle = '#7A5B14';
  ctx.font = '900 24px Vazirmatn, Tahoma, sans-serif';
  ctx.fillText('برنامه‌ی نصب روزانه — گالری طلایی', titleX, hY + 40);

  ctx.fillStyle = '#5C574D';
  ctx.font = '600 13px Vazirmatn, Tahoma, sans-serif';
  const summaryParts = [
    `${toPersianDigits(data.totals.projects)} پروژه`,
    `${toPersianDigits(data.totals.activeTechs)} نفر اعزامی`,
    data.totals.shades > 0 ? `${toPersianDigits(data.totals.shades)} شید` : '',
    data.totals.curtains > 0 ? `${toPersianDigits(data.totals.curtains)} پرده` : '',
    data.totals.rails > 0 ? `${toPersianDigits(data.totals.rails)} ریل` : '',
  ].filter(Boolean);
  ctx.fillText(summaryParts.join('  •  '), titleX, hY + 74);

  // کادر تاریخ در سمت چپ سربرگ
  const dateBoxW = 220;
  const dateBoxH = 72;
  const dateBoxX = hX + 20;
  const dateBoxY = hY + (headerH - dateBoxH) / 2;
  ctx.fillStyle = '#1E1B16';
  ctx.beginPath();
  ctx.roundRect(dateBoxX, dateBoxY, dateBoxW, dateBoxH, 12);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#E6C267';
  ctx.font = '800 18px Vazirmatn, Tahoma, sans-serif';
  ctx.fillText(data.dayName || 'برنامه روز', dateBoxX + dateBoxW / 2, dateBoxY + 25);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 15px Vazirmatn, Tahoma, sans-serif';
  ctx.fillText(data.jalaliDateNumeric, dateBoxX + dateBoxW / 2, dateBoxY + 51);

  // مختصات ستون‌ها از راست به چپ
  const tTop = hY + headerH + 16;
  const tRight = width - paddingX;
  const tLeft = paddingX;
  const tW = tRight - tLeft;

  const colSpecs: { key: string; label: string; w: number; isTech?: boolean }[] = [
    { key: 'date', label: '', w: dateStripW },
    { key: 'project', label: 'نام پروژه', w: projectColW },
    { key: 'type', label: 'مورد نصب', w: typeColW },
    { key: 'details', label: 'توضیحات نصب', w: finalDetailsColW },
    { key: 'time', label: 'ساعت', w: timeColW },
    { key: 'lead', label: 'سرپرست نصب', w: leadColW },
    ...data.technicians.map((t) => ({ key: `tech:${t.id}`, label: t.shortName, w: techColW, isTech: true })),
    { key: 'notes', label: 'توضیحات', w: notesColW },
  ];

  // محاسبه x چپ هر ستون (چیدمان راست به چپ)
  let cursorRight = tRight;
  const cols = colSpecs.map((c) => {
    const left = cursorRight - c.w;
    cursorRight = left;
    return { ...c, left, right: left + c.w, cx: left + c.w / 2 };
  });

  // سرستون جدول (طلایی لوکس)
  ctx.fillStyle = '#D4A838';
  ctx.fillRect(tLeft, tTop, tW, tableHeaderH);

  // خط جداکننده‌ی سرستون‌ها و متن سرستون‌ها
  ctx.strokeStyle = '#9C7821';
  ctx.lineWidth = 1;
  for (const col of cols) {
    if (col.key === 'date') continue;
    ctx.beginPath();
    ctx.moveTo(col.left, tTop);
    ctx.lineTo(col.left, tTop + tableHeaderH);
    ctx.stroke();

    ctx.fillStyle = '#1A160D';
    ctx.textAlign = 'center';
    ctx.font = col.isTech
      ? '800 11.5px Vazirmatn, Tahoma, sans-serif'
      : '800 13.5px Vazirmatn, Tahoma, sans-serif';
    const hLines = wrapTextLines(ctx, col.label, col.w - 8, 2);
    if (hLines.length <= 1) {
      ctx.fillText(col.label, col.cx, tTop + tableHeaderH / 2);
    } else {
      ctx.fillText(hLines[0], col.cx, tTop + tableHeaderH / 2 - 9);
      ctx.fillText(hLines[1], col.cx, tTop + tableHeaderH / 2 + 9);
    }
  }

  // بدنه جدول
  let y = tTop + tableHeaderH;
  if (data.rows.length === 0) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(tLeft, y, tW, bodyH);
    ctx.fillStyle = '#6B665C';
    ctx.textAlign = 'center';
    ctx.font = '600 15px Vazirmatn, Tahoma, sans-serif';
    ctx.fillText('برای این روز پروژه‌ای برنامه‌ریزی نشده است.', tLeft + tW / 2, y + bodyH / 2);
    y += bodyH;
  } else {
    data.rows.forEach((row, idx) => {
      const rh = rowHeights[idx];
      ctx.fillStyle = idx % 2 === 0 ? '#FFFFFF' : '#FAF7F0';
      ctx.fillRect(tLeft, y, tW - dateStripW, rh);

      // خطوط عمودی و افقی ردیف
      ctx.strokeStyle = '#DDD5C3';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(tLeft, y + rh);
      ctx.lineTo(tRight - dateStripW, y + rh);
      ctx.stroke();

      const assignedSet = new Set(row.assignedIds);

      for (const col of cols) {
        if (col.key === 'date') continue;
        ctx.strokeStyle = '#E5DEC9';
        ctx.beginPath();
        ctx.moveTo(col.left, y);
        ctx.lineTo(col.left, y + rh);
        ctx.stroke();

        if (col.key === 'project') {
          ctx.textAlign = 'right';
          ctx.fillStyle = '#181612';
          ctx.font = '700 13.5px Vazirmatn, Tahoma, sans-serif';
          const lines = wrapTextLines(ctx, row.title, col.w - 18, 2);
          const hasBadge = Boolean(row.multiDayBadge || row.phaseBadge);
          const totalH = lines.length * 19 + (hasBadge ? 18 : 0);
          let ly = y + (rh - totalH) / 2 + 9;
          for (const line of lines) {
            ctx.fillText(line, col.right - 10, ly);
            ly += 19;
          }
          if (hasBadge) {
            const badgeText = [row.multiDayBadge, row.phaseBadge].filter(Boolean).join(' · ');
            ctx.fillStyle = '#0F766E';
            ctx.font = '700 11px Vazirmatn, Tahoma, sans-serif';
            ctx.fillText(badgeText, col.right - 10, ly + 1);
          }
        } else if (col.key === 'type') {
          ctx.textAlign = 'center';
          ctx.fillStyle = '#332F28';
          ctx.font = '700 13px Vazirmatn, Tahoma, sans-serif';
          ctx.fillText(row.installType, col.cx, y + rh / 2);
        } else if (col.key === 'details') {
          ctx.textAlign = 'right';
          ctx.fillStyle = '#2B2823';
          ctx.font = '500 12.5px Vazirmatn, Tahoma, sans-serif';
          const lines = wrapTextLines(ctx, row.installDetails || '—', col.w - 18, 4);
          const startY = y + (rh - (lines.length - 1) * 19) / 2;
          lines.forEach((line, li) => ctx.fillText(line, col.right - 10, startY + li * 19));
        } else if (col.key === 'time') {
          ctx.textAlign = 'center';
          ctx.fillStyle = '#181612';
          ctx.font = '800 14px Vazirmatn, Tahoma, sans-serif';
          ctx.fillText(toPersianDigits(row.time), col.cx, y + rh / 2);
        } else if (col.key === 'lead') {
          ctx.textAlign = 'center';
          ctx.fillStyle = '#181612';
          ctx.font = '700 13px Vazirmatn, Tahoma, sans-serif';
          const lines = wrapTextLines(ctx, row.leadName, col.w - 10, 2);
          if (lines.length <= 1) {
            ctx.fillText(row.leadName, col.cx, y + rh / 2);
          } else {
            ctx.fillText(lines[0], col.cx, y + rh / 2 - 9);
            ctx.fillText(lines[1], col.cx, y + rh / 2 + 9);
          }
        } else if (col.isTech) {
          const techId = col.key.slice(5);
          if (assignedSet.has(techId)) {
            ctx.fillStyle = '#1E1B16';
            ctx.beginPath();
            ctx.arc(col.cx, y + rh / 2, 6.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#E6C267';
            ctx.beginPath();
            ctx.arc(col.cx, y + rh / 2, 2.5, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (col.key === 'notes') {
          const noteText = (customNotes[row.projectId] ?? row.defaultNote).trim();
          if (noteText) {
            ctx.textAlign = 'right';
            ctx.fillStyle = '#5C4A1C';
            ctx.font = '600 12px Vazirmatn, Tahoma, sans-serif';
            const lines = wrapTextLines(ctx, noteText, col.w - 16, 3);
            const startY = y + (rh - (lines.length - 1) * 18) / 2;
            lines.forEach((line, li) => ctx.fillText(line, col.right - 8, startY + li * 18));
          }
        }
      }

      y += rh;
    });

    // ردیف جمع پایین جدول (تعداد کار هر نصاب)
    ctx.fillStyle = '#F3ECD8';
    ctx.fillRect(tLeft, y, tW - dateStripW, summaryRowH);
    ctx.strokeStyle = '#C9B789';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(tLeft, y);
    ctx.lineTo(tRight - dateStripW, y);
    ctx.stroke();

    for (const col of cols) {
      if (col.key === 'date') continue;
      if (col.key === 'lead') {
        ctx.textAlign = 'center';
        ctx.fillStyle = '#5C4510';
        ctx.font = '800 12.5px Vazirmatn, Tahoma, sans-serif';
        ctx.fillText('جمع مأموریت‌ها', col.cx, y + summaryRowH / 2);
      } else if (col.isTech) {
        const techId = col.key.slice(5);
        const tech = data.technicians.find((t) => t.id === techId);
        const count = tech?.jobCount || 0;
        ctx.strokeStyle = '#DDD3B8';
        ctx.beginPath();
        ctx.moveTo(col.left, y);
        ctx.lineTo(col.left, y + summaryRowH);
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = count > 1 ? '#B45309' : count === 1 ? '#1E1B16' : '#A8A29E';
        ctx.font = '800 13px Vazirmatn, Tahoma, sans-serif';
        ctx.fillText(count > 0 ? toPersianDigits(count) : '—', col.cx, y + summaryRowH / 2);
      }
    }
    y += summaryRowH;
  }

  // نوار عمودی تاریخ سمت راست (ادغام‌شده در کل ارتفاع جدول)
  const fullTableH = tableHeaderH + bodyH + summaryRowH;
  ctx.fillStyle = '#D4A838';
  ctx.fillRect(tRight - dateStripW, tTop, dateStripW, fullTableH);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#1A160D';
  ctx.font = '900 16px Vazirmatn, Tahoma, sans-serif';
  ctx.fillText(data.dayName || '', tRight - dateStripW / 2, tTop + fullTableH / 2 - 12);
  ctx.font = '800 13px Vazirmatn, Tahoma, sans-serif';
  ctx.fillText(data.jalaliDateNumeric, tRight - dateStripW / 2, tTop + fullTableH / 2 + 12);

  // کادر بیرونی جدول
  ctx.strokeStyle = '#9C7821';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(tLeft, tTop, tW, fullTableH);

  // پاورقی
  const fY = tTop + fullTableH + 22;
  ctx.textAlign = 'right';
  ctx.fillStyle = '#6B665C';
  ctx.font = '600 12px Vazirmatn, Tahoma, sans-serif';
  const issuer = issuerName ? `تنظیم‌کننده: ${getDisplayName(issuerName)}` : 'واحد برنامه‌ریزی و کنترل کیفیت';
  ctx.fillText(`${issuer}  •  گالری طلایی`, tRight, fY);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#8C8578';
  ctx.font = '500 11.5px Vazirmatn, Tahoma, sans-serif';
  ctx.fillText('سامانه‌ی عملیات فنی گالری طلایی | talaei.ir', tLeft, fY);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('تولید تصویر ناموفق بود.'));
    }, 'image/png');
  });
}
