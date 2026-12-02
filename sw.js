/* Talaei service worker — generated at build time. Do not edit by hand. */
const CACHE = 'talaie-shell-476edfc38247';
const PRECACHE = ["./","./apple-touch-icon.png","./assets/Button-Bp0QdMog.js","./assets/CeoMasterRegistry-DgCiSdPZ.js","./assets/CoordinatorWarehouseView-BmMnX4uC.js","./assets/DailyLogModal-hbi6mpN5.js","./assets/EmptyState-DBmwJFKc.js","./assets/FailedOperationsModal-C493Wqb-.js","./assets/HandoverCertificateModal-BHD15C3e.js","./assets/IssuesDesk-Bv0yZEl9.js","./assets/MaterialCenter-DzKRK9Y-.js","./assets/MaterialRequestModal-ByvX2OhM.js","./assets/MeasurementDashboard-LFLUWVAM.js","./assets/MonthPlanner-F277lSww.js","./assets/OperationsControlCenter-DEHn_Cu7.js","./assets/PageHeader-BybD3Ela.js","./assets/PendingOperationsModal-CW2bBTVg.js","./assets/PersonnelEvaluationModal-CCq96hBg.js","./assets/PreInstallationModal-sOzll0sQ.js","./assets/ProductCountsInput-D7GUesvm.js","./assets/ProjectDossierModal-ClADvrx5.js","./assets/ProjectFormModal-DGkGLNkh.js","./assets/ProjectManagerSheet-C5PJYcRA.js","./assets/ProjectPassportPrint-C_U4xKrY.js","./assets/ProjectsHub-B2nimrPa.js","./assets/ProposalViewerModal-B0RVLX2K.js","./assets/QcDesk-DnqISZn8.js","./assets/ReportCompletionModal-BXzRJ_wC.js","./assets/ReportStuckModal-DPEVv4by.js","./assets/SalesPortal-BHZzNYbZ.js","./assets/SegmentedControl-BDOcW5_A.js","./assets/SettingsView-Bx9nnt7z.js","./assets/StuckProjectsDesk-D199UDhQ.js","./assets/TechniciansManager-DYa_DSFi.js","./assets/TicketCenter-DXTr5BM4.js","./assets/TicketModal-BYu8zgTD.js","./assets/Toast-CQJzc3B0.js","./assets/ToolChecklistDrawer-BylWUsXo.js","./assets/Vazirmatn-Bold-_OhAJEdh.woff2","./assets/Vazirmatn-ExtraBold-DCjt2qDm.woff2","./assets/Vazirmatn-Medium-D86t5Axy.woff2","./assets/Vazirmatn-Regular-CtGL0YI-.woff2","./assets/WarehouseDesk-BfLx44iH.js","./assets/WarehouseStageBadge-Q2ZJjqd4.js","./assets/backup-N46-P7wJ.js","./assets/confetti.module-CAXNRs-2.js","./assets/coordinatorScope-CdPga4iG.js","./assets/heic-to-D_6jDjAg.js","./assets/index-Bx3RemOh.js","./assets/index-DPGkdH_w.css","./assets/jalali-DuJfGmYl.js","./assets/multiDay-DHAWPrFg.js","./assets/navCounts-B5Ojng8Y.js","./assets/nextStep-CyHJbKfx.js","./assets/offlineQueue-Cuiwpgct.js","./assets/planProgress-Ctq-_xCP.js","./assets/preload-helper-CRzLMJPS.js","./assets/productCounts-Cn_X4wLF.js","./assets/qcWorkflow-GtFKsH_D.js","./assets/rolldown-runtime-COiEfhsA.js","./assets/salesCapacity-YUFA3YP_.js","./assets/sla-Chs2xu3a.js","./assets/supabase-D0STfE6b.js","./assets/talaei-lion-gold-CJjLNXVc.png","./assets/talaei-lion-white-CYJkoG80.png","./assets/technicianName-DUTmhJF6.js","./assets/ui-DI8LgqvN.js","./assets/useToday-RqTGufnz.js","./assets/vendor-icons-CC5ThvWO.js","./assets/vendor-react-TO3cgmuO.js","./assets/vendor-supabase-DtuMx0jC.js","./assets/warehouseHistory-DSemG68m.js","./assets/xlsxReports-DZ6cHIQX.js","./badge-96.png","./black.webp","./favicon-16x16.png","./favicon-32x32.png","./favicon.svg","./fonts/Vazirmatn-Bold.woff2","./fonts/Vazirmatn-ExtraBold.woff2","./fonts/Vazirmatn-Medium.woff2","./fonts/Vazirmatn-Regular.woff2","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./icons.svg","./logo.webp","./logo2.webp","./manifest.json","./talaei-lion-gold.png","./talaei-lion-white.png","./talaei-lion.png","./user_uploaded_logo.png","./white.webp"];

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
