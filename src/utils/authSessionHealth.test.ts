import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SupabaseSyncService } from './supabase';

const CACHED_PROFILE_KEY = 'talaie_cached_profile';
const AUTH_TOKEN_KEY = 'sb-jlrjiiyobukeeralxkpb-auth-token';

const sampleUser = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'امین رحمانی',
  phone: '09120000000',
  role: 'QC_MANAGER' as const,
  active: true,
};

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(k: string) {
      return map.has(k) ? map.get(k)! : null;
    },
    key(i: number) {
      return [...map.keys()][i] ?? null;
    },
    removeItem(k: string) {
      map.delete(k);
    },
    setItem(k: string, v: string) {
      map.set(k, String(v));
    },
  };
}

function setOnline(online: boolean) {
  Object.defineProperty(globalThis, 'navigator', {
    value: { onLine: online },
    configurable: true,
    writable: true,
  });
}

describe('Auth session health & installed-PWA recovery (anti-zombie-offline)', () => {
  const origLocalStorage = globalThis.localStorage;
  const origNavigator = globalThis.navigator;

  beforeEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
    setOnline(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(globalThis, 'localStorage', {
      value: origLocalStorage,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'navigator', {
      value: origNavigator,
      configurable: true,
      writable: true,
    });
  });

  it('clears stale cache & token when installed PWA is online with a dead/revoked refresh token (never traps user offline)', async () => {
    localStorage.setItem(CACHED_PROFILE_KEY, JSON.stringify(sampleUser));
    localStorage.setItem(AUTH_TOKEN_KEY, JSON.stringify({ refresh_token: 'dead-token' }));

    const fakeClient: any = {
      auth: {
        getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
        refreshSession: vi.fn().mockResolvedValue({
          data: { session: null },
          error: { name: 'AuthApiError', status: 400, message: 'Invalid Refresh Token: Refresh Token Not Found' },
        }),
        signOut: vi.fn().mockResolvedValue({ error: null }),
      },
    };
    vi.spyOn(SupabaseSyncService, 'getClient').mockReturnValue(fakeClient);

    const user = await SupabaseSyncService.getCurrentSessionUser();
    expect(user).toBeNull();
    expect(localStorage.getItem(CACHED_PROFILE_KEY)).toBeNull();
    expect(localStorage.getItem(AUTH_TOKEN_KEY)).toBeNull();
  });

  it('preserves cached profile when installed PWA is genuinely offline with a stored token', async () => {
    setOnline(false);
    localStorage.setItem(CACHED_PROFILE_KEY, JSON.stringify(sampleUser));
    localStorage.setItem(AUTH_TOKEN_KEY, JSON.stringify({ refresh_token: 'stored-token' }));

    const fakeClient: any = {
      auth: {
        getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
        refreshSession: vi.fn(),
      },
    };
    vi.spyOn(SupabaseSyncService, 'getClient').mockReturnValue(fakeClient);

    const user = await SupabaseSyncService.getCurrentSessionUser();
    expect(user).toEqual(sampleUser);
    expect(fakeClient.auth.refreshSession).not.toHaveBeenCalled();
  });

  it('preserves cached profile on transient network failure during online boot refresh', async () => {
    localStorage.setItem(CACHED_PROFILE_KEY, JSON.stringify(sampleUser));
    localStorage.setItem(AUTH_TOKEN_KEY, JSON.stringify({ refresh_token: 'valid-token' }));

    const fakeClient: any = {
      auth: {
        getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
        refreshSession: vi.fn().mockResolvedValue({
          data: { session: null },
          error: { name: 'AuthRetryableFetchError', status: 0, message: 'Failed to fetch' },
        }),
      },
    };
    vi.spyOn(SupabaseSyncService, 'getClient').mockReturnValue(fakeClient);

    const user = await SupabaseSyncService.getCurrentSessionUser();
    expect(user).toEqual(sampleUser);
    expect(localStorage.getItem(CACHED_PROFILE_KEY)).not.toBeNull();
  });

  it('verifySessionHealth accurately distinguishes VALID, EXPIRED, and OFFLINE', async () => {
    const validClient: any = {
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: { session: { access_token: 'jwt-ok', expires_at: Math.floor(Date.now() / 1000) + 3600 } },
          error: null,
        }),
      },
    };
    vi.spyOn(SupabaseSyncService, 'getClient').mockReturnValue(validClient);
    expect(await SupabaseSyncService.verifySessionHealth()).toBe('VALID');

    const expiredClient: any = {
      auth: {
        getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
        refreshSession: vi.fn().mockResolvedValue({
          data: { session: null },
          error: { name: 'AuthSessionMissingError', message: 'Auth session missing!' },
        }),
      },
    };
    vi.spyOn(SupabaseSyncService, 'getClient').mockReturnValue(expiredClient);
    expect(await SupabaseSyncService.verifySessionHealth()).toBe('EXPIRED');

    setOnline(false);
    expect(await SupabaseSyncService.verifySessionHealth()).toBe('OFFLINE');
  });
});
