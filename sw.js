/* Talaei service worker — generated at build time. Do not edit by hand. */
const CACHE = 'talaie-shell-081335991e95';
const PRECACHE = ["./","./apple-touch-icon.png","./assets/Button-B865jeO5.js","./assets/CeoMasterRegistry-B8ua72eR.js","./assets/ClientErrorsPanel-DXmuz5wY.js","./assets/ClientReferralLetter-CJc8JF1H.js","./assets/ContinuationPhaseModal-lWygcMmf.js","./assets/ContinuePickerModal-CLrJe5Zr.js","./assets/CoordinatorWarehouseView-CPHO4LxZ.js","./assets/EmptyState-Gt_iN-rV.js","./assets/FailedOperationsModal-0aV-j-Wt.js","./assets/HandoverCertificateModal-CLB16oHn.js","./assets/InstallationReportModal-CNAsM12K.js","./assets/InstallationReportsExportModal-En9OnO1J.js","./assets/IssuesDesk-CY_b3Z-i.js","./assets/MaterialCenter-GpelGbk3.js","./assets/MaterialRequestModal-BKlhds70.js","./assets/MeasurementDashboard-BT9yM36B.js","./assets/MonthPlanner-BHrcISQU.js","./assets/OperationsControlCenter-BVQNy-pO.js","./assets/OverflowMenu-EiJFCMKt.js","./assets/PageHeader-qYRl5m8L.js","./assets/PendingOperationsModal-B_S8gzO4.js","./assets/PersonnelEvaluationModal-BTT83hZg.js","./assets/Portal-LAJJUenz.js","./assets/PreInstallationModal-p4RBPko7.js","./assets/ProductCountsInput-DipiTlpd.js","./assets/ProjectDetailReport-B-WqBQ1b.js","./assets/ProjectDossierModal-CS_wGpFI.js","./assets/ProjectFormModal-iVGWZ6KZ.js","./assets/ProjectManagerSheet-DQ_n3aOD.js","./assets/ProjectPassportPrint-Cwdr3-7V.js","./assets/ProjectsHub-CnLt-ub4.js","./assets/ProposalViewerModal-CYNR7hUe.js","./assets/QcDesk-Blzp68wP.js","./assets/ReferralLettersList-tfSHVSFq.js","./assets/ReportStuckModal-CS6jvAEm.js","./assets/SalesPortal-gywI6gQW.js","./assets/ScheduleDaysPicker-C1Poccib.js","./assets/SegmentedControl-BDOcW5_A.js","./assets/SettingsView-C4UL0D-o.js","./assets/SignaturePad-Cq7QR6N6.js","./assets/StatTile-BzWXfaFy.js","./assets/StuckProjectsDesk-C8Ic4ig3.js","./assets/TabBar-B2iZ_rmM.js","./assets/TechniciansManager-BNtevTU7.js","./assets/TicketCenter-bb_5Asgc.js","./assets/TicketModal-DNo_iiCA.js","./assets/TicketsLettersHub-jRzNMz7J.js","./assets/ToolChecklistDrawer-Br-CPcT-.js","./assets/Vazirmatn-Bold-_OhAJEdh.woff2","./assets/Vazirmatn-ExtraBold-DCjt2qDm.woff2","./assets/Vazirmatn-Medium-D86t5Axy.woff2","./assets/Vazirmatn-Regular-CtGL0YI-.woff2","./assets/WarehouseDesk-Ck9Fex1p.js","./assets/WarehouseStageBadge-CPCkgQ2U.js","./assets/backup-N46-P7wJ.js","./assets/capacity-Cv1ceez8.js","./assets/coordinatorScope-Be7_hqjU.js","./assets/heic-to-D_6jDjAg.js","./assets/index-AOTHHNa1.css","./assets/index-DG_n5nKn.js","./assets/jalali-DuJfGmYl.js","./assets/multiDay-DHAWPrFg.js","./assets/nextStep-DbXHT2P-.js","./assets/offlineQueue-r8ejEr1O.js","./assets/productCounts-Cn_X4wLF.js","./assets/projectFilters-DrjR3mOt.js","./assets/qcWorkflow-BMg8aIML.js","./assets/reportExport-CMkfcWKJ.js","./assets/rolldown-runtime-COiEfhsA.js","./assets/talaei-lion-gold-CJjLNXVc.png","./assets/talaei-lion-white-CYJkoG80.png","./assets/technicianName-DUTmhJF6.js","./assets/ui-B5HUA2_S.js","./assets/vendor-icons-eGjYSLJx.js","./assets/vendor-react-TO3cgmuO.js","./assets/vendor-supabase-DtuMx0jC.js","./assets/warehouseHistory-CCWR2Qeb.js","./assets/xlsxReports-BEp8Tcus.js","./badge-96.png","./black.webp","./favicon-16x16.png","./favicon-32x32.png","./favicon.svg","./fonts/Vazirmatn-Bold.woff2","./fonts/Vazirmatn-ExtraBold.woff2","./fonts/Vazirmatn-Medium.woff2","./fonts/Vazirmatn-Regular.woff2","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./icons.svg","./logo.webp","./logo2.webp","./manifest.json","./talaei-lion-gold.png","./talaei-lion-white.png","./talaei-lion.png","./user_uploaded_logo.png","./white.webp"];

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
