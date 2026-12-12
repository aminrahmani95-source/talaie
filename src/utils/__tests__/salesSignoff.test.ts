import { describe, it, expect } from 'vitest';
import type { Project, User } from '../../types';
import {
  buildSalesSignoffPatch,
  isAwaitingSalesSignoff,
  isSignedBySalesRep,
  SALES_SIGNOFF_PATCH_KEYS,
  validateSalesSignoff,
} from '../salesSignoff';
import { validateProjectPatchRoleGuards } from '../roleGuards';
import { getHandoverEvidence } from '../qcWorkflow';
import { computeNotificationEvents } from '../notificationRules';
import { buildProjectDetail } from '../projectDetail';

const salesRep: User = { id: 'u-s', name: 'نگار رستمی', role: 'SALES_REP', phone: '09120000006', active: true } as User;

const project = (over: Partial<Project> = {}): Project =>
  ({
    id: 'p1',
    code: 'PRJ-1',
    title: 'اداره‌ی آب',
    customerName: 'اداره‌ی آب',
    customerPhone: '',
    address: 'تهران',
    shadePanels: 10,
    curtainPanels: 0,
    scheduledTime: '09:00',
    scheduledDate: '2026-12-10',
    assignedTechnicianIds: [],
    isFullTools: true,
    toolsRequired: [],
    completionPhotos: ['projects/p1/a.jpg'],
    afterPhotos: ['projects/p1/a.jpg'],
    proposalImages: [],
    status: 'COMPLETED',
    qcStatus: 'PENDING',
    salesRepName: 'نگار رستمی',
    salesSignoffRequired: true,
    handoverSigneeType: 'SALES_REP_SIGNOFF',
    customerAcceptance: { status: 'PENDING_SALES' },
    completedAt: '2026-12-10T14:00:00.000Z',
    createdAt: '2026-12-01T08:00:00.000Z',
    updatedAt: '2026-12-10T14:00:00.000Z',
    ...over,
  }) as Project;

const input = { signerName: 'آقای محمدی', signerRole: 'مدیر اداره', signerPhone: '0912', signature: 'data:image/png;base64,AAA' };

describe('sales-rep signoff for government jobs', () => {
  it('a completed job handed to the sales rep waits for the signature; others do not', () => {
    expect(isAwaitingSalesSignoff(project())).toBe(true);
    expect(isAwaitingSalesSignoff(project({ status: 'IN_PROGRESS' }))).toBe(false);
    expect(isAwaitingSalesSignoff(project({ handoverSigneeType: 'RESIDENTIAL_CUSTOMER' }))).toBe(false);
    expect(isAwaitingSalesSignoff(project({ customerSignature: 'projects/p1/sig.png' }))).toBe(false);
  });

  it('builds a patch with only the allowed keys and records who collected it', () => {
    const patch = buildSalesSignoffPatch(project(), input, salesRep, '2026-12-11T09:00:00.000Z');
    expect(Object.keys(patch).every((k) => SALES_SIGNOFF_PATCH_KEYS.has(k))).toBe(true);
    expect(Object.keys(patch)[0]).toBe('customerSignature'); // signature uploaded as png
    expect(patch.customerAcceptance).toMatchObject({
      status: 'ACCEPTED',
      representativeName: 'آقای محمدی',
      representativeRole: 'مدیر اداره',
      collectedBySalesRepId: 'u-s',
      collectedBySalesRepName: 'نگار رستمی',
      acceptedAt: '2026-12-11T09:00:00.000Z',
    });
    const signed = project({ ...patch });
    expect(isAwaitingSalesSignoff(signed)).toBe(false);
    expect(isSignedBySalesRep(signed)).toBe(true);
  });

  it('requires name, role and a signature', () => {
    expect(validateSalesSignoff({ ...input, signerName: ' ' })).toMatch(/نام/);
    expect(validateSalesSignoff({ ...input, signerRole: '' })).toMatch(/سمت/);
    expect(validateSalesSignoff({ ...input, signature: '' })).toMatch(/امضا/);
    expect(validateSalesSignoff(input)).toBeNull();
  });

  it('role guard: the sales rep may only add the signature to a waiting job', () => {
    const patch = buildSalesSignoffPatch(project(), input, salesRep);
    expect(() => validateProjectPatchRoleGuards(salesRep, project(), patch)).not.toThrow();
    expect(() => validateProjectPatchRoleGuards(salesRep, project(), { ...patch, qcStatus: 'APPROVED' })).toThrow();
    expect(() => validateProjectPatchRoleGuards(salesRep, project({ status: 'IN_PROGRESS' }), patch)).toThrow();
    expect(() => validateProjectPatchRoleGuards(salesRep, project({ handoverSigneeType: 'RESIDENTIAL_CUSTOMER' }), patch)).toThrow();
  });

  it('QC can approve without waiting for the signature', () => {
    const ev = getHandoverEvidence(project());
    expect(ev.hasAcceptance).toBe(true);
    expect(ev.pendingSalesSignoff).toBe(true);
    const signed = getHandoverEvidence(project(buildSalesSignoffPatch(project(), input, salesRep)));
    expect(signed.pendingSalesSignoff).toBe(false);
    expect(signed.hasAcceptance).toBe(true);
  });

  it('the sales rep is notified when the job is finished; managers when it is signed', () => {
    const empty = { tickets: [], materialRequests: [], scheduleChangeRequests: [], salesBookings: [] };
    const before = project({ status: 'IN_PROGRESS', handoverSigneeType: undefined, customerAcceptance: undefined });
    const ev = computeNotificationEvents({ ...empty, projects: [before] }, { ...empty, projects: [project()] }, salesRep);
    expect(ev.map((e) => e.title)).toContain('نصب تمام شد — امضای کارفرما با شما');

    const other = { ...salesRep, id: 'u-x', name: 'دیگری' };
    expect(computeNotificationEvents({ ...empty, projects: [before] }, { ...empty, projects: [project()] }, other)).toHaveLength(0);

    const signed = project(buildSalesSignoffPatch(project(), input, salesRep));
    const qc = { id: 'u-q', role: 'QC_MANAGER', teamId: undefined } as User;
    const mev = computeNotificationEvents({ ...empty, projects: [project()] }, { ...empty, projects: [signed] }, qc);
    expect(mev.map((e) => e.title)).toContain('امضای تحویل کارفرما ثبت شد');
  });

  it('the project report shows the open signature and, later, who collected it', () => {
    const open = buildProjectDetail(project(), { audience: 'SALES' });
    expect(open.openItems.map((o) => o.title)).toContain('منتظر امضای تحویل کارفرما (کارشناس فروش)');
    const signed = buildProjectDetail(project(buildSalesSignoffPatch(project(), input, salesRep)), { audience: 'SALES' });
    expect(signed.openItems.map((o) => o.title)).not.toContain('منتظر امضای تحویل کارفرما (کارشناس فروش)');
    expect(signed.events.map((e) => e.title)).toContain('امضای تحویل کارفرما (توسط کارشناس فروش)');
  });
});
