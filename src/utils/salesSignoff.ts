import type { CustomerAcceptanceRecord, Project, User } from '../types';

/**
 * پروژه‌های دولتی/اداری: اکیپ نصب کار را تمام می‌کند و امضای تحویل را کارشناس فروش
 * (معمولاً یک روز بعد) از کارفرما می‌گیرد. امضا برای بستن QC اجباری نیست.
 */

/** کلیدهایی که کارشناس فروش هنگام ثبت امضا تغییر می‌دهد (سرور هم همین را اجرا می‌کند، مایگریشن ۰۳۲) */
export const SALES_SIGNOFF_PATCH_KEYS = new Set([
  'customerAcceptance',
  'customerSignature',
  'customerSatisfaction',
  'representativeName',
  'representativeRole',
  'representativePhone',
  'updatedAt',
]);

/** این کار قرار است امضایش را کارشناس فروش بگیرد (چه هنوز گرفته باشد چه نه) */
export function isSalesSignoffProject(p: Pick<Project, 'handoverSigneeType' | 'salesSignoffRequired'>): boolean {
  return p.handoverSigneeType === 'SALES_REP_SIGNOFF' || Boolean(p.salesSignoffRequired);
}

/** نصب تمام شده و امضای کارفرما هنوز به دست کارشناس فروش ثبت نشده */
export function isAwaitingSalesSignoff(
  p: Pick<Project, 'status' | 'handoverSigneeType' | 'customerAcceptance' | 'customerSignature'>
): boolean {
  return (
    p.status === 'COMPLETED' &&
    p.handoverSigneeType === 'SALES_REP_SIGNOFF' &&
    p.customerAcceptance?.status !== 'ACCEPTED' &&
    !p.customerSignature
  );
}

/** امضا را کارشناس فروش گرفته است */
export function isSignedBySalesRep(p: Pick<Project, 'customerAcceptance'>): boolean {
  return p.customerAcceptance?.status === 'ACCEPTED' && Boolean(p.customerAcceptance.collectedBySalesRepName);
}

export interface SalesSignoffInput {
  signerName: string;
  signerRole: string;
  signerPhone?: string;
  /** امضای روی صفحه (data URL؛ صف ارسال آن را آپلود می‌کند) */
  signature: string;
  satisfaction?: number;
  notes?: string;
}

export function validateSalesSignoff(input: SalesSignoffInput): string | null {
  if (!input.signerName.trim()) return 'نام تحویل‌گیرنده را بنویسید.';
  if (!input.signerRole.trim()) return 'سمت تحویل‌گیرنده را بنویسید.';
  if (!input.signature) return 'امضای تحویل‌گیرنده روی صفحه ثبت نشده است.';
  return null;
}

/** پچ ثبت امضای کارفرما توسط کارشناس فروش — فقط با کلیدهای SALES_SIGNOFF_PATCH_KEYS */
export function buildSalesSignoffPatch(
  project: Pick<Project, 'customerAcceptance'>,
  input: SalesSignoffInput,
  user: Pick<User, 'id' | 'name'>,
  nowIso: string = new Date().toISOString()
): Partial<Project> {
  const acceptance: CustomerAcceptanceRecord = {
    ...(project.customerAcceptance || {}),
    status: 'ACCEPTED',
    representativeName: input.signerName.trim(),
    representativeRole: input.signerRole.trim(),
    representativePhone: input.signerPhone?.trim() || undefined,
    signature: input.signature,
    customerSatisfaction: input.satisfaction || undefined,
    notes: input.notes?.trim() || undefined,
    acceptedAt: nowIso,
    collectedBySalesRepId: user.id,
    collectedBySalesRepName: user.name,
  };
  // customerSignature first: the send queue uploads a signature once and names it by the first field it meets
  const patch: Partial<Project> = {
    customerSignature: input.signature,
    customerAcceptance: acceptance,
    representativeName: input.signerName.trim(),
    representativeRole: input.signerRole.trim(),
    representativePhone: input.signerPhone?.trim() || undefined,
    updatedAt: nowIso,
  };
  if (input.satisfaction) patch.customerSatisfaction = input.satisfaction;
  return patch;
}
