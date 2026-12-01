/* Talaei service worker — generated at build time. Do not edit by hand. */
const CACHE = 'talaie-shell-aa7b5c65fc92';
const PRECACHE = ["./","./apple-touch-icon.png","./assets/Button-Bp0QdMog.js","./assets/CeoMasterRegistry-CoTPCzKP.js","./assets/CoordinatorWarehouseView-BVfFGTtU.js","./assets/DailyLogModal-Dy_D1_NK.js","./assets/EmptyState-DBmwJFKc.js","./assets/FailedOperationsModal-BqcOrwdc.js","./assets/HandoverCertificateModal-zMJdCeLt.js","./assets/IssuesDesk-Vjtbtzyk.js","./assets/MaterialCenter-Dgh8buYA.js","./assets/MaterialRequestModal-Cf66Fkyb.js","./assets/MeasurementDashboard-BNjy0nGN.js","./assets/MonthPlanner-Dp-zD7zV.js","./assets/OperationsControlCenter-CjnYA0Bs.js","./assets/PageHeader-BybD3Ela.js","./assets/PendingOperationsModal-fhyEOv52.js","./assets/PersonnelEvaluationModal-DNBSEQ_7.js","./assets/PreInstallationModal-C5e_1yWf.js","./assets/ProductCountsInput-D7GUesvm.js","./assets/ProjectDossierModal-D2ugln9R.js","./assets/ProjectFormModal-CJXCGY8D.js","./assets/ProjectManagerSheet-DSpZuArb.js","./assets/ProjectPassportPrint-Cbq0v60Q.js","./assets/ProjectsHub-DBSG7Dxz.js","./assets/ProposalViewerModal-D3Hjt-of.js","./assets/QcDesk-BydOK58x.js","./assets/ReportCompletionModal-Cab_um4w.js","./assets/ReportStuckModal-DOO1fXcC.js","./assets/SalesPortal-eUiZKYMS.js","./assets/SegmentedControl-BDOcW5_A.js","./assets/SettingsView-BgW_LF0L.js","./assets/StuckProjectsDesk-D199UDhQ.js","./assets/TechniciansManager-BXQlhIAe.js","./assets/TicketCenter-DF5kOjwG.js","./assets/TicketModal-UBR5iD9-.js","./assets/Toast-CQJzc3B0.js","./assets/ToolChecklistDrawer-VLUZL2rQ.js","./assets/Vazirmatn-Bold-_OhAJEdh.woff2","./assets/Vazirmatn-ExtraBold-DCjt2qDm.woff2","./assets/Vazirmatn-Medium-D86t5Axy.woff2","./assets/Vazirmatn-Regular-CtGL0YI-.woff2","./assets/WarehouseDesk-r7y_iLU8.js","./assets/WarehouseStageBadge-DldtTHvS.js","./assets/backup-N46-P7wJ.js","./assets/confetti.module-CAXNRs-2.js","./assets/coordinatorScope-CdPga4iG.js","./assets/heic-to-D_6jDjAg.js","./assets/index-BKltn4LC.js","./assets/index-DPGkdH_w.css","./assets/jalali-DuJfGmYl.js","./assets/multiDay-DHAWPrFg.js","./assets/navCounts-B5Ojng8Y.js","./assets/nextStep-Kyze9PCD.js","./assets/offlineQueue-EuwI5ZRY.js","./assets/planProgress-Ctq-_xCP.js","./assets/preload-helper-CRzLMJPS.js","./assets/productCounts-Cn_X4wLF.js","./assets/qcWorkflow-GtFKsH_D.js","./assets/rolldown-runtime-COiEfhsA.js","./assets/salesCapacity-BwLYeD7Z.js","./assets/sla-Chs2xu3a.js","./assets/supabase--fSu-Jy7.js","./assets/talaei-lion-gold-CJjLNXVc.png","./assets/talaei-lion-white-CYJkoG80.png","./assets/technicianName-DUTmhJF6.js","./assets/ui-BGKmk-bl.js","./assets/useToday-RqTGufnz.js","./assets/vendor-icons-CC5ThvWO.js","./assets/vendor-react-TO3cgmuO.js","./assets/vendor-supabase-DtuMx0jC.js","./assets/warehouseHistory-bF2Jdtop.js","./assets/xlsxReports-B3-7BQWu.js","./badge-96.png","./black.webp","./favicon-16x16.png","./favicon-32x32.png","./favicon.svg","./fonts/Vazirmatn-Bold.woff2","./fonts/Vazirmatn-ExtraBold.woff2","./fonts/Vazirmatn-Medium.woff2","./fonts/Vazirmatn-Regular.woff2","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./icons.svg","./logo.webp","./logo2.webp","./manifest.json","./talaei-lion-gold.png","./talaei-lion-white.png","./talaei-lion.png","./user_uploaded_logo.png","./white.webp"];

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
