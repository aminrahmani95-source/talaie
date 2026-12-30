/* Talaei service worker — generated at build time. Do not edit by hand. */
const CACHE = 'talaie-shell-bd57b493bdb7';
const PRECACHE = ["./","./apple-touch-icon.png","./assets/Button-DjHuROsH.js","./assets/CeoMasterRegistry-B06AVOH_.js","./assets/ClientErrorsPanel-DvInT5HN.js","./assets/ClientReferralLetter-D4c1bqH6.js","./assets/ContinuationPhaseModal-BPfXyg_R.js","./assets/ContinuePickerModal-BwVbUHaR.js","./assets/CoordinatorWarehouseView-ChvMgMUd.js","./assets/EmptyState-BaHT41sx.js","./assets/FailedOperationsModal-ZbNTsZrX.js","./assets/HandoverCertificateModal-CMhTVI5Q.js","./assets/InstallationReportModal-B6YIh0Nc.js","./assets/InstallationReportsExportModal-BZRkY6gm.js","./assets/IssuesDesk-DnJKcjJI.js","./assets/LeaveRequestsManager-Bnvw5dOI.js","./assets/MaterialCenter--3eFWIJM.js","./assets/MaterialRequestModal-DS3SnCKT.js","./assets/MeasurementDashboard-C6L5B0xj.js","./assets/MonthPlanner-CgGc-ZcC.js","./assets/OperationsControlCenter-CU9xVCQR.js","./assets/OverflowMenu-EE65wVl5.js","./assets/PageHeader-qYRl5m8L.js","./assets/PendingOperationsModal-Bs47JF5O.js","./assets/PersonnelEvaluationModal-MYaRdud8.js","./assets/Portal-LAJJUenz.js","./assets/PreInstallationModal-C2juVFar.js","./assets/ProductCountsInput-BDcDtLmm.js","./assets/ProjectDetailReport-BAvsYech.js","./assets/ProjectDossierModal-Cvc8CIqg.js","./assets/ProjectFormModal-U5xDWAV8.js","./assets/ProjectManagerSheet-Bzs3aGo0.js","./assets/ProjectPassportPrint-BnyixIHa.js","./assets/ProjectsHub-B_ctfHzO.js","./assets/ProposalViewerModal-CXO7S_-0.js","./assets/QcDesk-DMEPJxMv.js","./assets/ReferralLettersList-D5yzptWH.js","./assets/ReportStuckModal-xRS3ATcm.js","./assets/SalesPortal-CigHTZzL.js","./assets/ScheduleDaysPicker-Bj3EKH2m.js","./assets/SegmentedControl-BDOcW5_A.js","./assets/SettingsView-DzIefyhu.js","./assets/SignaturePad-BR5W5E-T.js","./assets/StatTile-BzWXfaFy.js","./assets/StuckProjectsDesk-Ds2dJyzn.js","./assets/TabBar-B2iZ_rmM.js","./assets/TechniciansManager-DDRO0LOk.js","./assets/TicketCenter-oKtgcpVP.js","./assets/TicketModal-BgAFjRJk.js","./assets/TicketsLettersHub-BwbEATGi.js","./assets/ToolChecklistDrawer-Hch1_s4X.js","./assets/Vazirmatn-Bold-_OhAJEdh.woff2","./assets/Vazirmatn-ExtraBold-DCjt2qDm.woff2","./assets/Vazirmatn-Medium-D86t5Axy.woff2","./assets/Vazirmatn-Regular-CtGL0YI-.woff2","./assets/WarehouseDesk-B1VM37_o.js","./assets/WarehouseStageBadge-DHW7hEHh.js","./assets/backup-N46-P7wJ.js","./assets/capacity-BJjI7Fdv.js","./assets/coordinatorScope-nCL4YLvd.js","./assets/index-CF8U-XcO.js","./assets/index-CvQ6RQ0L.css","./assets/jalali-DuJfGmYl.js","./assets/multiDay-nu_XTZpn.js","./assets/nextStep-BkDO1yfr.js","./assets/offlineQueue-CEwBVTJs.js","./assets/productCounts-Cn_X4wLF.js","./assets/projectFilters-D2a9xjun.js","./assets/qcWorkflow-DEJ7VzX1.js","./assets/reportExport-CMkfcWKJ.js","./assets/rolldown-runtime-COiEfhsA.js","./assets/talaei-lion-gold-CJjLNXVc.png","./assets/talaei-lion-white-CYJkoG80.png","./assets/technicianName-DUTmhJF6.js","./assets/ui-CbsfPYmY.js","./assets/vendor-icons-KAmaDp4r.js","./assets/vendor-react-TO3cgmuO.js","./assets/vendor-supabase-DYU8GAka.js","./assets/warehouseHistory-D7fFUHly.js","./assets/xlsxReports-9bMnHEGp.js","./badge-96.png","./black.webp","./favicon-16x16.png","./favicon-32x32.png","./favicon.svg","./fonts/Vazirmatn-Bold.woff2","./fonts/Vazirmatn-ExtraBold.woff2","./fonts/Vazirmatn-Medium.woff2","./fonts/Vazirmatn-Regular.woff2","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./icons.svg","./logo.webp","./logo2.webp","./manifest.json","./talaei-lion-gold.png","./talaei-lion-white.png","./talaei-lion.png","./user_uploaded_logo.png","./white.webp"];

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
