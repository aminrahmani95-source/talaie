import { describe, expect, it } from 'vitest';
import {
  defaultTeamName,
  formatSupervisorTeamName,
  isNumberedTeamName,
  nextTeamCode,
  resolveProjectTeamName,
  resolveTeamDisplayName,
} from './teamNaming';

describe('teamNaming', () => {
  it('names TEAM_n teams with Latin digits', () => {
    expect(defaultTeamName('TEAM_3')).toBe('اکیپ نصب 3');
    expect(defaultTeamName('TEAM_12')).toBe('اکیپ نصب 12');
  });
  it('keeps unknown codes visible', () => {
    expect(defaultTeamName('NORTH')).toBe('اکیپ نصب (NORTH)');
    expect(defaultTeamName(undefined)).toBe('اکیپ نصب');
  });
  it('reuses the smallest free code', () => {
    expect(nextTeamCode([])).toBe('TEAM_1');
    expect(nextTeamCode([{ code: 'TEAM_1' }, { code: 'TEAM_2' }])).toBe('TEAM_3');
    expect(nextTeamCode([{ code: 'TEAM_1' }, { code: 'TEAM_3' }])).toBe('TEAM_2');
  });

  it('detects legacy numbered team names in Persian and Latin digits', () => {
    expect(isNumberedTeamName('اکیپ 1')).toBe(true);
    expect(isNumberedTeamName('اکیپ نصب ۱')).toBe(true);
    expect(isNumberedTeamName('اکیپ نصب 6')).toBe(true);
    expect(isNumberedTeamName('TEAM_7')).toBe(true);
    expect(isNumberedTeamName('اکیپ نصب سجاد رحمتی')).toBe(false);
    expect(isNumberedTeamName('اکیپ الف')).toBe(false);
  });

  it('always resolves team and project display names to supervisor names', () => {
    const users = [
      { id: 'u-1', name: 'سجاد رحمتی (سرپرست)' },
      { id: 'u-6', name: 'سهراب بهزادی' },
    ];
    const teams = [
      { id: 't-1', code: 'TEAM_1', name: 'اکیپ نصب ۱', supervisorId: 'u-1' },
      { id: 't-6', code: 'TEAM_6', name: 'اکیپ نصب 6', supervisorId: 'u-6' },
    ];

    expect(formatSupervisorTeamName('سجاد رحمتی (سرپرست)')).toBe('اکیپ نصب سجاد رحمتی');
    expect(resolveTeamDisplayName(teams[1], users)).toBe('اکیپ نصب سهراب بهزادی');

    // Legacy numbered assignedTeamName with leadTechnicianId
    expect(
      resolveProjectTeamName(
        { assignedTeamId: 't-6', assignedTeamName: 'اکیپ نصب 6', leadTechnicianId: 'u-6' },
        teams,
        users
      )
    ).toBe('اکیپ نصب سهراب بهزادی');

    // Missing assignedTeamId/Name but valid leadTechnicianId
    expect(
      resolveProjectTeamName(
        { assignedTeamId: undefined, assignedTeamName: undefined, leadTechnicianId: 'u-1' },
        teams,
        users
      )
    ).toBe('اکیپ نصب سجاد رحمتی');

    // Legacy numbered assignedTeamName only (matches TEAM_6)
    expect(
      resolveProjectTeamName(
        { assignedTeamId: undefined, assignedTeamName: 'اکیپ نصب 6', leadTechnicianId: undefined },
        teams,
        users
      )
    ).toBe('اکیپ نصب سهراب بهزادی');
  });
});
