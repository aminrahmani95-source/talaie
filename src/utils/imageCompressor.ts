/**
 * Lightweight client-side image compressor for mobile field uploads.
 * Reduces 5MB-15MB smartphone photos to ~70KB-140KB,
 * preventing LocalStorage quota exceptions and speeding up cloud sync.
 *
 * HEIC/HEIF (default camera format on iPhones and on many Samsung phones) cannot be
 * decoded by Chrome/Android. Before this fix such photos were uploaded raw: 2-3MB each,
 * no preview on the phone and no picture for QC on a computer. They are now converted to
 * JPEG first (the converter is loaded only when a HEIC photo is actually picked).
 */

/** Formats every browser can show in an <img>. Anything else must be re-encoded. */
const WEB_SAFE_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif']);

import { reportClientError, describeError } from './errorReporter';

export class ImageFormatError extends Error {}

function readAsDataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target?.result as string);
    reader.onerror = () => reject(reader.error || new Error('read failed'));
    reader.readAsDataURL(blob);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('decode failed'));
    img.src = src;
  });
}

/** HEIC/HEIF by MIME, by extension, or by the `ftyp` brand in the file header (some pickers send an empty type). */
export async function looksLikeHeic(file: Blob & { name?: string }, explicitName?: string): Promise<boolean> {
  const type = (file.type || '').toLowerCase();
  if (type === 'image/heic' || type === 'image/heif' || type === 'image/heic-sequence' || type === 'image/heif-sequence') {
    return true;
  }
  if (/\.(heic|heif)$/i.test(explicitName || file.name || '')) return true;
  if (type && WEB_SAFE_TYPES.has(type)) return false;
  try {
    const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    const ftyp = String.fromCharCode(...head.slice(4, 8));
    const brand = String.fromCharCode(...head.slice(8, 12));
    return ftyp === 'ftyp' && /^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(brand);
  } catch {
    return false;
  }
}

/**
 * Android 10 Chrome PWA revokes temporary content:// URI permissions if a multi-file
 * picker loop awaits slow compression / lazy HEIC downloads on photo #1 before reading photo #2.
 * Call this IMMEDIATELY inside onChange to copy all selected files into RAM in parallel first.
 */
export async function snapshotImageFiles(files: FileList | File[]): Promise<File[]> {
  const list = Array.from(files);
  return Promise.all(
    list.map(async (f) => {
      try {
        const buf = await f.arrayBuffer();
        return new File([buf], f.name, { type: f.type, lastModified: f.lastModified });
      } catch {
        // Fall back to original File; compressImageFile will report a friendly NotReadableError if unreadable
        return f;
      }
    })
  );
}

async function heicToJpegBlob(file: Blob): Promise<Blob> {
  const { heicTo } = await import('heic-to');
  return heicTo({ blob: file, type: 'image/jpeg', quality: 0.9 });
}

/**
 * عکس را برای آپلود آماده می‌کند (تبدیل HEIC، کوچک کردن، JPEG). اگر نشد، خطا با مشخصات
 * فایل (نوع، حجم، پسوند) به‌طور خودکار برای مدیر گزارش می‌شود.
 */
export async function compressImageFile(
  file: File,
  maxWidthOrOptions: number | { maxWidth?: number; maxHeight?: number; quality?: number } = 1280,
  maxHeight = 1280,
  quality = 0.75
): Promise<string> {
  try {
    return await compressImageFileInner(file, maxWidthOrOptions, maxHeight, quality);
  } catch (err) {
    const d = describeError(err);
    reportClientError({
      context: 'PHOTO_PREPARE',
      message: d.message,
      details: {
        name: d.name,
        type: file?.type || '(empty)',
        kb: Math.round((file?.size || 0) / 1024),
        ext: ((file?.name || '').match(/\.([\w]+)$/) || [])[1] || '',
      },
    });
    throw err;
  }
}

async function compressImageFileInner(
  file: File,
  maxWidthOrOptions: number | { maxWidth?: number; maxHeight?: number; quality?: number },
  maxHeight: number,
  quality: number
): Promise<string> {
  let maxWidth = 1280;
  if (typeof maxWidthOrOptions === 'object') {
    maxWidth = maxWidthOrOptions.maxWidth ?? 1280;
    maxHeight = maxWidthOrOptions.maxHeight ?? 1280;
    quality = maxWidthOrOptions.quality ?? 0.75;
  } else {
    maxWidth = maxWidthOrOptions;
  }

  // SVG: keep as-is (vector, small, displayable)
  if (file.type === 'image/svg+xml') {
    return readAsDataURL(file);
  }

  let source: Blob = file;
  // On Android Chrome, reading bytes into an in-memory Blob immediately prevents the OS
  // from revoking temporary content:// URI permissions while lazy-loading the 3MB HEIC converter.
  try {
    const buf = await file.arrayBuffer();
    source = new Blob([buf], { type: file.type });
  } catch (readErr: any) {
    if (readErr?.name === 'NotReadableError') {
      throw new ImageFormatError(
        'دسترسی مرورگر به فایل عکس در حافظه‌ی گوشی قطع شد. لطفاً یک بار دیگر انتخاب کنید یا با دکمه‌ی «دوربین» عکس بگیرید.'
      );
    }
    source = file;
  }

  let img: HTMLImageElement | null = null;

  // Try native browser decoding FIRST (even for HEIC — iOS Safari decodes HEIC natively without downloading 3.2MB WASM)
  try {
    img = await loadImage(await readAsDataURL(source));
  } catch {
    img = null;
  }

  // Not decodable natively (HEIC on Chrome/Android, or an unknown camera format): convert via heic-to WASM.
  if (!img) {
    const isHeic = await looksLikeHeic(source, file.name);
    if (isHeic || !WEB_SAFE_TYPES.has((file.type || '').toLowerCase())) {
      try {
        source = await heicToJpegBlob(source);
        img = await loadImage(await readAsDataURL(source));
      } catch {
        img = null;
      }
    }
  }

  if (!img || !img.width || !img.height) {
    // Never upload unreadable or oversized raw files (> 2.5MB) that would OOM or fail on 3G
    try {
      if (WEB_SAFE_TYPES.has((file.type || '').toLowerCase()) && source.size <= 2_500_000) {
        return await readAsDataURL(source);
      }
    } catch {}
    throw new ImageFormatError(
      'این عکس با فرمتی ذخیره شده که قابل خواندن نیست. لطفاً با دکمه «دوربین» عکس بگیرید یا عکس دیگری انتخاب کنید.'
    );
  }

  let { width, height } = img;
  if (width > maxWidth || height > maxHeight) {
    if (width / height > maxWidth / maxHeight) {
      height = Math.round((height * maxWidth) / width);
      width = maxWidth;
    } else {
      width = Math.round((width * maxHeight) / height);
      height = maxHeight;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.width = 0;
    canvas.height = 0;
    return readAsDataURL(source);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  let output = canvas.toDataURL('image/jpeg', quality);
  // Keep mobile field uploads light (~<=180KB binary) so slow 3G/VPN connections don't drop mid-upload
  if (output.length > 245000 && quality > 0.58) {
    output = canvas.toDataURL('image/jpeg', 0.58);
  }
  // Release GPU/canvas backing store immediately (important on iOS Safari multi-photo uploads)
  canvas.width = 0;
  canvas.height = 0;

  // Reject empty canvas output ("data:,") caused by iOS Safari canvas memory exhaustion
  if (!output || output === 'data:,' || output.length < 100) {
    throw new ImageFormatError(
      'حافظه‌ی مرورگر برای پردازش این عکس پر شد. لطفاً یک عکس کوچک‌تر انتخاب کنید یا با دکمه‌ی «دوربین» عکس بگیرید.'
    );
  }
  return output;
}
