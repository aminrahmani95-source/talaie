/**
 * منطق مرکزی، استخراج، فیلتر، و خروجی‌های رسمی (PNG سه‌برابر HD، چاپ/PDF و اکسل)
 * برای فرم ساده‌شده ۷ ستونی گزارش نصب سرپرست اکیپ.
 */
import type ExcelJSNs from 'exceljs';
import type {
  DailyLog,
  InstallationReportData,
  InstallationReportProjectType,
  InstallationReportStatus,
  Project,
} from '../types';
import { LOGO_GOLD } from '../assets/logo';
import { formatJalali, formatJalaliDateTime, localDateKey, toEnglishDigits, toPersianDigits } from './jalali';
import { getMultiDayProgress, getProjectScheduleDays, isProjectMultiDay } from './multiDay';
import { getDisplayName } from './technicianName';

type Workbook = ExcelJSNs.Workbook;
type ExcelModule = typeof ExcelJSNs;

export const INSTALLATION_REPORT_STATUS_LABELS: Record<InstallationReportStatus, string> = {
  COMPLETED: 'تمام شد',
  CONTINUING: 'ادامه دارد',
  STOPPED: 'متوقف شد',
};

export const INSTALLATION_REPORT_TYPE_LABELS: Record<InstallationReportProjectType, string> = {
  NORMAL: 'عادی',
  CORRECTIVE: 'اصلاحی',
  COMPLEMENTARY: 'تکمیلی',
};

export const INSTALLATION_ITEM_PRESETS: string[] = [
  'ریل و پرده',
  'شید',
  'تور و حریر',
  'دکور و والان',
  'موتور و برقی',
  'لوازم جانبی',
];

export const SEVEN_REPORT_HEADERS = [
  'آیتم نصب شده',
  'اقدامات انجام شده',
  'مشکلات پروژه',
  'موارد جا مانده در پروژه',
  'اقدامات بعدی پروژه',
  'وضعیت پروژه',
  'نوع پروژه',
] as const;

export interface InstallationReportRow {
  id: string;
  projectId: string;
  projectCode: string;
  projectTitle: string;
  customerName: string;
  teamName: string;
  teamKey: string;
  date: string; // YYYY-MM-DD
  dateJalali: string;
  byUserName: string;
  createdAt: string;
  report: InstallationReportData;
  photosCount: number;
}

/** پیشنهاد هوشمند «آیتم نصب‌شده» از روی مشخصات پروژه برای کم‌کردن تایپ سرپرست */
export function buildDefaultInstalledItem(project: Project): string {
  const parts: string[] = [];
  const hasRail = (project.railCount || 0) > 0;
  const hasCurtain = (project.curtainPanels || 0) > 0;
  const hasShade = (project.shadePanels || 0) > 0;

  if (hasRail && hasCurtain) {
    parts.push('ریل و پرده');
  } else {
    if (hasRail) parts.push('ریل');
    if (hasCurtain) parts.push('پرده');
  }
  if (hasShade) parts.push('شید');
  if (project.mechanismType && /موتور|برقی|سامفی/i.test(project.mechanismType)) {
    parts.push('موتور و برقی');
  }
  return parts.join(' و ') || '';
}

/** پیشنهاد نوع پروژه بر اساس سابقه پروژه */
export function buildDefaultProjectType(project: Project): InstallationReportProjectType {
  if (project.qcStatus === 'REJECTED' || /اصلاحی|رفع ایراد/i.test(project.title || '')) {
    return 'CORRECTIVE';
  }
  if ((project.currentPhase || 1) > 1 || /تکمیلی/i.test(project.title || '')) {
    return 'COMPLEMENTARY';
  }
  return 'NORMAL';
}

export interface MultiDayReportContext {
  isMultiDay: boolean;
  isBeforeFinalDay: boolean;
  currentDayIndex: number;
  totalDays: number;
  remainingDaysAfterToday: number;
  defaultStatus: InstallationReportStatus;
}

/**
 * تشخیص روز جاری در پروژه‌های چندروزه برای انتخاب پیش‌فرض هوشمند «ادامه دارد»
 * و جلوگیری از بسته شدن اشتباهی کل پروژه در روز اول.
 */
export function getMultiDayReportContext(
  project: Project,
  todayKey: string = localDateKey()
): MultiDayReportContext {
  const multi = isProjectMultiDay(project);
  if (!multi) {
    return {
      isMultiDay: false,
      isBeforeFinalDay: false,
      currentDayIndex: 1,
      totalDays: 1,
      remainingDaysAfterToday: 0,
      defaultStatus: 'COMPLETED',
    };
  }

  const days = getProjectScheduleDays(project);
  const progress = getMultiDayProgress(project, todayKey);
  const totalDays = Math.max(2, progress?.totalDays || days.length || 2);
  const currentDayIndex = Math.min(totalDays, Math.max(1, progress?.currentDay || 1));
  const lastDay = days.length > 0 ? days[days.length - 1] : (project.endDate || project.scheduledDate);
  const normalizedLast = (lastDay || '').replace(/\//g, '-').slice(0, 10);
  const isBeforeFinalDay = Boolean(normalizedLast && todayKey < normalizedLast);
  const remainingDaysAfterToday = isBeforeFinalDay
    ? Math.max(1, days.filter((d) => d > todayKey).length || totalDays - currentDayIndex)
    : 0;

  return {
    isMultiDay: true,
    isBeforeFinalDay,
    currentDayIndex,
    totalDays,
    remainingDaysAfterToday,
    defaultStatus: isBeforeFinalDay ? 'CONTINUING' : 'COMPLETED',
  };
}

/** خلاصه متنی خوانا برای فیلد completionNotes (سازگاری با بخش‌های قدیمی و QC) */
export function formatInstallationReportSummary(report: InstallationReportData): string {
  const lines = [
    ...(report.unitOrFloor?.trim() ? [`طبقه / واحد: ${report.unitOrFloor.trim()}`] : []),
    `آیتم نصب‌شده: ${report.installedItem.trim() || '-'}`,
    `اقدامات انجام‌شده: ${report.actionsTaken.trim() || '-'}`,
  ];
  if (report.projectIssues.trim() && report.projectIssues.trim() !== '-') {
    lines.push(`مشکلات پروژه: ${report.projectIssues.trim()}`);
  }
  if (report.leftoverItems.trim() && report.leftoverItems.trim() !== '-') {
    lines.push(`موارد جا مانده: ${report.leftoverItems.trim()}`);
  }
  if (report.nextActions.trim() && report.nextActions.trim() !== '-') {
    lines.push(`اقدامات بعدی: ${report.nextActions.trim()}`);
  }
  lines.push(
    `وضعیت: ${INSTALLATION_REPORT_STATUS_LABELS[report.reportStatus]} | نوع: ${INSTALLATION_REPORT_TYPE_LABELS[report.projectType]}`
  );
  return lines.join('\n');
}

/** استخراج همه گزارش‌های نصب ۷ ستونی یک پروژه (از جدیدترین یا به ترتیب روز) */
export function extractProjectInstallationReports(project: Project): InstallationReportRow[] {
  const logs: DailyLog[] = Array.isArray(project.dailyLogs) ? project.dailyLogs : [];
  const rows: InstallationReportRow[] = [];

  for (const log of logs) {
    if (!log?.installationReport) continue;
    const dateKey = (log.date || '').replace(/\//g, '-').slice(0, 10) || localDateKey();
    rows.push({
      id: log.id || `${project.id}-${dateKey}-${rows.length}`,
      projectId: project.id,
      projectCode: project.code || '',
      projectTitle: project.title || project.customerName || 'بدون عنوان',
      customerName: project.customerName || '',
      teamName: project.assignedTeamName || 'بدون اکیپ',
      teamKey: project.assignedTeamId || project.assignedTeamName || 'UNASSIGNED',
      date: dateKey,
      dateJalali: toPersianDigits(formatJalali(dateKey)),
      byUserName: getDisplayName(log.byUserName || ''),
      createdAt: log.createdAt || '',
      report: {
        unitOrFloor: log.installationReport.unitOrFloor?.trim() || undefined,
        installedItem: log.installationReport.installedItem || '-',
        actionsTaken: log.installationReport.actionsTaken || '-',
        projectIssues: log.installationReport.projectIssues || '-',
        leftoverItems: log.installationReport.leftoverItems || '-',
        nextActions: log.installationReport.nextActions || '-',
        reportStatus: log.installationReport.reportStatus || 'COMPLETED',
        projectType: log.installationReport.projectType || 'NORMAL',
      },
      photosCount: (log.photos || []).filter(Boolean).length,
    });
  }

  return rows.sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.createdAt || '').localeCompare(b.createdAt || ''));
}

export interface GroupReportFilter {
  dateMode: 'SINGLE' | 'RANGE' | 'ALL';
  singleDate?: string;
  dateFrom?: string;
  dateTo?: string;
  teamKey?: string;
  query?: string;
}

/** استخراج و فیلتر گزارش‌های نصب گروهی از میان همه پروژه‌ها */
export function buildGroupInstallationReportRows(
  projects: Project[],
  filter: GroupReportFilter
): InstallationReportRow[] {
  const q = (filter.query || '').trim().toLowerCase();
  const rows: InstallationReportRow[] = [];

  for (const project of projects) {
    const projRows = extractProjectInstallationReports(project);
    for (const r of projRows) {
      if (filter.dateMode === 'SINGLE' && filter.singleDate && r.date !== filter.singleDate) {
        continue;
      }
      if (filter.dateMode === 'RANGE') {
        if (filter.dateFrom && r.date < filter.dateFrom) continue;
        if (filter.dateTo && r.date > filter.dateTo) continue;
      }
      if (filter.teamKey && filter.teamKey !== 'ALL' && r.teamKey !== filter.teamKey) {
        continue;
      }
      if (q) {
        const hay = [
          r.projectCode,
          r.projectTitle,
          r.customerName,
          r.teamName,
          r.byUserName,
          r.report.installedItem,
          r.report.actionsTaken,
          r.report.projectIssues,
          r.report.nextActions,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) continue;
      }
      rows.push(r);
    }
  }

  // جدیدترین تاریخ‌ها بالاتر
  return rows.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));
}

// ===========================================================================
// 1. خروجی اکسل واقعی (.xlsx) با exceljs — راست‌به‌چپ و قالب‌بندی تمیز
// ===========================================================================
const FONT = 'Tahoma';
const GOLD = 'FFC5A059';
const DARK = 'FF1F2937';
const BORDER = { style: 'thin' as const, color: { argb: 'FFD1D5DB' } };
const ALL_BORDERS = { top: BORDER, left: BORDER, bottom: BORDER, right: BORDER };

const STATUS_EXCEL_FILL: Record<InstallationReportStatus, { bg: string; fg: string }> = {
  COMPLETED: { bg: 'FFD1FAE5', fg: 'FF065F46' },
  CONTINUING: { bg: 'FFDBEAFE', fg: 'FF1E40AF' },
  STOPPED: { bg: 'FFFEE2E2', fg: 'FF991B1B' },
};

const latin = (v: unknown): string => (v === undefined || v === null ? '' : toEnglishDigits(String(v)));

export function buildInstallationReportWorkbook(
  ExcelJS: ExcelModule,
  opts: {
    mode: 'single' | 'group';
    title: string;
    subtitle: string;
    rows: InstallationReportRow[];
  }
): Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'گالری طلایی';
  wb.created = new Date();

  const headers =
    opts.mode === 'group'
      ? ['ردیف', 'پروژه', 'تاریخ و اکیپ', ...SEVEN_REPORT_HEADERS]
      : ['تاریخ', ...SEVEN_REPORT_HEADERS];

  const colWidths =
    opts.mode === 'group'
      ? [7, 24, 18, 18, 36, 30, 22, 30, 14, 12]
      : [14, 18, 38, 32, 22, 32, 14, 12];

  const ws = wb.addWorksheet('گزارش نصب', {
    views: [{ rightToLeft: true, state: 'frozen', ySplit: 4, xSplit: 0 }],
    properties: { defaultRowHeight: 24 },
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 },
  });

  const span = headers.length;

  // ردیف عنوان
  ws.mergeCells(1, 1, 1, span);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = opts.title;
  titleCell.font = { name: FONT, size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: DARK } };
  titleCell.alignment = { horizontal: 'right', vertical: 'middle', readingOrder: 'rtl' };
  ws.getRow(1).height = 30;

  // زیرعنوان
  ws.mergeCells(2, 1, 2, span);
  const subCell = ws.getCell(2, 1);
  subCell.value = latin(opts.subtitle);
  subCell.font = { name: FONT, size: 10, color: { argb: 'FF4B5563' } };
  subCell.alignment = { horizontal: 'right', vertical: 'middle', readingOrder: 'rtl' };
  subCell.border = { bottom: { style: 'medium', color: { argb: GOLD } } };
  ws.getRow(2).height = 22;

  ws.getRow(3).height = 8;

  // سربرگ جدول
  const hRow = ws.getRow(4);
  headers.forEach((h, idx) => {
    const c = hRow.getCell(idx + 1);
    c.value = h;
    c.font = { name: FONT, size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: DARK } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true, readingOrder: 'rtl' };
    c.border = ALL_BORDERS;
  });
  hRow.height = 28;

  // ردیف‌های داده
  opts.rows.forEach((row, idx) => {
    const values =
      opts.mode === 'group'
        ? [
            idx + 1,
            `${row.projectTitle}${row.projectCode ? ` (${row.projectCode})` : ''}`,
            `${latin(row.dateJalali)}\n${row.teamName}${row.byUserName ? ` · ${row.byUserName}` : ''}`,
            row.report.unitOrFloor
              ? `${row.report.installedItem || '-'}\n(${row.report.unitOrFloor})`
              : row.report.installedItem || '-',
            row.report.actionsTaken || '-',
            row.report.projectIssues || '-',
            row.report.leftoverItems || '-',
            row.report.nextActions || '-',
            INSTALLATION_REPORT_STATUS_LABELS[row.report.reportStatus],
            INSTALLATION_REPORT_TYPE_LABELS[row.report.projectType],
          ]
        : [
            `${latin(row.dateJalali)}${row.byUserName ? `\n${row.byUserName}` : ''}`,
            row.report.unitOrFloor
              ? `${row.report.installedItem || '-'}\n(${row.report.unitOrFloor})`
              : row.report.installedItem || '-',
            row.report.actionsTaken || '-',
            row.report.projectIssues || '-',
            row.report.leftoverItems || '-',
            row.report.nextActions || '-',
            INSTALLATION_REPORT_STATUS_LABELS[row.report.reportStatus],
            INSTALLATION_REPORT_TYPE_LABELS[row.report.projectType],
          ];

    const excelRow = ws.getRow(5 + idx);
    const statusColIndex = headers.length - 1; // ستون «وضعیت پروژه»
    const statusStyle = STATUS_EXCEL_FILL[row.report.reportStatus];

    values.forEach((val, colIdx) => {
      const cell = excelRow.getCell(colIdx + 1);
      cell.value = val;
      cell.border = ALL_BORDERS;
      const isCenter =
        (opts.mode === 'group' && colIdx === 0) ||
        colIdx === statusColIndex - 1 ||
        colIdx === statusColIndex;
      cell.alignment = {
        horizontal: isCenter ? 'center' : 'right',
        vertical: 'top',
        wrapText: true,
        readingOrder: 'rtl',
      };
      if (colIdx === statusColIndex - 1) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: statusStyle.bg } };
        cell.font = { name: FONT, size: 10, bold: true, color: { argb: statusStyle.fg } };
      } else {
        if (idx % 2 === 1) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFAF8F3' } };
        }
        cell.font = { name: FONT, size: 10, color: { argb: 'FF111827' } };
      }
    });

    // ارتفاع پویا بر اساس طولانی‌ترین متن در ردیف
    const maxLen = Math.max(
      (row.report.actionsTaken || '').length,
      (row.report.projectIssues || '').length,
      (row.report.nextActions || '').length,
      (row.report.leftoverItems || '').length
    );
    const estLines = Math.max(2, Math.min(12, Math.ceil(maxLen / 34) + 1));
    excelRow.height = estLines * 17;
  });

  colWidths.forEach((w, i) => {
    ws.getColumn(i + 1).width = w;
  });

  ws.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: Math.max(4, 4 + opts.rows.length), column: span },
  };

  return wb;
}

// ===========================================================================
// 2. خروجی تصویر PNG سه‌برابر HD (آماده ارسال در واتساپ/تلگرام با لوگو)
// ===========================================================================
function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines = 14): string[] {
  const clean = (text || '').trim();
  if (!clean) return ['-'];
  const paragraphs = clean.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;
    const words = trimmed.split(/\s+/);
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
    if (lines.length >= maxLines) break;
  }
  return lines.length > 0 ? lines : ['-'];
}

export async function renderInstallationReportPng(opts: {
  mode: 'single' | 'group';
  title: string;
  subtitle: string;
  rows: InstallationReportRow[];
  issuerName?: string;
}): Promise<Blob> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore
    }
  }

  const fontStack = '"Vazirmatn", "Tahoma", "Segoe UI", sans-serif';
  const SCALE = 3;
  const W = opts.mode === 'group' ? 1680 : 1480;
  const PAD = 34;
  const INNER_W = W - PAD * 2;
  const HEADER_H = 112;
  const TABLE_HEAD_H = 52;
  const FOOTER_H = 44;

  // تعریف ستون‌ها از راست به چپ
  interface ColDef {
    label: string;
    weight: number;
    align: 'right' | 'center';
    getValue: (r: InstallationReportRow, idx: number) => string;
    isStatus?: boolean;
  }

  const cols: ColDef[] =
    opts.mode === 'group'
      ? [
          { label: '#', weight: 0.42, align: 'center', getValue: (_, i) => toPersianDigits(i + 1) },
          {
            label: 'پروژه / اکیپ',
            weight: 1.55,
            align: 'right',
            getValue: (r) => `${r.projectTitle}${r.projectCode ? ` (${r.projectCode})` : ''}\n${r.dateJalali} · ${r.teamName}`,
          },
          {
            label: 'آیتم نصب شده',
            weight: 1.15,
            align: 'right',
            getValue: (r) =>
              r.report.unitOrFloor
                ? `${r.report.installedItem || '-'}\n(${r.report.unitOrFloor})`
                : r.report.installedItem || '-',
          },
          { label: 'اقدامات انجام شده', weight: 2.3, align: 'right', getValue: (r) => r.report.actionsTaken || '-' },
          { label: 'مشکلات پروژه', weight: 1.85, align: 'right', getValue: (r) => r.report.projectIssues || '-' },
          { label: 'موارد جا مانده', weight: 1.35, align: 'right', getValue: (r) => r.report.leftoverItems || '-' },
          { label: 'اقدامات بعدی', weight: 1.85, align: 'right', getValue: (r) => r.report.nextActions || '-' },
          {
            label: 'وضعیت',
            weight: 0.85,
            align: 'center',
            isStatus: true,
            getValue: (r) => INSTALLATION_REPORT_STATUS_LABELS[r.report.reportStatus],
          },
          {
            label: 'نوع',
            weight: 0.72,
            align: 'center',
            getValue: (r) => INSTALLATION_REPORT_TYPE_LABELS[r.report.projectType],
          },
        ]
      : [
          {
            label: 'تاریخ / ثبت',
            weight: 0.95,
            align: 'center',
            getValue: (r) => `${r.dateJalali}${r.byUserName ? `\n${r.byUserName}` : ''}`,
          },
          {
            label: 'آیتم نصب شده',
            weight: 1.2,
            align: 'right',
            getValue: (r) =>
              r.report.unitOrFloor
                ? `${r.report.installedItem || '-'}\n(${r.report.unitOrFloor})`
                : r.report.installedItem || '-',
          },
          { label: 'اقدامات انجام شده', weight: 2.35, align: 'right', getValue: (r) => r.report.actionsTaken || '-' },
          { label: 'مشکلات پروژه', weight: 1.9, align: 'right', getValue: (r) => r.report.projectIssues || '-' },
          { label: 'موارد جا مانده', weight: 1.4, align: 'right', getValue: (r) => r.report.leftoverItems || '-' },
          { label: 'اقدامات بعدی', weight: 1.9, align: 'right', getValue: (r) => r.report.nextActions || '-' },
          {
            label: 'وضعیت',
            weight: 0.85,
            align: 'center',
            isStatus: true,
            getValue: (r) => INSTALLATION_REPORT_STATUS_LABELS[r.report.reportStatus],
          },
          {
            label: 'نوع',
            weight: 0.75,
            align: 'center',
            getValue: (r) => INSTALLATION_REPORT_TYPE_LABELS[r.report.projectType],
          },
        ];

  const totalWeight = cols.reduce((acc, c) => acc + c.weight, 0);
  const colWidths = cols.map((c) => Math.floor((INNER_W * c.weight) / totalWeight));
  // جبران خطای گردکردن روی آخرین ستون
  const widthDiff = INNER_W - colWidths.reduce((a, b) => a + b, 0);
  colWidths[colWidths.length - 1] += widthDiff;

  // محاسبه موقعیت X هر ستون در حالت RTL (ستون 0 سمت راست‌ترین است)
  const colRects: { x: number; w: number }[] = [];
  let cursorRight = PAD + INNER_W;
  for (const w of colWidths) {
    cursorRight -= w;
    colRects.push({ x: cursorRight, w });
  }

  // محاسبه‌ی ارتفاع هر ردیف با یک canvas موقت
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d')!;
  mctx.font = `500 14px ${fontStack}`;

  const LINE_H = 22;
  const CELL_PAD_X = 12;
  const CELL_PAD_Y = 12;

  const measuredRows = opts.rows.map((row, rIdx) => {
    const cellLines = cols.map((c, cIdx) => {
      const val = c.getValue(row, rIdx);
      return wrapTextLines(mctx, val, Math.max(40, colWidths[cIdx] - CELL_PAD_X * 2), 14);
    });
    const maxLines = Math.max(1, ...cellLines.map((l) => l.length));
    const height = Math.max(54, maxLines * LINE_H + CELL_PAD_Y * 2);
    return { row, cellLines, height };
  });

  const bodyHeight = measuredRows.reduce((s, r) => s + r.height, 0);
  const H = PAD + HEADER_H + 18 + TABLE_HEAD_H + Math.max(80, bodyHeight) + 18 + FOOTER_H + PAD;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(W * SCALE);
  canvas.height = Math.round(H * SCALE);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(SCALE, SCALE);
  ctx.direction = 'rtl';

  // پس‌زمینه کرم روشن تمیز
  ctx.fillStyle = '#FAF8F3';
  ctx.fillRect(0, 0, W, H);

  // هدر رسمی تیره + نوار طلایی
  const headerY = PAD;
  ctx.fillStyle = '#18181B';
  ctx.beginPath();
  ctx.roundRect(PAD, headerY, INNER_W, HEADER_H, 16);
  ctx.fill();

  ctx.fillStyle = '#C5A059';
  ctx.fillRect(PAD, headerY + HEADER_H - 5, INNER_W, 5);

  const logoImg = await loadImage(LOGO_GOLD);
  if (logoImg) {
    const logoH = 58;
    const logoW = (logoImg.width / Math.max(1, logoImg.height)) * logoH;
    ctx.drawImage(logoImg, PAD + INNER_W - 24 - logoW, headerY + (HEADER_H - 5 - logoH) / 2, logoW, logoH);
  }

  const titleRightX = PAD + INNER_W - (logoImg ? 132 : 28);
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#F5E6C4';
  ctx.font = `800 24px ${fontStack}`;
  ctx.fillText(opts.title, titleRightX, headerY + 38);

  ctx.fillStyle = '#D4D4D8';
  ctx.font = `500 14px ${fontStack}`;
  ctx.fillText(opts.subtitle, titleRightX, headerY + 74);

  // تعداد ردیف‌ها سمت چپ هدر
  ctx.textAlign = 'left';
  ctx.fillStyle = '#C5A059';
  ctx.font = `700 15px ${fontStack}`;
  ctx.fillText(`${toPersianDigits(opts.rows.length)} گزارش ثبت‌شده`, PAD + 26, headerY + 42);
  ctx.fillStyle = '#A1A1AA';
  ctx.font = `500 12.5px ${fontStack}`;
  ctx.fillText(`تاریخ صدور: ${formatJalaliDateTime(new Date())}`, PAD + 26, headerY + 74);

  // سربرگ جدول
  const tableTop = headerY + HEADER_H + 18;
  ctx.fillStyle = '#27272A';
  ctx.beginPath();
  ctx.roundRect(PAD, tableTop, INNER_W, TABLE_HEAD_H, [12, 12, 0, 0]);
  ctx.fill();

  ctx.font = `700 13.5px ${fontStack}`;
  ctx.fillStyle = '#F8F5EE';
  ctx.textBaseline = 'middle';
  cols.forEach((c, cIdx) => {
    const rect = colRects[cIdx];
    ctx.textAlign = 'center';
    ctx.fillText(c.label, rect.x + rect.w / 2, tableTop + TABLE_HEAD_H / 2);
    if (cIdx > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(rect.x + rect.w, tableTop + 8);
      ctx.lineTo(rect.x + rect.w, tableTop + TABLE_HEAD_H - 8);
      ctx.stroke();
    }
  });

  // بدنه جدول
  let y = tableTop + TABLE_HEAD_H;
  if (measuredRows.length === 0) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(PAD, y, INNER_W, 80);
    ctx.fillStyle = '#71717A';
    ctx.textAlign = 'center';
    ctx.font = `600 15px ${fontStack}`;
    ctx.fillText('هیچ گزارشی برای نمایش وجود ندارد.', PAD + INNER_W / 2, y + 40);
    y += 80;
  } else {
    measuredRows.forEach(({ row, cellLines, height }, rIdx) => {
      ctx.fillStyle = rIdx % 2 === 0 ? '#FFFFFF' : '#F6F3EC';
      ctx.fillRect(PAD, y, INNER_W, height);

      // خط جداکننده افقی
      ctx.strokeStyle = '#E4DEC9';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(PAD, y + height);
      ctx.lineTo(PAD + INNER_W, y + height);
      ctx.stroke();

      cols.forEach((c, cIdx) => {
        const rect = colRects[cIdx];
        const lines = cellLines[cIdx];

        if (cIdx > 0) {
          ctx.strokeStyle = '#EAE4D3';
          ctx.beginPath();
          ctx.moveTo(rect.x + rect.w, y);
          ctx.lineTo(rect.x + rect.w, y + height);
          ctx.stroke();
        }

        if (c.isStatus) {
          const pillColors =
            row.report.reportStatus === 'COMPLETED'
              ? { bg: '#DCFCE7', text: '#166534', border: '#86EFAC' }
              : row.report.reportStatus === 'STOPPED'
                ? { bg: '#FEE2E2', text: '#991B1B', border: '#FCA5A5' }
                : { bg: '#DBEAFE', text: '#1E40AF', border: '#93C5FD' };
          const pillW = Math.min(rect.w - 14, 96);
          const pillH = 28;
          const px = rect.x + (rect.w - pillW) / 2;
          const py = y + (height - pillH) / 2;
          ctx.fillStyle = pillColors.bg;
          ctx.strokeStyle = pillColors.border;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(px, py, pillW, pillH, 999);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = pillColors.text;
          ctx.font = `700 12.5px ${fontStack}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(lines[0] || '', rect.x + rect.w / 2, py + pillH / 2 + 1);
          return;
        }

        ctx.fillStyle = '#18181B';
        ctx.font = cIdx === 1 && opts.mode === 'group' ? `700 13.5px ${fontStack}` : `500 13.5px ${fontStack}`;
        ctx.textBaseline = 'top';
        if (c.align === 'center') {
          ctx.textAlign = 'center';
          const blockH = lines.length * LINE_H;
          const startY = y + Math.max(CELL_PAD_Y, (height - blockH) / 2);
          lines.forEach((line, li) => {
            ctx.fillText(line, rect.x + rect.w / 2, startY + li * LINE_H);
          });
        } else {
          ctx.textAlign = 'right';
          lines.forEach((line, li) => {
            if (cIdx === 1 && opts.mode === 'group' && li > 0) {
              ctx.fillStyle = '#52525B';
              ctx.font = `500 12px ${fontStack}`;
            }
            ctx.fillText(line, rect.x + rect.w - CELL_PAD_X, y + CELL_PAD_Y + li * LINE_H);
          });
        }
      });

      y += height;
    });
  }

  // کادر دور جدول
  ctx.strokeStyle = '#D6CEB8';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.roundRect(PAD, tableTop, INNER_W, y - tableTop, 12);
  ctx.stroke();

  // فوتر
  const footerY = y + 18;
  ctx.fillStyle = '#71717A';
  ctx.font = `500 12.5px ${fontStack}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  ctx.fillText('گالری پرده و دکوراسیون طلایی — سامانه مدیریت نصب و کنترل کیفیت', PAD + INNER_W, footerY + FOOTER_H / 2);
  if (opts.issuerName) {
    ctx.textAlign = 'left';
    ctx.fillText(`تهیه‌کننده: ${getDisplayName(opts.issuerName)}`, PAD, footerY + FOOTER_H / 2);
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('تولید تصویر گزارش ناموفق بود.'));
    }, 'image/png');
  });
}

// ===========================================================================
// 3. چاپ / PDF مستقیم با سربرگ رسمی گالری طلایی
// ===========================================================================
function esc(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function printInstallationReportHtml(opts: {
  mode: 'single' | 'group';
  title: string;
  subtitle: string;
  rows: InstallationReportRow[];
  issuerName?: string;
}): boolean {
  const win = window.open('', '_blank', 'width=1200,height=820');
  if (!win) return false;

  const headers =
    opts.mode === 'group'
      ? ['#', 'پروژه / اکیپ', ...SEVEN_REPORT_HEADERS]
      : ['تاریخ', ...SEVEN_REPORT_HEADERS];

  const rowsHtml = opts.rows
    .map((r, idx) => {
      const statusCls =
        r.report.reportStatus === 'COMPLETED'
          ? 'st-ok'
          : r.report.reportStatus === 'STOPPED'
            ? 'st-bad'
            : 'st-cont';
      const firstCols =
        opts.mode === 'group'
          ? `<td class="c">${esc(toPersianDigits(idx + 1))}</td>
             <td><strong>${esc(r.projectTitle)}</strong>${r.projectCode ? ` <span class="muted">(${esc(r.projectCode)})</span>` : ''}<div class="muted">${esc(r.dateJalali)} · ${esc(r.teamName)}</div></td>`
          : `<td class="c"><strong>${esc(r.dateJalali)}</strong>${r.byUserName ? `<div class="muted">${esc(r.byUserName)}</div>` : ''}</td>`;

      return `<tr>
        ${firstCols}
        <td>${esc(r.report.installedItem || '-')}${r.report.unitOrFloor ? `<div class="muted">${esc(r.report.unitOrFloor)}</div>` : ''}</td>
        <td class="pre">${esc(r.report.actionsTaken || '-')}</td>
        <td class="pre">${esc(r.report.projectIssues || '-')}</td>
        <td class="pre">${esc(r.report.leftoverItems || '-')}</td>
        <td class="pre">${esc(r.report.nextActions || '-')}</td>
        <td class="c"><span class="pill ${statusCls}">${esc(INSTALLATION_REPORT_STATUS_LABELS[r.report.reportStatus])}</span></td>
        <td class="c">${esc(INSTALLATION_REPORT_TYPE_LABELS[r.report.projectType])}</td>
      </tr>`;
    })
    .join('');

  win.document.write(`<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>${esc(opts.title)}</title>
  <style>
    @page { size: A4 landscape; margin: 10mm; }
    * { box-sizing: border-box; }
    body { font-family: Vazirmatn, Tahoma, sans-serif; color: #18181b; background: #fff; margin: 0; font-size: 11px; line-height: 1.6; }
    .hdr { display: flex; justify-content: space-between; align-items: center; background: #18181b; color: #f8f5ee; padding: 14px 18px; border-radius: 10px; border-bottom: 4px solid #c5a059; margin-bottom: 14px; }
    .hdr-right { display: flex; align-items: center; gap: 12px; }
    .hdr img { height: 42px; width: auto; }
    .hdr h1 { margin: 0; font-size: 16px; color: #f5e6c4; }
    .hdr .sub { font-size: 11px; color: #d4d4d8; margin-top: 2px; }
    .hdr-left { text-align: left; font-size: 11px; color: #d4d4d8; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    th, td { border: 1px solid #d6ceb8; padding: 7px 8px; vertical-align: top; word-wrap: break-word; }
    th { background: #27272a; color: #fff; font-weight: 700; text-align: center; font-size: 10.5px; }
    tr:nth-child(even) td { background: #faf8f3; }
    .c { text-align: center; }
    .pre { white-space: pre-wrap; }
    .muted { color: #71717a; font-size: 10px; }
    .pill { display: inline-block; padding: 2px 8px; border-radius: 999px; font-weight: 700; font-size: 10px; }
    .st-ok { background: #dcfce7; color: #166534; }
    .st-cont { background: #dbeafe; color: #1e40af; }
    .st-bad { background: #fee2e2; color: #991b1b; }
    .ftr { margin-top: 10px; display: flex; justify-content: space-between; color: #71717a; font-size: 10px; }
    @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
  </style>
</head>
<body>
  <div class="hdr">
    <div class="hdr-right">
      <img src="${LOGO_GOLD}" alt="گالری طلایی" />
      <div>
        <h1>${esc(opts.title)}</h1>
        <div class="sub">${esc(opts.subtitle)}</div>
      </div>
    </div>
    <div class="hdr-left">
      <div>${esc(toPersianDigits(opts.rows.length))} گزارش</div>
      <div>صدور: ${esc(formatJalaliDateTime(new Date()))}</div>
    </div>
  </div>
  <table>
    <thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
    <tbody>${rowsHtml || `<tr><td colspan="${headers.length}" class="c">گزارشی ثبت نشده است.</td></tr>`}</tbody>
  </table>
  <div class="ftr">
    <span>گالری پرده و دکوراسیون طلایی</span>
    <span>${opts.issuerName ? `تهیه‌کننده: ${esc(getDisplayName(opts.issuerName))}` : ''}</span>
  </div>
  <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 250); };</script>
</body>
</html>`);
  win.document.close();
  return true;
}
