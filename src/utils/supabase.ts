import { createClient, processLock, SupabaseClient, User as SupabaseAuthUser } from '@supabase/supabase-js';
import { Project, Ticket, User, SystemSettings, PersonnelEvaluation, ProjectAuditRecord, InstallationTeam, TeamManagementMode, TeamMember, MaterialRequest, LeaveRequest, LeaveStatus, CeoDirective, CeoDirectivePriority } from '../types';
import { toEnglishDigits } from './jalali';
import { Outbox, OutboxOperation, PendingUpload, PermanentError, isTransientError, type ProjectSnapshotResult } from './offlineQueue';
import { configureErrorReporter, reportClientError, describeError, ClientErrorRow, ErrorSendResult } from './errorReporter';

export { PermanentError };

export type RealtimeConnectionStatus = 'CONNECTED' | 'CONNECTING' | 'DISCONNECTED';

export interface ClientErrorReport {
  id: string;
  created_at: string;
  occurred_at: string | null;
  user_id: string;
  user_name: string | null;
  user_role: string | null;
  project_id: string | null;
  context: string;
  message: string;
  details: Record<string, any> | null;
  app_version: string | null;
  user_agent: string | null;
}

/** جدول هنوز روی سرور ساخته نشده */
function isMissingTableError(error: any): boolean {
  const code = String(error?.code || '');
  const msg = String(error?.message || '').toLowerCase();
  // «ستون وجود ندارد» (42703) یعنی جدول هست؛ نباید «جدول نیست» حساب شود
  if (code === '42703' || /column .* does not exist/.test(msg)) return false;
  return code === '42P01' || code === 'PGRST205' || code === 'PGRST202' || msg.includes('does not exist') || msg.includes('could not find the table');
}

/** تشخیص دقیق نبودِ تابع در سرور (بدون اشتباه گرفتن خطای 42501 «permission denied for function ...») */
export function isMissingRpcFunctionError(error: any): boolean {
  const code = String(error?.code || '');
  if (code === '42501' || code === 'P0001') return false;
  if (code === '42883' || code === 'PGRST202') return true;
  const msg = String(error?.message || '').toLowerCase();
  return (
    msg.includes('could not find the function') ||
    /function\s+[^\n]+\s+does not exist/i.test(msg)
  );
}

export const STORAGE_UPLOAD_RETRY_DELAYS_MS = [1200, 2500] as const;

function waitWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  if (!signal) return new Promise((resolve) => setTimeout(resolve, ms));
  if (signal.aborted) {
    return Promise.reject(new DOMException('Operation aborted', 'AbortError'));
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Operation aborted', 'AbortError'));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * آپلود فایل در Supabase Storage با تلاش مجدد کوتاه برای خطاهای گذرای شبکه و Cloudflare 520.
 * خطای 409 (Duplicate) ایدمپوتنت محسوب شده و مسیر فایل را برمی‌گرداند.
 * گزارش خطا فقط پس از شکست آخرین تلاش یا خطای دائمی ثبت می‌شود.
 */
export async function uploadStorageObjectWithRetry(options: {
  client: SupabaseClient;
  storagePath: string;
  blob: Blob;
  contentType: string;
  context: string;
  projectId?: string | null;
  errorPrefix?: string;
  rawError?: boolean;
  details?: Record<string, unknown>;
  signal?: AbortSignal;
  retryDelaysMs?: readonly number[];
}): Promise<string> {
  const {
    client,
    storagePath,
    blob,
    contentType,
    context,
    projectId,
    errorPrefix = '',
    rawError = false,
    details,
    signal,
    retryDelaysMs = STORAGE_UPLOAD_RETRY_DELAYS_MS,
  } = options;

  let uploadBody: Blob = blob;
  // Materialize IDB-backed Blobs in memory before fetch/FormData upload (avoids iOS WebKit IDB Blob Read/Load failed quirks)
  try {
    if (blob && typeof blob.arrayBuffer === 'function') {
      const buf = await blob.arrayBuffer();
      uploadBody = new Blob([buf], { type: contentType || blob.type || 'application/octet-stream' });
    }
  } catch {
    uploadBody = blob;
  }

  let lastError: any = null;
  const maxAttempts = retryDelaysMs.length + 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (signal?.aborted) {
      throw new DOMException('Operation aborted', 'AbortError');
    }

    let error: any = null;
    try {
      const res = await client.storage
        .from('talaie-photos')
        .upload(storagePath, uploadBody, {
          contentType,
          upsert: false,
        });
      error = res?.error ?? null;
    } catch (thrownErr: any) {
      error = thrownErr;
    }

    if (!error) {
      return storagePath;
    }

    const errCode = (error as any).statusCode || (error as any).status || '';
    const errMsg = String(error?.message || '');
    const isDuplicate =
      errCode === 409 ||
      errCode === '409' ||
      (error as any).error === 'Duplicate' ||
      errMsg.toLowerCase().includes('duplicate') ||
      errMsg.toLowerCase().includes('already exists');

    if (isDuplicate) {
      // Already uploaded before connection dropped; deterministic unique path guarantees same content
      return storagePath;
    }

    lastError = error;

    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    const canRetry =
      attempt < maxAttempts &&
      !signal?.aborted &&
      !isOffline &&
      isTransientError(error, true);

    if (canRetry) {
      try {
        await waitWithSignal(retryDelaysMs[attempt - 1], signal);
      } catch (abortErr) {
        lastError = abortErr;
        break;
      }
      continue;
    }

    const d = describeError(error);
    if (d.name !== 'AbortError' && !signal?.aborted) {
      reportClientError({
        context,
        projectId: projectId ?? null,
        message: d.message,
        details: {
          code: d.code,
          status: d.status || errCode || undefined,
          kb: Math.round((blob?.size || 0) / 1024),
          blobType: blob?.type,
          attempts: attempt,
          ...details,
        },
      });
    }
    break;
  }

  if (rawError) {
    throw lastError;
  }
  throw new Error(`${errorPrefix}${lastError?.message || 'خطای ناشناخته'}`);
}

const CACHED_PROFILE_KEY = 'talaie_cached_profile';

function saveCachedProfile(profile: User | null) {
  try {
    if (profile) {
      localStorage.setItem(CACHED_PROFILE_KEY, JSON.stringify(profile));
    } else {
      localStorage.removeItem(CACHED_PROFILE_KEY);
    }
  } catch {}
}

function getCachedProfile(): User | null {
  try {
    const raw = localStorage.getItem(CACHED_PROFILE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Checks whether Supabase Auth still has a persisted session in localStorage.
 * Prevents transient mobile refresh / lock / network hiccups from falsely dropping
 * an authenticated user back to the login screen when their session is still stored.
 */
function hasStoredAuthSession(): boolean {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith('sb-') || !key.endsWith('-auth-token')) continue;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (parsed && (parsed.refresh_token || parsed.access_token || parsed?.currentSession?.refresh_token)) {
        return true;
      }
    }
  } catch {
    // ignore storage access errors
  }
  return false;
}

function isFatalAuthSessionError(err: any): boolean {
  if (!err) return false;
  const name = String(err?.name || '');
  const status = Number(err?.status || err?.statusCode || 0);
  const msg = String(err?.message || err?.error_description || '').toLowerCase();
  const code = String(err?.code || '').toLowerCase();
  if (name === 'AuthSessionMissingError') return true;
  if (
    code === 'refresh_token_not_found' ||
    code === 'invalid_grant' ||
    code === 'session_not_found' ||
    code === 'user_banned' ||
    msg.includes('invalid refresh token') ||
    msg.includes('refresh token not found') ||
    msg.includes('refresh token already used') ||
    msg.includes('auth session missing') ||
    msg.includes('invalid_grant') ||
    msg.includes('session_not_found')
  ) {
    return true;
  }
  // Only treat HTTP 400/401 as fatal when it is actually a GoTrue AuthApiError (not a proxy/VPN 403)
  if ((status === 400 || status === 401) && (name === 'AuthApiError' || msg.includes('token') || msg.includes('jwt') || msg.includes('session'))) {
    return true;
  }
  return false;
}

function clearStoredAuthTokens(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('sb-') && k.endsWith('-auth-token')) keys.push(k);
    }
    for (const k of keys) localStorage.removeItem(k);
  } catch {
    // ignore
  }
}

// Use Supabase's built-in processLock (handles acquireTimeout=0 ticks cleanly without mobile navigator.locks deadlocks)

let supabaseInstance: SupabaseClient | null = null;
let currentUrl = '';
let currentKey = '';

// Active Realtime Channels
let projectsChannel: ReturnType<SupabaseClient['channel']> | null = null;
let ticketsChannel: ReturnType<SupabaseClient['channel']> | null = null;
let profilesChannel: ReturnType<SupabaseClient['channel']> | null = null;
let settingsChannel: ReturnType<SupabaseClient['channel']> | null = null;
let teamsChannel: ReturnType<SupabaseClient['channel']> | null = null;

// Signed URL cache: path -> { url, expiresAt }
const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

// Realtime connection status listeners (tracks all active channels so any silent drop triggers fallback poll)
let currentConnectionStatus: RealtimeConnectionStatus = 'DISCONNECTED';
const channelStatuses = new Map<string, RealtimeConnectionStatus>();
const statusListeners = new Set<(status: RealtimeConnectionStatus) => void>();
let inFlightRefreshDetailed: Promise<{ ok: boolean; session: any | null; error: any | null }> | null = null;

function normalizeRole(role: string): User['role'] {
  return (role === 'SALES' ? 'SALES_REP' : role) as User['role'];
}

export function isAuthOrJwtError(err: any): boolean {
  if (!err) return false;
  const code = String(err?.code || '');
  const status = Number(err?.status ?? err?.statusCode ?? 0);
  const msg = String(err?.message || '').toLowerCase();
  if (code === '42501' || code === 'PGRST301' || status === 401) return true;
  if (status === 403 && /jwt|token|unauthor|row-level security|expired|permission/.test(msg)) return true;
  if (status === 400 && /jwt|exp.*claim|invalid.*token|expired/.test(msg)) return true;
  if (/jwt expired|'exp' claim timestamp check failed|invalid jwt/.test(msg)) return true;
  return false;
}

export function isValidUUID(id?: string | null): boolean {
  if (!id || typeof id !== 'string') return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id.trim());
}

function setConnectionStatus(status: RealtimeConnectionStatus) {
  if (currentConnectionStatus !== status) {
    currentConnectionStatus = status;
    statusListeners.forEach((listener) => listener(status));
  }
}

function updateChannelStatus(channelName: string, rawStatus: string) {
  if (rawStatus === 'SUBSCRIBED') {
    channelStatuses.set(channelName, 'CONNECTED');
  } else if (rawStatus === 'CLOSED' || rawStatus === 'CHANNEL_ERROR' || rawStatus === 'TIMED_OUT') {
    channelStatuses.set(channelName, 'DISCONNECTED');
  } else {
    channelStatuses.set(channelName, 'CONNECTING');
  }
  const values = [...channelStatuses.values()];
  if (values.length === 0 || values.some((s) => s === 'DISCONNECTED')) {
    setConnectionStatus('DISCONNECTED');
  } else if (values.every((s) => s === 'CONNECTED')) {
    setConnectionStatus('CONNECTED');
  } else {
    setConnectionStatus('CONNECTING');
  }
}

function clearChannelStatus(channelName: string) {
  channelStatuses.delete(channelName);
  const values = [...channelStatuses.values()];
  if (values.length === 0) {
    setConnectionStatus('DISCONNECTED');
  } else if (values.some((s) => s === 'DISCONNECTED')) {
    setConnectionStatus('DISCONNECTED');
  } else if (values.every((s) => s === 'CONNECTED')) {
    setConnectionStatus('CONNECTED');
  } else {
    setConnectionStatus('CONNECTING');
  }
}

/**
 * Creates custom fetch with AbortController timeout:
 * - 90s for Storage uploads (/storage/v1/object)
 * - 20s for database queries / REST / RPC
 * Preserves statusCode on error objects.
 */
function createCustomFetch() {
  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const isUpload = url.includes('/storage/v1/object');
    const timeoutMs = isUpload ? 90000 : 20000;

    const controller = new AbortController();
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    const onCallerAbort = () => controller.abort();
    if (init?.signal) {
      if (init.signal.aborted) {
        controller.abort();
      } else {
        init.signal.addEventListener('abort', onCallerAbort, { once: true });
      }
    }

    try {
      const response = await fetch(input, {
        ...init,
        signal: controller.signal,
      });
      return response;
    } catch (err: any) {
      if (err?.name === 'AbortError' && timedOut) {
        const timeoutErr: any = new Error(`درخواست به دلیل پایان مهلت زمانی (${timeoutMs / 1000} ثانیه) لغو شد.`);
        timeoutErr.statusCode = 408;
        timeoutErr.status = 408;
        timeoutErr.name = 'TimeoutError';
        throw timeoutErr;
      }
      throw err;
    } finally {
      clearTimeout(timeoutId);
      init?.signal?.removeEventListener('abort', onCallerAbort);
    }
  };
}

const PRODUCTION_SUPABASE_URL = 'https://jlrjiiyobukeeralxkpb.supabase.co';
const PRODUCTION_SUPABASE_ANON_KEY = 'sb_publishable_qVjiN5u3V0QMU-ji0pvrcw_GzAIYk0S';

export const SupabaseSyncService = {
  /**
   * Returns or initializes the singleton Supabase client.
   * Credentials come from environment variables (.env) with production fallback.
   * Session is persisted in localStorage by Supabase Auth (persistSession: true).
   */
  getClient(): SupabaseClient | null {
    const finalUrl = import.meta.env.VITE_SUPABASE_URL || PRODUCTION_SUPABASE_URL;
    const finalKey = import.meta.env.VITE_SUPABASE_ANON_KEY || PRODUCTION_SUPABASE_ANON_KEY;
    if (!finalUrl || !finalKey) return null;

    if (supabaseInstance && currentUrl === finalUrl && currentKey === finalKey) {
      return supabaseInstance;
    }

    try {
      supabaseInstance = createClient(finalUrl, finalKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          lock: processLock,
        },
        global: {
          fetch: createCustomFetch(),
        },
      });
      currentUrl = finalUrl;
      currentKey = finalKey;
      return supabaseInstance;
    } catch (err) {
      console.warn('Failed to initialize Supabase client:', err);
      return null;
    }
  },

  isAuthOrJwtError(err: any): boolean {
    return isAuthOrJwtError(err);
  },

  /** Single-flight deduplicated refresh returning full session/error detail so callers never race GoTrue refresh-token rotation */
  async refreshSessionDetailed(): Promise<{ ok: boolean; session: any | null; error: any | null }> {
    const client = this.getClient();
    if (!client) return { ok: false, session: null, error: null };
    if (inFlightRefreshDetailed) return inFlightRefreshDetailed;
    inFlightRefreshDetailed = (async () => {
      try {
        const { data, error } = await client.auth.refreshSession();
        return {
          ok: !error && Boolean(data?.session?.access_token),
          session: data?.session || null,
          error: error || null,
        };
      } catch (err) {
        return { ok: false, session: null, error: err };
      } finally {
        inFlightRefreshDetailed = null;
      }
    })();
    return inFlightRefreshDetailed;
  },

  /** Single-flight deduplicated session refresh so concurrent queues never race GoTrue refresh-token rotation */
  async refreshSessionSafe(): Promise<boolean> {
    const res = await this.refreshSessionDetailed();
    return res.ok;
  },

  /** Refreshes the JWT proactively if it is expired or expires within 60 seconds (critical for waking mobile PWAs) */
  async ensureFreshSession(): Promise<boolean> {
    const client = this.getClient();
    if (!client) return false;
    try {
      const { data: { session } } = await client.auth.getSession();
      if (!session) return false;
      const expiresAtMs = (session.expires_at || 0) * 1000;
      if (expiresAtMs > 0 && expiresAtMs - Date.now() < 60_000) {
        return await this.refreshSessionSafe();
      }
      return true;
    } catch {
      return false;
    }
  },

  /**
   * Realtime Connection Status
   */
  getRealtimeStatus(): RealtimeConnectionStatus {
    return currentConnectionStatus;
  },

  onRealtimeStatusChange(callback: (status: RealtimeConnectionStatus) => void): (() => void) {
    statusListeners.add(callback);
    callback(currentConnectionStatus);
    return () => {
      statusListeners.delete(callback);
    };
  },

  /**
   * Converts an 11-digit Iranian mobile number to internal Supabase Auth email.
   * Uses @talaie.ir to comply with standard ICANN TLD validation in Supabase GoTrue.
   */
  phoneToEmail(phone: string): string {
    const digits = toEnglishDigits(phone).replace(/\D/g, '');
    return `${digits}@talaie.ir`;
  },

  /**
   * Real Supabase Auth login with phone and password.
   */
  async signIn(phone: string, password: string): Promise<{ user: User; authUser: SupabaseAuthUser }> {
    const client = this.getClient();
    if (!client) {
      throw new Error('تنظیمات اتصال به سرور Supabase یافت نشد.');
    }

    // Persian digits first, then strip: /\D/ also removes «0912…», which emptied the
    // number for anyone typing on a Persian keyboard and always failed the login.
    const digits = toEnglishDigits(phone).replace(/\D/g, '');
    const cleanPassword = toEnglishDigits(password);

    // @talaie.ir is current; .local and .app were used by older server versions
    let authRes = await client.auth.signInWithPassword({
      email: `${digits}@talaie.ir`,
      password: cleanPassword,
    });
    for (const legacyDomain of ['talaie.local', 'talaie.app']) {
      if (!authRes.error || !authRes.error.message.toLowerCase().includes('invalid login credentials')) break;
      const fallbackRes = await client.auth.signInWithPassword({
        email: `${digits}@${legacyDomain}`,
        password: cleanPassword,
      });
      if (!fallbackRes.error && fallbackRes.data.user) {
        authRes = fallbackRes;
      }
    }

    if (authRes.error || !authRes.data.user) {
      const msg = authRes.error?.message || '';
      const errName = (authRes.error as any)?.name || '';
      const errStatus = (authRes.error as any)?.status;
      // Network failures must not be reported as "wrong password": that misleads field staff
      // and prevents the offline fallback in LoginModal from kicking in.
      if (
        errName === 'AuthRetryableFetchError' ||
        errStatus === 0 ||
        /failed to fetch|networkerror|load failed|fetch/i.test(msg)
      ) {
        throw new Error('خطا در اتصال به شبکه یا سرور. لطفاً اتصال اینترنت را بررسی و دوباره تلاش کنید.');
      }
      if (msg.toLowerCase().includes('email not confirmed')) {
        throw new Error('حساب کاربری شما در دیتابیس تایید نشده است. لطفاً کوئری تایید را در پنل SQL اجرا فرمایید.');
      }
      throw new Error('شماره موبایل یا رمز عبور وارد شده نادرست است.');
    }

    const authUser = authRes.data.user;

    // Fetch user profile from profiles table
    let profile: User | null = null;
    try {
      profile = await this.fetchProfileById(authUser.id);
    } catch {
      const cached = getCachedProfile();
      profile = cached && cached.id === authUser.id ? cached : null;
    }

    if (!profile) {
      await client.auth.signOut();
      saveCachedProfile(null);
      throw new Error('پروفایل پرسنلی شما در سامانه یافت نشد. با مدیر QC تماس بگیرید.');
    }

    if (!profile.active) {
      await client.auth.signOut();
      saveCachedProfile(null);
      throw new Error('حساب کاربری شما غیرفعال شده است. با مدیر QC تماس بگیرید.');
    }

    saveCachedProfile(profile);
    return { user: profile, authUser };
  },

  /**
   * Verifies whether the current browser actually holds a valid, usable Supabase session.
   * Returns 'VALID' if online JWT is good, 'EXPIRED' if refresh token is dead/missing while online,
   * or 'OFFLINE' if the device is offline / network failed transiently.
   */
  async verifySessionHealth(): Promise<'VALID' | 'EXPIRED' | 'OFFLINE'> {
    const client = this.getClient();
    if (!client) return 'VALID';
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'OFFLINE';
    try {
      const { data: { session }, error } = await client.auth.getSession();
      if (error) {
        return isFatalAuthSessionError(error) ? 'EXPIRED' : 'OFFLINE';
      }
      if (session?.access_token) {
        const expiresAtMs = (session.expires_at || 0) * 1000;
        if (expiresAtMs > 0 && expiresAtMs - Date.now() < 60_000) {
          const ref = await this.refreshSessionDetailed();
          if (ref.error) return isFatalAuthSessionError(ref.error) ? 'EXPIRED' : 'OFFLINE';
          return ref.ok ? 'VALID' : 'EXPIRED';
        }
        return 'VALID';
      }
      // No active session in memory — try single-flight refresh once before declaring expired
      const ref = await this.refreshSessionDetailed();
      if (ref.error) return isFatalAuthSessionError(ref.error) ? 'EXPIRED' : 'OFFLINE';
      return ref.ok ? 'VALID' : 'EXPIRED';
    } catch (err) {
      return isFatalAuthSessionError(err) ? 'EXPIRED' : 'OFFLINE';
    }
  },

  async signOut(): Promise<void> {
    Outbox.abortActiveProcessing();
    saveCachedProfile(null);
    clearStoredAuthTokens();
    const client = this.getClient();
    if (client) {
      try {
        await client.auth.signOut();
      } catch {
        // ignore network errors during local signOut cleanup
      }
    }
  },

  async getCurrentSessionUser(): Promise<User | null> {
    const client = this.getClient();
    if (!client) return null;

    const cached = getCachedProfile();
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

    try {
      let { data: { session }, error: sessionError } = await client.auth.getSession();

      // If mobile reload returned no session while a stored token exists and we're online,
      // actively try single-flight refreshing once to distinguish a transient hiccup from a dead/revoked token.
      if ((sessionError || !session?.user) && !isFatalAuthSessionError(sessionError) && hasStoredAuthSession() && !isOffline) {
        const ref = await this.refreshSessionDetailed();
        if (!ref.error && ref.session?.user) {
          session = ref.session;
          sessionError = null;
        } else if (ref.error) {
          sessionError = ref.error;
        }
      }

      if (sessionError) {
        if (isFatalAuthSessionError(sessionError)) {
          saveCachedProfile(null);
          clearStoredAuthTokens();
          return null;
        }
        // Pure transient network/timeout error: preserve cached profile if session is still stored
        if (cached && cached.active && hasStoredAuthSession()) {
          return cached;
        }
        return null;
      }

      if (!session?.user) {
        // Offline with a stored session -> allow cached profile so field staff can view/work offline
        if (isOffline && cached && cached.active && hasStoredAuthSession()) {
          return cached;
        }
        // Online with no valid session -> clear stale cache so the app never enters a zombie offline state
        saveCachedProfile(null);
        clearStoredAuthTokens();
        return null;
      }

      try {
        let profile = await this.fetchProfileById(session.user.id);
        // Guard against RLS returning 0 rows if JWT was momentarily stale on mobile wake/refresh
        if (!profile) {
          const refreshed = await this.refreshSessionSafe();
          if (refreshed) {
            profile = await this.fetchProfileById(session.user.id);
          } else {
            // Transient network failure during refresh: do NOT sign out! Preserve cached profile.
            if (cached && cached.id === session.user.id && cached.active) {
              return cached;
            }
            return null;
          }
        }
        if (!profile) {
          // Only sign out if we confirmed with a fresh session that the profile is genuinely absent
          saveCachedProfile(null);
          await client.auth.signOut();
          return null;
        }
        if (!profile.active) {
          saveCachedProfile(null);
          await client.auth.signOut();
          return null;
        }
        saveCachedProfile(profile);
        return profile;
      } catch (networkErr) {
        // Network failure: preserve session with last valid cached profile
        console.warn('Network error fetching profile in session check, using cached profile:', networkErr);
        if (cached && cached.id === session.user.id && cached.active) {
          return cached;
        }
        return null;
      }
    } catch (err) {
      console.warn('Error fetching current session user:', err);
      if (cached && cached.active && hasStoredAuthSession()) {
        return cached;
      }
      return null;
    }
  },

  onAuthStateChange(callback: (user: User | null) => void): (() => void) {
    const client = this.getClient();
    if (!client) return () => {};

    // Synchronous callback wrapper with setTimeout(..., 0) to prevent auth state deadlock
    const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
      if (event === 'TOKEN_REFRESHED' && typeof window !== 'undefined') {
        window.dispatchEvent(new Event('talaie-token-refreshed'));
      }
      setTimeout(async () => {
        if (session?.user) {
          try {
            let profile = await this.fetchProfileById(session.user.id);
            if (!profile) {
              const refreshed = await this.refreshSessionSafe();
              if (refreshed) {
                profile = await this.fetchProfileById(session.user.id);
              } else {
                const cached = getCachedProfile();
                if (cached && cached.id === session.user.id && cached.active) {
                  callback(cached);
                }
                return;
              }
            }
            if (!profile) {
              saveCachedProfile(null);
              await client.auth.signOut();
              callback(null);
              return;
            }
            if (!profile.active) {
              saveCachedProfile(null);
              await client.auth.signOut();
              callback(null);
              return;
            }
            saveCachedProfile(profile);
            callback(profile);
          } catch (networkErr) {
            console.warn('Network error in onAuthStateChange, using last valid cached profile:', networkErr);
            const cached = getCachedProfile();
            if (cached && cached.id === session.user.id && cached.active) {
              callback(cached);
            }
          }
        } else if (event === 'SIGNED_OUT') {
          saveCachedProfile(null);
          callback(null);
        }
      }, 0);
    });

    return () => {
      subscription.unsubscribe();
    };
  },

  // =========================================================================
  // PROFILES (Users)
  // =========================================================================

  async fetchProfileById(userId: string): Promise<User | null> {
    const client = this.getClient();
    if (!client) return null;

    const { data, error } = await client
      .from('profiles')
      .select('id, name, phone, role, job_title, avatar, active')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      // Throw database/network error so caller knows it's a network issue, not a 404
      throw error;
    }

    if (!data) return null;
    return {
      id: data.id,
      name: data.name,
      phone: data.phone,
      role: normalizeRole(data.role),
      jobTitle: data.job_title || undefined,
      avatar: data.avatar || undefined,
      active: Boolean(data.active),
    };
  },

  async fetchProfiles(): Promise<User[]> {
    const client = this.getClient();
    if (!client) {
      throw new Error('عدم دسترسی به کلاینت Supabase.');
    }

    const { data, error, status } = await client
      .from('profiles')
      .select('id, name, phone, role, job_title, avatar, active')
      .order('name');

    if (error) {
      (error as any).status = status;
      console.warn('Failed to fetch profiles:', error);
      throw error;
    }

    const TEST_PERSONNEL_IDS = new Set([
      'u-coordinator',
      'u-measurement',
      'u-warehouse',
      'u-sales-1',
      'u-sales-2',
      'u-sales-3',
      'u-lead-1',
      'u-tech-1',
      'u-tech-2',
      'u-lead-2',
      'u-tech-3',
      'u-tech-4',
      'u-lead-3',
      'u-tech-5',
      'u-lead-4',
      'u-tech-6',
    ]);

    return (data || [])
      .filter((d: any) => {
        if (!d || !d.id) return false;
        if (
          d.id.startsWith('u-demo-') ||
          d.id.startsWith('u-test-') ||
          TEST_PERSONNEL_IDS.has(d.id)
        ) {
          return false;
        }
        return true;
      })
      .map((d: any) => ({
        id: d.id,
        name: d.name,
        phone: d.phone,
        role: normalizeRole(d.role),
        jobTitle: d.job_title || undefined,
        avatar: d.avatar || undefined,
        active: Boolean(d.active),
      }));
  },

  subscribeProfiles(onUpdate: (profiles: User[]) => void): (() => void) {
    const client = this.getClient();
    if (!client) return () => {};

    try {
      if (profilesChannel) {
        client.removeChannel(profilesChannel);
      }

      profilesChannel = (client as any)
        .channel('talaie_profiles_channel')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'profiles' },
          async () => {
            try {
              onUpdate(await this.fetchProfiles());
            } catch (err) {
              // a failed refresh keeps the current list; the next change or app focus retries
              console.warn('Realtime profiles refresh failed:', err);
            }
          }
        )
        .subscribe((status: string) => updateChannelStatus('profiles', status));
    } catch (err) {
      console.warn('Failed to subscribe to profiles:', err);
    }

    return () => {
      clearChannelStatus('profiles');
      if (profilesChannel && client) {
        client.removeChannel(profilesChannel);
        profilesChannel = null;
      }
    };
  },

  async adminSetJobTitle(targetId: string, jobTitle?: string | null): Promise<{ success: boolean; error?: string }> {
    const client = this.getClient();
    if (!client) return { success: false, error: 'سرویس اتصال در دسترس نیست.' };
    if (!isValidUUID(targetId)) return { success: true };
    try {
      const clean = (jobTitle || '').trim() || null;
      const { error } = await client.rpc('admin_set_job_title', {
        target_id: targetId,
        new_job_title: clean,
      });
      if (error) {
        if (!isMissingRpcFunctionError(error)) {
          return { success: false, error: error.message || 'خطا در ثبت عنوان سمت.' };
        }
        const { error: directErr } = await client
          .from('profiles')
          .update({ job_title: clean, updated_at: new Date().toISOString() })
          .eq('id', targetId);
        if (directErr) return { success: false, error: directErr.message || 'خطا در ثبت عنوان سمت.' };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'خطا در ارتباط با سرور.' };
    }
  },

  async adminCreatePersonnel(payload: {
    name: string;
    phone: string;
    password: string;
    role: string;
    jobTitle?: string;
  }): Promise<{ success: boolean; data?: any; error?: string }> {
    const client = this.getClient();
    if (!client) {
      return { success: false, error: 'سرویس اتصال در دسترس نیست.' };
    }

    try {
      const { data, error } = await client.rpc('admin_create_personnel', {
        new_name: payload.name,
        new_phone: payload.phone,
        new_password: payload.password,
        new_role: payload.role,
      });

      if (error) {
        return { success: false, error: error.message || 'خطا در ثبت پرسنل در دیتابیس.' };
      }
      const createdId = data?.user?.id ?? data?.id ?? (typeof data === 'string' ? data : null);
      if (createdId && payload.jobTitle?.trim()) {
        await this.adminSetJobTitle(String(createdId), payload.jobTitle.trim());
      }
      return { success: true, data };
    } catch (err: any) {
      return { success: false, error: err.message || 'خطای غیرمنتظره در ارتباط با سرور' };
    }
  },

  async adminUpdatePersonnel(payload: {
    id: string;
    name?: string;
    phone?: string;
    role?: string;
    active?: boolean;
    jobTitle?: string;
  }): Promise<{ success: boolean; error?: string }> {
    const client = this.getClient();
    if (!client) {
      return { success: false, error: 'سرویس اتصال در دسترس نیست.' };
    }

    // Safety guard: If payload.id is not a valid UUID (e.g. 'u-ceo', 'u-lead-1'),
    // PostgREST/PostgreSQL will fail with invalid input syntax for type uuid.
    // In local-first / offline / demo scenarios, return success gracefully.
    if (!isValidUUID(payload.id)) {
      return { success: true };
    }

    try {
      const { error } = await client.rpc('admin_update_personnel', {
        target_id: payload.id,
        new_name: payload.name ?? null,
        new_phone: payload.phone ?? null,
        new_role: payload.role ?? null,
        new_active: payload.active ?? null,
      });

      if (error) {
        // Only fall back to direct update when the RPC itself is missing on an older server;
        // never bypass server-side business rules (duplicate phone, last-admin guard, etc.)
        if (!isMissingRpcFunctionError(error)) {
          return { success: false, error: error.message || 'خطا در ویرایش اطلاعات پرسنل در دیتابیس.' };
        }
        const updateData: Record<string, unknown> = {};
        if (payload.name) updateData.name = payload.name;
        if (payload.phone) updateData.phone = payload.phone;
        if (payload.role) updateData.role = payload.role;
        if (payload.active !== undefined) updateData.active = payload.active;
        if (payload.jobTitle !== undefined) updateData.job_title = payload.jobTitle.trim() || null;
        updateData.updated_at = new Date().toISOString();

        const { error: directErr } = await client
          .from('profiles')
          .update(updateData)
          .eq('id', payload.id);

        if (directErr) {
          return { success: false, error: error.message || directErr.message || 'خطا در ویرایش اطلاعات پرسنل در دیتابیس.' };
        }
      } else if (payload.jobTitle !== undefined) {
        const titleRes = await this.adminSetJobTitle(payload.id, payload.jobTitle);
        if (!titleRes.success) {
          return titleRes;
        }
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'خطای غیرمنتظره در ارتباط با سرور' };
    }
  },

  async adminResetPersonnelPassword(payload: {
    id: string;
    newPassword: string;
  }): Promise<{ success: boolean; error?: string }> {
    const client = this.getClient();
    if (!client) {
      return { success: false, error: 'سرویس اتصال در دسترس نیست.' };
    }

    if (!isValidUUID(payload.id)) {
      return { success: true };
    }

    try {
      const { error } = await client.rpc('admin_reset_personnel_password', {
        target_id: payload.id,
        new_password: payload.newPassword,
      });

      if (error) {
        return { success: false, error: error.message || 'خطا در تغییر رمز عبور در دیتابیس.' };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'خطای غیرمنتظره در ارتباط با سرور' };
    }
  },

  async adminDeletePersonnel(payload: {
    id: string;
  }): Promise<{ success: boolean; error?: string }> {
    const client = this.getClient();
    if (!client) {
      return { success: false, error: 'سرویس اتصال در دسترس نیست.' };
    }

    if (!isValidUUID(payload.id)) {
      return { success: true };
    }

    try {
      const { error } = await client.rpc('admin_delete_personnel', {
        target_id: payload.id,
      });

      if (error) {
        return { success: false, error: error.message || 'خطا در حذف پرسنل از دیتابیس.' };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'خطای غیرمنتظره در ارتباط با سرور' };
    }
  },

  // =========================================================================
  // INSTALLATION TEAMS (2 اکیپ نصب و اعضای آن‌ها)
  // =========================================================================

  async fetchInstallationTeams(): Promise<InstallationTeam[]> {
    const client = this.getClient();
    if (!client) {
      throw new Error('عدم دسترسی به کلاینت Supabase.');
    }

    // ستون‌های مسئول برنامه‌ریزی، حالت مدیریت (۰۲۹) و فعال/غیرفعال (۰۲۸)؛ در صورت اجرا نشدن، fallback مرحله‌ای
    let res: any = await client
      .from('installation_teams')
      .select('id, name, code, supervisor_id, daily_capacity_hours, coordinator_id, management_mode, active, created_at, updated_at')
      .order('code');
    if (res.error && /management_mode|42703/.test(`${res.error.code} ${res.error.message}`)) {
      res = await client
        .from('installation_teams')
        .select('id, name, code, supervisor_id, daily_capacity_hours, coordinator_id, active, created_at, updated_at')
        .order('code');
    }
    if (res.error && /coordinator_id|active|42703/.test(`${res.error.code} ${res.error.message}`)) {
      res = await client
        .from('installation_teams')
        .select('id, name, code, supervisor_id, daily_capacity_hours, created_at, updated_at')
        .order('code');
    }
    const { data, error, status } = res;

    if (error) {
      (error as any).status = status;
      console.warn('Failed to fetch installation teams:', error);
      throw error;
    }

    return (data || []).map((t: any) => ({
      id: t.id,
      name: t.name,
      code: t.code,
      supervisorId: t.supervisor_id || undefined,
      coordinatorId: t.coordinator_id ?? null,
      managementMode:
        t.management_mode === 'QC_ONLY' ||
        t.management_mode === 'COORDINATOR_ONLY' ||
        t.management_mode === 'BOTH'
          ? (t.management_mode as TeamManagementMode)
          : t.coordinator_id
            ? 'BOTH'
            : 'QC_ONLY',
      active: t.active !== false,
      dailyCapacityHours:
        t.daily_capacity_hours !== null && t.daily_capacity_hours !== undefined
          ? Number(t.daily_capacity_hours)
          : null,
      createdAt: t.created_at,
      updatedAt: t.updated_at,
    }));
  },

  /** مسئول برنامه‌ریزی، حالت مدیریت و فعال/غیرفعال بودن اکیپ (فقط مدیر QC؛ مایگریشن‌های ۰۲۸ و ۰۲۹) */
  async updateTeamAssignment(
    teamId: string,
    patch: { coordinatorId?: string | null; managementMode?: TeamManagementMode; active?: boolean }
  ): Promise<void> {
    const client = this.getClient();
    if (!client) throw new Error('اتصال به سرور برقرار نیست.');
    const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.coordinatorId !== undefined) row.coordinator_id = patch.coordinatorId || null;
    if (patch.managementMode !== undefined) row.management_mode = patch.managementMode;
    if (patch.active !== undefined) row.active = patch.active;
    const { data: updatedRows, error } = await client
      .from('installation_teams')
      .update(row)
      .eq('id', teamId)
      .select('id');
    if (error) {
      if (/management_mode/.test(`${error.message}`)) {
        throw new Error('برای این کار، اول فایل 029_team_shared_management.sql باید در Supabase اجرا شود.');
      }
      if (/coordinator_id|active|42703/.test(`${error.code} ${error.message}`)) {
        throw new Error('برای این کار، اول فایل 028_coordinator_scope.sql باید در Supabase اجرا شود.');
      }
      throw new Error(error.message);
    }
    if (!updatedRows || updatedRows.length === 0) {
      throw new Error('تغییر تنظیمات اکیپ روی سرور اعمال نشد (دسترسی کافی نیست یا اکیپ یافت نشد).');
    }
  },

  async updateTeamCapacity(teamId: string, dailyCapacityHours: number | null): Promise<void> {
    const client = this.getClient();
    if (!client) {
      throw new Error('عدم دسترسی به کلاینت Supabase.');
    }
    if (!isValidUUID(teamId)) {
      throw new PermanentError('شناسه اکیپ معتبر نیست.');
    }

    const { data: updatedRows, error } = await client
      .from('installation_teams')
      .update({
        daily_capacity_hours: dailyCapacityHours !== null && dailyCapacityHours > 0 ? dailyCapacityHours : null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', teamId)
      .select('id');

    if (error) {
      console.warn('Failed to update team capacity:', error);
      throw error;
    }
    if (!updatedRows || updatedRows.length === 0) {
      throw new PermanentError('تغییر ظرفیت اکیپ روی سرور ثبت نشد (دسترسی کافی نیست یا اکیپ یافت نشد).');
    }
  },

  /**
   * Is the server set up with the migrations this app version needs?
   * schemaVersion: from talaie_schema_version() (null = function missing → migration 024 not run)
   * salesBookings: false when the sales_bookings table is missing (migration 023 not run)
   */
  async checkServerSetup(): Promise<{ schemaVersion: number | null; salesBookings: boolean } | null> {
    const client = this.getClient();
    if (!client) return null;
    try {
      const [ver, sales] = await Promise.all([
        client.rpc('talaie_schema_version'),
        client.from('sales_bookings').select('id', { head: true, count: 'exact' }).limit(1),
      ]);
      const isMissing = (err: any) =>
        Boolean(err) &&
        (['PGRST202', 'PGRST205', '42P01', '42883'].includes(err.code) || err.status === 404);
      if ((ver.error && !isMissing(ver.error)) || (sales.error && !isMissing(sales.error))) {
        return null; // network or permission problem: no conclusion
      }
      return {
        schemaVersion: ver.error ? null : Number(ver.data) || null,
        salesBookings: !sales.error,
      };
    } catch {
      return null;
    }
  },

  async createInstallationTeam(
    name: string,
    code: string,
  ): Promise<{ success: boolean; data?: InstallationTeam; error?: string }> {
    const client = this.getClient();
    if (!client) return { success: false, error: 'سرویس اتصال در دسترس نیست.' };
    try {
      const { data, error } = await client
        .from('installation_teams')
        .insert({ name, code })
        .select('id, name, code, supervisor_id, daily_capacity_hours, created_at, updated_at')
        .single();
      if (error) return { success: false, error: error.message || 'خطا در ساخت اکیپ.' };
      return {
        success: true,
        data: {
          id: data.id,
          name: data.name,
          code: data.code,
          supervisorId: data.supervisor_id || undefined,
          dailyCapacityHours: data.daily_capacity_hours ?? null,
          createdAt: data.created_at,
          updatedAt: data.updated_at,
        },
      };
    } catch (err: any) {
      return { success: false, error: err.message || 'خطای غیرمنتظره در ارتباط با سرور' };
    }
  },

  async deleteInstallationTeam(teamId: string): Promise<{ success: boolean; error?: string }> {
    const client = this.getClient();
    if (!client) return { success: false, error: 'سرویس اتصال در دسترس نیست.' };
    if (!isValidUUID(teamId)) return { success: true };
    try {
      const { error } = await client.from('installation_teams').delete().eq('id', teamId);
      if (error) return { success: false, error: error.message || 'خطا در حذف اکیپ.' };
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'خطای غیرمنتظره در ارتباط با سرور' };
    }
  },

  async fetchTeamMembers(): Promise<TeamMember[]> {
    const client = this.getClient();
    if (!client) {
      throw new Error('عدم دسترسی به کلاینت Supabase.');
    }

    const { data, error, status } = await client
      .from('team_members')
      .select('id, team_id, user_id, role_in_team, joined_at');

    if (error) {
      (error as any).status = status;
      console.warn('Failed to fetch team members:', error);
      throw error;
    }

    return (data || []).map((m: any) => ({
      id: m.id,
      teamId: m.team_id,
      userId: m.user_id,
      roleInTeam: m.role_in_team,
      joinedAt: m.joined_at,
    }));
  },

  async adminAssignTeamMember(
    teamId: string,
    userId: string,
    roleInTeam: 'LEAD' | 'TECHNICIAN'
  ): Promise<{ success: boolean; error?: string }> {
    const client = this.getClient();
    if (!client) {
      return { success: false, error: 'سرویس اتصال در دسترس نیست.' };
    }

    if (!isValidUUID(teamId) || !isValidUUID(userId)) {
      return { success: true };
    }

    try {
      const { error } = await client.rpc('admin_assign_team_member', {
        p_team_id: teamId,
        p_user_id: userId,
        p_role_in_team: roleInTeam,
      });

      if (error) {
        return { success: false, error: error.message || 'خطا در انتساب عضو به اکیپ.' };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'خطای غیرمنتظره در ارتباط با سرور' };
    }
  },

  async adminRemoveTeamMember(userId: string): Promise<{ success: boolean; error?: string }> {
    const client = this.getClient();
    if (!client) {
      return { success: false, error: 'سرویس اتصال در دسترس نیست.' };
    }

    if (!isValidUUID(userId)) {
      return { success: true };
    }

    try {
      const { error } = await client.rpc('admin_remove_team_member', {
        p_user_id: userId,
      });

      if (error) {
        return { success: false, error: error.message || 'خطا در حذف عضو از اکیپ.' };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'خطای غیرمنتظره در ارتباط با سرور' };
    }
  },

  subscribeTeams(onUpdate: () => void): (() => void) {
    const client = this.getClient();
    if (!client) return () => {};

    try {
      if (teamsChannel) {
        client.removeChannel(teamsChannel);
      }

      teamsChannel = (client as any)
        .channel('talaie_teams_channel')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'installation_teams' },
          () => onUpdate()
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'team_members' },
          () => onUpdate()
        )
        .subscribe((status: string) => updateChannelStatus('teams', status));
    } catch (err) {
      console.warn('Failed to subscribe to teams:', err);
    }

    return () => {
      clearChannelStatus('teams');
      if (teamsChannel && client) {
        client.removeChannel(teamsChannel);
        teamsChannel = null;
      }
    };
  },

  // =========================================================================
  // PROJECTS (Row-by-Row in dedicated 'projects' table)
  // =========================================================================

  async fetchProjects(): Promise<Project[]> {
    const client = this.getClient();
    if (!client) {
      throw new Error('عدم دسترسی به کلاینت Supabase.');
    }

    // First try fetching from dedicated 'projects' table (Migration 002)
    const { data, error, status } = await client
      .from('projects')
      .select('id, data, updated_at')
      .order('updated_at', { ascending: false });

    if (error) {
      (error as any).status = status;
      console.warn('Failed to fetch projects from cloud:', error);
      throw error;
    }

    if (Array.isArray(data)) {
      return data
        .filter((row: any) => {
          if (!row || !row.id) return false;
          const id = String(row.id);
          if (['p-1', 'p-2', 'p-3', 'p-4', 'p-5', 'p-6'].includes(id)) return false;
          if (
            id.startsWith('p-demo-') ||
            id.startsWith('p-test-') ||
            id.startsWith('p-from-sale-book-seed-') ||
            id.includes('seed-')
          ) {
            return false;
          }
          const customer = (row.data?.customerName || '').trim();
          const title = (row.data?.title || '').trim();
          if (
            customer === 'دکتر ستاری' ||
            customer === 'مهندس پاشایی (ویلا لواسان)' ||
            customer === 'خانم افشار' ||
            customer === 'دفتر مرکزی شرکت پترو کیش'
          ) {
            return false;
          }
          if (
            title.startsWith('رزرو فروش: دکتر ستاری') ||
            title.startsWith('رزرو فروش: مهندس پاشایی') ||
            title.startsWith('رزرو فروش: خانم افشار') ||
            title.startsWith('رزرو فروش: دفتر مرکزی شرکت پترو کیش')
          ) {
            return false;
          }
          return true;
        })
        .map((row: any) => ({
          ...row.data,
          id: row.id,
          updatedAt: row.data.updatedAt || row.updated_at,
        }));
    }

    return [];
  },

  /** strict: throw instead of returning [] when the request fails, so callers can tell "none" from "unknown" */
  async fetchMaterialRequests(options: { strict?: boolean } = {}): Promise<MaterialRequest[]> {
    const client = this.getClient();
    if (!client) {
      if (options.strict) throw new Error('no client');
      return [];
    }
    try {
      const { data, error } = await client
        .from('material_requests')
        .select('id, data, updated_at')
        .order('updated_at', { ascending: false });

      if (error) {
        if (options.strict) throw error;
        // Fallback gracefully if table is not yet created on server
        return [];
      }

      if (Array.isArray(data)) {
        return data
          .filter((row: any) => {
            if (!row || !row.id) return false;
            const id = String(row.id);
            if (id.startsWith('mat-demo-') || id.startsWith('mat-test-') || id.includes('seed-')) {
              return false;
            }
            return true;
          })
          .map((row: any) => ({
            ...row.data,
            id: row.id,
            updatedAt: row.data?.updatedAt || row.updated_at,
          }));
      }
      return [];
    } catch (err) {
      if (options.strict) throw err;
      return [];
    }
  },

  /** returns the project exactly as the server saved it (null if the server sent nothing back) */
  async patchProject(projectId: string, patch: Record<string, any>, signal?: AbortSignal): Promise<Project | null> {
    const client = this.getClient();
    if (!client) {
      throw new Error('عدم دسترسی به کلاینت Supabase.');
    }

    if (signal?.aborted) {
      const err = new Error('Operation aborted');
      err.name = 'AbortError';
      throw err;
    }

    if (patch.customerSignature === '') {
      throw new PermanentError('امضای کارفرما رشته خالی است و قابل ذخیره در سرور نیست.');
    }
    if (Array.isArray(patch.beforePhotos) && patch.beforePhotos.some((ph: any) => ph === '')) {
      throw new PermanentError('آرایه عکس‌های قبل از نصب حاوی رشته خالی است و قابل ذخیره در سرور نیست.');
    }
    if (Array.isArray(patch.afterPhotos) && patch.afterPhotos.some((ph: any) => ph === '')) {
      throw new PermanentError('آرایه عکس‌های بعد از نصب حاوی رشته خالی است و قابل ذخیره در سرور نیست.');
    }
    if (Array.isArray(patch.completionPhotos) && patch.completionPhotos.some((ph: any) => ph === '')) {
      throw new PermanentError('آرایه عکس‌های اتمام کار حاوی رشته خالی است و قابل ذخیره در سرور نیست.');
    }
    if (Array.isArray(patch.proposalImages) && patch.proposalImages.some((img: any) => img.url === '')) {
      throw new PermanentError('تصاویر پروپوزال حاوی آدرس خالی است و قابل ذخیره در سرور نیست.');
    }

    const cleanPatch = { ...patch };
    delete (cleanPatch as any).__fromCache;
    cleanPatch.updatedAt = cleanPatch.updatedAt || new Date().toISOString();

    if (JSON.stringify(cleanPatch).includes('"data:image/')) {
      throw new PermanentError('تغییرات پروژه حاوی داده base64 است و قبل از ارسال باید تصاویر آپلود شوند.');
    }

    const { data, error, status } = await client.rpc('patch_project', {
      id: projectId,
      patch: cleanPatch,
    });

    if (error) {
      (error as any).status = status;
      console.warn(`Failed to patch project ${projectId}:`, error);
      throw error;
    }
    return data && typeof data === 'object' ? ({ ...(data as any), id: projectId } as Project) : null;
  },

  async createProject(project: Project): Promise<void> {
    const client = this.getClient();
    if (!client) {
      throw new Error('عدم دسترسی به کلاینت Supabase.');
    }

    if (JSON.stringify(project).includes('"data:image/')) {
      throw new PermanentError('پروژه جدید حاوی داده base64 است و قبل از ثبت باید تصاویر آپلود شوند.');
    }

    const cleanProject = { ...project };
    delete (cleanProject as any).__fromCache;
    const updatedAt = cleanProject.updatedAt || new Date().toISOString();

    const { error, status } = await client.from('projects').insert({
      id: cleanProject.id,
      data: { ...cleanProject, updatedAt },
      updated_at: updatedAt,
    });

    if (error) {
      (error as any).status = status;
      console.warn(`Failed to insert project ${project.id}:`, error);
      throw error;
    }
  },

  async appendProjectEvaluation(projectId: string, evaluation: PersonnelEvaluation): Promise<void> {
    const client = this.getClient();
    if (!client) {
      throw new Error('عدم دسترسی به کلاینت Supabase.');
    }

    const { error, status } = await client.rpc('append_project_evaluation', {
      id: projectId,
      item: evaluation,
    });

    if (error) {
      (error as any).status = status;
      console.warn(`Failed to append evaluation to project ${projectId}:`, error);
      throw error;
    }
  },

  async upsertProject(project: Project): Promise<void> {
    const client = this.getClient();
    if (!client) {
      throw new Error('عدم دسترسی به کلاینت Supabase.');
    }

    // بررسی ممانعت از ذخیره فیلدهای عکس یا امضای خالی در دیتابیس
    if (project.customerSignature === '') {
      throw new PermanentError('امضای کارفرما رشته خالی است و قابل ذخیره در سرور نیست.');
    }
    if (project.beforePhotos?.some((ph) => ph === '')) {
      throw new PermanentError('آرایه عکس‌های قبل از نصب حاوی رشته خالی است و قابل ذخیره در سرور نیست.');
    }
    if (project.afterPhotos?.some((ph) => ph === '')) {
      throw new PermanentError('آرایه عکس‌های بعد از نصب حاوی رشته خالی است و قابل ذخیره در سرور نیست.');
    }
    if (project.completionPhotos?.some((ph) => ph === '')) {
      throw new PermanentError('آرایه عکس‌های اتمام کار حاوی رشته خالی است و قابل ذخیره در سرور نیست.');
    }
    if (project.proposalImages?.some((img) => img.url === '')) {
      throw new PermanentError('تصاویر پروپوزال حاوی آدرس خالی است و قابل ذخیره در سرور نیست.');
    }
    if (JSON.stringify(project).includes('"data:image/')) {
      throw new PermanentError('پروژه حاوی داده base64 است و قبل از ثبت باید تصاویر آپلود شوند.');
    }

    const cleanProject = { ...project };
    delete (cleanProject as any).__fromCache;

    const updatedAt = cleanProject.updatedAt || new Date().toISOString();
    const { error, status } = await client.from('projects').upsert(
      {
        id: cleanProject.id,
        data: { ...cleanProject, updatedAt },
        updated_at: updatedAt,
      },
      { onConflict: 'id' }
    );

    if (error) {
      (error as any).status = status;
      console.warn(`Failed to upsert project ${project.id}:`, error);
      throw error;
    }
  },

  async deleteProject(
    projectId: string,
    options: { reason?: string; deleteTickets?: boolean } = {}
  ): Promise<void> {
    const client = this.getClient();
    if (!client) {
      throw new Error('عدم دسترسی به کلاینت Supabase.');
    }

    // مسیر اصلی: تابع سروری admin_delete_project (دلیل حذف در تاریخچه ثبت می‌شود و تیکت‌ها در همان تراکنش پاک می‌شوند)
    const { error, status } = await client.rpc('admin_delete_project', {
      p_id: projectId,
      p_reason: options.reason || null,
      p_delete_tickets: !!options.deleteTickets,
    });

    if (!error) return;

    // اگر مایگریشن 008 هنوز اجرا نشده باشد، تابع وجود ندارد → حذف مستقیم (روش قبلی)
    const missingFn = (error as any).code === 'PGRST202' || status === 404;
    if (!missingFn) {
      (error as any).status = status;
      console.warn(`Failed to delete project ${projectId}:`, error);
      throw error;
    }

    if (options.deleteTickets) {
      const { error: tErr, status: tStatus } = await client
        .from('tickets')
        .delete()
        .eq('data->>projectId', projectId);
      if (tErr) {
        (tErr as any).status = tStatus;
        throw tErr;
      }
    }
    const { error: pErr, status: pStatus } = await client.from('projects').delete().eq('id', projectId);
    if (pErr) {
      (pErr as any).status = pStatus;
      console.warn(`Failed to delete project ${projectId}:`, pErr);
      throw pErr;
    }
  },

  async fetchProjectAudit(projectId: string): Promise<ProjectAuditRecord[]> {
    const client = this.getClient();
    if (!client) return [];
    try {
      const { data, error } = await client
        .from('project_audit')
        .select('*')
        .eq('project_id', projectId)
        .order('changed_at', { ascending: false });
      if (error) {
        console.warn('Failed to fetch project audit:', error);
        return [];
      }
      return data || [];
    } catch {
      return [];
    }
  },

  /** Best-effort removal of every file under projects/<id>/ (never throws). */
  async deleteProjectStorageFolder(projectId: string): Promise<void> {
    const client = this.getClient();
    if (!client) return;
    const folder = `projects/${projectId}`;
    try {
      // فایل‌ها را صفحه‌به‌صفحه فهرست و حذف می‌کنیم تا چیزی جا نماند
      for (let guard = 0; guard < 50; guard++) {
        const { data: files, error } = await client.storage
          .from('talaie-photos')
          .list(folder, { limit: 100, offset: 0 });
        if (error || !files || files.length === 0) break;
        const paths = files.filter((f) => f.name).map((f) => `${folder}/${f.name}`);
        if (paths.length === 0) break;
        const { error: rmErr } = await client.storage.from('talaie-photos').remove(paths);
        if (rmErr) break;
        if (files.length < 100) break;
      }
    } catch (err) {
      console.warn('Failed to delete project storage folder:', err);
    }
  },

  subscribeProjects(callbacks: {
    onInsert: (project: Project) => void;
    onUpdate: (project: Project) => void;
    onDelete: (projectId: string) => void;
  }): (() => void) {
    const client = this.getClient();
    if (!client) return () => {};

    try {
      if (projectsChannel) {
        client.removeChannel(projectsChannel);
      }

      setConnectionStatus('CONNECTING');

      projectsChannel = (client as any)
        .channel('talaie_projects_channel')
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'projects' },
          (payload: any) => {
            const project = payload.new?.data;
            if (project && (project.id || payload.new?.id)) {
              callbacks.onInsert({ ...project, id: payload.new?.id || project.id });
            }
          }
        )
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'projects' },
          (payload: any) => {
            const project = payload.new?.data;
            if (project && (project.id || payload.new?.id)) {
              callbacks.onUpdate({ ...project, id: payload.new?.id || project.id });
            }
          }
        )
        .on(
          'postgres_changes',
          { event: 'DELETE', schema: 'public', table: 'projects' },
          (payload: any) => {
            const deletedId = payload.old?.id;
            if (deletedId) {
              callbacks.onDelete(deletedId);
            }
          }
        )
        .subscribe((status: string) => {
          updateChannelStatus('projects', status);
        });
    } catch (err) {
      console.warn('Realtime subscription for projects failed:', err);
      setConnectionStatus('DISCONNECTED');
    }

    return () => {
      clearChannelStatus('projects');
      if (projectsChannel && client) {
        client.removeChannel(projectsChannel);
        projectsChannel = null;
      }
    };
  },

  /**
   * Generates next sequential project code (e.g. PRJ-1001) using Postgres sequence.
   * Throws if sequence RPC fails; never falls back to client timestamps or random codes.
   */
  async getNextProjectCode(): Promise<string> {
    const client = this.getClient();
    if (!client) {
      throw new Error('عدم دسترسی به سرور Supabase جهت دریافت شماره سفارش پروژه.');
    }

    const { data, error } = await client.rpc('next_project_code');
    if (error || !data || typeof data !== 'string') {
      throw new Error(`خطا در صدور کد ترتیبی پروژه از سرور: ${error?.message || 'کد پروژه دریافت نشد.'}`);
    }

    return data;
  },

  // =========================================================================
  // TICKETS (Row-by-Row in dedicated 'tickets' table)
  // =========================================================================

  async fetchTickets(): Promise<Ticket[]> {
    const client = this.getClient();
    if (!client) {
      throw new Error('عدم دسترسی به کلاینت Supabase.');
    }

    // First try dedicated tickets table
    const { data, error, status } = await client
      .from('tickets')
      .select('id, data, updated_at')
      .order('updated_at', { ascending: false });

    if (error) {
      (error as any).status = status;
      console.warn('Failed to fetch tickets from cloud:', error);
      throw error;
    }

    if (Array.isArray(data)) {
      return data
        .filter((row: any) => {
          if (!row || !row.id) return false;
          const id = String(row.id);
          if (
            id === 't-1' ||
            id.startsWith('t-demo-') ||
            id.startsWith('t-test-') ||
            id.includes('seed-')
          ) {
            return false;
          }
          return true;
        })
        .map((row: any) => ({
          ...row.data,
          id: row.id,
        }));
    }

    return [];
  },

  async upsertTicket(ticket: Ticket): Promise<void> {
    const client = this.getClient();
    if (!client) {
      throw new Error('عدم دسترسی به کلاینت Supabase.');
    }

    if (JSON.stringify(ticket).includes('"data:image/')) {
      throw new PermanentError('تیکت حاوی داده base64 است و قبل از ثبت باید تصاویر آپلود شوند.');
    }

    const { error, status } = await client.from('tickets').upsert(
      {
        id: ticket.id,
        data: ticket,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
    if (error) {
      (error as any).status = status;
      console.warn(`Failed to upsert ticket ${ticket.id}:`, error);
      throw error;
    }
  },

  async patchTicket(ticketId: string, patch: Record<string, any>): Promise<void> {
    const client = this.getClient();
    if (!client) {
      throw new Error('عدم دسترسی به کلاینت Supabase.');
    }

    if (JSON.stringify(patch).includes('"data:image/')) {
      throw new PermanentError('تغییرات تیکت حاوی داده base64 است.');
    }

    const { data: row, error: fetchErr, status: fetchStatus } = await client
      .from('tickets')
      .select('data')
      .eq('id', ticketId)
      .single();

    if (fetchErr || !row) {
      if (fetchErr) (fetchErr as any).status = fetchStatus;
      throw fetchErr || new PermanentError(`تیکت با شناسه ${ticketId} یافت نشد.`);
    }

    const updatedData = { ...row.data, ...patch };
    const { data: updatedRows, error, status } = await client
      .from('tickets')
      .update({
        data: updatedData,
        updated_at: new Date().toISOString(),
      })
      .eq('id', ticketId)
      .select('id');

    if (error) {
      (error as any).status = status;
      console.warn(`Failed to patch ticket ${ticketId}:`, error);
      throw error;
    }
    if (!updatedRows || updatedRows.length === 0) {
      throw new PermanentError('تغییر تیکت روی سرور ثبت نشد (دسترسی کافی ندارید یا تیکت تغییر کرده است).');
    }
  },

  async deleteTicket(ticketId: string): Promise<void> {
    const client = this.getClient();
    if (!client) {
      throw new Error('عدم دسترسی به کلاینت Supabase.');
    }

    const { error, status } = await client.from('tickets').delete().eq('id', ticketId);
    if (error) {
      (error as any).status = status;
      console.warn(`Failed to delete ticket ${ticketId}:`, error);
      throw error;
    }
  },

  subscribeTickets(callbacks: {
    onInsert: (ticket: Ticket) => void;
    onUpdate: (ticket: Ticket) => void;
    onDelete: (ticketId: string) => void;
  }): (() => void) {
    const client = this.getClient();
    if (!client) return () => {};

    try {
      if (ticketsChannel) {
        client.removeChannel(ticketsChannel);
      }

      ticketsChannel = (client as any)
        .channel('talaie_tickets_channel')
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'tickets' },
          (payload: any) => {
            const ticket = payload.new?.data;
            if (ticket && ticket.id) {
              callbacks.onInsert(ticket);
            }
          }
        )
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'tickets' },
          (payload: any) => {
            const ticket = payload.new?.data;
            if (ticket && ticket.id) {
              callbacks.onUpdate(ticket);
            }
          }
        )
        .on(
          'postgres_changes',
          { event: 'DELETE', schema: 'public', table: 'tickets' },
          (payload: any) => {
            const deletedId = payload.old?.id;
            if (deletedId) {
              callbacks.onDelete(deletedId);
            }
          }
        )
        .subscribe((status: string) => updateChannelStatus('tickets', status));
    } catch (err) {
      console.warn('Realtime subscription for tickets failed:', err);
    }

    return () => {
      clearChannelStatus('tickets');
      if (ticketsChannel && client) {
        client.removeChannel(ticketsChannel);
        ticketsChannel = null;
      }
    };
  },

  // =========================================================================
  // SETTINGS (Stored in 'talaie_sync' under key = 'settings')
  // =========================================================================

  async fetchSettings(): Promise<SystemSettings | null> {
    const client = this.getClient();
    if (!client) {
      throw new Error('عدم دسترسی به کلاینت Supabase.');
    }

    const { data, error, status } = await client
      .from('talaie_sync')
      .select('value')
      .eq('key', 'settings')
      .maybeSingle();

    if (error) {
      (error as any).status = status;
      console.warn('Failed to fetch settings:', error);
      throw error;
    }

    if (data && data.value && typeof data.value === 'object') {
      return data.value as SystemSettings;
    }
    return null;
  },

  async upsertSettings(settings: SystemSettings, changedKeys?: string[]): Promise<void> {
    const client = this.getClient();
    if (!client) {
      throw new Error('عدم دسترسی به کلاینت Supabase.');
    }

    // With a list of changed fields, apply just those on top of the latest server copy
    let value: any = settings;
    if (Array.isArray(changedKeys)) {
      const { data: current, error: readError } = await client
        .from('talaie_sync')
        .select('value')
        .eq('key', 'settings')
        .maybeSingle();
      if (readError) throw readError;
      const base = (current?.value as Record<string, unknown>) || {};
      value = { ...base };
      for (const k of changedKeys) value[k] = (settings as any)[k];
    }

    const { error, status } = await client.from('talaie_sync').upsert(
      {
        key: 'settings',
        value,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    );
    if (error) {
      (error as any).status = status;
      console.warn('Failed to upsert settings:', error);
      throw error;
    }
  },

  async executeOfflineOperation(op: OutboxOperation, signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) {
      const err = new Error('Operation aborted');
      err.name = 'AbortError';
      throw err;
    }
    switch (op.type) {
      case 'CREATE_PROJECT': {
        const project = op.payload?.project || op.payload;
        await this.createProject(project);
        break;
      }
      case 'PATCH_PROJECT': {
        const projectId = op.payload?.id || op.orderingKey.replace('project:', '');
        const patch = op.payload?.patch || op.payload;
        const saved = await this.patchProject(projectId, patch, signal);
        // handed to the queue, which tells the app (see SERVER_COPY_EVENT)
        if (saved) (op as any).__serverCopy = saved;
        break;
      }
      case 'APPEND_PROJECT_EVALUATION': {
        const projectId = op.payload?.id || op.orderingKey.replace('project:', '');
        const evaluation = op.payload?.evaluation;
        await this.appendProjectEvaluation(projectId, evaluation);
        break;
      }
      case 'DELETE_PROJECT': {
        const projectId = op.payload?.id || op.orderingKey.replace('project:', '');
        const deleteTicketsAndFiles = !!op.payload?.deleteTicketsAndFiles;
        await this.deleteProject(projectId, {
          reason: op.payload?.reason,
          deleteTickets: deleteTicketsAndFiles,
        });
        if (deleteTicketsAndFiles) {
          await this.deleteProjectStorageFolder(projectId);
        }
        break;
      }
      case 'CREATE_TICKET': {
        const ticket = op.payload?.ticket || op.payload;
        await this.upsertTicket(ticket);
        break;
      }
      case 'PATCH_TICKET': {
        const ticketId = op.payload?.id || op.orderingKey.replace('ticket:', '');
        const patch = op.payload?.patch || op.payload;
        await this.patchTicket(ticketId, patch);
        break;
      }
      case 'DELETE_TICKET': {
        const ticketId = op.payload?.id || op.orderingKey.replace('ticket:', '');
        await this.deleteTicket(ticketId);
        break;
      }
      case 'UPDATE_SETTINGS': {
        const settings = op.payload?.settings || op.payload;
        await this.upsertSettings(settings, op.payload?.changedKeys);
        break;
      }
      case 'CREATE_MATERIAL_REQUEST': {
        const client = this.getClient();
        if (!client) throw new Error('عدم دسترسی به سرور ابری.');
        const id = op.payload?.id;
        const requestData = op.payload?.patch || op.payload;
        if (!id) throw new PermanentError('شناسه درخواست متریال نامعتبر است.');

        // فراخوانی تابع امن و ایدمپوتنت create_material_request در سرور ابری
        const { error: rpcError, status } = await client.rpc('create_material_request', {
          id,
          request_data: requestData,
        });

        if (rpcError) {
          (rpcError as any).status = status;
          if (isMissingRpcFunctionError(rpcError)) {
            const err = new Error('تابع ثبت درخواست متریال در سرور در انتظار اجرای مایگریشن 014 است.');
            (err as any).code = 'FEATURE_NOT_IMPLEMENTED_ON_SERVER';
            (err as any).isExpectedOffline = true;
            throw err;
          }
          throw rpcError;
        }
        break;
      }
      case 'PATCH_MATERIAL_REQUEST': {
        const client = this.getClient();
        if (!client) throw new Error('عدم دسترسی به سرور ابری.');
        const id = op.payload?.id;
        const patch = op.payload?.patch || op.payload;
        if (!id) throw new PermanentError('شناسه درخواست متریال نامعتبر است.');

        // فراخوانی تابع محافظت‌شده patch_material_request
        const { error: rpcError, status } = await client.rpc('patch_material_request', {
          id,
          patch,
        });

        if (rpcError) {
          (rpcError as any).status = status;
          if (isMissingRpcFunctionError(rpcError)) {
            const err = new Error('تابع به‌روزرسانی درخواست متریال در سرور در انتظار اجرای مایگریشن 014 است.');
            (err as any).code = 'FEATURE_NOT_IMPLEMENTED_ON_SERVER';
            (err as any).isExpectedOffline = true;
            throw err;
          }
          throw rpcError;
        }
        break;
      }
      case 'DELETE_MATERIAL_REQUEST': {
        const client = this.getClient();
        if (!client) throw new Error('عدم دسترسی به سرور ابری.');
        const id = op.payload?.id || op.payload;
        const { error, status } = await client.from('material_requests').delete().eq('id', id);
        if (error) {
          (error as any).status = status;
          if (error.code === '42P01' || error.message.includes('does not exist')) {
            const err = new Error('جدول درخواست‌های متریال در سرور در انتظار اجرای مایگریشن 014 است.');
            (err as any).code = 'FEATURE_NOT_IMPLEMENTED_ON_SERVER';
            (err as any).isExpectedOffline = true;
            throw err;
          }
          throw error;
        }
        break;
      }
      default:
        break;
    }
  },

  async fetchProjectSnapshot(projectId: string): Promise<ProjectSnapshotResult | null> {
    const client = this.getClient();
    if (!client) return null;
    try {
      let { data, error, status } = await client
        .from('projects')
        .select('data, updated_at')
        .eq('id', projectId)
        .maybeSingle();

      if (error) {
        (error as any).status = status;
        if (isAuthOrJwtError(error)) {
          const refreshed = await this.refreshSessionSafe();
          if (refreshed) {
            ({ data, error, status } = await client
              .from('projects')
              .select('data, updated_at')
              .eq('id', projectId)
              .maybeSingle());
            if (error) (error as any).status = status;
          }
        }
      }

      if (error) {
        if (!isTransientError(error, !!getCachedProfile()) && error.name !== 'AbortError') {
          const d = describeError(error);
          reportClientError({
            context: 'SYNC_CHECK_PROJECT',
            projectId,
            message: d.message,
            details: { code: d.code, status: d.status },
          });
        }
        return null;
      }

      if (!data) {
        // Only report deleted/missing project when authenticated session is confirmed;
        // without a session, RLS returns empty and must fail closed into retryable hold.
        try {
          const { data: sessionData } = await client.auth.getSession();
          if (sessionData?.session?.user) {
            return { notFound: true };
          }
        } catch {}
        return null;
      }

      const projData = data.data || {};
      return {
        status: projData.status,
        updatedAt: data.updated_at || projData.updatedAt,
        customerSignature: projData.customerSignature,
        data: projData,
      };
    } catch {
      return null;
    }
  },

  async reconcileAndRetryPendingOp(opId: string, currentUserId?: string) {
    let uid = currentUserId;
    if (!uid) {
      uid = (await this.getCurrentSessionUser())?.id;
    }
    if (!uid) return 'missing' as const;
    const res = await Outbox.reconcileAndRetryOperation(opId, uid, (id) => this.fetchProjectSnapshot(id));
    if (res === 'requeued') {
      await this.processOfflineQueue(uid);
    }
    return res;
  },

  async reconcileProjectSync(projectId: string, currentUserId?: string) {
    let uid = currentUserId;
    if (!uid) {
      uid = (await this.getCurrentSessionUser())?.id;
    }
    if (!uid) return { acknowledged: 0, requeued: 0, failedMoved: 0, offline: true };
    const res = await Outbox.reconcileProjectOperations(projectId, uid, (id) => this.fetchProjectSnapshot(id));
    if (res.requeued > 0 || res.failedMoved > 0) {
      await this.processOfflineQueue(uid);
    }
    return res;
  },

  async processOfflineQueue(currentUserId?: string, sessionEpochGetter?: () => number): Promise<void> {
    const client = this.getClient();
    if (!client) return;

    let uid = currentUserId;
    if (!uid) {
      const sessionUser = await this.getCurrentSessionUser();
      uid = sessionUser?.id;
    }
    if (!uid) return;

    let sessionHealthy = await this.ensureFreshSession();

    await Outbox.processQueue({
      currentUserId: uid,
      getCurrentSessionEpoch: sessionEpochGetter,
      fetchProjectSnapshot: (projectId: string) => this.fetchProjectSnapshot(projectId),
      uploadBlob: (upload: PendingUpload, signal?: AbortSignal) => {
        const prefix = upload.orderingKey.replace(':', 's/');
        const storagePath = `${prefix}/${upload.fileName}`;
        return uploadStorageObjectWithRetry({
          client,
          storagePath,
          blob: upload.blob,
          contentType: upload.mimeType,
          context: 'UPLOAD_PHOTO',
          projectId: upload.orderingKey.startsWith('project:')
            ? upload.orderingKey.slice('project:'.length)
            : null,
          rawError: true,
          signal,
          details: {
            file: upload.fileName,
            mime: upload.mimeType,
            target: upload.targets?.[0]?.path?.join('.'),
            key: upload.orderingKey,
          },
        });
      },
      executeMutation: async (op: OutboxOperation, signal?: AbortSignal) => {
        try {
          await this.executeOfflineOperation(op, signal);
        } catch (err) {
          const d = describeError(err);
          if (d.name !== 'AbortError') {
            const patch = op.payload?.patch || (op.type === 'CREATE_PROJECT' ? op.payload : null);
            reportClientError({
              context: `SYNC_${op.type}`,
              projectId:
                op.orderingKey.startsWith('project:') ? op.orderingKey.slice('project:'.length) : op.payload?.projectId || null,
              message: d.message,
              details: {
                code: d.code,
                status: d.status,
                name: d.name,
                retry: op.retryCount,
                // چند دقیقه این کار روی گوشی منتظر مانده بود (کار آفلاین که دیر فرستاده شد)
                waitedMin: op.createdAt ? Math.max(0, Math.round((Date.now() - op.createdAt) / 60000)) : undefined,
                fields: patch && typeof patch === 'object' ? Object.keys(patch).slice(0, 25) : undefined,
                hint: (err as any)?.hint,
                pgDetails: (err as any)?.details,
              },
            });
          }
          throw err;
        }
      },
      refreshSession: async () => {
        const ok = await this.refreshSessionSafe();
        sessionHealthy = ok;
        return ok;
      },
      hasSession: () => sessionHealthy,
    });
  },

  /**
   * Safe recovery entry point for material operations halted due to pending server migrations.
   * Invoked explicitly upon admin action or verified server capability.
   * Preserves FIFO, prevents duplicates, ignores unrelated permanent failures, and never loops infinitely.
   */
  async recoverPendingMaterialOperations(targetUserId: string): Promise<{
    requeuedCount: number;
    requeuedIds: string[];
  }> {
    if (!targetUserId || typeof targetUserId !== 'string' || targetUserId.trim() === '') {
      return { requeuedCount: 0, requeuedIds: [] };
    }
    return await Outbox.requeueUnsupportedMaterialOperations(targetUserId.trim());
  },

  // =========================================================================
  // پشتیبان کامل از سرور (فقط خواندن)
  // =========================================================================

  /**
   * همه‌ی ردیف‌های یک جدول، صفحه‌به‌صفحه (هر بار 1000 ردیف). جدولی که روی سرور نیست
   * `missing` برمی‌گرداند تا پشتیبان بقیه‌ی جدول‌ها را بگیرد.
   */
  async fetchTableForBackup(
    table: string,
    orderBy = 'id'
  ): Promise<{ status: 'ok'; rows: any[] } | { status: 'missing' } | { status: 'failed'; message: string }> {
    const client = this.getClient();
    if (!client) return { status: 'failed', message: 'اتصال به سرور برقرار نیست.' };
    const pageSize = 1000;
    const rows: any[] = [];
    try {
      for (let from = 0; from < 200000; from += pageSize) {
        let q = client.from(table).select('*');
        if (orderBy) q = q.order(orderBy, { ascending: true });
        const { data, error } = await q.range(from, from + pageSize - 1);
        if (error) {
          // جدولی که ستون id ندارد (مثل talaie_sync): بدون مرتب‌سازی دوباره
          if (orderBy && /column .* does not exist|42703/i.test(`${error.code} ${error.message}`)) {
            return this.fetchTableForBackup(table, '');
          }
          if (isMissingTableError(error)) return { status: 'missing' };
          return { status: 'failed', message: error.message };
        }
        rows.push(...(data || []));
        if (!data || data.length < pageSize) break;
      }
      return { status: 'ok', rows };
    } catch (err) {
      return { status: 'failed', message: describeError(err).message };
    }
  },

  /** فایل یک عکس از فضای ابری (برای پشتیبان) */
  async downloadStorageFile(path: string): Promise<Blob> {
    const client = this.getClient();
    if (!client) throw new Error('اتصال به سرور برقرار نیست.');
    const { data, error } = await client.storage.from('talaie-photos').download(path);
    if (error || !data) throw new Error(error?.message || 'فایل دریافت نشد.');
    return data;
  },

  // =========================================================================
  // گزارش خطاهای گوشی‌ها (جدول client_error_reports، مایگریشن ۰۲۶)
  // =========================================================================

  /** فقط برای مدیران؛ unavailable یعنی مایگریشن ۰۲۶ هنوز روی سرور اجرا نشده */
  async listClientErrorReports(sinceIso: string): Promise<
    { status: 'ok'; rows: ClientErrorReport[] } | { status: 'unavailable' } | { status: 'failed'; message: string }
  > {
    const client = this.getClient();
    if (!client) return { status: 'failed', message: 'اتصال به سرور برقرار نیست.' };
    try {
      const { data, error } = await client
        .from('client_error_reports')
        .select('id, created_at, occurred_at, user_id, user_name, user_role, project_id, context, message, details, app_version, user_agent')
        .gte('created_at', sinceIso)
        .order('created_at', { ascending: false })
        .limit(300);
      if (error) {
        if (isMissingTableError(error)) return { status: 'unavailable' };
        return { status: 'failed', message: error.message };
      }
      return { status: 'ok', rows: (data || []) as ClientErrorReport[] };
    } catch (err) {
      return { status: 'failed', message: describeError(err).message };
    }
  },

  /** پاک کردن گزارش‌های بررسی‌شده (فقط مدیر QC) */
  async deleteClientErrorReports(ids: string[]): Promise<void> {
    const client = this.getClient();
    if (!client) throw new Error('اتصال به سرور برقرار نیست.');
    if (ids.length === 0) return;
    const { error } = await client.from('client_error_reports').delete().in('id', ids);
    if (error) throw new Error(error.message);
  },

  subscribeSettings(onUpdate: (settings: SystemSettings) => void): (() => void) {
    const client = this.getClient();
    if (!client) return () => {};

    try {
      if (settingsChannel) {
        client.removeChannel(settingsChannel);
      }

      settingsChannel = (client as any)
        .channel('talaie_settings_channel')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'talaie_sync' },
          (payload: any) => {
            const row = payload.new;
            if (row && row.key === 'settings' && row.value && typeof row.value === 'object') {
              onUpdate(row.value as SystemSettings);
            }
          }
        )
        .subscribe((status: string) => updateChannelStatus('settings', status));
    } catch (err) {
      console.warn('Realtime subscription for settings failed:', err);
    }

    return () => {
      clearChannelStatus('settings');
      if (settingsChannel && client) {
        client.removeChannel(settingsChannel);
        settingsChannel = null;
      }
    };
  },

  // =========================================================================
  // SUPABASE STORAGE (Bucket: 'talaie-photos' & Signed URLs)
  // =========================================================================

  /**
   * Uploads an image (File, Blob, or base64 data URL) to Supabase Storage.
   * Stored at path: projects/<projectId>/<uuid>.jpg
   * Returns the storage relative path (e.g. 'projects/p-101/1730000000-abc1234.jpg').
   */
  async uploadProjectPhoto(
    projectId: string,
    fileOrBlobOrBase64: File | Blob | string
  ): Promise<string> {
    const client = this.getClient();
    if (!client) {
      throw new Error('عدم اتصال به سرویس ذخیره‌سازی ابری Supabase.');
    }

    let blob: Blob;
    if (typeof fileOrBlobOrBase64 === 'string') {
      // Convert data URL to Blob
      if (fileOrBlobOrBase64.startsWith('data:')) {
        const res = await fetch(fileOrBlobOrBase64);
        blob = await res.blob();
      } else {
        // Already a path
        return fileOrBlobOrBase64;
      }
    } else {
      blob = fileOrBlobOrBase64;
    }

    const uuid = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
    const storagePath = `projects/${projectId}/${uuid}.jpg`;

    return uploadStorageObjectWithRetry({
      client,
      storagePath,
      blob,
      contentType: 'image/jpeg',
      context: 'UPLOAD_PHOTO_DIRECT',
      projectId,
      errorPrefix: 'خطا در آپلود عکس به فضای ابری: ',
    });
  },

  /**
   * Uploads a sales-booking proposal photo (data URL) to bookings/<bookingId>/<uuid>.jpg.
   * Returns the storage path; a value that is already a path is returned unchanged.
   */
  async uploadBookingPhoto(bookingId: string, dataUrlOrPath: string): Promise<string> {
    if (!dataUrlOrPath.startsWith('data:')) return dataUrlOrPath;
    const client = this.getClient();
    if (!client) {
      throw new Error('عدم اتصال به سرویس ذخیره‌سازی ابری Supabase.');
    }
    const blob = await (await fetch(dataUrlOrPath)).blob();
    const safeId = bookingId.replace(/[^\w-]/g, '_');
    const storagePath = `bookings/${safeId}/${Date.now()}-${Math.random().toString(36).substring(2, 8)}.jpg`;

    return uploadStorageObjectWithRetry({
      client,
      storagePath,
      blob,
      contentType: blob.type || 'image/jpeg',
      context: 'UPLOAD_PROPOSAL',
      errorPrefix: 'خطا در آپلود عکس پروپوزال: ',
      details: { booking: bookingId },
    });
  },

  /**
   * Uploads customer signature (base64 data URL or Blob) to Supabase Storage.
   * Stored at path: projects/<projectId>/signature-<uuid>.png
   * Returns storage relative path (e.g. 'projects/p-101/signature-1730000000-abc1234.png').
   */
  async uploadProjectSignature(
    projectId: string,
    fileOrBlobOrBase64: File | Blob | string
  ): Promise<string> {
    const client = this.getClient();
    if (!client) {
      throw new Error('عدم اتصال به سرویس ذخیره‌سازی ابری Supabase.');
    }

    let blob: Blob;
    if (typeof fileOrBlobOrBase64 === 'string') {
      if (fileOrBlobOrBase64.startsWith('data:')) {
        const res = await fetch(fileOrBlobOrBase64);
        blob = await res.blob();
      } else {
        return fileOrBlobOrBase64;
      }
    } else {
      blob = fileOrBlobOrBase64;
    }

    const uuid = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
    const storagePath = `projects/${projectId}/signature-${uuid}.png`;

    return uploadStorageObjectWithRetry({
      client,
      storagePath,
      blob,
      contentType: 'image/png',
      context: 'UPLOAD_SIGNATURE_DIRECT',
      projectId,
      errorPrefix: 'خطا در آپلود امضای کارفرما به فضای ابری: ',
    });
  },

  /**
   * Returns a viewable URL for a photo.
   * If the path is already a base64 data URL, blob URL, or external URL, returns it directly.
   * If it's a Supabase Storage path or Supabase Storage URL, returns a cached or freshly generated signed URL.
   */
  async getSignedPhotoUrl(path: string): Promise<string> {
    if (!path || typeof path !== 'string') return '';
    const trimmed = path.trim();
    if (!trimmed) return '';

    // Check memory cache first
    const cached = signedUrlCache.get(trimmed);
    if (cached && cached.expiresAt > Date.now() + 60000) {
      return cached.url;
    }

    let cleanPath = trimmed;
    // Extract storage relative path if full Supabase storage URL was provided
    const storageMatch = trimmed.match(/\/storage\/v1\/object\/(?:public|sign)\/talaie-photos\/([^?#]+)/);
    if (storageMatch) {
      cleanPath = decodeURIComponent(storageMatch[1]);
    } else if (
      trimmed.startsWith('data:') ||
      trimmed.startsWith('blob:') ||
      (trimmed.startsWith('http://') && !trimmed.includes('talaie-photos')) ||
      (trimmed.startsWith('https://') && !trimmed.includes('talaie-photos'))
    ) {
      return trimmed;
    }

    const client = this.getClient();
    if (!client) return '';

    // Strip leading slashes and optional redundant bucket prefix
    cleanPath = cleanPath.replace(/^(\/+)|^talaie-photos\/+/, '').replace(/^\/+/, '');

    try {
      const { data, error } = await client.storage
        .from('talaie-photos')
        .createSignedUrl(cleanPath, 3600); // 1 hour validity

      if (data?.signedUrl) {
        signedUrlCache.set(trimmed, {
          url: data.signedUrl,
          expiresAt: Date.now() + 3500 * 1000,
        });
        return data.signedUrl;
      }

      // Bucket `talaie-photos` is private; never cache a dead `/public/` URL fallback on transient failures.
      if (error) {
        console.warn('createSignedUrl failed for private photo:', error.message);
      }
      return '';
    } catch {
      return '';
    }
  },

  /**
   * Admin tool: Migrates legacy base64 images to Supabase Storage bucket.
   * Reports progress and updates projects table in database.
   */
  async migrateLegacyPhotos(
    projects: Project[],
    onProgress: (current: number, total: number) => void
  ): Promise<{ updatedProjects: Project[]; migratedCount: number }> {
    // 1. Count total base64 images
    let totalBase64 = 0;
    projects.forEach((p) => {
      p.beforePhotos?.forEach((ph) => { if (ph.startsWith('data:')) totalBase64++; });
      p.afterPhotos?.forEach((ph) => { if (ph.startsWith('data:')) totalBase64++; });
      p.completionPhotos?.forEach((ph) => { if (ph.startsWith('data:')) totalBase64++; });
      p.proposalImages?.forEach((img) => { if (img.url.startsWith('data:')) totalBase64++; });
    });

    if (totalBase64 === 0) {
      return { updatedProjects: projects, migratedCount: 0 };
    }

    let currentProgress = 0;
    const updatedProjects: Project[] = [];

    for (const proj of projects) {
      let changed = false;
      const copy: Project = { ...proj };

      // Before photos
      if (copy.beforePhotos) {
        const nextBefore: string[] = [];
        for (const ph of copy.beforePhotos) {
          if (ph.startsWith('data:')) {
            try {
              const uploadedPath = await this.uploadProjectPhoto(proj.id, ph);
              nextBefore.push(uploadedPath);
              changed = true;
            } catch {
              nextBefore.push(ph);
            }
            currentProgress++;
            onProgress(currentProgress, totalBase64);
          } else {
            nextBefore.push(ph);
          }
        }
        copy.beforePhotos = nextBefore;
      }

      // After photos
      if (copy.afterPhotos) {
        const nextAfter: string[] = [];
        for (const ph of copy.afterPhotos) {
          if (ph.startsWith('data:')) {
            try {
              const uploadedPath = await this.uploadProjectPhoto(proj.id, ph);
              nextAfter.push(uploadedPath);
              changed = true;
            } catch {
              nextAfter.push(ph);
            }
            currentProgress++;
            onProgress(currentProgress, totalBase64);
          } else {
            nextAfter.push(ph);
          }
        }
        copy.afterPhotos = nextAfter;
      }

      // Completion photos
      if (copy.completionPhotos) {
        const nextComp: string[] = [];
        for (const ph of copy.completionPhotos) {
          if (ph.startsWith('data:')) {
            try {
              const uploadedPath = await this.uploadProjectPhoto(proj.id, ph);
              nextComp.push(uploadedPath);
              changed = true;
            } catch {
              nextComp.push(ph);
            }
            currentProgress++;
            onProgress(currentProgress, totalBase64);
          } else {
            nextComp.push(ph);
          }
        }
        copy.completionPhotos = nextComp;
      }

      // Proposal images
      if (copy.proposalImages) {
        const nextProps = [];
        for (const img of copy.proposalImages) {
          if (img.url.startsWith('data:')) {
            try {
              const uploadedPath = await this.uploadProjectPhoto(proj.id, img.url);
              nextProps.push({ ...img, url: uploadedPath });
              changed = true;
            } catch {
              nextProps.push(img);
            }
            currentProgress++;
            onProgress(currentProgress, totalBase64);
          } else {
            nextProps.push(img);
          }
        }
        copy.proposalImages = nextProps;
      }

      if (changed) {
        await this.upsertProject(copy);
      }
      updatedProjects.push(copy);
    }

    return { updatedProjects, migratedCount: currentProgress };
  },

  /**
   * Helper SQL script for user to copy-paste into Supabase SQL Editor
   */
  getSetupSqlScript(): string {
    return `-- لطفاً دستورات موجود در پوشه supabase/migrations را اجرا فرمایید:
-- 001_security.sql (فاز 1: امنیت و profiles)
-- 002_tables.sql (فاز 2: جدول‌های projects و tickets و باکت تصاویر)
-- 003_migrate_user_ids.sql (فاز 2: مهاجرت شناسه‌های پرسنل به UUID)
`;
  },

  /**
   * دریافت لیست درخواست‌های تغییر زمان‌بندی (P1 Task 2E)
   */
  async fetchScheduleChangeRequests(options: { strict?: boolean } = {}): Promise<any[]> {
    const client = this.getClient();
    if (!client) {
      if (options.strict) throw new Error('no client');
      return [];
    }
    try {
      const { data, error } = await client
        .from('schedule_change_requests')
        .select('*')
        .order('requested_at', { ascending: false });
      if (error) {
        if (options.strict) throw error;
        return [];
      }
      if (!data) return [];
      return data.map((r: any) => ({
        id: r.id,
        projectId: r.project_id,
        projectCode: r.project_code,
        projectTitle: r.project_title,
        previousScheduledDate: r.previous_scheduled_date,
        proposedScheduledDate: r.proposed_scheduled_date,
        previousEndDate: r.previous_end_date,
        proposedEndDate: r.proposed_end_date,
        previousTeamId: r.previous_team_id,
        proposedTeamId: r.proposed_team_id,
        previousTeamName: r.previous_team_name,
        proposedTeamName: r.proposed_team_name,
        reason: r.reason,
        requestedByUserId: r.requested_by_user_id,
        requestedByUserName: r.requested_by_user_name,
        requestedAt: r.requested_at,
        status: r.status,
        reviewedByUserId: r.reviewed_by_user_id,
        reviewedByUserName: r.reviewed_by_user_name,
        reviewedAt: r.reviewed_at,
        reviewNotes: r.review_notes,
      }));
    } catch (err) {
      if (options.strict) throw err;
      return [];
    }
  },

  /**
   * ثبت پیشنهاد تغییر زمان‌بندی توسط مسئول هماهنگی
   */
  async proposeScheduleChange(
    projectId: string,
    proposedDate: string,
    proposedEndDate?: string,
    proposedTeamId?: string,
    reason: string = ''
  ): Promise<string> {
    const client = this.getClient();
    if (!client) throw new Error('ارتباط با سرور برقرار نیست');
    const { data, error } = await client.rpc('propose_schedule_change', {
      p_project_id: projectId,
      p_proposed_date: proposedDate,
      p_proposed_end_date: proposedEndDate || null,
      p_proposed_team_id: (proposedTeamId && isValidUUID(proposedTeamId)) ? proposedTeamId : null,
      p_reason: reason.trim(),
    });
    if (error) throw error;
    return data?.requestId || '';
  },

  /**
   * بررسی و تصمیم‌گیری نهایی روی درخواست تغییر زمان‌بندی توسط مدیر QC
   */
  async reviewScheduleChange(
    requestId: string,
    decision: 'APPROVED' | 'REJECTED',
    reviewNotes: string = ''
  ): Promise<void> {
    const client = this.getClient();
    if (!client) throw new Error('ارتباط با سرور برقرار نیست');
    const { error } = await client.rpc('review_schedule_change', {
      p_request_id: requestId,
      p_decision: decision,
      p_review_notes: reviewNotes.trim(),
    });
    if (error) throw error;
  },

  /**
   * تایید کنترل‌شده لاگ روزانه توسط سرپرست اکیپ یا مدیر QC
   */
  async confirmDailyLog(
    projectId: string,
    logId: string,
    notes: string = ''
  ): Promise<void> {
    const client = this.getClient();
    if (!client) throw new Error('ارتباط با سرور برقرار نیست');
    const { error } = await client.rpc('confirm_daily_log', {
      p_project_id: projectId,
      p_log_id: logId,
      p_notes: notes.trim() || null,
    });
    if (error) throw error;
  },

  /**
   * اشتراک بیدرنگ درخواست‌های متریال: قبلاً اشتراکی نبود و انبار درخواست تازه‌ی
   * تکنسین را تا رفرش دستی صفحه نمی‌دید (جدول از قبل در publication بود).
   */
  subscribeMaterialRequests(onReload: () => void): () => void {
    const client = this.getClient();
    if (!client) return () => {};
    try {
      const channel = (client as any)
        .channel('talaie_material_requests_channel')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'material_requests' }, () => onReload())
        .subscribe((status: string) => updateChannelStatus('material_requests', status));
      return () => {
        clearChannelStatus('material_requests');
        try {
          client.removeChannel(channel);
        } catch {}
      };
    } catch {
      return () => {};
    }
  },

  /**
   * اشتراک بیدرنگ تغییرات درخواست‌های زمان‌بندی
   */
  subscribeScheduleChanges(onReload: () => void): () => void {
    const client = this.getClient();
    if (!client) return () => {};
    try {
      const channel = (client as any)
        .channel('talaie_schedule_changes_channel')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'schedule_change_requests' },
          () => {
            onReload();
          }
        )
        .subscribe((status: string) => updateChannelStatus('schedule_changes', status));
      return () => {
        clearChannelStatus('schedule_changes');
        try {
          client.removeChannel(channel);
        } catch {}
      };
    } catch {
      return () => {};
    }
  },

  // ================= LEAVE REQUESTS =================

  async fetchLeaveRequests(options: { strict?: boolean } = {}): Promise<LeaveRequest[]> {
    const client = this.getClient();
    if (!client) {
      if (options.strict) throw new Error('no client');
      return [];
    }
    try {
      const { data, error } = await client
        .from('leave_requests')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(500);

      if (error) {
        if (options.strict) throw error;
        return [];
      }
      if (!Array.isArray(data)) return [];
      return data.map((row: any): LeaveRequest => ({
        id: String(row.id),
        userId: String(row.user_id),
        userName: String(row.user_name || ''),
        userRole: row.user_role,
        teamId: row.team_id || undefined,
        leaveType: row.leave_type || 'REGULAR',
        startDate: String(row.start_date),
        endDate: String(row.end_date),
        daysCount: Number(row.days_count || 1),
        jalaliMonthKey: String(row.jalali_month_key || ''),
        reason: String(row.reason || ''),
        status: row.status || 'PENDING',
        reviewedBy: row.reviewed_by || undefined,
        reviewedByName: row.reviewed_by_name || undefined,
        reviewedAt: row.reviewed_at || undefined,
        reviewNote: row.review_note || undefined,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }));
    } catch (err) {
      if (options.strict) throw err;
      return [];
    }
  },

  async createLeaveRequest(req: Omit<LeaveRequest, 'createdAt' | 'updatedAt'>): Promise<{ ok: boolean; data?: LeaveRequest; error?: string }> {
    const client = this.getClient();
    if (!client) return { ok: false, error: 'اتصال به سرور برقرار نیست.' };
    try {
      const now = new Date().toISOString();
      const row = {
        id: req.id,
        user_id: req.userId,
        user_name: req.userName,
        user_role: req.userRole,
        team_id: req.teamId ?? null,
        leave_type: req.leaveType,
        start_date: req.startDate,
        end_date: req.endDate,
        days_count: req.daysCount,
        jalali_month_key: req.jalaliMonthKey,
        reason: req.reason || '',
        status: req.status,
        reviewed_by: req.reviewedBy ?? null,
        reviewed_by_name: req.reviewedByName ?? null,
        reviewed_at: req.reviewedAt ?? null,
        review_note: req.reviewNote ?? null,
        created_at: now,
        updated_at: now,
      };
      const { data, error } = await client
        .from('leave_requests')
        .insert(row)
        .select('*')
        .single();
      if (error) {
        return { ok: false, error: error.message || 'خطا در ثبت درخواست مرخصی.' };
      }
      return {
        ok: true,
        data: {
          id: String(data.id),
          userId: String(data.user_id),
          userName: String(data.user_name || ''),
          userRole: data.user_role,
          teamId: data.team_id || undefined,
          leaveType: data.leave_type || 'REGULAR',
          startDate: String(data.start_date),
          endDate: String(data.end_date),
          daysCount: Number(data.days_count || 1),
          jalaliMonthKey: String(data.jalali_month_key || ''),
          reason: String(data.reason || ''),
          status: data.status || 'PENDING',
          reviewedBy: data.reviewed_by || undefined,
          reviewedByName: data.reviewed_by_name || undefined,
          reviewedAt: data.reviewed_at || undefined,
          reviewNote: data.review_note || undefined,
          createdAt: data.created_at,
          updatedAt: data.updated_at,
        },
      };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'خطا در ارتباط با سرور.' };
    }
  },

  async updateLeaveRequestStatus(
    id: string,
    patch: {
      status: LeaveStatus;
      reviewedBy?: string;
      reviewedByName?: string;
      reviewNote?: string;
    }
  ): Promise<{ ok: boolean; error?: string }> {
    const client = this.getClient();
    if (!client) return { ok: false, error: 'اتصال به سرور برقرار نیست.' };
    try {
      const now = new Date().toISOString();
      const payload: Record<string, any> = {
        status: patch.status,
        updated_at: now,
      };
      if (patch.reviewedBy !== undefined) {
        payload.reviewed_by = patch.reviewedBy;
        payload.reviewed_by_name = patch.reviewedByName ?? null;
        payload.reviewed_at = now;
      }
      if (patch.reviewNote !== undefined) {
        payload.review_note = patch.reviewNote;
      }
      const { data: updatedRows, error } = await client
        .from('leave_requests')
        .update(payload)
        .eq('id', id)
        .select('id');
      if (error) {
        return { ok: false, error: error.message || 'خطا در به‌روزرسانی وضعیت مرخصی.' };
      }
      if (!updatedRows || updatedRows.length === 0) {
        return {
          ok: false,
          error: 'این درخواست قبلاً توسط مدیریت بررسی شده یا دسترسی تغییر آن را ندارید.',
        };
      }
      return { ok: true };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'خطا در ارتباط با سرور.' };
    }
  },

  subscribeLeaveRequests(onReload: () => void): () => void {
    const client = this.getClient();
    if (!client) return () => {};
    try {
      const channel = (client as any)
        .channel('talaie_leave_requests_channel')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'leave_requests' }, () => onReload())
        .subscribe((status: string) => updateChannelStatus('leave_requests', status));
      return () => {
        clearChannelStatus('leave_requests');
        try {
          client.removeChannel(channel);
        } catch {}
      };
    } catch {
      return () => {};
    }
  },

  // ================= CEO DIRECTIVES (دستورات پیگیری مدیرعامل) =================

  async fetchCeoDirectives(options: { strict?: boolean } = {}): Promise<CeoDirective[]> {
    const client = this.getClient();
    if (!client) {
      if (options.strict) throw new Error('no client');
      return [];
    }
    try {
      const { data, error } = await client
        .from('ceo_directives')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(500);

      if (error) {
        if (isMissingTableError(error) && !options.strict) return [];
        if (options.strict) throw error;
        return [];
      }
      if (!Array.isArray(data)) return [];
      return data.map((row: any): CeoDirective => ({
        id: String(row.id),
        projectId: String(row.project_id),
        authorId: String(row.author_id),
        authorName: String(row.author_name || 'مدیرعامل'),
        message: String(row.message || ''),
        priority: row.priority === 'URGENT' ? 'URGENT' : 'NORMAL',
        resolvedAt: row.resolved_at || undefined,
        resolvedBy: row.resolved_by || undefined,
        resolvedByName: row.resolved_by_name || undefined,
        resolutionNote: row.resolution_note || undefined,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }));
    } catch (err) {
      if (options.strict) throw err;
      return [];
    }
  },

  async createCeoDirective(input: {
    id: string;
    projectId: string;
    authorId: string;
    authorName: string;
    message: string;
    priority: CeoDirectivePriority;
  }): Promise<{ ok: boolean; data?: CeoDirective; error?: string }> {
    const client = this.getClient();
    if (!client) return { ok: false, error: 'اتصال به سرور برقرار نیست.' };
    try {
      const now = new Date().toISOString();
      const row = {
        id: input.id,
        project_id: input.projectId,
        author_id: input.authorId,
        author_name: input.authorName,
        message: input.message.trim(),
        priority: input.priority,
        resolved_at: null,
        resolved_by: null,
        resolved_by_name: null,
        resolution_note: null,
        created_at: now,
        updated_at: now,
      };
      const { data, error } = await client
        .from('ceo_directives')
        .insert(row)
        .select('*')
        .single();
      if (error) {
        return { ok: false, error: error.message || 'خطا در ثبت دستور مدیرعامل.' };
      }
      return {
        ok: true,
        data: {
          id: String(data.id),
          projectId: String(data.project_id),
          authorId: String(data.author_id),
          authorName: String(data.author_name || 'مدیرعامل'),
          message: String(data.message || ''),
          priority: data.priority === 'URGENT' ? 'URGENT' : 'NORMAL',
          resolvedAt: data.resolved_at || undefined,
          resolvedBy: data.resolved_by || undefined,
          resolvedByName: data.resolved_by_name || undefined,
          resolutionNote: data.resolution_note || undefined,
          createdAt: data.created_at,
          updatedAt: data.updated_at,
        },
      };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'خطا در ارتباط با سرور.' };
    }
  },

  async resolveCeoDirective(
    id: string,
    patch: {
      resolved: boolean;
      resolvedBy?: string;
      resolvedByName?: string;
      resolutionNote?: string;
    }
  ): Promise<{ ok: boolean; error?: string }> {
    const client = this.getClient();
    if (!client) return { ok: false, error: 'اتصال به سرور برقرار نیست.' };
    try {
      const now = new Date().toISOString();
      const payload: Record<string, any> = patch.resolved
        ? {
            resolved_at: now,
            resolved_by: patch.resolvedBy ?? null,
            resolved_by_name: patch.resolvedByName ?? null,
            resolution_note: patch.resolutionNote?.trim() || null,
            updated_at: now,
          }
        : {
            resolved_at: null,
            resolved_by: null,
            resolved_by_name: null,
            resolution_note: null,
            updated_at: now,
          };
      const { data: updatedRows, error } = await client
        .from('ceo_directives')
        .update(payload)
        .eq('id', id)
        .select('id');
      if (error) {
        return { ok: false, error: error.message || 'خطا در بروزرسانی وضعیت دستور.' };
      }
      if (!updatedRows || updatedRows.length === 0) {
        return { ok: false, error: 'دسترسی به تغییر این دستور مجاز نیست یا دستور حذف شده است.' };
      }
      return { ok: true };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'خطا در ارتباط با سرور.' };
    }
  },

  async deleteCeoDirective(id: string): Promise<{ ok: boolean; error?: string }> {
    const client = this.getClient();
    if (!client) return { ok: false, error: 'اتصال به سرور برقرار نیست.' };
    try {
      const { error } = await client.from('ceo_directives').delete().eq('id', id);
      if (error) return { ok: false, error: error.message || 'خطا در حذف دستور.' };
      return { ok: true };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'خطا در ارتباط با سرور.' };
    }
  },

  subscribeCeoDirectives(onReload: () => void): () => void {
    const client = this.getClient();
    if (!client) return () => {};
    try {
      const channel = (client as any)
        .channel('talaie_ceo_directives_channel')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'ceo_directives' }, () => onReload())
        .subscribe((status: string) => updateChannelStatus('ceo_directives', status));
      return () => {
        clearChannelStatus('ceo_directives');
        try {
          client.removeChannel(channel);
        } catch {}
      };
    } catch {
      return () => {};
    }
  },
};

// Note: talaie-trigger-offline-sync is handled inside App.tsx with sessionEpochRef + currentUser.id scoping.

configureErrorReporter({
  getUser: () => {
    const p = getCachedProfile();
    return p ? { name: p.name, role: p.role } : null;
  },
  getProjectLabel: (projectId: string) => {
    const p = getCachedProfile();
    if (!p || typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(`talaie_projects_v6_${p.id}`);
    if (!raw) return null;
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return null;
    const found = list.find((x: any) => x && x.id === projectId);
    if (!found) return null;
    return [found.code, found.title || found.customerName].filter(Boolean).join(' · ') || null;
  },
  send: async (rows: ClientErrorRow[]): Promise<ErrorSendResult> => {
    const client = SupabaseSyncService.getClient();
    if (!client || !getCachedProfile()) return 'failed';
    try {
      const { error } = await client.from('client_error_reports').insert(rows);
      if (!error) return 'ok';
      if (isMissingTableError(error)) return 'unavailable';
      return 'failed';
    } catch {
      return 'failed';
    }
  },
});
