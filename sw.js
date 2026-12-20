/* Talaei service worker — generated at build time. Do not edit by hand. */
const CACHE = 'talaie-shell-59bef4f9474c';
const PRECACHE = ["./","./apple-touch-icon.png","./assets/Button-D7oCiPRP.js","./assets/CeoMasterRegistry-CO1J6o2U.js","./assets/ClientErrorsPanel-CVmEp2Gk.js","./assets/ClientReferralLetter-BuD4Qolk.js","./assets/ContinuationPhaseModal-Bc316frh.js","./assets/ContinuePickerModal-C1w9j23X.js","./assets/CoordinatorWarehouseView-CoObq1x0.js","./assets/DailyLogModal-JoBYUUUs.js","./assets/EmptyState-y00tUmB8.js","./assets/FailedOperationsModal-BE-WVC9j.js","./assets/HandoverCertificateModal-CPaaborU.js","./assets/IssuesDesk-B-icEx1T.js","./assets/MaterialCenter-B1v8UxKK.js","./assets/MaterialRequestModal-BKfJ08mi.js","./assets/MeasurementDashboard-BGMu0fZ7.js","./assets/MonthPlanner-DFy6u9Gj.js","./assets/OperationsControlCenter-a3CW6o6Z.js","./assets/OverflowMenu-DyDVeIOf.js","./assets/PageHeader-qYRl5m8L.js","./assets/PendingOperationsModal-CHAN4FPK.js","./assets/PersonnelEvaluationModal-B7mncGxK.js","./assets/Portal-LAJJUenz.js","./assets/PreInstallationModal-Dw9Hieeg.js","./assets/ProductCountsInput-itLw9lkD.js","./assets/ProjectDetailReport-DRrH8qd3.js","./assets/ProjectDossierModal-CEiJRdKl.js","./assets/ProjectFormModal-BNMH1zQj.js","./assets/ProjectManagerSheet-DaWDA6tv.js","./assets/ProjectPassportPrint-CeGtGIPV.js","./assets/ProjectsHub-BtjN-jXq.js","./assets/ProposalViewerModal-TIE9sykj.js","./assets/QcDesk-g2jGcD3q.js","./assets/ReferralLettersList-Gsy8rb6T.js","./assets/ReportCompletionModal-Z9Qa-ZjY.js","./assets/ReportStuckModal-B3-gRtRQ.js","./assets/SalesPortal-D66KXbQH.js","./assets/ScheduleDaysPicker-BQ8hgSXd.js","./assets/SegmentedControl-BDOcW5_A.js","./assets/SettingsView-CXfoUDHz.js","./assets/SignaturePad-DJpgzXhx.js","./assets/StatTile-BzWXfaFy.js","./assets/StuckProjectsDesk-D92_iHxq.js","./assets/TabBar-B2iZ_rmM.js","./assets/TechniciansManager-BO9r04MC.js","./assets/TicketCenter-DfQRP4WH.js","./assets/TicketModal-BsIg6nCR.js","./assets/TicketsLettersHub-CC0o7nqs.js","./assets/Toast-BNcCMb6T.js","./assets/ToolChecklistDrawer-DdDUntvB.js","./assets/Vazirmatn-Bold-_OhAJEdh.woff2","./assets/Vazirmatn-ExtraBold-DCjt2qDm.woff2","./assets/Vazirmatn-Medium-D86t5Axy.woff2","./assets/Vazirmatn-Regular-CtGL0YI-.woff2","./assets/WarehouseDesk-w9DfmFZe.js","./assets/WarehouseStageBadge-B1c_Tlre.js","./assets/backup-N46-P7wJ.js","./assets/capacity-Cv1ceez8.js","./assets/confetti.module-CAXNRs-2.js","./assets/coordinatorScope-Be7_hqjU.js","./assets/heic-to-D_6jDjAg.js","./assets/index-BjxHq26r.css","./assets/index-zHmoRUDs.js","./assets/jalali-DuJfGmYl.js","./assets/materialRequests-BVKSoKbA.js","./assets/multiDay-DHAWPrFg.js","./assets/navCounts-Dlcngpgy.js","./assets/nextStep-DtcXbxRc.js","./assets/offlineQueue-FWFH3SJj.js","./assets/planProgress-Ctq-_xCP.js","./assets/preload-helper-CRzLMJPS.js","./assets/productCounts-Cn_X4wLF.js","./assets/projectFilters-3ifWbixf.js","./assets/projectsReport-BDJvBQSv.js","./assets/qcWorkflow-BMg8aIML.js","./assets/rolldown-runtime-COiEfhsA.js","./assets/salesCapacity-Dut5fhM3.js","./assets/salesSignoff-DCy_n7on.js","./assets/sla-DKdrTbV-.js","./assets/supabase-B0d8bF6Z.js","./assets/talaei-lion-gold-CJjLNXVc.png","./assets/talaei-lion-white-CYJkoG80.png","./assets/technicianName-DUTmhJF6.js","./assets/ui-ep45XyeK.js","./assets/useEscapeKey-DwBg90NQ.js","./assets/vendor-icons-BEEIpSzN.js","./assets/vendor-react-TO3cgmuO.js","./assets/vendor-supabase-DtuMx0jC.js","./assets/warehouseHistory-OwZIfEDA.js","./assets/workPhases-BWzSfSdd.js","./assets/xlsxReports-CqGonnyN.js","./badge-96.png","./black.webp","./favicon-16x16.png","./favicon-32x32.png","./favicon.svg","./fonts/Vazirmatn-Bold.woff2","./fonts/Vazirmatn-ExtraBold.woff2","./fonts/Vazirmatn-Medium.woff2","./fonts/Vazirmatn-Regular.woff2","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./icons.svg","./logo.webp","./logo2.webp","./manifest.json","./talaei-lion-gold.png","./talaei-lion-white.png","./talaei-lion.png","./user_uploaded_logo.png","./white.webp"];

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
