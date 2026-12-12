/* Talaei service worker — generated at build time. Do not edit by hand. */
const CACHE = 'talaie-shell-7092aafda708';
const PRECACHE = ["./","./apple-touch-icon.png","./assets/Button-C166WCk0.js","./assets/CeoMasterRegistry-DcX3fe_u.js","./assets/ClientErrorsPanel-Bjv_N5Vq.js","./assets/ContinuationPhaseModal-S-HI0xsC.js","./assets/CoordinatorWarehouseView-B3RxRLUk.js","./assets/DailyLogModal-D-JsTegH.js","./assets/EmptyState-bSQ3AXgw.js","./assets/FailedOperationsModal-De1XEu33.js","./assets/HandoverCertificateModal-Dl1mRdlS.js","./assets/IssuesDesk-B3M3cXZJ.js","./assets/MaterialCenter-SG1gFiV_.js","./assets/MaterialRequestModal-BUwFFQsm.js","./assets/MeasurementDashboard-Ze-9YDtX.js","./assets/MonthPlanner-DCSVj5K4.js","./assets/OperationsControlCenter-B1OXTyuD.js","./assets/PageHeader-B9dHV-QO.js","./assets/PendingOperationsModal-CKqejsnp.js","./assets/PersonnelEvaluationModal-Dpl0RKqM.js","./assets/PreInstallationModal-CIGjguza.js","./assets/ProductCountsInput-DoyNDiOw.js","./assets/ProjectDetailReport-CN2B3ZYh.js","./assets/ProjectDossierModal-hMDAFQhU.js","./assets/ProjectFormModal-DdGDF7Ri.js","./assets/ProjectManagerSheet-1BTxhF7Q.js","./assets/ProjectPassportPrint-1JDWqv92.js","./assets/ProjectsHub-B5fTEcDo.js","./assets/ProposalViewerModal-CiqRv6Wx.js","./assets/QcDesk-CmEgc7aD.js","./assets/ReportCompletionModal-BTZir-0O.js","./assets/ReportStuckModal-Bw_MdDGc.js","./assets/SalesPortal-Chj8IKg_.js","./assets/ScheduleDaysPicker-CuJvCpg5.js","./assets/SegmentedControl-BDOcW5_A.js","./assets/SettingsView-8PP8gLsI.js","./assets/SignaturePad-C9nfMybP.js","./assets/StuckProjectsDesk-dmUR1U6x.js","./assets/TabBar-B2iZ_rmM.js","./assets/TechniciansManager-BjhdKcS1.js","./assets/TicketCenter-D7W2B5ef.js","./assets/TicketModal-yeSk78Zz.js","./assets/Toast-wY3xrBFB.js","./assets/ToolChecklistDrawer-CmvGUrSA.js","./assets/Vazirmatn-Bold-_OhAJEdh.woff2","./assets/Vazirmatn-ExtraBold-DCjt2qDm.woff2","./assets/Vazirmatn-Medium-D86t5Axy.woff2","./assets/Vazirmatn-Regular-CtGL0YI-.woff2","./assets/WarehouseDesk-BprBNeTh.js","./assets/WarehouseStageBadge-BobsQsIU.js","./assets/backup-N46-P7wJ.js","./assets/capacity-Cv1ceez8.js","./assets/clientLetter-XjpNhbD1.js","./assets/clientLetterSources-BGnmEhI7.js","./assets/confetti.module-CAXNRs-2.js","./assets/coordinatorScope-Be7_hqjU.js","./assets/heic-to-D_6jDjAg.js","./assets/index-DqkF1LSu.css","./assets/index-acOn2yHq.js","./assets/jalali-DuJfGmYl.js","./assets/materialRequests-tIfzLo1b.js","./assets/multiDay-DHAWPrFg.js","./assets/navCounts-CRh7rOfV.js","./assets/nextStep-BVt9qEiI.js","./assets/offlineQueue-FWFH3SJj.js","./assets/planProgress-Ctq-_xCP.js","./assets/preload-helper-CRzLMJPS.js","./assets/productCounts-Cn_X4wLF.js","./assets/projectFilters-CmKo91DH.js","./assets/projectsReport-BDJvBQSv.js","./assets/qcWorkflow-BMg8aIML.js","./assets/rolldown-runtime-COiEfhsA.js","./assets/salesCapacity-CMM9Kxya.js","./assets/salesSignoff-DCy_n7on.js","./assets/sla-Chs2xu3a.js","./assets/supabase-B0d8bF6Z.js","./assets/talaei-lion-gold-CJjLNXVc.png","./assets/talaei-lion-white-CYJkoG80.png","./assets/technicianName-DUTmhJF6.js","./assets/ui-D8PbOBoI.js","./assets/useEscapeKey-DwBg90NQ.js","./assets/useToday-RqTGufnz.js","./assets/vendor-icons-Dmhd7fUG.js","./assets/vendor-react-TO3cgmuO.js","./assets/vendor-supabase-DtuMx0jC.js","./assets/warehouseHistory-D2fCWu_X.js","./assets/workPhases-BWzSfSdd.js","./assets/xlsxReports-yM3GnFrj.js","./badge-96.png","./black.webp","./favicon-16x16.png","./favicon-32x32.png","./favicon.svg","./fonts/Vazirmatn-Bold.woff2","./fonts/Vazirmatn-ExtraBold.woff2","./fonts/Vazirmatn-Medium.woff2","./fonts/Vazirmatn-Regular.woff2","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./icons.svg","./logo.webp","./logo2.webp","./manifest.json","./talaei-lion-gold.png","./talaei-lion-white.png","./talaei-lion.png","./user_uploaded_logo.png","./white.webp"];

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
