/* Talaei service worker — generated at build time. Do not edit by hand. */
const CACHE = 'talaie-shell-d160738e975a';
const PRECACHE = ["./","./apple-touch-icon.png","./assets/Button-Bp0QdMog.js","./assets/CeoMasterRegistry-D9G0mYaH.js","./assets/CoordinatorWarehouseView-B9wLnbAv.js","./assets/DailyLogModal-DlBhE3xq.js","./assets/EmptyState-DBmwJFKc.js","./assets/FailedOperationsModal-_lHNMaGF.js","./assets/HandoverCertificateModal-BtAIAeNY.js","./assets/IssuesDesk-CxmoEMAY.js","./assets/MaterialCenter-BO-g3hFW.js","./assets/MaterialRequestModal-BU5GZ9sl.js","./assets/MeasurementDashboard-BDCN01KZ.js","./assets/MonthPlanner-oVErm-D1.js","./assets/OperationsControlCenter-nKNl1FR5.js","./assets/PageHeader-BybD3Ela.js","./assets/PendingOperationsModal-WX9SKTOi.js","./assets/PersonnelEvaluationModal-CNAbXynJ.js","./assets/PreInstallationModal-76u5Scxr.js","./assets/ProductCountsInput-D7GUesvm.js","./assets/ProjectDossierModal-DtCxFS5I.js","./assets/ProjectFormModal-3yk3Tt2V.js","./assets/ProjectManagerSheet-D9HVx3Fb.js","./assets/ProjectPassportPrint-DOSxIZiE.js","./assets/ProjectsHub-DBJPKVi4.js","./assets/ProposalViewerModal-B16ZTOYR.js","./assets/QcDesk-ZgR9lRoD.js","./assets/ReportCompletionModal-Bq1lzp94.js","./assets/ReportStuckModal-BYbXYwJ2.js","./assets/SalesPortal-JAg8c3d4.js","./assets/SegmentedControl-BDOcW5_A.js","./assets/SettingsView-Dk2j_jPG.js","./assets/StuckProjectsDesk-D199UDhQ.js","./assets/TechniciansManager-BXRlXn0M.js","./assets/TicketCenter-T_T2JxHI.js","./assets/TicketModal-B7fpm0Dg.js","./assets/Toast-CQJzc3B0.js","./assets/ToolChecklistDrawer-DRVqpk7B.js","./assets/Vazirmatn-Bold-_OhAJEdh.woff2","./assets/Vazirmatn-ExtraBold-DCjt2qDm.woff2","./assets/Vazirmatn-Medium-D86t5Axy.woff2","./assets/Vazirmatn-Regular-CtGL0YI-.woff2","./assets/WarehouseDesk-Cr-1jEQj.js","./assets/WarehouseStageBadge-CraQWu-V.js","./assets/backup-N46-P7wJ.js","./assets/confetti.module-CAXNRs-2.js","./assets/coordinatorScope-CdPga4iG.js","./assets/heic-to-D_6jDjAg.js","./assets/index-BCLAe8P_.js","./assets/index-DPGkdH_w.css","./assets/jalali-DuJfGmYl.js","./assets/multiDay-DHAWPrFg.js","./assets/navCounts-B5Ojng8Y.js","./assets/nextStep-Bzgg-DWS.js","./assets/offlineQueue-Cuiwpgct.js","./assets/planProgress-Ctq-_xCP.js","./assets/preload-helper-CRzLMJPS.js","./assets/productCounts-Cn_X4wLF.js","./assets/qcWorkflow-GtFKsH_D.js","./assets/rolldown-runtime-COiEfhsA.js","./assets/salesCapacity-YUFA3YP_.js","./assets/sla-Chs2xu3a.js","./assets/supabase-D7rxLMal.js","./assets/talaei-lion-gold-CJjLNXVc.png","./assets/talaei-lion-white-CYJkoG80.png","./assets/technicianName-DUTmhJF6.js","./assets/ui-UF0N2ltN.js","./assets/useToday-RqTGufnz.js","./assets/vendor-icons-CC5ThvWO.js","./assets/vendor-react-TO3cgmuO.js","./assets/vendor-supabase-DtuMx0jC.js","./assets/warehouseHistory-DVI8QvWA.js","./assets/xlsxReports-BpdtrTOj.js","./badge-96.png","./black.webp","./favicon-16x16.png","./favicon-32x32.png","./favicon.svg","./fonts/Vazirmatn-Bold.woff2","./fonts/Vazirmatn-ExtraBold.woff2","./fonts/Vazirmatn-Medium.woff2","./fonts/Vazirmatn-Regular.woff2","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./icons.svg","./logo.webp","./logo2.webp","./manifest.json","./talaei-lion-gold.png","./talaei-lion-white.png","./talaei-lion.png","./user_uploaded_logo.png","./white.webp"];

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
