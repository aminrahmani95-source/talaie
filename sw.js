/* Talaei service worker — generated at build time. Do not edit by hand. */
const CACHE = 'talaie-shell-514a252980d8';
const PRECACHE = ["./","./apple-touch-icon.png","./assets/Button-CuDPoVNw.js","./assets/CeoMasterRegistry-D-JuSejC.js","./assets/ClientErrorsPanel-rT73SR9V.js","./assets/ClientReferralLetter-Bt_Fhrcn.js","./assets/ContinuationPhaseModal-SFPv79Q-.js","./assets/ContinuePickerModal-BS3Be1Fc.js","./assets/CoordinatorWarehouseView-CgLcA-21.js","./assets/EmptyState-BWnyDQAA.js","./assets/FailedOperationsModal-CqBrUd1H.js","./assets/HandoverCertificateModal-CXwta8nL.js","./assets/InstallationReportModal-C2n5fBaW.js","./assets/InstallationReportsExportModal-DZpnwTYm.js","./assets/IssuesDesk--PcUYQ1x.js","./assets/MaterialCenter-DI5oJSak.js","./assets/MaterialRequestModal-CwsoP-Z2.js","./assets/MeasurementDashboard-BJCv3D3_.js","./assets/MonthPlanner-BtyGoSvq.js","./assets/OperationsControlCenter-CTi2XZga.js","./assets/OverflowMenu-FffJpQDl.js","./assets/PageHeader-qYRl5m8L.js","./assets/PendingOperationsModal-DLaAUAJy.js","./assets/PersonnelEvaluationModal-LZHNqyMS.js","./assets/Portal-LAJJUenz.js","./assets/PreInstallationModal-64qnHIk1.js","./assets/ProductCountsInput-DNh5b1_T.js","./assets/ProjectDetailReport-_fQCWuM5.js","./assets/ProjectDossierModal-FISHdsD7.js","./assets/ProjectFormModal-BUlY2K8z.js","./assets/ProjectManagerSheet-CumiTK2-.js","./assets/ProjectPassportPrint-Dh6ltRII.js","./assets/ProjectsHub-BZ-2ahbR.js","./assets/ProposalViewerModal-COXyeoF2.js","./assets/QcDesk-DQ3bjjXi.js","./assets/ReferralLettersList-BBVC6JK1.js","./assets/ReportStuckModal-D0YSal0_.js","./assets/SalesPortal-DAPxIn0S.js","./assets/ScheduleDaysPicker-CZ-cXuZI.js","./assets/SegmentedControl-BDOcW5_A.js","./assets/SettingsView-DpoFABIw.js","./assets/SignaturePad-Cs3XCeDa.js","./assets/StatTile-BzWXfaFy.js","./assets/StuckProjectsDesk-Bl1KCjS7.js","./assets/TabBar-B2iZ_rmM.js","./assets/TechniciansManager-ljDTZIhd.js","./assets/TicketCenter-DLAw7zy7.js","./assets/TicketModal-9qdvJpsC.js","./assets/TicketsLettersHub-CojD1Yyi.js","./assets/ToolChecklistDrawer-qyrO5MSM.js","./assets/Vazirmatn-Bold-_OhAJEdh.woff2","./assets/Vazirmatn-ExtraBold-DCjt2qDm.woff2","./assets/Vazirmatn-Medium-D86t5Axy.woff2","./assets/Vazirmatn-Regular-CtGL0YI-.woff2","./assets/WarehouseDesk-d-5iQnzD.js","./assets/WarehouseStageBadge-Ds0-7LZr.js","./assets/backup-N46-P7wJ.js","./assets/capacity-Cv1ceez8.js","./assets/coordinatorScope-Be7_hqjU.js","./assets/heic-to-D_6jDjAg.js","./assets/index-BAQ74RGp.js","./assets/index-CLcPLx6A.css","./assets/jalali-DuJfGmYl.js","./assets/multiDay-DHAWPrFg.js","./assets/nextStep-BrbWqFrY.js","./assets/offlineQueue-r8ejEr1O.js","./assets/productCounts-Cn_X4wLF.js","./assets/projectFilters-CD4IpSlM.js","./assets/qcWorkflow-BMg8aIML.js","./assets/reportExport-CMkfcWKJ.js","./assets/rolldown-runtime-COiEfhsA.js","./assets/talaei-lion-gold-CJjLNXVc.png","./assets/talaei-lion-white-CYJkoG80.png","./assets/technicianName-DUTmhJF6.js","./assets/ui-B7YkXw3u.js","./assets/vendor-icons-Bv9NbLHo.js","./assets/vendor-react-TO3cgmuO.js","./assets/vendor-supabase-DYU8GAka.js","./assets/warehouseHistory-_xMpO5Sa.js","./assets/xlsxReports-DoPUYayV.js","./badge-96.png","./black.webp","./favicon-16x16.png","./favicon-32x32.png","./favicon.svg","./fonts/Vazirmatn-Bold.woff2","./fonts/Vazirmatn-ExtraBold.woff2","./fonts/Vazirmatn-Medium.woff2","./fonts/Vazirmatn-Regular.woff2","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./icons.svg","./logo.webp","./logo2.webp","./manifest.json","./talaei-lion-gold.png","./talaei-lion-white.png","./talaei-lion.png","./user_uploaded_logo.png","./white.webp"];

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
