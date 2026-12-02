/* Talaei service worker — generated at build time. Do not edit by hand. */
const CACHE = 'talaie-shell-461722bb6ceb';
const PRECACHE = ["./","./apple-touch-icon.png","./assets/Button-Bp0QdMog.js","./assets/CeoMasterRegistry-C4Gz2dIQ.js","./assets/CoordinatorWarehouseView-C46iop9X.js","./assets/DailyLogModal-ClIaHgtX.js","./assets/EmptyState-DBmwJFKc.js","./assets/FailedOperationsModal-D1ZP07rm.js","./assets/HandoverCertificateModal-DED4NcV5.js","./assets/IssuesDesk-CYCTWLOE.js","./assets/MaterialCenter-CHyOkdC2.js","./assets/MaterialRequestModal-CtXjIGkU.js","./assets/MeasurementDashboard-B0dfR3gf.js","./assets/MonthPlanner-Cz97BKOF.js","./assets/OperationsControlCenter-CwWou52w.js","./assets/PageHeader-BybD3Ela.js","./assets/PendingOperationsModal-B5WOoK5k.js","./assets/PersonnelEvaluationModal-B-0ygv40.js","./assets/PreInstallationModal-DspntC3Y.js","./assets/ProductCountsInput-D7GUesvm.js","./assets/ProjectDossierModal-dweMTVvv.js","./assets/ProjectFormModal-BLVe-N12.js","./assets/ProjectManagerSheet-EGyhs8cm.js","./assets/ProjectPassportPrint-B3mnKA9V.js","./assets/ProjectsHub-hLMCWaFL.js","./assets/ProposalViewerModal-BNbB3UcF.js","./assets/QcDesk-B9YgHYXA.js","./assets/ReportCompletionModal-DETL6nKF.js","./assets/ReportStuckModal-Dr0vdx3w.js","./assets/SalesPortal-wT4Wr5Av.js","./assets/SegmentedControl-BDOcW5_A.js","./assets/SettingsView-lxTmoDS2.js","./assets/StuckProjectsDesk-D199UDhQ.js","./assets/TechniciansManager-DVXC_ous.js","./assets/TicketCenter-CL3pT4vg.js","./assets/TicketModal-DNzZmcyC.js","./assets/Toast-CQJzc3B0.js","./assets/ToolChecklistDrawer-PNqkYCep.js","./assets/Vazirmatn-Bold-_OhAJEdh.woff2","./assets/Vazirmatn-ExtraBold-DCjt2qDm.woff2","./assets/Vazirmatn-Medium-D86t5Axy.woff2","./assets/Vazirmatn-Regular-CtGL0YI-.woff2","./assets/WarehouseDesk-SX0xOlXp.js","./assets/WarehouseStageBadge-vmQX8NE6.js","./assets/backup-N46-P7wJ.js","./assets/confetti.module-CAXNRs-2.js","./assets/coordinatorScope-CdPga4iG.js","./assets/heic-to-D_6jDjAg.js","./assets/index-CnPH9CiI.css","./assets/index-fkIEMswD.js","./assets/jalali-DuJfGmYl.js","./assets/multiDay-DHAWPrFg.js","./assets/navCounts-B5Ojng8Y.js","./assets/nextStep-Dm_vWWIU.js","./assets/offlineQueue-Cuiwpgct.js","./assets/planProgress-Ctq-_xCP.js","./assets/preload-helper-CRzLMJPS.js","./assets/productCounts-Cn_X4wLF.js","./assets/qcWorkflow-GtFKsH_D.js","./assets/rolldown-runtime-COiEfhsA.js","./assets/salesCapacity-YUFA3YP_.js","./assets/sla-Chs2xu3a.js","./assets/supabase-D0STfE6b.js","./assets/talaei-lion-gold-CJjLNXVc.png","./assets/talaei-lion-white-CYJkoG80.png","./assets/technicianName-DUTmhJF6.js","./assets/ui-B72v532Q.js","./assets/useToday-RqTGufnz.js","./assets/vendor-icons-CC5ThvWO.js","./assets/vendor-react-TO3cgmuO.js","./assets/vendor-supabase-DtuMx0jC.js","./assets/warehouseHistory-BcUkRdLN.js","./assets/xlsxReports-Bqs34339.js","./badge-96.png","./black.webp","./favicon-16x16.png","./favicon-32x32.png","./favicon.svg","./fonts/Vazirmatn-Bold.woff2","./fonts/Vazirmatn-ExtraBold.woff2","./fonts/Vazirmatn-Medium.woff2","./fonts/Vazirmatn-Regular.woff2","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./icons.svg","./logo.webp","./logo2.webp","./manifest.json","./talaei-lion-gold.png","./talaei-lion-white.png","./talaei-lion.png","./user_uploaded_logo.png","./white.webp"];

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
