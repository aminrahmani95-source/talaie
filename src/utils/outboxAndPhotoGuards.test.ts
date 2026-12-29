import { describe, expect, it } from 'vitest';
import { isSupersededStatusOnlyPatch, isTransientError } from './offlineQueue';
import { rebasePatchArrays } from './arrayRebase';
import { snapshotImageFiles } from './imageCompressor';

describe('isSupersededStatusOnlyPatch (stale queued status transitions)', () => {
  it('drops stale EN_ROUTE status-only patch when server moved ahead from SCHEDULED', () => {
    expect(isSupersededStatusOnlyPatch({ status: 'EN_ROUTE', updatedAt: '2026-12-28T08:00:00Z' }, 'IN_PROGRESS', 'SCHEDULED')).toBe(true);
    expect(isSupersededStatusOnlyPatch({ status: 'EN_ROUTE', updatedAt: '2026-12-28T08:00:00Z' }, 'PAUSED', 'SCHEDULED')).toBe(true);
    expect(isSupersededStatusOnlyPatch({ status: 'EN_ROUTE', updatedAt: '2026-12-28T08:00:00Z' }, 'COMPLETED', 'SCHEDULED')).toBe(true);
    expect(isSupersededStatusOnlyPatch({ status: 'EN_ROUTE', updatedAt: '2026-12-28T08:00:00Z' }, 'EN_ROUTE', 'SCHEDULED')).toBe(true);
  });

  it('NEVER drops intentional Day-2 PAUSED -> EN_ROUTE transition when baselineStatus matches serverStatus', () => {
    expect(isSupersededStatusOnlyPatch({ status: 'EN_ROUTE', updatedAt: '2026-12-29T08:00:00Z' }, 'PAUSED', 'PAUSED')).toBe(false);
    expect(isSupersededStatusOnlyPatch({ status: 'IN_PROGRESS', updatedAt: '2026-12-29T08:00:00Z' }, 'PAUSED', 'PAUSED')).toBe(false);
  });

  it('drops stale queued start-work IN_PROGRESS patch (with workSessions/beforePhotos) when server already moved past IN_PROGRESS to PAUSED/COMPLETED', () => {
    expect(
      isSupersededStatusOnlyPatch(
        {
          status: 'IN_PROGRESS',
          beforePhotos: ['a.jpg'],
          preInstallPhotosConfirmed: true,
          startedAt: '2026-12-28T07:00:00Z',
          workSessions: [{ date: '2026-12-28', startedAt: '2026-12-28T07:00:00Z' }],
          updatedAt: '2026-12-28T07:00:00Z',
        },
        'COMPLETED',
        'EN_ROUTE'
      )
    ).toBe(true);
    // Does NOT drop when server is still IN_PROGRESS (beforePhotos still needed!)
    expect(
      isSupersededStatusOnlyPatch(
        { status: 'IN_PROGRESS', beforePhotos: ['a.jpg'], updatedAt: '2026-12-28T08:00:00Z' },
        'IN_PROGRESS',
        'EN_ROUTE'
      )
    ).toBe(false);
  });

  it('does NOT drop EN_ROUTE when server is still SCHEDULED or STUCK, or patches carrying dailyLogs', () => {
    expect(isSupersededStatusOnlyPatch({ status: 'EN_ROUTE', updatedAt: '2026-12-28T08:00:00Z' }, 'SCHEDULED')).toBe(false);
    expect(isSupersededStatusOnlyPatch({ status: 'EN_ROUTE', updatedAt: '2026-12-28T08:00:00Z' }, 'STUCK')).toBe(false);
    expect(
      isSupersededStatusOnlyPatch(
        { status: 'PAUSED', dailyLogs: [{}], updatedAt: '2026-12-28T08:00:00Z' },
        'COMPLETED',
        'IN_PROGRESS'
      )
    ).toBe(false);
  });
});

describe('StorageApiError transient classification & immutable array rebase', () => {
  it('treats StorageApiError 5xx with string code and expired-JWT {status:400,statusCode:"403"} as transient', () => {
    expect(
      isTransientError({ name: 'StorageApiError', status: 503, statusCode: '503', code: 'ServiceUnavailable', message: 'busy' }, true)
    ).toBe(true);
    expect(
      isTransientError(
        { name: 'StorageApiError', status: 400, statusCode: '403', message: 'new row violates row-level security policy' },
        false
      )
    ).toBe(true);
  });

  it('preserves server canonical dailyLogs (with uploaded photo URLs) during rebase', () => {
    const serverData = {
      dailyLogs: [{ id: 'log-1', note: 'day1', photos: ['projects/p1/a.jpg'], supervisorConfirmed: true }],
    };
    const patch = {
      dailyLogs: [
        { id: 'log-1', note: 'day1', photos: [], supervisorConfirmed: false },
        { id: 'log-2', note: 'day2', photos: ['projects/p1/b.jpg'], supervisorConfirmed: true },
      ],
    };
    const rebased = rebasePatchArrays(patch, { dailyLogs: ['log-1'] }, serverData);
    expect(rebased.dailyLogs[0]).toEqual(serverData.dailyLogs[0]);
    expect(rebased.dailyLogs[1].id).toBe('log-2');
  });
});

describe('snapshotImageFiles (Android 10 multi-file URI safety)', () => {
  it('copies all selected files into independent in-memory File objects immediately in parallel', async () => {
    const f1 = new File([new Uint8Array([1, 2, 3, 4])], 'photo1.heic', { type: 'image/heic' });
    const f2 = new File([new Uint8Array([5, 6, 7, 8])], 'photo2.jpg', { type: 'image/jpeg' });
    const copies = await snapshotImageFiles([f1, f2]);
    expect(copies).toHaveLength(2);
    expect(copies[0].name).toBe('photo1.heic');
    expect(copies[0].type).toBe('image/heic');
    expect(copies[0].size).toBe(4);
    expect(copies[1].name).toBe('photo2.jpg');
    expect(copies[1].size).toBe(4);
  });
});
