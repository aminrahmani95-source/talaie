import type { Project, StuckIncident, Ticket, User } from '../types';
import type { ClientLetterSource } from './clientLetter';
import { formatToPersianDateString } from './jalali';
import { ISSUE_CATEGORY_LABELS } from './sla';

const TICKET_TYPE_LABEL: Record<string, string> = {
  DEFICIENCY_FABRIC: 'کسری یا خرابی پارچه',
  DAMAGED_HARDWARE: 'خرابی یراق‌آلات یا موتور',
  WALL_ISSUE: 'مشکل زیرسازی و دیوار',
  MEASUREMENT_MISMATCH: 'مغایرت ابعاد',
  CUSTOMER_ABSENT: 'عدم حضور کارفرما',
  OTHER: '',
};

const STUCK_LABEL: Record<string, string> = {
  FABRIC_SHORTAGE: 'کسری پارچه',
  FABRIC_DEFECT: 'عیب در پارچه',
  HARDWARE_SHORTAGE: 'کسری یراق یا براکت',
  MEASUREMENT_MISMATCH: 'مغایرت ابعاد پنجره با ابعاد اندازه‌گیری‌شده',
  DRYWALL_SUBSTRUCTURE_ISSUE: 'آماده نبودن زیرسازی (کناف/قوطی) محل نصب',
  POWER_FAILURE: 'آماده نبودن برق محل نصب موتور',
  OTHER: '',
};

const persianDate = (iso?: string) => {
  if (!iso) return undefined;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? undefined : formatToPersianDateString(d);
};

export function letterSourceFromTicket(t: Ticket, project?: Project | null): ClientLetterSource {
  const categoryLabel = t.category ? ISSUE_CATEGORY_LABELS[t.category] : TICKET_TYPE_LABEL[t.type] || undefined;
  return {
    key: `ticket-${t.id}`,
    kind: 'TICKET',
    projectCode: t.projectCode || project?.code,
    projectTitle: project?.title || t.projectTitle,
    customerName: project?.customerName,
    address: project?.address,
    categoryLabel: categoryLabel || undefined,
    categoryCode: t.category || t.type,
    description: [t.description, t.isBlocking && t.blockingReason && t.blockingReason !== t.description ? t.blockingReason : '']
      .filter(Boolean)
      .join('\n'),
    reportedDate: persianDate(t.createdAt),
    photos: t.photos || [],
  };
}

export function letterSourceFromStuck(project: Project, inc?: StuckIncident | null): ClientLetterSource {
  return {
    key: `stuck-${project.id}-${inc?.id || 'latest'}`,
    kind: 'STUCK',
    projectCode: project.code,
    projectTitle: project.title,
    customerName: project.customerName,
    address: project.address,
    categoryLabel: (inc?.category && STUCK_LABEL[inc.category]) || undefined,
    categoryCode: inc?.category,
    description: inc?.description,
    reportedDate: persianDate(inc?.stuckAt),
    photos: inc?.photos || [],
  };
}

export const ROLE_TITLE_FOR_LETTER: Partial<Record<User['role'], string>> = {
  QC_MANAGER: 'مدیر فنی و کنترل کیفیت',
  SCHEDULING_COORDINATOR: 'مسئول هماهنگی و زمان‌بندی',
  CEO: 'مدیرعامل',
};
