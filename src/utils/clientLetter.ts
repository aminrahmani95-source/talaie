/**
 * نامه‌ی رسمی «ارجاع به کارفرما»: وقتی مشکل سر کار (تیکت یا توقف) بر عهده‌ی کارفرماست
 * (آماده نبودن فضا، کناف، برق، ابعاد ساختمان و …)، متن پیش‌نویس نامه از روی همان مورد ساخته می‌شود.
 * همه‌ی بخش‌ها بعداً در فرم قابل ویرایش‌اند؛ این‌جا فقط پیش‌نویس اولیه است.
 */
/** رقم‌های فارسی برای نامه‌ی رسمی (برنامه در صفحه‌ها رقم لاتین نشان می‌دهد) */
export function faDigits(v: string | number | null | undefined): string {
  return String(v ?? '').replace(/[0-9]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
}
const toPersianDigits = faDigits;

export interface ClientLetterSource {
  /** شناسه‌ی یکتا برای ذخیره‌ی پیش‌نویس (تیکت یا مورد توقف) */
  key: string;
  kind: 'TICKET' | 'STUCK';
  projectCode?: string;
  projectTitle?: string;
  customerName?: string;
  address?: string;
  /** عنوان دسته‌ی مشکل (مثلاً «عدم آمادگی بستر ساختمان») */
  categoryLabel?: string;
  /** کد دسته برای پیشنهاد اقدامات */
  categoryCode?: string;
  description?: string;
  /** تاریخ شمسی مراجعه/ثبت مشکل، مثلاً ۱۴۰۵/۰۹/۱۵ */
  reportedDate?: string;
  photos?: string[];
}

export interface ClientLetterDraft {
  letterNo: string;
  date: string;
  recipient: string;
  recipientAddress: string;
  subject: string;
  intro: string;
  issue: string;
  actions: string;
  deadline: string;
  closing: string;
  signerName: string;
  signerTitle: string;
  includePhotos: boolean;
}

const SITE_ACTIONS = [
  'آماده‌سازی و تکمیل زیرسازی (کناف، قوطی یا چوب) در محل نصب، مطابق ابعاد اعلام‌شده',
  'تکمیل کارهای ساختمانی، رنگ و نظافت محل پیش از مراجعه‌ی مجدد اکیپ',
];
const POWER_ACTIONS = ['تأمین و سیم‌کشی برق (پریز یا سیم آزاد) در محل نصب موتور، توسط برق‌کار ساختمان'];
const MEASURE_ACTIONS = [
  'اعلام هرگونه تغییر در ابعاد پنجره یا دیوار پس از اندازه‌گیری',
  'هماهنگی برای بازدید و اندازه‌گیری مجدد توسط کارشناس گالری طلایی',
];
const ABSENT_ACTIONS = ['حضور کارفرما یا نماینده‌ی ایشان در محل در زمان هماهنگ‌شده و فراهم بودن دسترسی به محل نصب'];
const GENERIC_ACTIONS = ['رفع موارد یادشده در شرح بالا', 'اعلام آمادگی محل به گالری طلایی پس از رفع موارد'];

/** اقدامات پیشنهادی بر اساس نوع مشکل؛ اگر نوع مشخص نباشد، از روی متن حدس زده می‌شود */
export function suggestClientActions(categoryCode?: string, description?: string): string[] {
  const code = (categoryCode || '').toUpperCase();
  const text = description || '';
  const set: string[] = [];
  const add = (xs: string[]) => xs.forEach((x) => !set.includes(x) && set.push(x));
  if (['SITE_NOT_READY', 'WALL_ISSUE', 'DRYWALL_SUBSTRUCTURE_ISSUE'].includes(code) || /کناف|زیرسازی|دیوار|سقف|گچ|بنایی|رنگ/.test(text)) {
    add(SITE_ACTIONS);
  }
  if (code === 'POWER_FAILURE' || /برق|سیم|پریز|موتور/.test(text)) add(POWER_ACTIONS);
  if (['MEASUREMENT_MISMATCH', 'MEASUREMENT_ERROR'].includes(code) || /ابعاد|اندازه|مغایرت/.test(text)) add(MEASURE_ACTIONS);
  if (code === 'CUSTOMER_ABSENT' || /حضور|در دسترس نبود|کلید/.test(text)) add(ABSENT_ACTIONS);
  if (set.length === 0) add(GENERIC_ACTIONS);
  return set;
}

export function buildClientLetterDraft(
  src: ClientLetterSource,
  opts: { today: string; signerName?: string; signerTitle?: string }
): ClientLetterDraft {
  const year = (opts.today || '').slice(0, 4);
  const shortKey = src.key.replace(/[^A-Za-z0-9]/g, '').slice(-4).toUpperCase();
  const letterNo = toPersianDigits(['GT', year, src.projectCode?.replace(/^PRJ-?/i, '') || '', shortKey].filter(Boolean).join('/'));
  const customer = (src.customerName || '').trim();
  const where = src.address ? ` به نشانی ${src.address}` : '';
  const project = src.projectTitle ? `«${src.projectTitle}»` : 'شما';
  const when = src.reportedDate ? `در تاریخ ${toPersianDigits(src.reportedDate)} ` : '';
  return {
    letterNo,
    date: toPersianDigits(opts.today),
    recipient: customer ? `جناب آقای / سرکار خانم ${customer}` : 'کارفرمای محترم',
    recipientAddress: src.address || '',
    subject: `اعلام موارد نیازمند اقدام کارفرما جهت ادامه‌ی نصب${src.projectCode ? ` — پروژه‌ی ${src.projectCode}` : ''}`,
    intro:
      `با سلام و احترام،\n` +
      `به استحضار می‌رساند ${when}اکیپ نصب گالری طلایی جهت اجرای پروژه‌ی ${project}${where} در محل حاضر شد. ` +
      `در این مراجعه موارد زیر مشاهده گردید که رفع آن‌ها بر عهده‌ی کارفرمای محترم است و تا رفع آن‌ها ادامه‌ی عملیات نصب امکان‌پذیر نیست:`,
    issue: [src.categoryLabel ? `${src.categoryLabel.replace(/^\d+\.\s*/, '')}:` : '', (src.description || '').trim()]
      .filter(Boolean)
      .join(' '),
    actions: suggestClientActions(src.categoryCode, src.description).join('\n'),
    deadline: '',
    closing:
      'خواهشمند است پس از انجام موارد فوق، مراتب را به این مجموعه اعلام فرمایید تا زمان مراجعه‌ی مجدد اکیپ هماهنگ گردد. ' +
      'بدیهی است زمان‌بندی نصب پس از اعلام آمادگی محل به‌روزرسانی خواهد شد و هزینه‌ی مراجعه‌های اضافی ناشی از آماده نبودن محل، طبق قرارداد قابل محاسبه است.\n' +
      'با سپاس از همکاری شما',
    signerName: opts.signerName || '',
    signerTitle: opts.signerTitle || 'مدیر فنی و کنترل کیفیت',
    includePhotos: (src.photos || []).length > 0,
  };
}

/** فهرست اقدامات: هر خط یک مورد؛ خط‌های خالی و شماره‌گذاری دستی حذف می‌شوند */
export function splitActions(actions: string): string[] {
  return actions
    .split('\n')
    .map((l) => l.replace(/^\s*([-•*]|[0-9۰-۹]+[.)-])\s*/, '').trim())
    .filter(Boolean);
}

const DRAFT_KEY = (key: string) => `talaie_client_letter_${key}`;

export function loadLetterDraft(key: string): ClientLetterDraft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY(key));
    return raw ? (JSON.parse(raw) as ClientLetterDraft) : null;
  } catch {
    return null;
  }
}

export function saveLetterDraft(key: string, draft: ClientLetterDraft): void {
  try {
    localStorage.setItem(DRAFT_KEY(key), JSON.stringify(draft));
  } catch {
    // حافظه‌ی مرورگر در دسترس نیست؛ پیش‌نویس فقط تا بستن پنجره می‌ماند
  }
}

export function clearLetterDraft(key: string): void {
  try {
    localStorage.removeItem(DRAFT_KEY(key));
  } catch {
    /* ignore */
  }
}

/** متن کوتاه برای «اقدام انجام‌شده» / تاریخچه، وقتی مورد با نامه به کارفرما ارجاع می‌شود */
export function referralSummary(d: Pick<ClientLetterDraft, 'letterNo' | 'date' | 'actions' | 'deadline'>): string {
  const acts = splitActions(d.actions);
  return [
    `ارجاع به کارفرما با نامه‌ی شماره ${d.letterNo} مورخ ${d.date}؛ رفع موارد بر عهده‌ی کارفرماست.`,
    acts.length ? `اقدامات کارفرما: ${acts.join('؛ ')}.` : '',
    d.deadline?.trim() ? `مهلت: ${d.deadline.trim()}.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}
