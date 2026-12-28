import { describe, expect, it } from 'vitest';
import { isSupersededStatusOnlyPatch } from './offlineQueue';
import { snapshotImageFiles } from './imageCompressor';

describe('isSupersededStatusOnlyPatch (stale queued status transitions)', () => {
  it('drops stale EN_ROUTE status-only patch when server is already IN_PROGRESS, PAUSED, or COMPLETED', () => {
    expect(isSupersededStatusOnlyPatch({ status: 'EN_ROUTE', updatedAt: '2026-12-28T08:00:00Z' }, 'IN_PROGRESS')).toBe(true);
    expect(isSupersededStatusOnlyPatch({ status: 'EN_ROUTE', updatedAt: '2026-12-28T08:00:00Z' }, 'PAUSED')).toBe(true);
    expect(isSupersededStatusOnlyPatch({ status: 'EN_ROUTE', updatedAt: '2026-12-28T08:00:00Z' }, 'COMPLETED')).toBe(true);
    expect(isSupersededStatusOnlyPatch({ status: 'EN_ROUTE', updatedAt: '2026-12-28T08:00:00Z' }, 'EN_ROUTE')).toBe(true);
  });

  it('does NOT drop EN_ROUTE when server is still SCHEDULED or STUCK', () => {
    expect(isSupersededStatusOnlyPatch({ status: 'EN_ROUTE', updatedAt: '2026-12-28T08:00:00Z' }, 'SCHEDULED')).toBe(false);
    expect(isSupersededStatusOnlyPatch({ status: 'EN_ROUTE', updatedAt: '2026-12-28T08:00:00Z' }, 'STUCK')).toBe(false);
  });

  it('never drops patches that carry photos, dailyLogs, or other user data', () => {
    expect(
      isSupersededStatusOnlyPatch(
        { status: 'IN_PROGRESS', beforePhotos: ['a.jpg'], updatedAt: '2026-12-28T08:00:00Z' },
        'IN_PROGRESS'
      )
    ).toBe(false);
    expect(
      isSupersededStatusOnlyPatch(
        { status: 'PAUSED', dailyLogs: [{}], updatedAt: '2026-12-28T08:00:00Z' },
        'COMPLETED'
      )
    ).toBe(false);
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
