import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  OPERATION_FAILED_EVENT,
  Outbox,
  openDb,
  resetProcessingStateForTesting,
} from '../offlineQueue';
import { isMissingRpcFunctionError, uploadStorageObjectWithRetry } from '../supabase';
import {
  __resetErrorReporterForTests,
  configureErrorReporter,
  flushErrorReports,
  type ClientErrorRow,
} from '../errorReporter';
import { explainError } from '../clientErrors';

function memoryStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
  };
}

if (typeof (globalThis as any).window === 'undefined') {
  const listeners = new Map<string, Set<(e: any) => void>>();
  (globalThis as any).window = {
    indexedDB: (globalThis as any).indexedDB,
    addEventListener: (type: string, listener: any) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(listener);
    },
    removeEventListener: (type: string, listener: any) => {
      listeners.get(type)?.delete(listener);
    },
    dispatchEvent: (event: any) => {
      const set = listeners.get(event.type);
      if (set) {
        for (const fn of set) fn(event);
      }
      return true;
    },
  };
} else if (!(globalThis as any).window.indexedDB) {
  (globalThis as any).window.indexedDB = (globalThis as any).indexedDB;
}

if (typeof (globalThis as any).CustomEvent === 'undefined') {
  (globalThis as any).CustomEvent = class CustomEvent {
    type: string;
    detail: any;
    constructor(type: string, params: any = {}) {
      this.type = type;
      this.detail = params.detail;
    }
  };
}

describe('Outbox & Upload Production Reliability Fixes', () => {
  beforeEach(async () => {
    vi.useRealTimers();
    vi.stubGlobal('localStorage', memoryStorage());
    __resetErrorReporterForTests();
    resetProcessingStateForTesting();
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(
        ['pending_operations', 'pending_uploads', 'failed_operations'],
        'readwrite'
      );
      tx.objectStore('pending_operations').clear();
      tx.objectStore('pending_uploads').clear();
      tx.objectStore('failed_operations').clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  });

  afterEach(() => {
    __resetErrorReporterForTests();
    resetProcessingStateForTesting();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('reopens IndexedDB when iOS Safari triggers onclose on cached connection', async () => {
    const db = await openDb();
    expect(typeof db.onclose).toBe('function');

    // Simulate WebKit closing the cached IDB connection in background
    db.onclose?.(new Event('close'));

    await Outbox.commit(
      {
        type: 'CREATE_TICKET',
        orderingKey: 'ticket:t-ios-onclose',
        payload: { id: 't-ios-onclose', title: 'تیکت تست آیفون' },
      },
      'user-ios-1'
    );

    const pending = await Outbox.getPendingOperations('user-ios-1');
    expect(pending).toHaveLength(1);
    expect(pending[0].orderingKey).toBe('ticket:t-ios-onclose');
  });

  it('transparently recovers from synchronous InvalidStateError ("database connection is closing") during Outbox.commit and processQueue', async () => {
    const staleDb = await openDb();
    const realTx = staleDb.transaction.bind(staleDb);

    // Simulate iOS 18 Safari throwing InvalidStateError before onclose has fired
    const spy = vi.spyOn(staleDb, 'transaction').mockImplementation((...args: any[]) => {
      if (args) {
        throw new DOMException(
          "Failed to execute 'transaction' on 'IDBDatabase': The database connection is closing.",
          'InvalidStateError'
        );
      }
      return realTx(args[0], args[1]);
    });

    await Outbox.commit(
      {
        type: 'CREATE_MATERIAL_REQUEST',
        orderingKey: 'material:mr-ios-1',
        payload: { id: 'mr-ios-1', projectId: 'p-1', items: [] },
      },
      'user-ios-1'
    );

    expect(spy).toHaveBeenCalledTimes(1);
    const pendingBeforeSync = await Outbox.getPendingOperations('user-ios-1');
    expect(pendingBeforeSync).toHaveLength(1);

    // Also simulate connection closing right before processQueue
    const freshDb = await openDb();
    vi.spyOn(freshDb, 'transaction').mockImplementationOnce(() => {
      throw new DOMException(
        "Failed to execute 'transaction' on 'IDBDatabase': The database connection is closing.",
        'InvalidStateError'
      );
    });

    const sent: string[] = [];
    await Outbox.processQueue({
      currentUserId: 'user-ios-1',
      uploadBlob: async () => 'mock-url',
      executeMutation: async (op) => {
        sent.push(op.id);
      },
    });

    expect(sent).toHaveLength(1);
    expect(await Outbox.getPendingCount('user-ios-1')).toBe(0);
  });

  it('keeps multi-photo PATCH_PROJECT retryable in QUEUED when photo #2 fails with HTTP 520, without re-uploading photo #1 or entering UNKNOWN_OUTCOME', async () => {
    const photo1 = 'data:image/jpeg;base64,' + 'A'.repeat(120);
    const photo2 = 'data:image/jpeg;base64,' + 'B'.repeat(120);

    await Outbox.commit(
      {
        type: 'PATCH_PROJECT',
        orderingKey: 'project:p-520-test',
        payload: {
          id: 'p-520-test',
          patch: { beforePhotos: [photo1, photo2] },
        },
      },
      'user-tech-1'
    );

    await Outbox.commit(
      {
        type: 'PATCH_PROJECT',
        orderingKey: 'project:p-520-test',
        payload: {
          id: 'p-520-test',
          patch: { notes: 'second edit waits in FIFO' },
        },
      },
      'user-tech-1'
    );

    const attemptedFiles: string[] = [];
    let executedPayloads: any[] = [];
    let failSecondPhoto = true;

    await Outbox.processQueue({
      currentUserId: 'user-tech-1',
      uploadBlob: async (u) => {
        attemptedFiles.push(u.fileName);
        if (failSecondPhoto && attemptedFiles.length === 2) {
          const err: any = new Error('HTTP 520 error');
          err.status = 520;
          throw err;
        }
        return `projects/p-520-test/${u.fileName}`;
      },
      executeMutation: async (op) => {
        executedPayloads.push(op.payload);
      },
    });

    // Neither op should have executed yet; second op stays FIFO-blocked
    expect(executedPayloads).toHaveLength(0);
    expect(attemptedFiles).toHaveLength(2);

    const ops = await Outbox.getPendingOperations('user-tech-1');
    ops.sort((a, b) => a.createdAt - b.createdAt);
    expect(ops).toHaveLength(2);
    expect(ops[0].executionState).toBe('QUEUED');
    expect(ops[0].unknownReason).toBeUndefined();
    expect(ops[0].nextRetryAt).toBeGreaterThan(Date.now());
    // Photo #1 storagePath was durably saved into payload already
    expect(ops[0].payload.patch.beforePhotos[0]).toMatch(/^projects\/p-520-test\//);
    expect(ops[0].payload.patch.beforePhotos[1]).toBe('');

    // Simulate backoff expiring and 520 clearing
    ops[0].nextRetryAt = 0;
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('pending_operations', 'readwrite');
      tx.objectStore('pending_operations').put(ops[0]);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    failSecondPhoto = false;
    resetProcessingStateForTesting();
    await Outbox.processQueue({
      currentUserId: 'user-tech-1',
      uploadBlob: async (u) => {
        attemptedFiles.push(u.fileName);
        return `projects/p-520-test/${u.fileName}`;
      },
      executeMutation: async (op) => {
        executedPayloads.push(op.payload);
      },
    });

    // Photo #1 was NOT uploaded twice; only photo #2 uploaded on retry, then both ops executed in FIFO order
    expect(attemptedFiles).toHaveLength(3);
    expect(executedPayloads).toHaveLength(2);
    expect(executedPayloads[0].patch.beforePhotos[0]).toMatch(/^projects\/p-520-test\//);
    expect(executedPayloads[0].patch.beforePhotos[1]).toMatch(/^projects\/p-520-test\//);
    expect(executedPayloads[1].patch.notes).toBe('second edit waits in FIFO');
    expect(await Outbox.getPendingCount('user-tech-1')).toBe(0);
  });

  it('retries transient 520/network drops inline in uploadStorageObjectWithRetry and only reports if all attempts fail', async () => {
    const reported: ClientErrorRow[][] = [];
    configureErrorReporter({
      getUser: () => ({ name: 'حمیدرضا ترکمنی', role: 'TECHNICIAN' }),
      send: async (rows) => {
        reported.push(rows);
        return 'ok';
      },
    });

    // Case 1: 520 once -> succeeds on attempt 2 -> zero error reports
    let calls = 0;
    const clientRecovery: any = {
      storage: {
        from: () => ({
          upload: async () => {
            calls++;
            if (calls === 1) return { error: { message: 'HTTP 520 error', statusCode: '520' } };
            return { error: null };
          },
        }),
      },
    };
    const path = await uploadStorageObjectWithRetry({
      client: clientRecovery,
      storagePath: 'projects/p-1/a.jpg',
      blob: new Blob(['img'], { type: 'image/jpeg' }),
      contentType: 'image/jpeg',
      context: 'UPLOAD_PHOTO',
      projectId: 'p-1',
      rawError: true,
      retryDelaysMs: [1, 1],
    });
    expect(path).toBe('projects/p-1/a.jpg');
    expect(calls).toBe(2);
    await flushErrorReports();
    expect(reported).toHaveLength(0);

    // Case 2: Thrown TypeError('Failed to fetch') twice -> succeeds on attempt 3 -> zero error reports
    calls = 0;
    const clientFetchDrop: any = {
      storage: {
        from: () => ({
          upload: async () => {
            calls++;
            if (calls <= 2) throw new TypeError('Failed to fetch');
            return { error: null };
          },
        }),
      },
    };
    await uploadStorageObjectWithRetry({
      client: clientFetchDrop,
      storagePath: 'projects/p-1/b.jpg',
      blob: new Blob(['img'], { type: 'image/jpeg' }),
      contentType: 'image/jpeg',
      context: 'UPLOAD_PHOTO',
      projectId: 'p-1',
      rawError: true,
      retryDelaysMs: [1, 1],
    });
    expect(calls).toBe(3);
    await flushErrorReports();
    expect(reported).toHaveLength(0);

    // Case 3: Persistent 520 across all 3 attempts -> reports once with attempts=3 and throws raw error
    calls = 0;
    const clientAlways520: any = {
      storage: {
        from: () => ({
          upload: async () => {
            calls++;
            return { error: { message: 'HTTP 520 error', statusCode: '520' } };
          },
        }),
      },
    };
    await expect(
      uploadStorageObjectWithRetry({
        client: clientAlways520,
        storagePath: 'projects/p-1/c.jpg',
        blob: new Blob(['img'], { type: 'image/jpeg' }),
        contentType: 'image/jpeg',
        context: 'UPLOAD_PHOTO',
        projectId: 'p-1',
        rawError: true,
        retryDelaysMs: [1, 1],
      })
    ).rejects.toMatchObject({ message: 'HTTP 520 error', statusCode: '520' });
    expect(calls).toBe(3);
    await flushErrorReports();
    expect(reported).toHaveLength(1);
    expect(reported[0][0].details.attempts).toBe(3);

    // Case 4: Permanent 400 error -> fails after 1 attempt without retrying
    calls = 0;
    const client400: any = {
      storage: {
        from: () => ({
          upload: async () => {
            calls++;
            return { error: { message: 'Bad Request', statusCode: '400' } };
          },
        }),
      },
    };
    await expect(
      uploadStorageObjectWithRetry({
        client: client400,
        storagePath: 'projects/p-1/d.jpg',
        blob: new Blob(['img'], { type: 'image/jpeg' }),
        contentType: 'image/jpeg',
        context: 'UPLOAD_PHOTO_DIRECT',
        projectId: 'p-2',
        errorPrefix: 'خطا: ',
        retryDelaysMs: [1, 1],
      })
    ).rejects.toThrow('خطا: Bad Request');
    expect(calls).toBe(1);
  });

  it('moves deleted-project PATCH_PROJECT cleanly to failed_operations on { notFound: true } snapshot without infinite CONFLICT_HOLD', async () => {
    const photo = 'data:image/jpeg;base64,' + 'C'.repeat(100);
    await Outbox.commit(
      {
        type: 'PATCH_PROJECT',
        orderingKey: 'project:p-deleted-1',
        payload: { id: 'p-deleted-1', patch: { beforePhotos: [photo], status: 'IN_PROGRESS' } },
        baselineSnapshot: { projectId: 'p-deleted-1', status: 'EN_ROUTE' },
      },
      'user-tech-1'
    );

    const failedEvents: any[] = [];
    const onFail = (e: any) => failedEvents.push(e.detail);
    window.addEventListener(OPERATION_FAILED_EVENT, onFail);

    let dispatched = false;
    await Outbox.processQueue({
      currentUserId: 'user-tech-1',
      fetchProjectSnapshot: async () => ({ notFound: true }),
      uploadBlob: async () => 'should-not-upload',
      executeMutation: async () => {
        dispatched = true;
      },
    });
    window.removeEventListener(OPERATION_FAILED_EVENT, onFail);

    expect(dispatched).toBe(false);
    expect(await Outbox.getPendingCount('user-tech-1')).toBe(0);

    const failed = await Outbox.getFailedOperations('user-tech-1');
    expect(failed).toHaveLength(1);
    expect(failed[0].errorReason).toContain('تغییر کرده یا حذف شده است');
    expect(explainError({ context: 'SYNC_PATCH_PROJECT', message: failed[0].errorReason, details: {} })).toContain('حذف شده است');
    expect(failedEvents).toHaveLength(1);

    // Blobs remain preserved in pending_uploads when moved to STORE_FAILED
    const db = await openDb();
    const uploads = await new Promise<any[]>((resolve, reject) => {
      const tx = db.transaction('pending_uploads', 'readonly');
      const req = tx.objectStore('pending_uploads').getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    expect(uploads).toHaveLength(1);
  });

  it('retries the same operation inline when executeMutation fails with 42501 and refreshSession succeeds', async () => {
    await Outbox.commit(
      {
        type: 'PATCH_PROJECT',
        orderingKey: 'project:p-jwt-1',
        payload: { id: 'p-jwt-1', patch: { notes: 'after refresh' } },
      },
      'user-tech-1'
    );

    let attempts = 0;
    let refreshes = 0;
    await Outbox.processQueue({
      currentUserId: 'user-tech-1',
      uploadBlob: async () => 'mock-url',
      refreshSession: async () => {
        refreshes++;
        return true;
      },
      executeMutation: async () => {
        attempts++;
        if (attempts === 1) {
          const err: any = new Error('new row violates row-level security policy');
          err.code = '42501';
          throw err;
        }
      },
    });

    expect(refreshes).toBe(1);
    expect(attempts).toBe(2);
    expect(await Outbox.getPendingCount('user-tech-1')).toBe(0);
    expect(await Outbox.getFailedCount('user-tech-1')).toBe(0);
  });

  it('does not misclassify 42501 ("permission denied for function ...") as missing migration 014', () => {
    expect(
      isMissingRpcFunctionError({
        code: '42501',
        message: 'permission denied for function patch_material_request',
      })
    ).toBe(false);

    expect(
      isMissingRpcFunctionError({
        code: '42883',
        message: 'function public.patch_material_request(text, jsonb) does not exist',
      })
    ).toBe(true);

    expect(
      isMissingRpcFunctionError({
        code: 'PGRST202',
        message: 'Could not find the function public.patch_material_request in the schema cache',
      })
    ).toBe(true);
  });

  it('reconciles UNKNOWN_OUTCOME PATCH_PROJECT: acknowledges without duplicate write when server already applied it, otherwise requeues', async () => {
    const patchUpdatedAt = '2026-12-05T09:00:00.000Z';
    await Outbox.commit(
      {
        type: 'PATCH_PROJECT',
        orderingKey: 'project:p-reconcile-1',
        payload: {
          id: 'p-reconcile-1',
          patch: { status: 'IN_PROGRESS', preInstallPhotosConfirmed: true, updatedAt: patchUpdatedAt },
        },
        baselineSnapshot: { projectId: 'p-reconcile-1', status: 'EN_ROUTE' },
      },
      'user-tech-1'
    );

    // Simulate network drop during RPC dispatch -> enters UNKNOWN_OUTCOME
    await Outbox.processQueue({
      currentUserId: 'user-tech-1',
      fetchProjectSnapshot: async () => ({ status: 'EN_ROUTE', updatedAt: 't0', data: { status: 'EN_ROUTE' } }),
      uploadBlob: async () => 'mock-url',
      executeMutation: async () => {
        throw new TypeError('Failed to fetch');
      },
    });
    let ops = await Outbox.getPendingOperations('user-tech-1');
    expect(ops).toHaveLength(1);
    expect(ops[0].executionState).toBe('UNKNOWN_OUTCOME');

    // Case A: server already received the write -> reconcile acknowledges locally without requeuing
    const ackRes = await Outbox.reconcileAndRetryOperation(ops[0].id, 'user-tech-1', async () => ({
      status: 'IN_PROGRESS',
      updatedAt: patchUpdatedAt,
      data: { id: 'p-reconcile-1', status: 'IN_PROGRESS', preInstallPhotosConfirmed: true, updatedAt: patchUpdatedAt },
    }));
    expect(ackRes).toBe('acknowledged');
    expect(await Outbox.getPendingCount('user-tech-1')).toBe(0);

    // Case B: server still has EN_ROUTE -> reconcile moves op back to QUEUED so it sends immediately
    await Outbox.commit(
      {
        type: 'PATCH_PROJECT',
        orderingKey: 'project:p-reconcile-2',
        payload: {
          id: 'p-reconcile-2',
          patch: { status: 'IN_PROGRESS', preInstallPhotosConfirmed: true, updatedAt: '2026-12-05T09:05:00.000Z' },
        },
        baselineSnapshot: { projectId: 'p-reconcile-2', status: 'EN_ROUTE' },
      },
      'user-tech-1'
    );
    resetProcessingStateForTesting();
    await Outbox.processQueue({
      currentUserId: 'user-tech-1',
      fetchProjectSnapshot: async () => ({ status: 'EN_ROUTE', updatedAt: 't0', data: { status: 'EN_ROUTE' } }),
      uploadBlob: async () => 'mock-url',
      executeMutation: async () => {
        throw new TypeError('Failed to fetch');
      },
    });
    ops = await Outbox.getPendingOperations('user-tech-1');
    expect(ops[0].executionState).toBe('UNKNOWN_OUTCOME');

    const reqRes = await Outbox.reconcileAndRetryOperation(ops[0].id, 'user-tech-1', async () => ({
      status: 'EN_ROUTE',
      updatedAt: 't0',
      data: { id: 'p-reconcile-2', status: 'EN_ROUTE', updatedAt: 't0' },
    }));
    expect(reqRes).toBe('requeued');
    ops = await Outbox.getPendingOperations('user-tech-1');
    expect(ops[0].executionState).toBe('QUEUED');
    expect(ops[0].nextRetryAt).toBe(0);
  });
});
