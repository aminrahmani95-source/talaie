/* Talaei service worker — generated at build time. Do not edit by hand. */
const CACHE = 'talaie-shell-23ad6640859c';
const PRECACHE = ["./","./apple-touch-icon.png","./assets/Button-D0TycPyy.js","./assets/CeoMasterRegistry-BzoI3iKW.js","./assets/ClientErrorsPanel-CpsTX50G.js","./assets/ClientReferralLetter-DA9vKVAY.js","./assets/ContinuationPhaseModal-3vKaUoIZ.js","./assets/ContinuePickerModal-CrUuDurh.js","./assets/CoordinatorWarehouseView-Cm3HzdjP.js","./assets/EmptyState-Dqxq8a1s.js","./assets/FailedOperationsModal-5ZeaLYBu.js","./assets/HandoverCertificateModal-L63IVtpE.js","./assets/InstallationReportModal-DSUaeu_P.js","./assets/InstallationReportsExportModal-BNY8HlWi.js","./assets/IssuesDesk-BsRA0p7d.js","./assets/LeaveRequestsManager-BBwqHeeS.js","./assets/MaterialCenter-Cn5IrH3I.js","./assets/MaterialRequestModal-Db8YZ6zG.js","./assets/MeasurementDashboard-QmzVyrYi.js","./assets/MonthPlanner-CWilYpVd.js","./assets/OperationsControlCenter-DfCJvZ0u.js","./assets/OverflowMenu-CPLclwzj.js","./assets/PageHeader-qYRl5m8L.js","./assets/PendingOperationsModal-gA-ebfhZ.js","./assets/PersonnelEvaluationModal-SE2szqcm.js","./assets/Portal-LAJJUenz.js","./assets/PreInstallationModal-BwZR-DAN.js","./assets/ProductCountsInput-BDcDtLmm.js","./assets/ProjectDetailReport-D8JUqVbB.js","./assets/ProjectDossierModal-2kgUSUcn.js","./assets/ProjectFormModal-B46v7JyQ.js","./assets/ProjectManagerSheet-PZuck3He.js","./assets/ProjectPassportPrint-CZ8PSIoi.js","./assets/ProjectsHub-BxugdJ5A.js","./assets/ProposalViewerModal-DOqbhODF.js","./assets/QcDesk-D5ydyDre.js","./assets/ReferralLettersList-CiPPs58l.js","./assets/ReportStuckModal-CXG-qoNL.js","./assets/SalesPortal-CjIJxQyt.js","./assets/ScheduleDaysPicker-IN3GrhQM.js","./assets/SegmentedControl-BDOcW5_A.js","./assets/SettingsView-B5X9cV1e.js","./assets/SignaturePad-BR5W5E-T.js","./assets/StatTile-BzWXfaFy.js","./assets/StuckProjectsDesk-Dxpy5zIe.js","./assets/TabBar-B2iZ_rmM.js","./assets/TechniciansManager-B835ML8P.js","./assets/TicketCenter-Be-SoPVq.js","./assets/TicketModal-Bo4WrdWl.js","./assets/TicketsLettersHub-DDrbJsQP.js","./assets/ToolChecklistDrawer-DurzUFfs.js","./assets/Vazirmatn-Bold-_OhAJEdh.woff2","./assets/Vazirmatn-ExtraBold-DCjt2qDm.woff2","./assets/Vazirmatn-Medium-D86t5Axy.woff2","./assets/Vazirmatn-Regular-CtGL0YI-.woff2","./assets/WarehouseDesk-GYM58dG7.js","./assets/WarehouseStageBadge-CDITtlhp.js","./assets/backup-N46-P7wJ.js","./assets/capacity-Cv1ceez8.js","./assets/coordinatorScope-nCL4YLvd.js","./assets/heic-to-D_6jDjAg.js","./assets/index-Zz-SUxwl.js","./assets/index-zeIpheSU.css","./assets/jalali-DuJfGmYl.js","./assets/multiDay-DHAWPrFg.js","./assets/nextStep-CFyl-QRS.js","./assets/offlineQueue-D_BrD8se.js","./assets/productCounts-Cn_X4wLF.js","./assets/projectFilters-DAy64I5f.js","./assets/qcWorkflow-BMg8aIML.js","./assets/reportExport-CMkfcWKJ.js","./assets/rolldown-runtime-COiEfhsA.js","./assets/talaei-lion-gold-CJjLNXVc.png","./assets/talaei-lion-white-CYJkoG80.png","./assets/technicianName-DUTmhJF6.js","./assets/ui-PT_hgjzX.js","./assets/vendor-icons-KAmaDp4r.js","./assets/vendor-react-TO3cgmuO.js","./assets/vendor-supabase-DYU8GAka.js","./assets/warehouseHistory-Ddne_FKs.js","./assets/xlsxReports-BNesRGc3.js","./badge-96.png","./black.webp","./favicon-16x16.png","./favicon-32x32.png","./favicon.svg","./fonts/Vazirmatn-Bold.woff2","./fonts/Vazirmatn-ExtraBold.woff2","./fonts/Vazirmatn-Medium.woff2","./fonts/Vazirmatn-Regular.woff2","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./icons.svg","./logo.webp","./logo2.webp","./manifest.json","./talaei-lion-gold.png","./talaei-lion-white.png","./talaei-lion.png","./user_uploaded_logo.png","./white.webp"];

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
