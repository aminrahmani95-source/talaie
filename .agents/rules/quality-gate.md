## Quality Gate & Safe Deploy Rules (Talaei)

ALWAYS follow these rules before pushing or deploying any change:

1. **Shamsi-only UI dates:**
   - NEVER use native Gregorian `<input type="date">` in any component. Always use Shamsi (Jalali) selectors powered by `src/utils/jalali.ts` (`getUpcomingDays`, `formatJalali`, `getDayInfoFromDateKey`).

2. **Mandatory pre-deploy verification (`npm run verify:deploy`):**
   - Before any `npm run deploy`, ALL critical automated checks MUST pass:
     - `npx oxlint --quiet` (strict React Rules of Hooks / #310 prevention)
     - `tsc --noEmit -p tsconfig.app.json`
     - `authSessionHealth.test.ts` (installed-PWA expired token / offline / transient network recovery)
     - `shamsiOnlyGuard.test.ts` (0 Gregorian date inputs)
     - `outboxAndPhotoGuards.test.ts`, `outboxEngineHardening.test.ts`, `outboxReliability.test.ts`
     - `leaveRequests.test.ts`, `roleGuards.test.ts`, `installationReport.test.ts`, `triageAndDiscipline.test.ts`

3. **Installed-PWA & Auth/Sync safety check:**
   - Whenever touching Auth (`supabase.ts` session/lock/refresh), Sync (`offlineQueue.ts`, `App.tsx` `loadCloudData`), or Service Worker (`build/serviceWorkerPlugin.ts`, `registerServiceWorker.ts`):
     - Explicitly verify behavior for **existing installed mobile PWAs with stale/expired localStorage + cached profile**, NOT just fresh/private tabs.
     - Add or update a unit test covering the exact failure mode before shipping.
     - **Ask the user for explicit approval before running `npm run deploy`** on high-risk Auth / Sync / Service Worker / DB migration changes (commit/verify locally first, report test results clearly, then deploy once approved — unless the user explicitly asked to deploy immediately).
