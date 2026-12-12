import { describe, it, expect } from 'vitest';
import type { Project, User } from '../../types';
import { continueLabel, continueModeFor } from '../continueWork';
import { matchesFilter, projectFlags } from '../../components/project/projectFilters';

const qc = { id: 'q', role: 'QC_MANAGER', active: true } as User;
const rep = { id: 's', role: 'SALES_REP', active: true } as User;
const p = (over: Partial<Project> = {}) => ({ id: 'p', code: 'PRJ-1', title: 'x', status: 'COMPLETED', qcStatus: 'APPROVED', ...over }) as Project;

describe('continue work', () => {
  it('approved jobs continue directly; jobs waiting for QC go through QC first', () => {
    expect(continueModeFor(p(), qc)).toBe('CONTINUE');
    expect(continueModeFor(p({ qcStatus: 'PENDING' }), qc)).toBe('QC_THEN_CONTINUE');
    expect(continueModeFor(p({ qcStatus: 'REJECTED' }), qc)).toBeNull();
    expect(continueModeFor(p({ status: 'IN_PROGRESS', qcStatus: 'NOT_STARTED' }), qc)).toBeNull();
    expect(continueModeFor(p(), rep)).toBeNull();
  });

  it('labels the next phase', () => {
    expect(continueLabel(p(), 'CONTINUE')).toContain('مرحله 2');
    expect(continueLabel(p({ qcStatus: 'PENDING' }), 'QC_THEN_CONTINUE')).toContain('QC');
  });

  it('the «ready to continue» filter lists finished jobs that are not rejected', () => {
    const f = (x: Project) => matchesFilter(x, projectFlags(x, new Map(), '2026-12-12'), 'CONTINUE');
    expect(f(p())).toBe(true);
    expect(f(p({ qcStatus: 'PENDING' }))).toBe(true);
    expect(f(p({ qcStatus: 'REJECTED' }))).toBe(false);
    expect(f(p({ status: 'SCHEDULED', qcStatus: 'NOT_STARTED' }))).toBe(false);
  });
});
