/* Talaei service worker — generated at build time. Do not edit by hand. */
const CACHE = 'talaie-shell-01bab72ddb10';
const PRECACHE = ["./","./apple-touch-icon.png","./assets/Button-CYIUmjZU.js","./assets/CeoMasterRegistry-Dy2fYZOH.js","./assets/ClientErrorsPanel-D9XgFDJl.js","./assets/ClientReferralLetter-D4pHGc4G.js","./assets/ContinuationPhaseModal-D2R4ucKA.js","./assets/ContinuePickerModal-DLNiXMk6.js","./assets/CoordinatorWarehouseView-7p4QGytZ.js","./assets/EmptyState-Vq_taalc.js","./assets/FailedOperationsModal-Di--TAaf.js","./assets/HandoverCertificateModal-CmvBm4Kj.js","./assets/InstallationReportModal-DGYqJECJ.js","./assets/InstallationReportsExportModal-Di6fYy1Y.js","./assets/IssuesDesk-tigZ56fc.js","./assets/MaterialCenter-BQHIfI85.js","./assets/MaterialRequestModal-BGUOei5H.js","./assets/MeasurementDashboard-C1H6XYXi.js","./assets/MonthPlanner-u3z7z374.js","./assets/OperationsControlCenter-D2N3Xc4n.js","./assets/OverflowMenu-DyJlziv7.js","./assets/PageHeader-qYRl5m8L.js","./assets/PendingOperationsModal-BjZjDyxk.js","./assets/PersonnelEvaluationModal-C8ke1TgQ.js","./assets/Portal-LAJJUenz.js","./assets/PreInstallationModal-B1fEDb66.js","./assets/ProductCountsInput-DNh5b1_T.js","./assets/ProjectDetailReport-cCYF9KoH.js","./assets/ProjectDossierModal-RF2aKp0I.js","./assets/ProjectFormModal-C_J_DbPs.js","./assets/ProjectManagerSheet-8WEYglkt.js","./assets/ProjectPassportPrint-CCARXc2w.js","./assets/ProjectsHub-CWIkXMAy.js","./assets/ProposalViewerModal-cP0fivUx.js","./assets/QcDesk-B2mJKjwv.js","./assets/ReferralLettersList-B9y9e-07.js","./assets/ReportStuckModal-DhbOAeQx.js","./assets/SalesPortal-ChrgAfXZ.js","./assets/ScheduleDaysPicker-CbcZD224.js","./assets/SegmentedControl-BDOcW5_A.js","./assets/SettingsView-JSAhmoP4.js","./assets/SignaturePad-Cs3XCeDa.js","./assets/StatTile-BzWXfaFy.js","./assets/StuckProjectsDesk-BYdsrexr.js","./assets/TabBar-B2iZ_rmM.js","./assets/TechniciansManager-CXFj-CbO.js","./assets/TicketCenter-BEa8chyx.js","./assets/TicketModal-B_wREGg5.js","./assets/TicketsLettersHub-5gF8-2EG.js","./assets/ToolChecklistDrawer-CSaXG7kp.js","./assets/Vazirmatn-Bold-_OhAJEdh.woff2","./assets/Vazirmatn-ExtraBold-DCjt2qDm.woff2","./assets/Vazirmatn-Medium-D86t5Axy.woff2","./assets/Vazirmatn-Regular-CtGL0YI-.woff2","./assets/WarehouseDesk-8qtkPt87.js","./assets/WarehouseStageBadge-PODKQ2ST.js","./assets/backup-N46-P7wJ.js","./assets/capacity-Cv1ceez8.js","./assets/coordinatorScope-Be7_hqjU.js","./assets/heic-to-D_6jDjAg.js","./assets/index-BHAcqBFS.js","./assets/index-DV2EuUnU.css","./assets/jalali-DuJfGmYl.js","./assets/multiDay-DHAWPrFg.js","./assets/nextStep-DFGV8aB8.js","./assets/offlineQueue-r8ejEr1O.js","./assets/productCounts-Cn_X4wLF.js","./assets/projectFilters-CkX0e2AR.js","./assets/qcWorkflow-BMg8aIML.js","./assets/reportExport-CMkfcWKJ.js","./assets/rolldown-runtime-COiEfhsA.js","./assets/talaei-lion-gold-CJjLNXVc.png","./assets/talaei-lion-white-CYJkoG80.png","./assets/technicianName-DUTmhJF6.js","./assets/ui-6dDB-ElC.js","./assets/vendor-icons-Bv9NbLHo.js","./assets/vendor-react-TO3cgmuO.js","./assets/vendor-supabase-DYU8GAka.js","./assets/warehouseHistory-CUrLFrVy.js","./assets/xlsxReports-2myZbzyg.js","./badge-96.png","./black.webp","./favicon-16x16.png","./favicon-32x32.png","./favicon.svg","./fonts/Vazirmatn-Bold.woff2","./fonts/Vazirmatn-ExtraBold.woff2","./fonts/Vazirmatn-Medium.woff2","./fonts/Vazirmatn-Regular.woff2","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./icons.svg","./logo.webp","./logo2.webp","./manifest.json","./talaei-lion-gold.png","./talaei-lion-white.png","./talaei-lion.png","./user_uploaded_logo.png","./white.webp"];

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
