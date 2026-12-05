/* Talaei service worker — generated at build time. Do not edit by hand. */
const CACHE = 'talaie-shell-ed2d6ed4e868';
const PRECACHE = ["./","./apple-touch-icon.png","./assets/Button-Dkjb_PKu.js","./assets/CeoMasterRegistry-DWcZpEYL.js","./assets/ContinuationPhaseModal-NAkxQ1Po.js","./assets/CoordinatorWarehouseView-xprx_VDz.js","./assets/DailyLogModal-Dd6OaQfw.js","./assets/EmptyState-BtmZjeLq.js","./assets/FailedOperationsModal-IAMgNq6B.js","./assets/HandoverCertificateModal-BndWm6zl.js","./assets/IssuesDesk-BEU4P0hy.js","./assets/MaterialCenter-KtyuIj9N.js","./assets/MaterialRequestModal-rLAk8Llr.js","./assets/MeasurementDashboard-DDde16yJ.js","./assets/MonthPlanner-BJoa_PTv.js","./assets/OperationsControlCenter-BizQHgP-.js","./assets/PageHeader-BybD3Ela.js","./assets/PendingOperationsModal-BpK431pR.js","./assets/PersonnelEvaluationModal-C8E1zAFP.js","./assets/PreInstallationModal-CsOtOioc.js","./assets/ProductCountsInput-CKg-WIKB.js","./assets/ProjectDossierModal-CTYCBjZq.js","./assets/ProjectFormModal-rsQ5HgTQ.js","./assets/ProjectManagerSheet-DM-zh-Hp.js","./assets/ProjectPassportPrint-DbPaMtqT.js","./assets/ProjectsHub-DoX-8Nb-.js","./assets/ProposalViewerModal-DMDPj0kI.js","./assets/QcDesk-B6QRUf-A.js","./assets/ReportCompletionModal-HSuM_r5c.js","./assets/ReportStuckModal-BQBXfMLI.js","./assets/SalesPortal-DMjMmpr5.js","./assets/ScheduleDaysPicker-Czn_3ZgF.js","./assets/SegmentedControl-BDOcW5_A.js","./assets/SettingsView-DfyzrSo6.js","./assets/StuckProjectsDesk-j4vp1ZAS.js","./assets/TechniciansManager-Ojq614aD.js","./assets/TicketCenter-BWlobhW6.js","./assets/TicketModal-D2j5zbDd.js","./assets/Toast-lcOre1Gi.js","./assets/ToolChecklistDrawer-BzYT8TYj.js","./assets/Vazirmatn-Bold-_OhAJEdh.woff2","./assets/Vazirmatn-ExtraBold-DCjt2qDm.woff2","./assets/Vazirmatn-Medium-D86t5Axy.woff2","./assets/Vazirmatn-Regular-CtGL0YI-.woff2","./assets/WarehouseDesk-CD22gNOX.js","./assets/WarehouseStageBadge-CbhpaLmn.js","./assets/backup-N46-P7wJ.js","./assets/capacity-Cv1ceez8.js","./assets/confetti.module-CAXNRs-2.js","./assets/coordinatorScope-CdPga4iG.js","./assets/heic-to-D_6jDjAg.js","./assets/index-BWqafZF_.css","./assets/index-BYMP5P4y.js","./assets/jalali-DuJfGmYl.js","./assets/multiDay-DHAWPrFg.js","./assets/navCounts-DvESHdRt.js","./assets/nextStep-PqWsPQcP.js","./assets/offlineQueue-FWFH3SJj.js","./assets/planProgress-Ctq-_xCP.js","./assets/preload-helper-CRzLMJPS.js","./assets/productCounts-Cn_X4wLF.js","./assets/qcWorkflow-LNzNZCGE.js","./assets/rolldown-runtime-COiEfhsA.js","./assets/salesCapacity-fhxlrviu.js","./assets/sla-Chs2xu3a.js","./assets/supabase-COQlLcKm.js","./assets/talaei-lion-gold-CJjLNXVc.png","./assets/talaei-lion-white-CYJkoG80.png","./assets/technicianName-DUTmhJF6.js","./assets/ui-B8xyQJbU.js","./assets/useToday-RqTGufnz.js","./assets/vendor-icons-Mn11Y5FO.js","./assets/vendor-react-TO3cgmuO.js","./assets/vendor-supabase-DtuMx0jC.js","./assets/warehouseHistory-FAiU5dKK.js","./assets/xlsxReports-Bzi68oRG.js","./badge-96.png","./black.webp","./favicon-16x16.png","./favicon-32x32.png","./favicon.svg","./fonts/Vazirmatn-Bold.woff2","./fonts/Vazirmatn-ExtraBold.woff2","./fonts/Vazirmatn-Medium.woff2","./fonts/Vazirmatn-Regular.woff2","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./icons.svg","./logo.webp","./logo2.webp","./manifest.json","./talaei-lion-gold.png","./talaei-lion-white.png","./talaei-lion.png","./user_uploaded_logo.png","./white.webp"];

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
