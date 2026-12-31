/* Talaei service worker — generated at build time. Do not edit by hand. */
const CACHE = 'talaie-shell-4b6046ce2a4f';
const PRECACHE = ["./","./apple-touch-icon.png","./assets/Button-BmqDQ7RS.js","./assets/CeoCalendarView-BvzyMoH7.js","./assets/CeoClientReportModal-Bqj5N1_v.js","./assets/CeoExecutiveHome-Lc8VXAek.js","./assets/CeoInsightsView-C1PZEIBI.js","./assets/CeoMasterRegistry-DZZ_UoaS.js","./assets/CeoProjectsArchive-Cz55slSN.js","./assets/ClientErrorsPanel-CQgU8UBd.js","./assets/ClientReferralLetter-uoRriJfl.js","./assets/ContinuationPhaseModal-CkgvRjWt.js","./assets/ContinuePickerModal-CWYRMFRm.js","./assets/CoordinatorWarehouseView-CN0BAj_s.js","./assets/EmptyState-DVjgEhB4.js","./assets/FailedOperationsModal-BW2q0ik6.js","./assets/HandoverCertificateModal-CqTndW4w.js","./assets/InstallationReportModal-DJC9a35O.js","./assets/InstallationReportsExportModal-Dt3qi1PG.js","./assets/IssuesDesk-ekCmUila.js","./assets/LeaveRequestsManager-ByIQe41n.js","./assets/MaterialCenter-Gw3AvGkD.js","./assets/MaterialRequestModal-0R50HRMW.js","./assets/MeasurementDashboard-DtDQDuul.js","./assets/MonthPlanner-BTV_sH6p.js","./assets/OperationsControlCenter-BDIGjr2P.js","./assets/OverflowMenu-BWI5Cjmf.js","./assets/PageHeader-qYRl5m8L.js","./assets/PendingOperationsModal-B8E6vp1n.js","./assets/PersonnelEvaluationModal-DuvpzeKi.js","./assets/Portal-LAJJUenz.js","./assets/PreInstallationModal-BDznhb_6.js","./assets/ProductCountsInput-D1HlbKBa.js","./assets/ProjectDetailReport-9P3UCH4-.js","./assets/ProjectDossierModal-Dd7y4SMb.js","./assets/ProjectFormModal-R_tDhvIH.js","./assets/ProjectManagerSheet-ByHY6NKA.js","./assets/ProjectPassportPrint-CVJKcer_.js","./assets/ProjectsHub-D0luoT_s.js","./assets/ProposalViewerModal-EQt6cyqh.js","./assets/QcDesk-CnQgxWXA.js","./assets/ReferralLettersList-D9tACrqB.js","./assets/ReportStuckModal-DB2iXZIA.js","./assets/SalesPortal-B82y3WUN.js","./assets/ScheduleDaysPicker-_SUtoQ6u.js","./assets/SegmentedControl-BDOcW5_A.js","./assets/SettingsView-FQFSuwze.js","./assets/SignaturePad-CpbaodHn.js","./assets/StatTile-BzWXfaFy.js","./assets/StuckProjectsDesk-Dhyijmv9.js","./assets/TabBar-B2iZ_rmM.js","./assets/TechniciansManager-BlMd8AM3.js","./assets/TicketCenter-LypAsKxo.js","./assets/TicketModal-CZ5hXcqk.js","./assets/TicketsLettersHub-CLeXPm7S.js","./assets/ToolChecklistDrawer-BZi78vmn.js","./assets/Vazirmatn-Bold-_OhAJEdh.woff2","./assets/Vazirmatn-ExtraBold-DCjt2qDm.woff2","./assets/Vazirmatn-Medium-D86t5Axy.woff2","./assets/Vazirmatn-Regular-CtGL0YI-.woff2","./assets/WarehouseDesk-DEvVkkTi.js","./assets/WarehouseStageBadge-C3rcp3eR.js","./assets/backup-N46-P7wJ.js","./assets/capacity-BJjI7Fdv.js","./assets/ceoExecutive-BcTuAnSG.js","./assets/coordinatorScope-nCL4YLvd.js","./assets/executiveAnalytics-BWvG9ZHJ.js","./assets/index-DtyAwDLp.css","./assets/index-a-TVLGLe.js","./assets/jalali-DuJfGmYl.js","./assets/multiDay-nu_XTZpn.js","./assets/nextStep-Cs3SEKB3.js","./assets/offlineQueue-CEwBVTJs.js","./assets/productCounts-Cn_X4wLF.js","./assets/projectFilters-BZ3TLFGJ.js","./assets/qcWorkflow-DEJ7VzX1.js","./assets/reportExport-CMkfcWKJ.js","./assets/rolldown-runtime-COiEfhsA.js","./assets/talaei-lion-gold-CJjLNXVc.png","./assets/talaei-lion-white-CYJkoG80.png","./assets/technicianName-DUTmhJF6.js","./assets/ui-DJSFVhlz.js","./assets/vendor-icons-EJ5KjaBr.js","./assets/vendor-react-TO3cgmuO.js","./assets/vendor-supabase-DYU8GAka.js","./assets/warehouseHistory-AOIQ1JjN.js","./assets/xlsxReports-Cuv1gHrO.js","./badge-96.png","./black.webp","./favicon-16x16.png","./favicon-32x32.png","./favicon.svg","./fonts/Vazirmatn-Bold.woff2","./fonts/Vazirmatn-ExtraBold.woff2","./fonts/Vazirmatn-Medium.woff2","./fonts/Vazirmatn-Regular.woff2","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./icons.svg","./logo.webp","./logo2.webp","./manifest.json","./talaei-lion-gold.png","./talaei-lion-white.png","./talaei-lion.png","./user_uploaded_logo.png","./white.webp"];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then(async (cache) => {
      // Ensure core shell './' is cached first (fail install if core shell itself fails so we don't replace a working cache)
      await cache.add(new Request('./', { cache: 'reload' }));
      // Precache remaining chunks in small batches of 4 so slow 3G connections don't choke
      const rest = PRECACHE.filter((u) => u !== './');
      for (let i = 0; i < rest.length; i += 4) {
        await Promise.all(
          rest.slice(i, i + 4).map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined))
        );
      }
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('talaie-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

// Tapping a phone notification: bring the open app to the front (or open it) and go to the related section
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const tab = event.notification.data && event.notification.data.tab;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      const win = wins.find((w) => w.url.startsWith(self.registration.scope));
      if (win) {
        if (tab) win.postMessage({ type: 'OPEN_TAB', tab });
        return win.focus();
      }
      return self.clients.openWindow('./' + (tab ? '#tab=' + tab : ''));
    })
  );
});

// Server-sent push (works when the app is closed, once a push server is set up)
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { title: 'گالری طلایی', body: event.data ? event.data.text() : '' };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'گالری طلایی', {
      body: data.body || '',
      tag: data.tag,
      icon: './icon-192.png',
      badge: './badge-96.png',
      dir: 'rtl',
      lang: 'fa',
      data: { tab: data.tab },
    })
  );
});

function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms));
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Never touch API / auth / storage traffic (Supabase etc.): it must always hit the network.
  if (url.origin !== self.location.origin) return;

  // Pages: network first (always fresh after a deploy), cached shell when offline, slow, or HTTP 4xx/5xx error.
  if (req.mode === 'navigate') {
    event.respondWith(
      Promise.race([fetch(req), timeout(5000)])
        .then((res) => {
          if (!res || !res.ok) {
            throw new Error('non-ok-navigation-' + (res ? res.status : 0));
          }
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./', copy)).catch(() => undefined);
          return res;
        })
        .catch(() => caches.match('./', { ignoreSearch: true }).then((r) => r || caches.match('./index.html')))
    );
    return;
  }

  // Hashed build files never change: cache first.
  if (url.pathname.includes('/assets/')) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          })
      )
    );
    return;
  }

  // Icons, fonts, manifest: serve cached copy immediately, refresh in the background.
  event.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => hit);
      return hit || net;
    })
  );
});
