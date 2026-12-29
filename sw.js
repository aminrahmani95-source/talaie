/* Talaei service worker — generated at build time. Do not edit by hand. */
const CACHE = 'talaie-shell-abb87ffc212d';
const PRECACHE = ["./","./apple-touch-icon.png","./assets/Button-D6K_j9tA.js","./assets/CeoMasterRegistry-m2UeRkv2.js","./assets/ClientErrorsPanel-lIKqKPc_.js","./assets/ClientReferralLetter-BYm8dlWA.js","./assets/ContinuationPhaseModal-CN5OL2xJ.js","./assets/ContinuePickerModal-B5Og147h.js","./assets/CoordinatorWarehouseView-DfAj0YWT.js","./assets/EmptyState-C2A9uee8.js","./assets/FailedOperationsModal-9UTN2eaZ.js","./assets/HandoverCertificateModal-BC17oCSb.js","./assets/InstallationReportModal-ogs25l-J.js","./assets/InstallationReportsExportModal-B68zPZR7.js","./assets/IssuesDesk-CjmTtYUb.js","./assets/LeaveRequestsManager-D1i9xiw4.js","./assets/MaterialCenter-BgIDAKFK.js","./assets/MaterialRequestModal-C4vcBl1K.js","./assets/MeasurementDashboard-C92wKdIW.js","./assets/MonthPlanner-DEqhVP6z.js","./assets/OperationsControlCenter-B6e78_n4.js","./assets/OverflowMenu-_PTG0V5l.js","./assets/PageHeader-qYRl5m8L.js","./assets/PendingOperationsModal-BnCdEV97.js","./assets/PersonnelEvaluationModal-CO68TjX7.js","./assets/Portal-LAJJUenz.js","./assets/PreInstallationModal-DNfA_Ezw.js","./assets/ProductCountsInput-BDcDtLmm.js","./assets/ProjectDetailReport-CCbndPnb.js","./assets/ProjectDossierModal-DdwHsOh5.js","./assets/ProjectFormModal-BOwC5ysD.js","./assets/ProjectManagerSheet-DOTaFKcw.js","./assets/ProjectPassportPrint-B6TceK5z.js","./assets/ProjectsHub-DnTxYTPz.js","./assets/ProposalViewerModal-CbNWoY7L.js","./assets/QcDesk-9B2R1NcO.js","./assets/ReferralLettersList-DiGPHAXA.js","./assets/ReportStuckModal-BNY1OIcX.js","./assets/SalesPortal-DmZY6TqX.js","./assets/ScheduleDaysPicker-CAOt7oXH.js","./assets/SegmentedControl-BDOcW5_A.js","./assets/SettingsView-DywT3Wu7.js","./assets/SignaturePad-BR5W5E-T.js","./assets/StatTile-BzWXfaFy.js","./assets/StuckProjectsDesk-BfQHR_rz.js","./assets/TabBar-B2iZ_rmM.js","./assets/TechniciansManager-DJy17LxN.js","./assets/TicketCenter-eaDyQUzX.js","./assets/TicketModal-BCq5F2Ky.js","./assets/TicketsLettersHub-BRvt9CTq.js","./assets/ToolChecklistDrawer-Dy8KLdoJ.js","./assets/Vazirmatn-Bold-_OhAJEdh.woff2","./assets/Vazirmatn-ExtraBold-DCjt2qDm.woff2","./assets/Vazirmatn-Medium-D86t5Axy.woff2","./assets/Vazirmatn-Regular-CtGL0YI-.woff2","./assets/WarehouseDesk-DwDyvH3k.js","./assets/WarehouseStageBadge-DUXrjpx1.js","./assets/backup-N46-P7wJ.js","./assets/capacity-Cv1ceez8.js","./assets/coordinatorScope-nCL4YLvd.js","./assets/heic-to-D_6jDjAg.js","./assets/index-DZuq7ezV.js","./assets/index-zeIpheSU.css","./assets/jalali-DuJfGmYl.js","./assets/multiDay-DHAWPrFg.js","./assets/nextStep-wEUaiOtf.js","./assets/offlineQueue-D_BrD8se.js","./assets/productCounts-Cn_X4wLF.js","./assets/projectFilters-DWR-sJ7n.js","./assets/qcWorkflow-BMg8aIML.js","./assets/reportExport-CMkfcWKJ.js","./assets/rolldown-runtime-COiEfhsA.js","./assets/talaei-lion-gold-CJjLNXVc.png","./assets/talaei-lion-white-CYJkoG80.png","./assets/technicianName-DUTmhJF6.js","./assets/ui-B0mN1u_4.js","./assets/vendor-icons-KAmaDp4r.js","./assets/vendor-react-TO3cgmuO.js","./assets/vendor-supabase-DYU8GAka.js","./assets/warehouseHistory-NDoRf8sA.js","./assets/xlsxReports-ijk8AQTs.js","./badge-96.png","./black.webp","./favicon-16x16.png","./favicon-32x32.png","./favicon.svg","./fonts/Vazirmatn-Bold.woff2","./fonts/Vazirmatn-ExtraBold.woff2","./fonts/Vazirmatn-Medium.woff2","./fonts/Vazirmatn-Regular.woff2","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./icons.svg","./logo.webp","./logo2.webp","./manifest.json","./talaei-lion-gold.png","./talaei-lion-white.png","./talaei-lion.png","./user_uploaded_logo.png","./white.webp"];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      // Add files one by one so a single missing optional file never breaks installation
      Promise.all(PRECACHE.map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)))
    )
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

  // Pages: network first (always fresh after a deploy), cached shell when offline or very slow.
  if (req.mode === 'navigate') {
    event.respondWith(
      Promise.race([fetch(req), timeout(5000)])
        .then((res) => {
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
