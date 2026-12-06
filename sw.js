/* Talaei service worker — generated at build time. Do not edit by hand. */
const CACHE = 'talaie-shell-be88786a0280';
const PRECACHE = ["./","./apple-touch-icon.png","./assets/Button-CMhtOxqo.js","./assets/CeoMasterRegistry-DQlzZewy.js","./assets/ClientErrorsPanel-CgthEyWn.js","./assets/ContinuationPhaseModal-Cfjw4n72.js","./assets/CoordinatorWarehouseView-DpFJIsR2.js","./assets/DailyLogModal-2MpyV61y.js","./assets/EmptyState-DEVNwBHC.js","./assets/FailedOperationsModal-nSszk-lC.js","./assets/HandoverCertificateModal-DjQYiDgS.js","./assets/IssuesDesk-BmA4_Dgq.js","./assets/MaterialCenter-G51DW3xy.js","./assets/MaterialRequestModal-Cu7uizP5.js","./assets/MeasurementDashboard-urWd-kIW.js","./assets/MonthPlanner-Dhxj-__1.js","./assets/OperationsControlCenter-Clq4NRXQ.js","./assets/PageHeader-B9dHV-QO.js","./assets/PendingOperationsModal-DRaXNWX1.js","./assets/PersonnelEvaluationModal-bLVMz91l.js","./assets/PreInstallationModal-BAsyX8D3.js","./assets/ProductCountsInput-DrWkgTQb.js","./assets/ProjectDetailReport-Cit8d_Co.js","./assets/ProjectDossierModal-DK8Urhh4.js","./assets/ProjectFormModal-DSQNeIbs.js","./assets/ProjectManagerSheet-CGUMpgJP.js","./assets/ProjectPassportPrint-GLx6z88n.js","./assets/ProjectsHub-CwXCASPh.js","./assets/ProposalViewerModal-BvQYjBiT.js","./assets/QcDesk-6LRzGHnx.js","./assets/ReportCompletionModal-DXNU7h17.js","./assets/ReportStuckModal-DnJ2HBIM.js","./assets/SalesPortal-B3jLz3Oq.js","./assets/ScheduleDaysPicker-DkKtXGww.js","./assets/SegmentedControl-BDOcW5_A.js","./assets/SettingsView-hRFe-FVe.js","./assets/StuckProjectsDesk-BvVs0qkT.js","./assets/TabBar-B2iZ_rmM.js","./assets/TechniciansManager-CXaDkzeY.js","./assets/TicketCenter-CcIgc3Jq.js","./assets/TicketModal-BzB_7V94.js","./assets/Toast-CPONBlyd.js","./assets/ToolChecklistDrawer-Btvc_HAg.js","./assets/Vazirmatn-Bold-_OhAJEdh.woff2","./assets/Vazirmatn-ExtraBold-DCjt2qDm.woff2","./assets/Vazirmatn-Medium-D86t5Axy.woff2","./assets/Vazirmatn-Regular-CtGL0YI-.woff2","./assets/WarehouseDesk-BrYzfqcD.js","./assets/WarehouseStageBadge-aEfZgUZu.js","./assets/backup-N46-P7wJ.js","./assets/capacity-Cv1ceez8.js","./assets/clientLetter-XjpNhbD1.js","./assets/clientLetterSources-vE0FS5fN.js","./assets/confetti.module-CAXNRs-2.js","./assets/coordinatorScope-Be7_hqjU.js","./assets/heic-to-D_6jDjAg.js","./assets/index-B6NDPSjn.css","./assets/index-DEIILfyu.js","./assets/jalali-DuJfGmYl.js","./assets/multiDay-DHAWPrFg.js","./assets/navCounts-DvESHdRt.js","./assets/nextStep-BiuoySGw.js","./assets/offlineQueue-FWFH3SJj.js","./assets/planProgress-Ctq-_xCP.js","./assets/preload-helper-CRzLMJPS.js","./assets/productCounts-Cn_X4wLF.js","./assets/projectFilters-CodSNOxk.js","./assets/qcWorkflow-LNzNZCGE.js","./assets/rolldown-runtime-COiEfhsA.js","./assets/salesCapacity-fhxlrviu.js","./assets/sla-Chs2xu3a.js","./assets/supabase-B0d8bF6Z.js","./assets/talaei-lion-gold-CJjLNXVc.png","./assets/talaei-lion-white-CYJkoG80.png","./assets/technicianName-DUTmhJF6.js","./assets/ui-BeI5wuyO.js","./assets/useEscapeKey-DwBg90NQ.js","./assets/useToday-RqTGufnz.js","./assets/vendor-icons-BO38pRrC.js","./assets/vendor-react-TO3cgmuO.js","./assets/vendor-supabase-DtuMx0jC.js","./assets/warehouseHistory-Dga5XoOQ.js","./assets/xlsxReports-D2_tnBJZ.js","./badge-96.png","./black.webp","./favicon-16x16.png","./favicon-32x32.png","./favicon.svg","./fonts/Vazirmatn-Bold.woff2","./fonts/Vazirmatn-ExtraBold.woff2","./fonts/Vazirmatn-Medium.woff2","./fonts/Vazirmatn-Regular.woff2","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./icons.svg","./logo.webp","./logo2.webp","./manifest.json","./talaei-lion-gold.png","./talaei-lion-white.png","./talaei-lion.png","./user_uploaded_logo.png","./white.webp"];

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
