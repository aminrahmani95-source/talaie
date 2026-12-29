/* Talaei service worker — generated at build time. Do not edit by hand. */
const CACHE = 'talaie-shell-df66d64cb843';
const PRECACHE = ["./","./apple-touch-icon.png","./assets/Button-ny-wFK2F.js","./assets/CeoMasterRegistry-BP8aGsbj.js","./assets/ClientErrorsPanel-BYI78T4B.js","./assets/ClientReferralLetter-Wvg-ylqB.js","./assets/ContinuationPhaseModal-4j4nC6DV.js","./assets/ContinuePickerModal-C__ORVq6.js","./assets/CoordinatorWarehouseView-hAFN_5VX.js","./assets/EmptyState-sYlJbrmQ.js","./assets/FailedOperationsModal-GCsx_qDD.js","./assets/HandoverCertificateModal-jiOqBgle.js","./assets/InstallationReportModal-BaKWygtX.js","./assets/InstallationReportsExportModal-BHb7QtH9.js","./assets/IssuesDesk-CmuDmL--.js","./assets/LeaveRequestsManager-wkeujV3K.js","./assets/MaterialCenter-ByP6u-X9.js","./assets/MaterialRequestModal-Bh8vrd1e.js","./assets/MeasurementDashboard-DaE5MHmR.js","./assets/MonthPlanner-vL7GomEk.js","./assets/OperationsControlCenter-qDxaP4vl.js","./assets/OverflowMenu-CzRJI9VC.js","./assets/PageHeader-qYRl5m8L.js","./assets/PendingOperationsModal-f5vUqwKc.js","./assets/PersonnelEvaluationModal-D5FJ4DAp.js","./assets/Portal-LAJJUenz.js","./assets/PreInstallationModal-DoGxwuOh.js","./assets/ProductCountsInput-BDcDtLmm.js","./assets/ProjectDetailReport-Bx-WXnOf.js","./assets/ProjectDossierModal-DK3LRFLH.js","./assets/ProjectFormModal-CiWeCBS4.js","./assets/ProjectManagerSheet-fJdddXqK.js","./assets/ProjectPassportPrint-D7YP08yd.js","./assets/ProjectsHub-B-QpDihE.js","./assets/ProposalViewerModal-DvsT7Zc5.js","./assets/QcDesk-BiV6Ug7B.js","./assets/ReferralLettersList-brWxLSnC.js","./assets/ReportStuckModal-CSAsyqAn.js","./assets/SalesPortal-hWBQX2tm.js","./assets/ScheduleDaysPicker-CG0dsEd1.js","./assets/SegmentedControl-BDOcW5_A.js","./assets/SettingsView-DBLNZk8s.js","./assets/SignaturePad-BR5W5E-T.js","./assets/StatTile-BzWXfaFy.js","./assets/StuckProjectsDesk-D8PPDOZ-.js","./assets/TabBar-B2iZ_rmM.js","./assets/TechniciansManager-DDECltud.js","./assets/TicketCenter-BG8KfuFQ.js","./assets/TicketModal-DkxNYwg-.js","./assets/TicketsLettersHub-BdYxQTLs.js","./assets/ToolChecklistDrawer-Bh2-XgUo.js","./assets/Vazirmatn-Bold-_OhAJEdh.woff2","./assets/Vazirmatn-ExtraBold-DCjt2qDm.woff2","./assets/Vazirmatn-Medium-D86t5Axy.woff2","./assets/Vazirmatn-Regular-CtGL0YI-.woff2","./assets/WarehouseDesk-BF3hQ2Vg.js","./assets/WarehouseStageBadge-e8afXilC.js","./assets/backup-N46-P7wJ.js","./assets/capacity-Cv1ceez8.js","./assets/coordinatorScope-nCL4YLvd.js","./assets/heic-to-D_6jDjAg.js","./assets/index-X9rk0_Cs.js","./assets/index-zeIpheSU.css","./assets/jalali-DuJfGmYl.js","./assets/multiDay-DHAWPrFg.js","./assets/nextStep-BF98KrHo.js","./assets/offlineQueue-D_BrD8se.js","./assets/productCounts-Cn_X4wLF.js","./assets/projectFilters-D7eTdrRt.js","./assets/qcWorkflow-BMg8aIML.js","./assets/reportExport-CMkfcWKJ.js","./assets/rolldown-runtime-COiEfhsA.js","./assets/talaei-lion-gold-CJjLNXVc.png","./assets/talaei-lion-white-CYJkoG80.png","./assets/technicianName-DUTmhJF6.js","./assets/ui-CVVnnUZL.js","./assets/vendor-icons-KAmaDp4r.js","./assets/vendor-react-TO3cgmuO.js","./assets/vendor-supabase-DYU8GAka.js","./assets/warehouseHistory-Bc7yuhMB.js","./assets/xlsxReports-ftSlb9K1.js","./badge-96.png","./black.webp","./favicon-16x16.png","./favicon-32x32.png","./favicon.svg","./fonts/Vazirmatn-Bold.woff2","./fonts/Vazirmatn-ExtraBold.woff2","./fonts/Vazirmatn-Medium.woff2","./fonts/Vazirmatn-Regular.woff2","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./icons.svg","./logo.webp","./logo2.webp","./manifest.json","./talaei-lion-gold.png","./talaei-lion-white.png","./talaei-lion.png","./user_uploaded_logo.png","./white.webp"];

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
