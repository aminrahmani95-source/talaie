// ==============================================================================
// گالری طلایی | لایه نوشتن یکپارچه و صف Outbox (Talaei Outbox Writing Layer v3)
// معماری تک‌مسیره: commit(op) -> ذخیره اتمیک در IndexedDB -> اعمال محلی -> ارسال به سرور
// ==============================================================================

import { Project, Ticket, SystemSettings, MaterialRequest } from '../types';
import { rebasePatchArrays } from './arrayRebase';

export type OutboxMutationType =
  | 'CREATE_PROJECT'
  | 'PATCH_PROJECT'
  | 'APPEND_PROJECT_EVALUATION'
  | 'DELETE_PROJECT'
  | 'CREATE_TICKET'
  | 'PATCH_TICKET'
  | 'DELETE_TICKET'
  | 'UPDATE_SETTINGS'
  | 'CREATE_MATERIAL_REQUEST'
  | 'PATCH_MATERIAL_REQUEST'
  | 'DELETE_MATERIAL_REQUEST';

export type OutboxExecutionState =
  | 'QUEUED'
  | 'IN_FLIGHT'
  | 'CONFIRMED_SUCCESS'
  | 'CONFIRMED_FAILURE'
  | 'UNKNOWN_OUTCOME'
  | 'CONFLICT_HOLD'
  | 'COMMITTED_LOCAL_ACK_PENDING';

export interface OutboxMutation {
  type: OutboxMutationType;
  orderingKey: string; // e.g. "project:p-101", "ticket:t-101", "settings"
  payload: any;
  baselineSnapshot?: any;
}

export type ProjectSnapshotResult =
  | { status?: string; updatedAt?: string; customerSignature?: string; data?: any; notFound?: false }
  | { notFound: true };

export interface OutboxQueueHandlers {
  currentUserId: string;
  uploadBlob: (upload: PendingUpload, signal?: AbortSignal) => Promise<string>;
  executeMutation: (op: OutboxOperation, signal?: AbortSignal) => Promise<void>;
  refreshSession?: () => Promise<boolean>;
  hasSession?: () => boolean;
  getCurrentSessionEpoch?: () => number;
  fetchProjectSnapshot?: (projectId: string) => Promise<ProjectSnapshotResult | null>;
}

export interface OutboxOperation {
  id: string;
  orderingKey: string;
  userId: string;
  type: OutboxMutationType;
  payload: any;
  createdAt: number;
  retryCount: number;
  nextRetryAt: number;
  lastError?: string;
  executionState?: OutboxExecutionState;
  lastAttemptedAt?: number;
  unknownReason?: string;
  conflictDetails?: {
    reason: string;
    serverStatus?: string;
    clientStatus?: string;
    serverUpdatedAt?: string;
    detectedAt: number;
    /** the hold only means "could not reach the server to check"; try again later */
    retryable?: boolean;
  };
  baselineSnapshot?: any;
}

/** a hold caused by a failed check (network), not by a real contradiction with the server */
export function isRetryableHold(op: { executionState?: string; conflictDetails?: { reason?: string; retryable?: boolean } }): boolean {
  if (op.executionState !== 'CONFLICT_HOLD') return false;
  if (op.conflictDetails?.retryable) return true;
  // holds saved by older versions of the app for the same reason
  return Boolean(op.conflictDetails?.reason?.startsWith('اعتبارسنجی پیش‌نیاز سرور ناموفق'));
}

const LIFECYCLE_HOLD_REASON = 'تداخل شیفت کاری با وضعیت جدید سرور';

const SUPERSEDED_STATUS_RANK: Record<string, number> = {
  SCHEDULED: 1,
  EN_ROUTE: 2,
  IN_PROGRESS: 3,
  PAUSED: 4,
  COMPLETED: 5,
};

const START_WORK_ONLY_KEYS = new Set([
  'status',
  'updatedAt',
  '_auditReason',
  'startedAt',
  'workSessions',
  'beforePhotos',
  'preInstallPhotosConfirmed',
]);

/**
 * Returns true when a queued PATCH_PROJECT only advances `status` (or initial start-work fields),
 * and the server has ALREADY moved on from `baselineStatus` to or past that step:
 *  - Stale `EN_ROUTE` (status-only) arriving when server is already `EN_ROUTE`/`IN_PROGRESS`/`PAUSED`/`COMPLETED`
 *  - Stale `IN_PROGRESS` (start-work only, no dailyLogs/stuckIncidents/signature) arriving when server is already `PAUSED` or `COMPLETED`
 *
 * CRITICAL: Never drops an intentional transition made FROM the server's current state
 * (e.g. Day-2 `PAUSED → EN_ROUTE` where `baselineStatus === 'PAUSED' && serverStatus === 'PAUSED'`).
 */
export function isSupersededStatusOnlyPatch(
  patch: Record<string, any> | null | undefined,
  serverStatus?: string | null,
  baselineStatus?: string | null
): boolean {
  if (!patch || !serverStatus) return false;
  const patchStatus = patch.status;
  if (typeof patchStatus !== 'string') return false;
  // Intentional transition from the server's current state (e.g. Day-2 PAUSED -> EN_ROUTE): never drop!
  if (baselineStatus && baselineStatus === serverStatus) return false;

  const patchRank = SUPERSEDED_STATUS_RANK[patchStatus];
  const serverRank = SUPERSEDED_STATUS_RANK[serverStatus];
  if (!patchRank || !serverRank) return false;

  const keys = Object.keys(patch);
  if (patchStatus === 'EN_ROUTE') {
    const meaningfulKeys = keys.filter(
      (k) => k !== 'status' && k !== 'updatedAt' && k !== '_auditReason'
    );
    if (meaningfulKeys.length > 0) return false;
    return serverRank >= patchRank;
  }

  if (patchStatus === 'IN_PROGRESS') {
    // Pure status-only IN_PROGRESS: drop if server is already IN_PROGRESS or ahead
    const meaningfulKeys = keys.filter(
      (k) => k !== 'status' && k !== 'updatedAt' && k !== '_auditReason'
    );
    if (meaningfulKeys.length === 0) {
      return serverRank >= patchRank;
    }
    // Start-work patch (with startedAt / workSessions / beforePhotos / preInstallPhotosConfirmed,
    // no completion or dailyLogs/stuckIncidents): drop only when server already moved STRICTLY PAST IN_PROGRESS (PAUSED or COMPLETED)
    const isStartWorkOnly = keys.every((k) => START_WORK_ONLY_KEYS.has(k));
    if (isStartWorkOnly && serverRank > patchRank) {
      return true;
    }
  }

  return false;
}

/**
 * a hold because the server's job status contradicted the change. It is checked again later
 * (with backoff): the server may have moved on (QC reopened the job), or the rule that held it
 * may no longer apply. A still-real conflict is simply held again. It stays out of the screen
 * (applyPendingToProjects), unlike a network hold.
 */
export function isRecheckableLifecycleHold(op: { executionState?: string; conflictDetails?: { reason?: string } }): boolean {
  return op.executionState === 'CONFLICT_HOLD' && op.conflictDetails?.reason === LIFECYCLE_HOLD_REASON;
}

export interface TargetPath {
  path: (string | number)[];
}

export interface PendingUpload {
  id: string;
  operationId: string;
  orderingKey: string;
  blob: Blob;
  fileName: string;
  mimeType: string;
  targets: TargetPath[];
  createdAt: number;
}

export interface FailedOperation {
  id: string;
  orderingKey: string;
  userId: string;
  type: OutboxMutationType;
  payload: any;
  baselineSnapshot?: OutboxOperation['baselineSnapshot'];
  errorReason: string;
  failedAt: number;
  retryCount: number;
  originalCreatedAt: number;
}

const DB_NAME = 'talaie_offline_db';
const DB_VERSION = 3;
const STORE_PENDING = 'pending_operations';
const STORE_UPLOADS = 'pending_uploads';
const STORE_FAILED = 'failed_operations';

let dbInstance: IDBDatabase | null = null;
let openDbPromise: Promise<IDBDatabase> | null = null;

export function closeDb(): void {
  openDbPromise = null;
  if (dbInstance) {
    const db = dbInstance;
    dbInstance = null;
    try {
      db.close();
    } catch {}
  }
}

let activeProcessingRunId = 0;
let cachedPendingCount = 0;
let cachedFailedCount = 0;
let isProcessing = false;

export interface InFlightLease {
  opId: string;
  orderingKey: string;
  userId: string;
  startedAt: number;
  abortController: AbortController;
  watchdogTimer: any;
}

const activeLeases = new Map<string, InFlightLease>();

export function getActiveLeasesCount(): number {
  return activeLeases.size;
}

export function isKeyInFlight(orderingKey: string): boolean {
  return activeLeases.has(orderingKey);
}

export function isOpInFlight(opId: string): boolean {
  for (const lease of activeLeases.values()) {
    if (lease.opId === opId) return true;
  }
  return false;
}

let pendingRerunHandlers: OutboxQueueHandlers | null = null;
let pendingRerunTimer: ReturnType<typeof setTimeout> | null = null;

export function abortActiveProcessing(): void {
  activeProcessingRunId++;
  isProcessing = false;
  pendingRerunHandlers = null;
  if (pendingRerunTimer !== null) {
    clearTimeout(pendingRerunTimer);
    pendingRerunTimer = null;
  }
  // NOTE: In-flight leases remain held until their physical network promises settle.
  // This prevents race conditions where a new session dispatches duplicate requests.
}

export function resetProcessingStateForTesting(): void {
  activeProcessingRunId++;
  isProcessing = false;
  pendingRerunHandlers = null;
  if (pendingRerunTimer !== null) {
    clearTimeout(pendingRerunTimer);
    pendingRerunTimer = null;
  }
  for (const lease of activeLeases.values()) {
    if (lease.watchdogTimer) clearTimeout(lease.watchdogTimer);
  }
  activeLeases.clear();
  closeDb();
}
const pendingListeners = new Set<(count: number) => void>();
const failedListeners = new Set<(count: number) => void>();

export function openDb(): Promise<IDBDatabase> {
  if (dbInstance) return Promise.resolve(dbInstance);
  if (openDbPromise) return openDbPromise;

  openDbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof window === 'undefined' && typeof indexedDB === 'undefined') {
      openDbPromise = null;
      return reject(new Error('IndexedDB در این محیط پشتیبانی نمی‌شود.'));
    }

    const idb = typeof window !== 'undefined' ? window.indexedDB : indexedDB;
    const request = idb.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event: any) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_PENDING)) {
        db.createObjectStore(STORE_PENDING, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_UPLOADS)) {
        db.createObjectStore(STORE_UPLOADS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_FAILED)) {
        db.createObjectStore(STORE_FAILED, { keyPath: 'id' });
      }
    };

    request.onsuccess = (event: any) => {
      const db: IDBDatabase = event.target.result;
      // iOS Safari PWA often closes IndexedDB connections while backgrounded; clear cache immediately on close.
      db.onclose = () => {
        if (dbInstance === db) {
          dbInstance = null;
        }
      };
      db.onversionchange = () => {
        if (dbInstance === db) {
          dbInstance = null;
        }
        try {
          db.close();
        } catch {}
      };
      dbInstance = db;
      openDbPromise = null;
      updateCountsInternal();
      resolve(db);
    };

    request.onerror = (event: any) => {
      openDbPromise = null;
      console.warn('خطا در باز کردن IndexedDB:', event.target.error);
      reject(event.target.error);
    };
  });

  return openDbPromise;
}

/**
 * Resets cached dbInstance (useful for tests)
 */
export function resetDbInstance() {
  dbInstance = null;
  openDbPromise = null;
}

/**
 * Detects IndexedDB InvalidStateError thrown when iOS/Safari closes a cached DB connection.
 */
function isDatabaseClosingError(err: unknown): boolean {
  if (!err) return false;
  if (typeof err === 'string') {
    return /connection is closing|database is closed/i.test(err);
  }
  const e = err as any;
  if (e.name === 'InvalidStateError' || e.code === 11) {
    return true;
  }
  return /connection is closing|database is closed/i.test(String(e.message || ''));
}

/**
 * Runs an IndexedDB transaction and transparently reopens dbInstance once if the cached
 * connection closed in the background (common on iOS 18 Safari PWA resume).
 */
async function runTransaction<T>(
  storeNames: string | string[],
  mode: IDBTransactionMode,
  executor: (tx: IDBTransaction, resolve: (val: T) => void, reject: (err: any) => void) => void,
  preferredDb?: IDBDatabase
): Promise<T> {
  let lastErr: any;
  for (let attempt = 0; attempt < 2; attempt++) {
    const db = attempt === 0 && preferredDb ? preferredDb : await openDb();
    try {
      return await new Promise<T>((resolve, reject) => {
        try {
          const tx = db.transaction(storeNames, mode);
          executor(tx, resolve, reject);
        } catch (syncErr) {
          reject(syncErr);
        }
      });
    } catch (err) {
      lastErr = err;
      if (attempt === 0 && isDatabaseClosingError(err)) {
        if (dbInstance === db) {
          dbInstance = null;
        }
        openDbPromise = null;
        try {
          db.close();
        } catch {}
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

function getAllFromStore<T>(storeName: string, preferredDb?: IDBDatabase): Promise<T[]> {
  return runTransaction<T[]>(
    storeName,
    'readonly',
    (tx, resolve, reject) => {
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error || tx.error);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
    },
    preferredDb
  );
}

function countStore(storeName: string): Promise<number> {
  return runTransaction<number>(storeName, 'readonly', (tx, resolve, reject) => {
    const req = tx.objectStore(storeName).count();
    req.onsuccess = () => resolve(req.result || 0);
    req.onerror = () => reject(req.error || tx.error);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
  });
}

function putPendingOp(
  op: OutboxOperation,
  opts?: { verifyPut?: boolean; preferredDb?: IDBDatabase }
): Promise<void> {
  return runTransaction<void>(
    STORE_PENDING,
    'readwrite',
    (tx, resolve, reject) => {
      const pStore = tx.objectStore(STORE_PENDING);
      const pReq = pStore.put(op);
      let putDone = !opts?.verifyPut;
      if (opts?.verifyPut) {
        pReq.onsuccess = () => {
          putDone = true;
        };
        pReq.onerror = () => reject(pReq.error || tx.error);
      }
      tx.oncomplete = () => {
        if (putDone) resolve();
      };
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
    },
    opts?.preferredDb
  );
}

function ackCommittedOpLocally(opId: string, preferredDb?: IDBDatabase): Promise<void> {
  return runTransaction<void>(
    [STORE_PENDING, STORE_UPLOADS],
    'readwrite',
    (tx, resolve, reject) => {
      const pStore = tx.objectStore(STORE_PENDING);
      const uStore = tx.objectStore(STORE_UPLOADS);
      const reqDel = pStore.delete(opId);
      let delDone = false;
      reqDel.onsuccess = () => {
        delDone = true;
      };
      reqDel.onerror = () => reject(reqDel.error || tx.error);

      const uReq = uStore.getAll();
      uReq.onsuccess = () => {
        const uploads: PendingUpload[] = uReq.result || [];
        for (const u of uploads) {
          if (u.operationId === opId) {
            uStore.delete(u.id);
          }
        }
      };

      tx.oncomplete = () => {
        if (delDone) resolve();
      };
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
    },
    preferredDb
  );
}

/**
 * Converts a base64 Data URL to a native browser Blob
 */
export function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const mime = parts[0].match(/:(.*?);/)?.[1] || 'image/jpeg';
  const bstr = atob(parts[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) {
    u8arr[n] = bstr.charCodeAt(n);
  }
  return new Blob([u8arr], { type: mime });
}

/**
 * Error thrown on client-side validation failures or permanent rejection
 */
/**
 * When the server refuses a change for good, the optimistic local edit is no longer true.
 * Tell the app so it can warn the user and reload the real state from the server,
 * instead of silently showing a change that other devices will never see.
 */
export const OPERATION_FAILED_EVENT = 'talaie-op-failed';

/**
 * When this device last changed each record on the server (by ordering key, e.g. "project:ID").
 * A full reload that was already on its way before that moment carries the old copy and
 * must not overwrite the newer one on screen (it made a project jump back a step).
 */
const lastServerWriteAt = new Map<string, number>();
export function getLastServerWriteAt(orderingKey: string): number {
  return lastServerWriteAt.get(orderingKey) ?? 0;
}
const lastServerDeleteAt = new Map<string, number>();
export function getLastServerDeleteAt(orderingKey: string): number {
  return lastServerDeleteAt.get(orderingKey) ?? 0;
}

/**
 * After a save, the server's copy of the record (photos as stored files, lists as the server
 * keeps them). The app swaps it in right away instead of waiting for the live connection,
 * which is often unreliable on mobile networks. Without it the next edit was built on this
 * phone's own stale copy (e.g. a daily log still holding its photo data) and the server
 * refused it as "changing an earlier entry".
 */
export const SERVER_COPY_EVENT = 'talaie-server-copy';
function notifyServerCopy(orderingKey: string, record: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(SERVER_COPY_EVENT, { detail: { orderingKey, record } }));
  } catch {
    // ignore
  }
}
function notifyOperationFailed(failedOp: { type: string; errorReason: string; orderingKey: string }): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent(OPERATION_FAILED_EVENT, {
        detail: { type: failedOp.type, reason: failedOp.errorReason, orderingKey: failedOp.orderingKey },
      })
    );
  } catch {
    // ignore
  }
}

function normalizePermanentErrorReason(rawReason: string): string {
  if (
    rawReason.includes('پروژه مورد نظر یافت نشد') ||
    rawReason.toLowerCase().includes('not found') ||
    rawReason.includes('دیگر در دسترس نیست')
  ) {
    return 'این پروژه روی سرور حذف شده یا دیگر در دسترس نیست (تغییر کرده یا حذف شده است)';
  }
  if (
    rawReason.includes('این پروژه توسط مدیر تغییر کرده یا حذف شده است') ||
    (rawReason.includes('انتقال وضعیت') && rawReason.includes('مجاز نیست'))
  ) {
    return 'این پروژه توسط مدیر تغییر کرده یا حذف شده است';
  }
  return rawReason;
}

/**
 * Atomically moves a permanently failed operation from STORE_PENDING to STORE_FAILED.
 * Binary photo blobs in STORE_UPLOADS are NEVER deleted on failure.
 */
async function moveOpToFailed(op: OutboxOperation, rawReason: string): Promise<void> {
  const errorReason = normalizePermanentErrorReason(rawReason);
  await runTransaction<void>([STORE_PENDING, STORE_FAILED], 'readwrite', (tx, resolve, reject) => {
    const pStore = tx.objectStore(STORE_PENDING);
    const fStore = tx.objectStore(STORE_FAILED);

    pStore.delete(op.id);
    const failedOp: FailedOperation = {
      id: op.id,
      orderingKey: op.orderingKey,
      userId: op.userId,
      type: op.type,
      payload: op.payload,
      ...(op.baselineSnapshot ? { baselineSnapshot: op.baselineSnapshot } : {}),
      errorReason,
      failedAt: Date.now(),
      retryCount: op.retryCount + 1,
      originalCreatedAt: op.createdAt,
    };
    fStore.put(failedOp);

    tx.oncomplete = () => {
      notifyOperationFailed(failedOp);
      resolve();
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
  });
}

export class PermanentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PermanentError';
  }
}

/**
 * Error classification: Transient (retry indefinitely with backoff) vs Permanent
 * - Transient:
 *   - TypeError, AbortError, and network drop (based on message)
 *   - status 0 ONLY when the error is NOT a PostgrestError or PermanentError
 *   - HTTP status 408, 429, 5xx
 *   - 401, PGRST000-PGRST002, and PGRST301
 *   - 42501 ONLY without session
 * - Permanent:
 *   - PermanentError
 *   - Any PostgrestError that has a code and is not in the transient list (e.g. 42501 with session, P0001, 23505, 22P02, PGRST116)
 *   - Other 4xx HTTP statuses
 */
export function isTransientError(err: any, hasSession: boolean = true): boolean {
  if (!err) return false;

  // 1. PermanentError is ALWAYS permanent
  if (err instanceof PermanentError || err?.name === 'PermanentError') {
    return false;
  }

  const name = String(err?.name || '');
  const code = typeof err?.code === 'string' ? err.code.trim() : '';
  const httpStatus = Number(err?.status ?? 0);
  const innerStatus = Number(err?.statusCode ?? 0);
  const status =
    httpStatus > 0 ? httpStatus : innerStatus > 0 ? innerStatus : -1;
  const hasHttpStatus = (s: number) => httpStatus === s || innerStatus === s;
  const is5xx = (httpStatus >= 500 && httpStatus < 600) || (innerStatus >= 500 && innerStatus < 600);
  const msg = String(err?.message || '').toLowerCase();

  // StorageUnknownError is ALWAYS transient (thrown on network drops in Supabase Storage)
  if (name === 'StorageUnknownError' || name === 'StorageVectorsUnknownError') {
    return true;
  }

  // HTTP 408 / 429 / 5xx / 401 are ALWAYS transient even on StorageApiError with a string `code` (e.g. InternalError/SlowDown)
  if (hasHttpStatus(408) || hasHttpStatus(429) || hasHttpStatus(401) || is5xx) {
    return true;
  }

  // StorageApiError with { status: 400, statusCode: "403" } & RLS/JWT message when session is missing/stale
  if (
    hasHttpStatus(403) &&
    !hasSession &&
    /jwt|token|unauthor|row-level security|expired|permission/.test(msg)
  ) {
    return true;
  }

  // Any error that has no database code (or empty code) and status is 0, undefined, or -1 is transient
  // (e.g. Safari "Load failed" PostgrestError with code: '', status: 0 / undefined)
  if (!code && (status <= 0 || isNaN(status))) {
    return true;
  }

  // Determine whether this error is a Postgrest/Postgres DB code (e.g. PGRST*, P0001, 42501, 23505)
  const isDbCode = /^(PGRST\d+|[0-9A-Z]{5})$/.test(code);
  const isPostgrest =
    name === 'PostgrestError' ||
    isDbCode ||
    (typeof err === 'object' && ('details' in err || 'hint' in err));

  // If this error has a Postgrest/database error code:
  if (code && isDbCode) {
    // Transient codes:
    if (code === 'PGRST000' || code === 'PGRST001' || code === 'PGRST002' || code === 'PGRST301') {
      return true;
    }
    // 42501 (RLS violation) is transient ONLY if session is missing/expired
    if (code === '42501') {
      return !hasSession;
    }
    // All other database codes (P0001, 23505, 22P02, PGRST116, etc.) are permanent!
    return false;
  }

  // If it's a PostgrestError without a code:
  if (isPostgrest) {
    if (status === 408 || status === 429 || (status >= 500 && status < 600)) {
      return true;
    }
    if (status === 401) {
      return true;
    }
    if (status >= 400 && status < 500) {
      return false;
    }
  }

  // 2. HTTP status codes
  if (status === 408 || status === 429 || (status >= 500 && status < 600)) {
    return true;
  }
  if (status === 401) {
    return true;
  }
  if (status >= 400 && status < 500) {
    return false;
  }

  // 3. TypeError, AbortError, and network messages
  if (name === 'TypeError' || name === 'AbortError') {
    return true;
  }
  if (
    msg.includes('load failed') ||
    msg.includes('network') ||
    msg.includes('fetch') ||
    msg.includes('timeout') ||
    msg.includes('aborted') ||
    msg.includes('offline') ||
    msg.includes('connection')
  ) {
    return true;
  }

  // 4. status 0 ONLY when the error is NOT a PostgrestError or PermanentError
  if (status === 0 && !isPostgrest) {
    return true;
  }

  return false;
}

export function isPermanentError(err: any, hasSession: boolean = true): boolean {
  return !isTransientError(err, hasSession);
}

/**
 * Classifies retry safety for each OutboxMutationType.
 * Only operations whose repeating is proven to be strictly idempotent without duplicate
 * effects, concurrent write overwrites, or error throwing may return true.
 *
 * Proven Safe (Idempotent & Concurrent-Write Safe):
 * - CREATE_MATERIAL_REQUEST: RPC catches unique_violation, verifies project/ownership, does not overwrite server changes, and returns existing data (014_p2_3_material_requests.sql:126-146)
 * - DELETE_TICKET: Table delete by primary key id; repeating delete on deleted row is a no-op (src/utils/supabase.ts:1143)
 * - DELETE_MATERIAL_REQUEST: Table delete by primary key id; repeating delete on deleted row is a no-op (src/utils/supabase.ts:1366)
 *
 * NOT Safe (Non-idempotent, clobbers concurrent edits, or repeating can fail / corrupt state):
 * - CREATE_PROJECT: Direct insert without ON CONFLICT; repeat throws SQL 23505 (src/utils/supabase.ts:793-797)
 * - PATCH_PROJECT: RPC validates state transitions and array lengths; repeat throws hard exception (015_p3_final_qc_scoring_and_defects.sql:410-470)
 * - APPEND_PROJECT_EVALUATION: RPC blindly appends to evaluations JSON array; repeat duplicates entries (006_role_guards.sql:180)
 * - DELETE_PROJECT: RPC admin_delete_project throws exception if row is not found; repeat throws hard exception (011_p1_server_capacity_and_history_protection.sql:483-485)
 * - CREATE_TICKET: Upsert with onConflict: 'id' overwrites concurrent modifications made by another user (src/utils/supabase.ts:1085-1092)
 * - PATCH_TICKET: Read-modify-write without version check overwrites concurrent modifications made by another user (src/utils/supabase.ts:1110-1128)
 * - UPDATE_SETTINGS: only the changed fields (payload.changedKeys) are applied over the server copy; older ops without it overwrite (legacy) — admin (src/utils/supabase.ts:1243-1250)
 * - PATCH_MATERIAL_REQUEST: RPC validates status transitions and dispatch states; repeat throws exception (014_p2_3_material_requests.sql:282-285)
 */
function isAuthOrJwtFailure(err: any): boolean {
  if (!err) return false;
  const code = String(err?.code || '');
  const httpStatus = Number(err?.status ?? 0);
  const innerStatus = Number(err?.statusCode ?? 0);
  const hasStatus = (s: number) => httpStatus === s || innerStatus === s;
  const msg = String(err?.message || '').toLowerCase();
  if (code === '42501' || code === 'PGRST301' || hasStatus(401)) return true;
  if (hasStatus(403) && /jwt|token|unauthor|row-level security|expired|permission/.test(msg)) return true;
  if (hasStatus(400) && /jwt|exp.*claim|invalid.*token|expired/.test(msg)) return true;
  if (/jwt expired|'exp' claim timestamp check failed|invalid jwt/.test(msg)) return true;
  return false;
}

export function isOperationRetrySafe(type: OutboxMutationType): boolean {
  switch (type) {
    case 'DELETE_TICKET':
    case 'DELETE_MATERIAL_REQUEST':
      return true;
    case 'CREATE_MATERIAL_REQUEST':
    case 'CREATE_PROJECT':
    case 'PATCH_PROJECT':
    case 'APPEND_PROJECT_EVALUATION':
    case 'DELETE_PROJECT':
    case 'CREATE_TICKET':
    case 'PATCH_TICKET':
    case 'UPDATE_SETTINGS':
    case 'PATCH_MATERIAL_REQUEST':
    default:
      return false;
  }
}

/**
 * Exponential backoff: 15s, 30s, 60s, 120s, 240s, 480s, up to max 15 minutes (900s)
 */
function isPatchAlreadyAppliedOnServer(op: OutboxOperation, serverData: Record<string, any> | undefined): boolean {
  if (!serverData || op.type !== 'PATCH_PROJECT') return false;
  const patch = op.payload?.patch || op.payload;
  if (!patch || typeof patch !== 'object') return false;

  if (typeof patch.updatedAt === 'string' && patch.updatedAt && serverData.updatedAt === patch.updatedAt) {
    return true;
  }

  // Fallback check: server already moved from baseline to target status and carries all appended records
  if (!patch.status || serverData.status !== patch.status || op.baselineSnapshot?.status === patch.status) {
    return false;
  }
  const hasUnuploadedPlaceholders = ['beforePhotos', 'afterPhotos', 'completionPhotos', 'unavailabilityPhotos'].some(
    (f) => Array.isArray(patch[f]) && patch[f].some((ph: unknown) => ph === '')
  );
  if (hasUnuploadedPlaceholders) return false;

  const hasNewItemCheck = (field: string, keyFn: (item: any) => string | undefined): boolean => {
    if (!Array.isArray(patch[field])) return true;
    const baseIds = new Set<string>(op.baselineSnapshot?.arrayIds?.[field] || []);
    const serverItems: any[] = Array.isArray(serverData[field]) ? serverData[field] : [];
    const serverIds = new Set(serverItems.map(keyFn).filter(Boolean));
    for (const item of patch[field]) {
      const k = keyFn(item);
      if (k && !baseIds.has(k) && !serverIds.has(k)) {
        return false;
      }
    }
    return true;
  };
  if (
    hasNewItemCheck('dailyLogs', (i) => i?.id) &&
    hasNewItemCheck('stuckIncidents', (i) => i?.id) &&
    hasNewItemCheck('workSessions', (i) => (i?.startedAt ? `${i.byUserId || ''}@${i.startedAt}` : undefined))
  ) {
    if (
      patch.preInstallPhotosConfirmed === undefined ||
      Boolean(serverData.preInstallPhotosConfirmed) === Boolean(patch.preInstallPhotosConfirmed)
    ) {
      return true;
    }
  }
  return false;
}

export function getNextBackoffDelay(retryCount: number): number {
  const base = 15 * 1000;
  const delay = base * Math.pow(2, retryCount);
  const maxDelay = 15 * 60 * 1000;
  return Math.min(delay, maxDelay);
}

/** short stable fingerprint of a data URL (two FNV-1a hashes + length) */
export function contentKey(text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x5bd1e995);
    h2 ^= h2 >>> 15;
  }
  return `${(h1 >>> 0).toString(36)}${(h2 >>> 0).toString(36)}-${text.length.toString(36)}`;
}

/**
 * Extracts and deduplicates base64 images from payload.
 * Identical images (e.g. afterPhotos and completionPhotos referencing the same data URL)
 * are uploaded only once, and mapped to all target paths.
 */
export function extractUploadsAndDeduplicate(
  payload: any,
  operationId: string,
  orderingKey: string
): { cleanPayload: any; uploads: PendingUpload[] } {
  const cleanPayload = JSON.parse(JSON.stringify(payload));
  const uploadsMap = new Map<string, PendingUpload>();

  function walk(obj: any, currentPath: (string | number)[]) {
    if (!obj || typeof obj !== 'object') return;

    for (const [key, value] of Object.entries(obj)) {
      const path = [...currentPath, key];
      if (typeof value === 'string' && value.startsWith('data:')) {
        const isSignature = path.includes('customerSignature');
        const mimeType = isSignature ? 'image/png' : 'image/jpeg';
        const ext = isSignature ? 'png' : 'jpg';

        if (!uploadsMap.has(value)) {
          // Named after the photo's content: when a later change still carries the same photo
          // (e.g. an earlier daily log, while the first change is waiting to send), it maps to the
          // same stored file instead of a new copy, so the earlier entry stays identical and the
          // server does not refuse the change as "editing an earlier entry".
          const uuid = contentKey(value);
          const fileName = isSignature ? `signature-${uuid}.png` : `${uuid}.${ext}`;
          const blob = dataUrlToBlob(value);

          uploadsMap.set(value, {
            id: `${operationId}-upload-${uploadsMap.size}`,
            operationId,
            orderingKey,
            blob,
            fileName,
            mimeType,
            targets: [{ path }],
            createdAt: Date.now(),
          });
        } else {
          // Deduplicate: same file data encountered again, add another target path!
          uploadsMap.get(value)!.targets.push({ path });
        }
        obj[key] = '';
      } else if (typeof value === 'object') {
        walk(value, path);
      }
    }
  }

  walk(cleanPayload, []);
  return { cleanPayload, uploads: Array.from(uploadsMap.values()) };
}

/**
 * Applies a target path update onto an object
 */
export function setNestedValue(obj: any, path: (string | number)[], value: any) {
  let curr = obj;
  for (let i = 0; i < path.length - 1; i++) {
    const k = path[i];
    if (!curr[k]) return;
    curr = curr[k];
  }
  if (curr && path.length > 0) {
    curr[path[path.length - 1]] = value;
  }
}

/**
 * Computes difference between original project and updated project.
 * Excludes empty strings, unchanged primitives, and unchanged arrays/objects.
 */
export function computeProjectDiff(original: Project, updated: Partial<Project>): Partial<Project> {
  const diff: Partial<Project> = {};
  for (const [key, newVal] of Object.entries(updated)) {
    if (key === 'id' || key === 'createdAt' || key === '__fromCache') continue;
    const oldVal = (original as any)[key];

    // پاک کردن یک فیلد: '' یا undefined به null تبدیل می‌شود تا سرور هم پاکش کند.
    // قبلاً از patch حذف می‌شد، سرور مقدار قبلی را نگه می‌داشت و بعد از همگام‌سازی برمی‌گشت.
    if (newVal === '' || newVal === undefined || newVal === null) {
      const hadValue = oldVal !== undefined && oldVal !== null && oldVal !== '';
      if (hadValue) diff[key as keyof Project] = null as any;
      continue;
    }

    // Check equality for arrays
    if (Array.isArray(newVal)) {
      if (Array.isArray(oldVal) && JSON.stringify(newVal) === JSON.stringify(oldVal)) {
        continue;
      }
      diff[key as keyof Project] = newVal as any;
      continue;
    }

    // Check equality for objects
    if (newVal && typeof newVal === 'object') {
      if (oldVal && typeof oldVal === 'object' && JSON.stringify(newVal) === JSON.stringify(oldVal)) {
        continue;
      }
      diff[key as keyof Project] = newVal as any;
      continue;
    }

    // Primitives
    if (newVal !== oldVal) {
      diff[key as keyof Project] = newVal as any;
    }
  }
  return diff;
}

async function updateCountsInternal(): Promise<{ pending: number; failed: number }> {
  try {
    const [pendingCount, failedCount] = await Promise.all([
      countStore(STORE_PENDING),
      countStore(STORE_FAILED),
    ]);

    cachedPendingCount = pendingCount;
    cachedFailedCount = failedCount;

    pendingListeners.forEach((fn) => fn(pendingCount));
    failedListeners.forEach((fn) => fn(failedCount));

    return { pending: pendingCount, failed: failedCount };
  } catch {
    return { pending: cachedPendingCount, failed: cachedFailedCount };
  }
}

let lastOpTimestamp = 0;
function getUniqueTimestamp(): number {
  const now = Date.now();
  lastOpTimestamp = Math.max(now, lastOpTimestamp + 1);
  return lastOpTimestamp;
}

/**
 * Recovers abandoned IN_FLIGHT, COMMITTED_LOCAL_ACK_PENDING, and legacy unconfirmed
 * operations on startup/reconnection before queue processing begins.
 *
 * Safety Rules:
 * 1. Scoped strictly to processingUserId (foreign user records remain dormant).
 * 2. COMMITTED_LOCAL_ACK_PENDING: Atomically cleans up locally (deletes from STORE_PENDING
 *    and STORE_UPLOADS). Never dispatches to server.
 * 3. Existing UNKNOWN_OUTCOME and CONFLICT_HOLD: Preserved as-is.
 * 4. Abandoned IN_FLIGHT:
 *    - Retry-safe operations (DELETE_TICKET, DELETE_MATERIAL_REQUEST): Rescheduled as QUEUED with backoff.
 *    - Non-retry-safe operations: Held as UNKNOWN_OUTCOME with nextRetryAt === 0.
 * 5. Legacy records without executionState:
 *    - retryCount === 0: Treated as QUEUED.
 *    - retryCount > 0:
 *      * Retry-safe: QUEUED with backoff.
 *      * Non-retry-safe: Held as UNKNOWN_OUTCOME (LEGACY_UNCONFIRMED_ATTEMPT) with nextRetryAt === 0.
 * 6. Durability: Every write/delete transaction awaits tx.oncomplete with tx.onerror and tx.onabort.
 */
export async function performStartupRecovery(
  db: IDBDatabase,
  processingUserId: string
): Promise<void> {
  const operations = await getAllFromStore<OutboxOperation>(STORE_PENDING, db);

  if (operations.length === 0) return;

  const userOps = operations.filter((op) => op.userId === processingUserId);
  if (userOps.length === 0) return;

  for (const op of userOps) {
    // 1. COMMITTED_LOCAL_ACK_PENDING: Perform local cleanup only!
    if (op.executionState === 'COMMITTED_LOCAL_ACK_PENDING') {
      try {
        await ackCommittedOpLocally(op.id, db);
      } catch (err) {
        console.warn(`[StartupRecovery] Local cleanup failed for committed op ${op.id}:`, err);
      }
      continue;
    }

    // 2. Existing UNKNOWN_OUTCOME and CONFLICT_HOLD: Preserve held states!
    if (op.executionState === 'UNKNOWN_OUTCOME' || op.executionState === 'CONFLICT_HOLD') {
      continue;
    }

    // 3. Abandoned IN_FLIGHT: Reconnect after tab crash / reload
    if (op.executionState === 'IN_FLIGHT') {
      const isRetryable = isOperationRetrySafe(op.type);
      if (isRetryable) {
        op.executionState = 'QUEUED';
        op.retryCount++;
        op.nextRetryAt = Date.now() + getNextBackoffDelay(op.retryCount);
        op.lastError = 'ABANDONED_IN_FLIGHT_ON_RESTART: Scheduled for retry';
      } else {
        op.executionState = 'UNKNOWN_OUTCOME';
        op.unknownReason = 'ABANDONED_IN_FLIGHT_ON_RESTART';
        op.nextRetryAt = 0;
        op.lastError = 'ABANDONED_IN_FLIGHT_ON_RESTART: Non-idempotent operation held';
      }

      await putPendingOp(op, { preferredDb: db });
      continue;
    }

    // 4. Legacy records without executionState
    if (!op.executionState) {
      if (!op.retryCount || op.retryCount === 0) {
        op.executionState = 'QUEUED';
      } else {
        const isRetryable = isOperationRetrySafe(op.type);
        if (isRetryable) {
          op.executionState = 'QUEUED';
          if (!op.nextRetryAt) {
            op.nextRetryAt = Date.now() + getNextBackoffDelay(op.retryCount);
          }
        } else {
          op.executionState = 'UNKNOWN_OUTCOME';
          op.unknownReason = 'LEGACY_UNCONFIRMED_ATTEMPT';
          op.nextRetryAt = 0;
          op.lastError = 'LEGACY_UNCONFIRMED_ATTEMPT: Non-idempotent legacy operation held';
        }
      }

      await putPendingOp(op, { preferredDb: db });
      continue;
    }
  }
}

export const Outbox = {
  /**
   * Single unified entry point for all writes in the app:
   * 1. Saves operation and its uploads into IndexedDB in a single transaction.
   * 2. After IndexedDB write succeeds, applies optimistic local update.
   * 3. Triggers queue processing immediately.
   */
  async commit(
    mutation: OutboxMutation,
    userId: string,
    onOptimisticApply?: () => void
  ): Promise<void> {
    if (!userId) {
      throw new Error('برای انجام عملیات، ابتدا وارد حساب کاربری شوید.');
    }

    const opId = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

    // Extract any base64 images and deduplicate identical ones
    const { cleanPayload, uploads } = extractUploadsAndDeduplicate(
      mutation.payload,
      opId,
      mutation.orderingKey
    );

    const op: OutboxOperation = {
      id: opId,
      orderingKey: mutation.orderingKey,
      userId,
      type: mutation.type,
      payload: cleanPayload,
      createdAt: getUniqueTimestamp(),
      retryCount: 0,
      nextRetryAt: 0,
      executionState: 'QUEUED',
      baselineSnapshot: mutation.baselineSnapshot,
    };

    // Step 1: Save operation and uploads atomically to IndexedDB (reopens closed iOS IDB handles automatically)
    await runTransaction<void>([STORE_PENDING, STORE_UPLOADS], 'readwrite', (tx, resolve, reject) => {
      const opStore = tx.objectStore(STORE_PENDING);
      const uploadStore = tx.objectStore(STORE_UPLOADS);

      opStore.put(op);
      for (const u of uploads) {
        uploadStore.put(u);
      }

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new DOMException('تراکنش ذخیره‌سازی لغو شد.', 'AbortError'));
    });

    await updateCountsInternal();

    // Step 2: Only after Step 1 succeeds, execute optimistic local state update
    if (onOptimisticApply) {
      onOptimisticApply();
    }

    // Step 3: Trigger queue processing immediately (non-blocking)
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('talaie-trigger-offline-sync'));
    }
  },

  async getPendingCount(userId?: string): Promise<number> {
    if (userId) {
      const ops = await this.getPendingOperations(userId);
      return ops.length;
    }
    const { pending } = await updateCountsInternal();
    return pending;
  },

  subscribePendingCount(callback: (count: number) => void): () => void {
    pendingListeners.add(callback);
    callback(cachedPendingCount);
    updateCountsInternal();
    return () => {
      pendingListeners.delete(callback);
    };
  },

  async getFailedCount(userId?: string): Promise<number> {
    if (userId) {
      const ops = await this.getFailedOperations(userId);
      return ops.length;
    }
    const { failed } = await updateCountsInternal();
    return failed;
  },

  subscribeFailedCount(callback: (count: number) => void): () => void {
    failedListeners.add(callback);
    callback(cachedFailedCount);
    updateCountsInternal();
    return () => {
      failedListeners.delete(callback);
    };
  },

  async getFailedOperations(userId?: string): Promise<FailedOperation[]> {
    const ops = await getAllFromStore<FailedOperation>(STORE_FAILED);
    if (userId) {
      return ops.filter((op) => op.userId === userId);
    }
    return ops;
  },

  async getPendingOperations(userId?: string): Promise<OutboxOperation[]> {
    const ops = await getAllFromStore<OutboxOperation>(STORE_PENDING);
    if (userId) {
      return ops.filter((op) => op.userId === userId);
    }
    return ops;
  },

  /**
   * تخلیه و پاکسازی عملیات‌های در صف انتظار
   */
  async clearPendingOperations(userId?: string): Promise<number> {
    const ops = await this.getPendingOperations(userId);
    if (ops.length === 0) return 0;

    const opIds = new Set(ops.map((o) => o.id));
    await runTransaction<void>([STORE_PENDING, STORE_UPLOADS], 'readwrite', (tx, resolve, reject) => {
      const pStore = tx.objectStore(STORE_PENDING);
      const uStore = tx.objectStore(STORE_UPLOADS);

      for (const op of ops) {
        pStore.delete(op.id);
      }

      const uReq = uStore.getAll();
      uReq.onsuccess = () => {
        const uploads = (uReq.result || []) as PendingUpload[];
        for (const u of uploads) {
          if (opIds.has(u.operationId)) {
            uStore.delete(u.id);
          }
        }
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
    });

    await updateCountsInternal();
    return ops.length;
  },

  /**
   * Destructively purges all Outbox stores (pending, failed, uploads)
   * MUST only be called during a confirmed, destructive application reset.
   */
  async purgeAll(): Promise<void> {
    await runTransaction<void>([STORE_PENDING, STORE_FAILED, STORE_UPLOADS], 'readwrite', (tx, resolve, reject) => {
      tx.objectStore(STORE_PENDING).clear();
      tx.objectStore(STORE_FAILED).clear();
      tx.objectStore(STORE_UPLOADS).clear();

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new DOMException('خطا در پاک‌سازی صف‌های آفلاین', 'AbortError'));
    });
    await updateCountsInternal();
  },

  async retryFailedOperation(id: string, currentUserId: string): Promise<void> {
    if (!currentUserId || typeof currentUserId !== 'string' || currentUserId.trim() === '') {
      return;
    }
    const cleanUserId = currentUserId.trim();

    await runTransaction<void>([STORE_FAILED, STORE_PENDING], 'readwrite', (tx, resolve, reject) => {
      const failedStore = tx.objectStore(STORE_FAILED);
      const pendingStore = tx.objectStore(STORE_PENDING);

      const getReq = failedStore.get(id);
      getReq.onsuccess = () => {
        const item: FailedOperation | undefined = getReq.result;
        if (item) {
          if (!item.userId || item.userId !== cleanUserId) {
            // Cannot retry another user's failed operation or unowned item
            return;
          }
          failedStore.delete(id);
          // Preserve original createdAt and baselineSnapshot to maintain FIFO ordering & array rebasing!
          const restoredOp: OutboxOperation = {
            id: item.id,
            orderingKey: item.orderingKey,
            userId: item.userId,
            type: item.type,
            payload: item.payload,
            ...(item.baselineSnapshot ? { baselineSnapshot: item.baselineSnapshot } : {}),
            createdAt: item.originalCreatedAt || Date.now(),
            retryCount: 0,
            nextRetryAt: 0,
            executionState: 'QUEUED',
          };
          pendingStore.put(restoredOp);
        }
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
    });

    await updateCountsInternal();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('talaie-trigger-offline-sync'));
    }
  },

  /**
   * بررسی ایمن یک عملیات متوقف‌شده (UNKNOWN_OUTCOME / CONFLICT_HOLD / دارای تاخیر):
   * برای PATCH_PROJECT ابتدا آخرین نسخه‌ی سرور را می‌خواند؛ اگر تغییر قبلاً روی سرور ثبت شده باشد
   * بدون ارسال تکراری فقط محلی پاک می‌شود و در غیر این صورت دوباره در صف اجرا قرار می‌گیرد.
   */
  async reconcileAndRetryOperation(
    id: string,
    currentUserId: string,
    fetchProjectSnapshot?: (projectId: string) => Promise<ProjectSnapshotResult | null>
  ): Promise<'acknowledged' | 'requeued' | 'offline' | 'failed' | 'in_flight' | 'missing'> {
    if (!currentUserId || typeof currentUserId !== 'string' || currentUserId.trim() === '') {
      return 'missing';
    }
    const cleanUserId = currentUserId.trim();
    const pending = await this.getPendingOperations(cleanUserId);
    const op = pending.find((o) => o.id === id);
    if (!op) return 'missing';

    if (op.executionState === 'IN_FLIGHT' || isOpInFlight(op.id)) {
      return 'in_flight';
    }
    if (op.executionState === 'COMMITTED_LOCAL_ACK_PENDING') {
      await ackCommittedOpLocally(op.id);
      await updateCountsInternal();
      return 'acknowledged';
    }

    if (op.type === 'PATCH_PROJECT' && fetchProjectSnapshot) {
      const projectId = op.payload?.id || op.orderingKey.replace('project:', '');
      const snapshot = await fetchProjectSnapshot(projectId);
      if (snapshot && 'notFound' in snapshot && snapshot.notFound) {
        await moveOpToFailed(op, 'پروژه مورد نظر یافت نشد');
        return 'failed';
      }
      if (!snapshot) {
        return 'offline';
      }
      if (
        isPatchAlreadyAppliedOnServer(op, snapshot.data) ||
        isSupersededStatusOnlyPatch(op.payload?.patch, snapshot.status, op.baselineSnapshot?.status)
      ) {
        lastServerWriteAt.set(op.orderingKey, Date.now());
        await ackCommittedOpLocally(op.id);
        await updateCountsInternal();
        notifyServerCopy(op.orderingKey, { ...(snapshot.data || {}), id: projectId });
        return 'acknowledged';
      }
    }

    op.executionState = 'QUEUED';
    op.nextRetryAt = 0;
    op.unknownReason = undefined;
    op.conflictDetails = undefined;
    op.lastError = undefined;
    await putPendingOp(op);
    await updateCountsInternal();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('talaie-trigger-offline-sync'));
    }
    return 'requeued';
  },

  /**
   * بررسی و ارسال مجدد عملیات‌های گیرکرده یا ناموفق یک پروژه خاص
   */
  async reconcileProjectOperations(
    projectId: string,
    currentUserId: string,
    fetchProjectSnapshot?: (projectId: string) => Promise<ProjectSnapshotResult | null>
  ): Promise<{ acknowledged: number; requeued: number; failedMoved: number; offline: boolean }> {
    const key = `project:${projectId}`;
    const [pending, failed] = await Promise.all([
      this.getPendingOperations(currentUserId),
      this.getFailedOperations(currentUserId),
    ]);
    let acknowledged = 0;
    let requeued = 0;
    let failedMoved = 0;
    let offline = false;

    for (const f of failed.filter((x) => x.orderingKey === key)) {
      await this.retryFailedOperation(f.id, currentUserId);
      failedMoved++;
    }
    const freshPending = failedMoved > 0 ? await this.getPendingOperations(currentUserId) : pending;
    for (const op of freshPending.filter((x) => x.orderingKey === key).sort((a, b) => a.createdAt - b.createdAt)) {
      if (
        op.executionState === 'UNKNOWN_OUTCOME' ||
        op.executionState === 'CONFLICT_HOLD' ||
        op.executionState === 'COMMITTED_LOCAL_ACK_PENDING' ||
        (op.nextRetryAt && op.nextRetryAt > Date.now()) ||
        op.retryCount > 0
      ) {
        const res = await this.reconcileAndRetryOperation(op.id, currentUserId, fetchProjectSnapshot);
        if (res === 'acknowledged') acknowledged++;
        else if (res === 'requeued') requeued++;
        else if (res === 'offline') offline = true;
      }
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('talaie-trigger-offline-sync'));
    }
    return { acknowledged, requeued, failedMoved, offline };
  },

  async deleteFailedOperation(id: string, currentUserId: string): Promise<void> {
    if (!currentUserId || typeof currentUserId !== 'string' || currentUserId.trim() === '') {
      return;
    }
    const cleanUserId = currentUserId.trim();

    await runTransaction<void>([STORE_FAILED, STORE_UPLOADS], 'readwrite', (tx, resolve, reject) => {
      const failedStore = tx.objectStore(STORE_FAILED);
      const uploadsStore = tx.objectStore(STORE_UPLOADS);

      const getReq = failedStore.get(id);
      getReq.onsuccess = () => {
        const item: FailedOperation | undefined = getReq.result;
        if (item) {
          if (!item.userId || item.userId !== cleanUserId) {
            // Cannot delete another user's failed operation or unowned item
            return;
          }
          failedStore.delete(id);

          const reqAll = uploadsStore.getAll();
          reqAll.onsuccess = () => {
            const uploads: PendingUpload[] = reqAll.result || [];
            for (const u of uploads) {
              if (u.operationId === id) {
                uploadsStore.delete(u.id);
              }
            }
          };
        }
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
    });

    await updateCountsInternal();
  },

  /**
   * بازیابی ایمن و بازگرداندن عملیات‌های متریال متوقف‌شده در صف خطای دائم
   * که صرفاً به دلیل عدم پیاده‌سازی جداول سرور متوقف شده بودند.
   * 
   * اصول تضمین‌شده:
   * 1. احراز هویت اجباری: targetUserId الزامی است و ورودی خالی/نامعتبر هیچ تغییری در دیتابیس ایجاد نمی‌کند.
   * 2. تفکیک دقیق: صرفاً عملیات‌های متریال با خطای FEATURE_NOT_IMPLEMENTED_ON_SERVER انتخاب می‌شوند.
   * 3. حفظ خطاهای دائمی نامرتبط: خطاهای دیگر (مانند 404، نقض قوانین پروژه یا RLS) در STORE_FAILED دست‌نخورده باقی می‌مانند.
   * 4. صیانت از ترتیب زمانی (FIFO): زمان اولیه (originalCreatedAt) حفظ می‌شود تا وابستگی‌ها و تقدم عملیات رعایت شوند.
   * 5. ممانعت قطعی از تکرار: شناسه‌های موجود در STORE_PENDING بررسی شده و عملیات تکراری ایجاد نمی‌شود.
   * 6. تراکنش اتمیک: حذف از STORE_FAILED و ثبت در STORE_PENDING در یک تراکنش واحد انجام می‌گیرد.
   */
  async requeueUnsupportedMaterialOperations(targetUserId: string): Promise<{
    requeuedCount: number;
    requeuedIds: string[];
  }> {
    if (!targetUserId || typeof targetUserId !== 'string' || targetUserId.trim() === '') {
      return { requeuedCount: 0, requeuedIds: [] };
    }
    const cleanTargetUserId = targetUserId.trim();

    const requeuedIds: string[] = [];

    await runTransaction<void>([STORE_FAILED, STORE_PENDING], 'readwrite', (tx, resolve, reject) => {
      requeuedIds.length = 0;
      const failedStore = tx.objectStore(STORE_FAILED);
      const pendingStore = tx.objectStore(STORE_PENDING);

      const reqFailed = failedStore.getAll();
      const reqPending = pendingStore.getAll();

      let failedList: FailedOperation[] = [];
      let pendingList: OutboxOperation[] = [];
      let loadedCount = 0;

      const checkBothLoaded = () => {
        loadedCount++;
        if (loadedCount < 2) return;

        const pendingIds = new Set(pendingList.map((p) => p.id));

        for (const item of failedList) {
          if (!item.userId || item.userId !== cleanTargetUserId) {
            continue;
          }

          const isMaterialOp =
            (item.orderingKey && item.orderingKey.startsWith('material:')) ||
            item.type === 'CREATE_MATERIAL_REQUEST' ||
            item.type === 'PATCH_MATERIAL_REQUEST' ||
            item.type === 'DELETE_MATERIAL_REQUEST';

          const isServerNotImplementedError =
            item.errorReason.includes('FEATURE_NOT_IMPLEMENTED_ON_SERVER') ||
            item.errorReason.includes('همگام‌سازی ابری متریال هنوز در سرور فعال نشده است') ||
            item.errorReason.includes('در انتظار مایگریشن') ||
            item.errorReason.includes('در انتظار اجرای مایگریشن');

          if (isMaterialOp && isServerNotImplementedError) {
            if (!pendingIds.has(item.id)) {
              failedStore.delete(item.id);
              const restoredOp: OutboxOperation = {
                id: item.id,
                orderingKey: item.orderingKey,
                userId: item.userId,
                type: item.type,
                payload: item.payload,
                createdAt: item.originalCreatedAt || Date.now(),
                retryCount: 0,
                nextRetryAt: 0,
              };
              pendingStore.put(restoredOp);
              requeuedIds.push(item.id);
              pendingIds.add(item.id);
            }
          }
        }
      };

      reqFailed.onsuccess = () => {
        failedList = reqFailed.result || [];
        checkBothLoaded();
      };
      reqPending.onsuccess = () => {
        pendingList = reqPending.result || [];
        checkBothLoaded();
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
    });

    await updateCountsInternal();
    if (requeuedIds.length > 0 && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('talaie-trigger-offline-sync'));
    }

    return { requeuedCount: requeuedIds.length, requeuedIds };
  },

  /**
   * Applies all pending operations in the Outbox on top of server projects
   * so unsent in-flight changes never flicker or disappear from the screen.
   */
  async applyPendingToProjects(
    serverProjects: Project[],
    pendingOps?: OutboxOperation[],
    currentUserId?: string
  ): Promise<Project[]> {
    const ops = pendingOps || (await Outbox.getPendingOperations(currentUserId));
    // Pre-failure zombie ops (createdAt <= failedAtForKey) are skipped by processQueue and must not overwrite the UI
    let blockedUntil: Map<string, number> | null = null;
    if (!pendingOps) {
      try {
        const failed = await Outbox.getFailedOperations(currentUserId);
        if (failed.length > 0) {
          blockedUntil = new Map<string, number>();
          for (const f of failed) {
            if (currentUserId && f.userId !== currentUserId) continue;
            const t = typeof f.failedAt === 'number' ? f.failedAt : Number.MAX_SAFE_INTEGER;
            blockedUntil.set(f.orderingKey, Math.max(blockedUntil.get(f.orderingKey) ?? 0, t));
          }
        }
      } catch {
        blockedUntil = null;
      }
    }
    const result = [...serverProjects];
    const projectOps = ops
      // a change held because the server's copy contradicts it (e.g. the job was completed or
      // cancelled meanwhile) is not shown: the server's state is the true one
      .filter((op) => !(op.executionState === 'CONFLICT_HOLD' && !isRetryableHold(op)))
      .filter((op) => {
        if (!blockedUntil) return true;
        const failedAt = blockedUntil.get(op.orderingKey);
        return failedAt === undefined || op.createdAt > failedAt;
      })
      .filter((op) => op.orderingKey.startsWith('project:') && (!currentUserId || op.userId === currentUserId))
      .sort((a, b) => a.createdAt - b.createdAt);

    for (const op of projectOps) {
      if (op.type === 'CREATE_PROJECT') {
        const p = op.payload?.project || op.payload;
        if (p && p.id) {
          const idx = result.findIndex((x) => x.id === p.id);
          if (idx >= 0) {
            result[idx] = { ...result[idx], ...p };
          } else {
            result.unshift(p);
          }
        }
      } else if (op.type === 'PATCH_PROJECT') {
        const id = op.payload?.id;
        const patch = op.payload?.patch || op.payload;
        if (id && patch) {
          const idx = result.findIndex((x) => x.id === id);
          if (idx >= 0) {
            // _auditReason فقط برای تاریخچه‌ی سرور است و نباید روی خود پروژه بماند
            const { _auditReason: _ignored, ...rest } = patch as Record<string, unknown>;
            // photos still waiting to upload are stored as empty entries: never wipe existing server photos with []
            for (const field of ['beforePhotos', 'afterPhotos', 'completionPhotos', 'unavailabilityPhotos']) {
              if (Array.isArray(rest[field])) {
                const rawArr = rest[field] as unknown[];
                const hadPlaceholder = rawArr.some((ph) => ph === '');
                const cleaned = rawArr.filter((ph) => ph !== '');
                if (hadPlaceholder) {
                  const existing = Array.isArray((result[idx] as any)[field]) ? ((result[idx] as any)[field] as unknown[]) : [];
                  rest[field] = Array.from(new Set([...existing, ...cleaned]));
                } else {
                  rest[field] = cleaned;
                }
              }
            }
            if (Array.isArray(rest.proposalImages)) {
              const rawImgs = rest.proposalImages as any[];
              const cleanedImgs = rawImgs.filter((img) => img && img.url !== '');
              if (rawImgs.some((img) => !img || img.url === '') && cleanedImgs.length === 0 && Array.isArray(result[idx].proposalImages)) {
                rest.proposalImages = result[idx].proposalImages;
              } else {
                rest.proposalImages = cleanedImgs;
              }
            }
            if (Array.isArray(rest.dailyLogs)) {
              const existingLogs = Array.isArray(result[idx].dailyLogs) ? result[idx].dailyLogs : [];
              const existingById = new Map(existingLogs.map((l) => [l?.id, l]));
              rest.dailyLogs = (rest.dailyLogs as any[]).map((log) => {
                if (!log || !Array.isArray(log.photos)) return log;
                const hadPlaceholder = log.photos.some((ph: unknown) => ph === '');
                const cleaned = log.photos.filter((ph: unknown) => ph !== '');
                if (hadPlaceholder) {
                  const srvPhotos = Array.isArray(existingById.get(log.id)?.photos) ? existingById.get(log.id)!.photos : [];
                  return { ...log, photos: Array.from(new Set([...srvPhotos, ...cleaned])) };
                }
                return { ...log, photos: cleaned };
              });
            }
            if (Array.isArray(rest.stuckIncidents)) {
              const existingIncs = Array.isArray(result[idx].stuckIncidents) ? result[idx].stuckIncidents : [];
              const existingById = new Map(existingIncs.map((inc) => [inc?.id, inc]));
              rest.stuckIncidents = (rest.stuckIncidents as any[]).map((inc) => {
                if (!inc || !Array.isArray(inc.photos)) return inc;
                const hadPlaceholder = inc.photos.some((ph: unknown) => ph === '');
                const cleaned = inc.photos.filter((ph: unknown) => ph !== '');
                if (hadPlaceholder) {
                  const srvPhotos = Array.isArray(existingById.get(inc.id)?.photos) ? existingById.get(inc.id)!.photos : [];
                  return { ...inc, photos: Array.from(new Set([...srvPhotos, ...cleaned])) };
                }
                return { ...inc, photos: cleaned };
              });
            }
            if (rest.customerSignature === '') {
              delete rest.customerSignature;
            }
            result[idx] = { ...result[idx], ...(rest as Partial<Project>) };
          }
        }
      } else if (op.type === 'APPEND_PROJECT_EVALUATION') {
        const id = op.payload?.id;
        const evaluation = op.payload?.evaluation;
        if (id && evaluation) {
          const idx = result.findIndex((x) => x.id === id);
          if (idx >= 0) {
            const evals = [...(result[idx].evaluations || []), evaluation];
            result[idx] = { ...result[idx], evaluations: evals };
          }
        }
      } else if (op.type === 'DELETE_PROJECT') {
        const id = op.payload?.id || op.payload;
        if (id) {
          const idx = result.findIndex((x) => x.id === id);
          if (idx >= 0) {
            result.splice(idx, 1);
          }
        }
      }
    }

    return result;
  },

  /**
   * Applies all pending operations in the Outbox on top of server tickets
   */
  async applyPendingToTickets(
    serverTickets: Ticket[],
    pendingOps?: OutboxOperation[],
    currentUserId?: string
  ): Promise<Ticket[]> {
    const ops = pendingOps || (await Outbox.getPendingOperations(currentUserId));
    const result = [...serverTickets];
    const ticketOps = ops
      .filter((op) => op.orderingKey.startsWith('ticket:') && (!currentUserId || op.userId === currentUserId))
      .sort((a, b) => a.createdAt - b.createdAt);

    for (const op of ticketOps) {
      if (op.type === 'CREATE_TICKET') {
        const t = op.payload?.ticket || op.payload;
        if (t && t.id) {
          const idx = result.findIndex((x) => x.id === t.id);
          if (idx >= 0) {
            result[idx] = { ...result[idx], ...t };
          } else {
            result.unshift(t);
          }
        }
      } else if (op.type === 'PATCH_TICKET') {
        const id = op.payload?.id;
        const patch = op.payload?.patch || op.payload;
        if (id && patch) {
          const idx = result.findIndex((x) => x.id === id);
          if (idx >= 0) {
            result[idx] = { ...result[idx], ...patch };
          }
        }
      } else if (op.type === 'DELETE_TICKET') {
        const id = op.payload?.id || op.payload;
        if (id) {
          const idx = result.findIndex((x) => x.id === id);
          if (idx >= 0) {
            result.splice(idx, 1);
          }
        }
      }
    }

    return result;
  },

  /**
   * Applies all pending and un-synced operations in the Outbox on top of material requests
   */
  async applyPendingToMaterialRequests(
    serverRequests: MaterialRequest[],
    pendingOps?: Array<OutboxOperation | FailedOperation>,
    currentUserId?: string
  ): Promise<MaterialRequest[]> {
    let ops: Array<OutboxOperation | FailedOperation> = [];
    if (pendingOps) {
      ops = pendingOps;
    } else {
      const [pending, failed] = await Promise.all([
        Outbox.getPendingOperations(currentUserId),
        Outbox.getFailedOperations(currentUserId),
      ]);
      ops = [...pending, ...failed];
    }

    const result = [...serverRequests];
    const matOps = ops
      .filter(
        (op) =>
          op.orderingKey &&
          op.orderingKey.startsWith('material:') &&
          (!currentUserId || op.userId === currentUserId)
      )
      .sort((a, b) => {
        const timeA = (a as any).createdAt ?? (a as any).originalCreatedAt ?? 0;
        const timeB = (b as any).createdAt ?? (b as any).originalCreatedAt ?? 0;
        return timeA - timeB;
      });

    for (const op of matOps) {
      if (op.type === 'CREATE_MATERIAL_REQUEST') {
        const r = op.payload?.request || op.payload;
        if (r && r.id) {
          const idx = result.findIndex((x) => x.id === r.id);
          if (idx >= 0) {
            result[idx] = { ...result[idx], ...r };
          } else {
            result.unshift(r);
          }
        }
      } else if (op.type === 'PATCH_MATERIAL_REQUEST') {
        const id = op.payload?.id;
        const patch = op.payload?.patch || op.payload;
        if (id && patch) {
          const idx = result.findIndex((x) => x.id === id);
          if (idx >= 0) {
            result[idx] = { ...result[idx], ...patch };
          }
        }
      } else if (op.type === 'DELETE_MATERIAL_REQUEST') {
        const id = op.payload?.id || op.payload;
        if (id) {
          const idx = result.findIndex((x) => x.id === id);
          if (idx >= 0) {
            result.splice(idx, 1);
          }
        }
      }
    }

    return result;
  },

  /**
   * Applies pending settings update
   */
  async applyPendingToSettings(
    serverSettings: SystemSettings,
    pendingOps?: OutboxOperation[]
  ): Promise<SystemSettings> {
    const ops = pendingOps || (await Outbox.getPendingOperations());
    let result = { ...serverSettings };
    const settingsOps = ops
      .filter((op) => op.orderingKey === 'settings')
      .sort((a, b) => a.createdAt - b.createdAt);

    for (const op of settingsOps) {
      if (op.type === 'UPDATE_SETTINGS') {
        const s = op.payload?.settings || op.payload;
        const changed: string[] | undefined = op.payload?.changedKeys;
        if (s && Array.isArray(changed)) {
          // only the fields this device changed; the rest keeps the server's newer values
          const next: any = { ...result };
          for (const k of changed) next[k] = (s as any)[k];
          result = next;
        } else if (s) {
          result = { ...result, ...s };
        }
      }
    }

    return result;
  },

  /**
   * Main Queue Processor entry point.
   * Acquires the exclusive Web Lock 'talaie_outbox_master_lock' to prevent multi-tab concurrency.
   * If Web Locks API is unavailable, fails closed (returns immediately).
   */
  async processQueue(handlers: OutboxQueueHandlers): Promise<void> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    if (!handlers.currentUserId) return;
    if (isProcessing) {
      pendingRerunHandlers = handlers;
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.locks ||
      typeof navigator.locks.request !== 'function'
    ) {
      console.warn(
        '[Outbox] Web Locks API unavailable. Processing halted to prevent multi-tab concurrency violations.'
      );
      return;
    }

    await navigator.locks.request(
      'talaie_outbox_master_lock',
      { ifAvailable: true },
      async (lock) => {
        if (!lock) {
          // Another tab or worker is holding the master lock. Yield immediately.
          return;
        }
        await this.internalProcessQueue(handlers);
      }
    );
  },

  /**
   * Internal Outbox processor executed under exclusive master Web Lock:
   * - Different orderingKeys run in parallel.
   * - Same orderingKey runs in strict FIFO sequential order.
   * - A failed operation stops ONLY its own orderingKey.
   * - User B does NOT send User A's operations.
   * - Atomic transaction updates payload and removes upload records.
   */
  async internalProcessQueue(handlers: OutboxQueueHandlers): Promise<void> {
    if (isProcessing) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    if (!handlers.currentUserId) return;

    // Capture session epoch & processing user identity BEFORE any asynchronous operations
    const capturedRunEpoch = handlers.getCurrentSessionEpoch
      ? handlers.getCurrentSessionEpoch()
      : 0;
    const processingUserId = handlers.currentUserId;
    const currentRunId = ++activeProcessingRunId;
    isProcessing = true;

    const isSessionValid = (op?: OutboxOperation): boolean => {
      if (activeProcessingRunId !== currentRunId) return false;
      if (handlers.getCurrentSessionEpoch) {
        if (handlers.getCurrentSessionEpoch() !== capturedRunEpoch) return false;
      }
      if (handlers.hasSession && !handlers.hasSession()) return false;
      if (op && op.userId !== processingUserId) return false;
      return true;
    };

    try {
      const db = await openDb();
      if (!isSessionValid()) return;

      // 0. Perform startup recovery under the master Web Lock
      await performStartupRecovery(db, processingUserId);
      if (!isSessionValid()) return;

      // 1. Fetch all pending operations
      const operations = await getAllFromStore<OutboxOperation>(STORE_PENDING, db);

      if (operations.length === 0 || !isSessionValid()) return;

      // 2. Fetch all failed operations to know blocked ordering keys (SCOPED TO CURRENT USER)
      const failedList = await getAllFromStore<FailedOperation>(STORE_FAILED, db);

      if (!isSessionValid()) return;

      const myFailedList = failedList.filter((f) => f.userId === processingUserId);
      // A failed change holds back only the changes that were queued behind it when it failed
      // (they were built on top of it). Changes made afterwards start from the server's real state
      // (the app reloads it after a failure), so they must not wait forever behind an old failure:
      // that kept every later edit of the project on this phone and never sent it to anyone else.
      const blockedUntil = new Map<string, number>();
      for (const f of myFailedList) {
        const t = typeof f.failedAt === 'number' ? f.failedAt : Number.MAX_SAFE_INTEGER;
        blockedUntil.set(f.orderingKey, Math.max(blockedUntil.get(f.orderingKey) ?? 0, t));
      }
      const blockedKeys = new Set<string>();

      // 3. Group operations by orderingKey
      const opsByKey = new Map<string, OutboxOperation[]>();
      for (const op of operations) {
        if (!opsByKey.has(op.orderingKey)) {
          opsByKey.set(op.orderingKey, []);
        }
        opsByKey.get(op.orderingKey)!.push(op);
      }

      // 4. Fetch all pending uploads
      const allUploads = await getAllFromStore<PendingUpload>(STORE_UPLOADS, db);

      if (!isSessionValid()) return;

      // 5. Process different orderingKeys concurrently in parallel!
      const keyPromises: Promise<void>[] = [];

      for (const [key, ops] of opsByKey.entries()) {
        // If this key has a failed operation for the current user, block the ops queued before it failed
        if (blockedKeys.has(key)) {
          continue;
        }
        const failedAtForKey = blockedUntil.get(key);
        if (failedAtForKey !== undefined) {
          const afterFailure = ops.filter((o) => o.createdAt > failedAtForKey);
          if (afterFailure.length === 0) continue;
          ops.length = 0;
          ops.push(...afterFailure);
        }

        // If this key is actively in-flight, do NOT spawn a duplicate processor!
        if (activeLeases.has(key)) {
          continue;
        }

        // Sort chronologically (FIFO on this key)
        ops.sort((a, b) => a.createdAt - b.createdAt);

        const processKeyOps = async () => {
          for (const op of ops) {
            // Check cancellation on account switch or logout
            if (!isSessionValid(op)) return;

            // 1. Foreign-user operation check:
            // An operation may ONLY be dispatched when op.userId === currentUserId.
            // Foreign-user operations must remain dormant in STORE_PENDING.
            // They must NEVER be executed using the current user's JWT.
            if (!op.userId || op.userId !== processingUserId) {
              continue;
            }

            // 2. Conflict Hold check:
            // If this operation is already held in CONFLICT_HOLD, keep it held
            // and stop further processing for this key to preserve causal ordering.
            if (op.executionState === 'CONFLICT_HOLD') {
              // A check that failed only because the network dropped is tried again later.
              // (It used to stay held forever: the change showed on this phone but never
              // reached the server or anyone else, and blocked every later change of the job.)
              if (
                !(isRetryableHold(op) || isRecheckableLifecycleHold(op)) ||
                (op.nextRetryAt && Date.now() < op.nextRetryAt)
              ) {
                break;
              }
              op.executionState = 'QUEUED';
              op.conflictDetails = undefined;
            }

            // 3. Unresolved non-idempotent operation check:
            // Non-idempotent operations (e.g. APPEND_PROJECT_EVALUATION) must NEVER be automatically
            // retried after UNKNOWN_OUTCOME. For PATCH_PROJECT with a live snapshot checker, we can
            // safely reconcile against the server so a single dropped 3G response doesn't permanently
            // freeze the project's queue.
            if (op.executionState === 'UNKNOWN_OUTCOME' && !isOperationRetrySafe(op.type)) {
              if (
                op.type === 'PATCH_PROJECT' &&
                handlers.fetchProjectSnapshot &&
                (!op.nextRetryAt || Date.now() >= op.nextRetryAt)
              ) {
                const projectId = op.payload?.id || op.orderingKey.replace('project:', '');
                let snap: ProjectSnapshotResult | null = null;
                try {
                  snap = await handlers.fetchProjectSnapshot(projectId);
                } catch {
                  snap = null;
                }
                if (!snap) {
                  op.retryCount = (op.retryCount || 0) + 1;
                  op.nextRetryAt = Date.now() + getNextBackoffDelay(op.retryCount);
                  await putPendingOp(op);
                  break;
                }
                if ('notFound' in snap && snap.notFound) {
                  await moveOpToFailed(op, 'پروژه مورد نظر یافت نشد');
                  blockedKeys.add(key);
                  break;
                }
                const live = snap as Exclude<ProjectSnapshotResult, { notFound: true }>;
                if (
                  isPatchAlreadyAppliedOnServer(op, live.data) ||
                  isSupersededStatusOnlyPatch(op.payload?.patch, live.status, op.baselineSnapshot?.status)
                ) {
                  lastServerWriteAt.set(op.orderingKey, Date.now());
                  await ackCommittedOpLocally(op.id);
                  notifyServerCopy(op.orderingKey, { ...(live.data || {}), id: projectId });
                  continue;
                }
                // Proven never committed: server updatedAt still matches our pre-dispatch baseline
                if (op.baselineSnapshot?.updatedAt && live.updatedAt === op.baselineSnapshot.updatedAt) {
                  op.executionState = 'QUEUED';
                  op.unknownReason = undefined;
                  op.nextRetryAt = 0;
                  await putPendingOp(op);
                } else {
                  op.retryCount = (op.retryCount || 0) + 1;
                  op.nextRetryAt = Date.now() + getNextBackoffDelay(op.retryCount);
                  await putPendingOp(op);
                  break;
                }
              } else {
                break;
              }
            }

            // 4. Committed operation local acknowledgment retry:
            // If this operation was already committed on the server in a previous run,
            // NEVER re-dispatch it to Supabase! Retry ONLY local IndexedDB acknowledgment.
            if (op.executionState === 'COMMITTED_LOCAL_ACK_PENDING') {
              let ackSuccess = false;
              try {
                await ackCommittedOpLocally(op.id);
                ackSuccess = true;
              } catch (retryAckErr: any) {
                console.warn(
                  `[Outbox] Local acknowledgment retry failed for committed op ${op.id}:`,
                  retryAckErr
                );
                op.lastError = `LOCAL_ACK_RETRY_FAILED: ${retryAckErr?.message || String(retryAckErr)}`;
                try {
                  await putPendingOp(op);
                } catch {}
                // Halt this ordering key so subsequent operations cannot overtake it!
                break;
              }

              if (ackSuccess) {
                // Continue to next operation on this key
                continue;
              }
            }

            // 5. Exponential backoff check: skip if within backoff period
            if (op.nextRetryAt && Date.now() < op.nextRetryAt) {
              break;
            }

            // Keep live server data so we can rebase list arrays AFTER photo uploads substitute
            // storage paths (otherwise rebasing first shifts array indices and corrupts photo targets!).
            let rebaseLiveServerData: Record<string, any> | undefined;

            // 6. Baseline snapshot conflict detection (for PATCH_PROJECT):
            if (op.executionState !== 'COMMITTED_LOCAL_ACK_PENDING' && op.type === 'PATCH_PROJECT' && op.baselineSnapshot) {
              if (!handlers.fetchProjectSnapshot) {
                // FAIL-CLOSED: Missing snapshot handler must halt dispatch immediately!
                op.executionState = 'CONFLICT_HOLD';
                op.conflictDetails = {
                  reason:
                    'SNAPSHOT_HANDLER_UNAVAILABLE: تابع دریافت وضعیت سرور پیکربندی نشده است. جهت حفظ یکپارچگی، عملیات متوقف شد.',
                  detectedAt: Date.now(),
                };

                await putPendingOp(op);

                break; // Halt this key, do not dispatch
              }

              const projectId = op.payload?.id || op.orderingKey.replace('project:', '');
              let serverSnapshot: ProjectSnapshotResult | null = null;
              let snapshotFetchFailed = false;
              let snapshotErrorReason = '';
              let projectNotFound = false;

              try {
                serverSnapshot = await handlers.fetchProjectSnapshot(projectId);
                // CRITICAL: Revalidate session identity and epoch immediately after await!
                if (!isSessionValid(op)) return;

                if (!serverSnapshot) {
                  snapshotFetchFailed = true;
                  snapshotErrorReason = 'SERVER_SNAPSHOT_UNAVAILABLE';
                } else if ('notFound' in serverSnapshot && serverSnapshot.notFound) {
                  projectNotFound = true;
                }
              } catch (err: any) {
                if (!isSessionValid(op)) return;
                if (err instanceof PermanentError || err?.name === 'PermanentError') {
                  projectNotFound = true;
                  snapshotErrorReason = err?.message || 'پروژه مورد نظر یافت نشد';
                } else {
                  snapshotFetchFailed = true;
                  snapshotErrorReason = err?.message || 'SNAPSHOT_FETCH_ERROR';
                }
              }

              // Deleted/inaccessible project confirmed by authenticated server query: move cleanly to failed store once
              // instead of retrying in CONFLICT_HOLD forever.
              if (projectNotFound) {
                await moveOpToFailed(op, snapshotErrorReason || 'پروژه مورد نظر یافت نشد');
                blockedKeys.add(key);
                break;
              }

              // FAIL-CLOSED: If snapshot cannot be retrieved or verified, DO NOT proceed!
              // Persist CONFLICT_HOLD without dispatching, preserving the operation & history.
              if (snapshotFetchFailed) {
                op.executionState = 'CONFLICT_HOLD';
                op.conflictDetails = {
                  reason: `اعتبارسنجی پیش‌نیاز سرور ناموفق بود (${snapshotErrorReason}). جهت جلوگیری از بازنویسی ناسازگار، عملیات متوقف شد.`,
                  detectedAt: Date.now(),
                  retryable: true,
                };
                op.retryCount = (op.retryCount || 0) + 1;
                op.nextRetryAt = Date.now() + getNextBackoffDelay(op.retryCount);

                await putPendingOp(op);

                break; // Halt this key, do not dispatch
              }

              const liveSnapshot = serverSnapshot as Exclude<ProjectSnapshotResult, { notFound: true }>;
              const baseStatus = op.baselineSnapshot.status;
              const serverStatus = liveSnapshot.status;
              const patchStatus = op.payload?.patch?.status;

              // Drop stale status-only / start-work steps already passed on the server
              // (never drops intentional Day-2 PAUSED -> EN_ROUTE where baselineStatus === serverStatus)
              if (isSupersededStatusOnlyPatch(op.payload?.patch, serverStatus, baseStatus)) {
                await ackCommittedOpLocally(op.id);
                continue;
              }

              // Detect lifecycle state conflicts: only when the server moved to that state AFTER this
              // change was made (baseline differs). A deliberate change from the state the user saw
              // (QC rejecting a COMPLETED job back to IN_PROGRESS, reopening a stuck job) is not a conflict;
              // holding it made «رد بازرسی» QC sit in the queue forever.
              const serverMovedSinceBaseline = !baseStatus || baseStatus !== serverStatus;
              const isLifecycleConflict =
                serverMovedSinceBaseline &&
                ((serverStatus === 'COMPLETED' && patchStatus && patchStatus !== 'COMPLETED') ||
                  (serverStatus === 'STUCK' && patchStatus && patchStatus === 'COMPLETED') ||
                  (serverStatus === 'CANCELLED' && patchStatus && patchStatus !== 'CANCELLED'));

              if (isLifecycleConflict) {
                op.executionState = 'CONFLICT_HOLD';
                op.conflictDetails = {
                  reason: LIFECYCLE_HOLD_REASON,
                  serverStatus,
                  clientStatus: patchStatus,
                  serverUpdatedAt: liveSnapshot.updatedAt,
                  detectedAt: Date.now(),
                };
                op.retryCount = (op.retryCount || 0) + 1;
                op.nextRetryAt = Date.now() + getNextBackoffDelay(op.retryCount);

                await putPendingOp(op);

                break; // Hold this key, do not dispatch
              }

              if (op.baselineSnapshot.arrayIds && liveSnapshot.data) {
                rebaseLiveServerData = liveSnapshot.data;
              }
            }

            // Revalidate session identity and epoch before lease acquisition and dispatch!
            if (!isSessionValid(op)) return;

            // 6. In-Memory Processing Lease & 45-Second Diagnostic Watchdog
            const abortController = new AbortController();
            const startedAt = Date.now();
            const watchdogTimer = setTimeout(() => {
              console.warn(
                `[Outbox Watchdog] Operation ${op.id} on ${op.orderingKey} exceeded 45s without settling.`
              );
              if (typeof window !== 'undefined') {
                window.dispatchEvent(
                  new CustomEvent('talaie-sync-watchdog-alert', {
                    detail: {
                      opId: op.id,
                      orderingKey: op.orderingKey,
                      elapsedMs: Date.now() - startedAt,
                    },
                  })
                );
              }
            }, 45000);

            const lease: InFlightLease = {
              opId: op.id,
              orderingKey: op.orderingKey,
              userId: op.userId,
              startedAt,
              abortController,
              watchdogTimer,
            };
            activeLeases.set(op.orderingKey, lease);

            try {
              // A. Upload pending files BEFORE IN_FLIGHT / executeMutation dispatch.
              // Transient upload errors must keep executionState='QUEUED' so backoff/online retries resume cleanly.
              const opUploads = allUploads.filter((u) => u.operationId === op.id);
              let uploadStageOutcome: 'ok' | 'aborted' | 'deferred' | 'failed' = 'ok';

              for (const u of opUploads) {
                if (!isSessionValid(op)) {
                  uploadStageOutcome = 'aborted';
                  break;
                }

                let storagePath: string;
                try {
                  storagePath = await handlers.uploadBlob(u, lease.abortController.signal);
                } catch (uploadErr: any) {
                  if (!isSessionValid(op)) {
                    uploadStageOutcome = 'aborted';
                    break;
                  }

                  let resolvedAfterRefresh = false;
                  let finalUploadErr = uploadErr;
                  if (isAuthOrJwtFailure(uploadErr) && handlers.refreshSession) {
                    try {
                      const refreshed = await handlers.refreshSession();
                      if (!isSessionValid(op)) {
                        uploadStageOutcome = 'aborted';
                        break;
                      }
                      if (refreshed) {
                        storagePath = await handlers.uploadBlob(u, lease.abortController.signal);
                        resolvedAfterRefresh = true;
                      }
                    } catch (retryErr: any) {
                      finalUploadErr = retryErr;
                    }
                  }

                  if (!resolvedAfterRefresh) {
                    if (!isSessionValid(op)) {
                      uploadStageOutcome = 'aborted';
                      break;
                    }
                    const hasSession = handlers.hasSession ? handlers.hasSession() : true;
                    if (isTransientError(finalUploadErr, hasSession)) {
                      op.executionState = 'QUEUED';
                      op.retryCount = (op.retryCount || 0) + 1;
                      op.nextRetryAt = Date.now() + getNextBackoffDelay(Math.max(0, op.retryCount - 1));
                      op.lastError = finalUploadErr?.message || String(finalUploadErr);
                      op.lastAttemptedAt = Date.now();
                      op.unknownReason = undefined;
                      await putPendingOp(op);
                      uploadStageOutcome = 'deferred';
                    } else {
                      await moveOpToFailed(op, finalUploadErr?.message || String(finalUploadErr));
                      uploadStageOutcome = 'failed';
                    }
                    break;
                  }
                }

                if (!isSessionValid(op)) {
                  uploadStageOutcome = 'aborted';
                  break;
                }

                for (const t of u.targets) {
                  setNestedValue(op.payload, t.path, storagePath!);
                }

                // In a single atomic IndexedDB transaction:
                // Save updated op.payload and delete upload record!
                // (Blobs are deleted ONLY after storagePath is saved in op.payload!)
                try {
                  await runTransaction<void>([STORE_PENDING, STORE_UPLOADS], 'readwrite', (tx, resolve, reject) => {
                    const pStore = tx.objectStore(STORE_PENDING);
                    const uStore = tx.objectStore(STORE_UPLOADS);

                    pStore.put(op);
                    uStore.delete(u.id);

                    tx.oncomplete = () => resolve();
                    tx.onerror = () => reject(tx.error);
                    tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
                  });
                } catch (idbSaveErr: any) {
                  // Persistence failed prior to mutation dispatch; keep op QUEUED without entering UNKNOWN_OUTCOME.
                  op.executionState = 'QUEUED';
                  op.retryCount = (op.retryCount || 0) + 1;
                  op.nextRetryAt = Date.now() + getNextBackoffDelay(Math.max(0, op.retryCount - 1));
                  op.lastError = idbSaveErr?.message || String(idbSaveErr);
                  op.lastAttemptedAt = Date.now();
                  try {
                    await putPendingOp(op);
                  } catch {}
                  uploadStageOutcome = 'deferred';
                  break;
                }

                const uIdx = allUploads.findIndex((x) => x.id === u.id);
                if (uIdx >= 0) allUploads.splice(uIdx, 1);

                if (!isSessionValid(op)) {
                  uploadStageOutcome = 'aborted';
                  break;
                }
              }

              if (uploadStageOutcome === 'aborted') return;
              if (uploadStageOutcome === 'failed') {
                blockedKeys.add(key);
                break;
              }
              if (uploadStageOutcome === 'deferred') {
                break;
              }

              // Revalidate session identity and epoch immediately before durable pre-dispatch persistence!
              if (!isSessionValid(op)) return;

              // Now that all photo targets have been substituted at their original array indices,
              // safely rebase list items (daily logs, defects, sessions...) added by other devices.
              if (op.baselineSnapshot?.arrayIds && rebaseLiveServerData) {
                if (op.payload?.patch) {
                  op.payload = {
                    ...op.payload,
                    patch: rebasePatchArrays(op.payload.patch, op.baselineSnapshot.arrayIds, rebaseLiveServerData),
                  };
                } else if (op.payload) {
                  op.payload = rebasePatchArrays(op.payload, op.baselineSnapshot.arrayIds, rebaseLiveServerData);
                }
              }

              // B. Durable Pre-Dispatch IN_FLIGHT Persistence:
              // Must be committed to disk BEFORE server mutation dispatch.
              // If persistence fails or aborts, DO NOT dispatch and halt this ordering key!
              op.executionState = 'IN_FLIGHT';
              op.lastAttemptedAt = Date.now();
              try {
                await putPendingOp(op, { verifyPut: true });
              } catch (inFlightPersistErr: any) {
                console.warn(
                  `[Outbox] Pre-dispatch IN_FLIGHT persistence failed for op ${op.id} on ${op.orderingKey}:`,
                  inFlightPersistErr
                );
                op.lastError = `IN_FLIGHT_PERSIST_FAILED: ${inFlightPersistErr?.message || String(inFlightPersistErr)}`;
                try {
                  await putPendingOp(op, { verifyPut: true });
                } catch {}
                // Halt this ordering key so later operations cannot overtake it.
                // CRITICAL FAIL-CLOSED SAFETY REQUIREMENT: NEVER DISPATCH!
                break;
              }

              // Revalidate session identity and epoch immediately before physical dispatch!
              if (!isSessionValid(op)) return;

              // C. Execute server mutation with abort signal
              let mutationSucceeded = false;
              let finalMutationErr: any = null;
              try {
                await handlers.executeMutation(op, lease.abortController.signal);
                mutationSucceeded = true;
              } catch (mutationErr: any) {
                finalMutationErr = mutationErr;
                if (isAuthOrJwtFailure(mutationErr) && handlers.refreshSession) {
                  try {
                    const refreshed = await handlers.refreshSession();
                    if (!isSessionValid(op)) return;
                    if (refreshed) {
                      await handlers.executeMutation(op, lease.abortController.signal);
                      mutationSucceeded = true;
                      finalMutationErr = null;
                    }
                  } catch (retryMutationErr: any) {
                    finalMutationErr = retryMutationErr;
                  }
                }
              }

              if (!mutationSucceeded && finalMutationErr) {
                if (!isSessionValid(op)) return;
                const hasSession = handlers.hasSession ? handlers.hasSession() : true;
                const isTransient = isTransientError(finalMutationErr, hasSession);

                if (isTransient) {
                  const isRetryable = isOperationRetrySafe(op.type);
                  op.retryCount++;
                  op.nextRetryAt = isRetryable ? Date.now() + getNextBackoffDelay(op.retryCount) : 0;
                  op.lastError = finalMutationErr?.message || String(finalMutationErr);
                  op.executionState = 'UNKNOWN_OUTCOME';
                  op.lastAttemptedAt = Date.now();
                  op.unknownReason = !isRetryable
                    ? 'NON_IDEMPOTENT_OPERATION_HELD'
                    : finalMutationErr?.name === 'AbortError'
                    ? 'ABORTED'
                    : finalMutationErr?.message || 'NETWORK_DROP_OR_TIMEOUT';

                  await putPendingOp(op);

                  // Stop further processing for this specific key
                  break;
                } else {
                  // Permanent failure: move to failed_operations, stop subsequent ops on this key!
                  // NOTE: Photo blobs in STORE_UPLOADS are NEVER deleted on failure!
                  await moveOpToFailed(op, finalMutationErr?.message || String(finalMutationErr));

                  blockedKeys.add(key);
                  break;
                }
              }

              if (mutationSucceeded) {
                lastServerWriteAt.set(op.orderingKey, Date.now());
                if (
                  op.type === 'DELETE_PROJECT' ||
                  op.type === 'DELETE_TICKET' ||
                  op.type === 'DELETE_MATERIAL_REQUEST'
                ) {
                  lastServerDeleteAt.set(op.orderingKey, Date.now());
                }
                const serverCopy = (op as any).__serverCopy;
                delete (op as any).__serverCopy;
                // Confirmed Server Success:
                // Step C1: Persist durable COMMITTED_LOCAL_ACK_PENDING state before local deletion
                op.executionState = 'COMMITTED_LOCAL_ACK_PENDING';
                op.lastAttemptedAt = Date.now();
                op.unknownReason = undefined;
                op.lastError = undefined;

                try {
                  await putPendingOp(op, { verifyPut: true });
                } catch (persistErr: any) {
                  console.warn(
                    `[Outbox] Op ${op.id} succeeded on server but persisting COMMITTED_LOCAL_ACK_PENDING failed:`,
                    persistErr
                  );
                  op.lastError = `LOCAL_ACK_PERSIST_FAILED: ${persistErr?.message || String(persistErr)}`;
                  break;
                }

                // Step C2: Acknowledge by atomically deleting op from STORE_PENDING and uploads from STORE_UPLOADS
                let ackSuccess = false;
                try {
                  await ackCommittedOpLocally(op.id);
                  ackSuccess = true;
                } catch (localAckErr: any) {
                  console.warn(
                    `[Outbox] Op ${op.id} succeeded on server and COMMITTED_LOCAL_ACK_PENDING is persisted, but deletion failed:`,
                    localAckErr
                  );
                  op.lastError = `LOCAL_ACK_DELETE_FAILED: ${localAckErr?.message || String(localAckErr)}`;
                  try {
                    await putPendingOp(op, { verifyPut: true });
                  } catch (persistErr) {
                    console.warn(
                      `[Outbox] Failed to update COMMITTED_LOCAL_ACK_PENDING with error for op ${op.id}:`,
                      persistErr
                    );
                  }
                  // Halt this ordering key so subsequent operations cannot overtake the committed operation!
                  break;
                }

                if (ackSuccess) {
                  // Notify UI with server copy ONLY AFTER op is deleted from STORE_PENDING
                  // so applyPendingToProjects never re-applies this stale local patch over serverCopy.
                  if (isSessionValid(op)) {
                    if (serverCopy) notifyServerCopy(op.orderingKey, serverCopy);
                  } else {
                    console.info(
                      `[Outbox] Op ${op.id} succeeded on server; UI notification dropped (session changed).`
                    );
                  }
                }
              }
            } finally {
              // Clean up in-memory lease in finally
              if (lease.watchdogTimer) {
                clearTimeout(lease.watchdogTimer);
              }
              activeLeases.delete(op.orderingKey);

              // Awaken waiting queue processors
              if (typeof window !== 'undefined') {
                window.dispatchEvent(
                  new CustomEvent('talaie-queue-lease-released', {
                    detail: { orderingKey: op.orderingKey, opId: op.id },
                  })
                );
              }
            }
          }
        };

        keyPromises.push(processKeyOps());
      }

      await Promise.allSettled(keyPromises);
    } catch (err) {
      console.warn('Outbox processQueue error:', err);
    } finally {
      if (activeProcessingRunId === currentRunId) {
        isProcessing = false;
      }
      await updateCountsInternal();
      if (pendingRerunHandlers && !isProcessing) {
        const nextHandlers = pendingRerunHandlers;
        pendingRerunHandlers = null;
        if (pendingRerunTimer !== null) clearTimeout(pendingRerunTimer);
        pendingRerunTimer = setTimeout(() => {
          pendingRerunTimer = null;
          void Outbox.processQueue(nextHandlers);
        }, 0);
      }
    }
  },

  abortActiveProcessing,
  performStartupRecovery,
};

// Aliases for backwards compatibility
export const OfflineQueue = Outbox;
export type OfflineOperation = OutboxOperation;
export type OfflineOperationType = OutboxMutationType;

// Automatic retry setup on 'online' event and every 30 seconds
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    window.dispatchEvent(new CustomEvent('talaie-trigger-offline-sync'));
  });

  setInterval(() => {
    if (navigator.onLine && cachedPendingCount > 0) {
      window.dispatchEvent(new CustomEvent('talaie-trigger-offline-sync'));
    }
  }, 30000);
}
