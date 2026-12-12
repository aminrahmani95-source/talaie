import type { Project, Ticket, User } from '../types';
import { getSlaDeadline } from './sla';
import { getDisplayName } from './technicianName';

/**
 * بازخورد یا ایراد کارفرما بعد از تحویل کار: کارشناس فروش از «پروژه‌های من» ثبت می‌کند،
 * به‌صورت تیکت باز به مدیریت می‌رسد و مدیریت رسیدگی می‌کند (رفع مستقیم، ارجاع به انبار،
 * نامه به کارفرما، یا اعزام اکیپ با مرحله‌ی جدید کار).
 */
export type SalesFeedbackKind = 'ISSUE' | 'SERVICE' | 'OPINION';

export const SALES_FEEDBACK_KINDS: { id: SalesFeedbackKind; label: string; hint: string }[] = [
  { id: 'ISSUE', label: 'ایراد یا خرابی', hint: 'مثلاً موتور کار نمی‌کند، پرده کج است، قطعه‌ای افتاده' },
  { id: 'SERVICE', label: 'درخواست سرویس یا تغییر', hint: 'مثلاً تنظیم مجدد، جابه‌جایی، اضافه کردن' },
  { id: 'OPINION', label: 'نظر و بازخورد', hint: 'رضایت یا گلایه‌ی کارفرما از کار یا رفتار اکیپ' },
];

export interface SalesFeedbackInput {
  kind: SalesFeedbackKind;
  description: string;
  urgent: boolean;
  photos: string[];
}

export function validateSalesFeedback(input: SalesFeedbackInput): string | null {
  if (input.description.trim().length < 5) return 'شرح بازخورد یا ایراد کارفرما را بنویسید.';
  return null;
}

export function buildSalesFeedbackTicket(
  project: Pick<Project, 'id' | 'code' | 'title' | 'assignedTeamId' | 'assignedTeamName'>,
  user: Pick<User, 'id' | 'name'>,
  input: SalesFeedbackInput,
  now: string = new Date().toISOString()
): Ticket {
  const kind = SALES_FEEDBACK_KINDS.find((k) => k.id === input.kind)?.label || 'بازخورد';
  const by = getDisplayName(user.name);
  return {
    id: `t-fb-${Date.now()}`,
    projectId: project.id,
    projectCode: project.code,
    projectTitle: project.title,
    authorId: user.id,
    authorName: by,
    type: 'OTHER',
    category: 'CLIENT_FEEDBACK',
    source: 'SALES_FEEDBACK',
    isBlocking: false,
    assignedTeamId: project.assignedTeamId,
    assignedTeamName: project.assignedTeamName,
    resolutionDeadline: getSlaDeadline(now),
    description: `${input.urgent ? '[فوری] ' : ''}${kind}: ${input.description.trim()}`,
    photos: input.photos,
    status: 'OPEN',
    createdAt: now,
    actionHistory: [
      {
        id: `act-${Date.now()}`,
        timestamp: now,
        action: 'CREATED',
        byUserId: user.id,
        byUserName: by,
        note: `ثبت ${kind} کارفرما توسط کارشناس فروش`,
      },
    ],
  };
}
