/* Talaei service worker — generated at build time. Do not edit by hand. */
const CACHE = 'talaie-shell-b33a674b4841';
const PRECACHE = ["./","./apple-touch-icon.png","./assets/Button-D7oCiPRP.js","./assets/CeoMasterRegistry-CzJitw1P.js","./assets/ClientErrorsPanel-B6mMdWCj.js","./assets/ClientReferralLetter-XNKU8Rmg.js","./assets/ContinuationPhaseModal-DvU4IwvF.js","./assets/ContinuePickerModal-OIhM64Tb.js","./assets/CoordinatorWarehouseView-GmDEk797.js","./assets/DailyLogModal-Diqjxvy_.js","./assets/EmptyState-y00tUmB8.js","./assets/FailedOperationsModal-B6hMF8D8.js","./assets/HandoverCertificateModal-hqvAEQb6.js","./assets/IssuesDesk-qAFy_RK-.js","./assets/MaterialCenter-CbrVJ9o7.js","./assets/MaterialRequestModal-cV08kdvH.js","./assets/MeasurementDashboard-CdJfTKXB.js","./assets/MonthPlanner-BzY023ec.js","./assets/OperationsControlCenter-CzjWDMPB.js","./assets/OverflowMenu-DyDVeIOf.js","./assets/PageHeader-qYRl5m8L.js","./assets/PendingOperationsModal-BDpALFCb.js","./assets/PersonnelEvaluationModal-B7mncGxK.js","./assets/Portal-LAJJUenz.js","./assets/PreInstallationModal-kdcp0AJz.js","./assets/ProductCountsInput-itLw9lkD.js","./assets/ProjectDetailReport-DYR9gfkw.js","./assets/ProjectDossierModal-CWDs16Ql.js","./assets/ProjectFormModal-yNybO-jT.js","./assets/ProjectManagerSheet-CF2grUam.js","./assets/ProjectPassportPrint-Cpj644j4.js","./assets/ProjectsHub-CQ-4PWT1.js","./assets/ProposalViewerModal-By2ehjaa.js","./assets/QcDesk-BT3-TNCr.js","./assets/ReferralLettersList-_ESk2wWo.js","./assets/ReportCompletionModal-crON2pqe.js","./assets/ReportStuckModal-5d--Q_4c.js","./assets/SalesPortal-B7Kz_4C9.js","./assets/ScheduleDaysPicker-BIsBM46i.js","./assets/SegmentedControl-BDOcW5_A.js","./assets/SettingsView-CFzSC2NG.js","./assets/SignaturePad-DJpgzXhx.js","./assets/StatTile-BzWXfaFy.js","./assets/StuckProjectsDesk-NcMAWIUW.js","./assets/TabBar-B2iZ_rmM.js","./assets/TechniciansManager-D8_aJiIL.js","./assets/TicketCenter-C3USzgQL.js","./assets/TicketModal-Cqk-7qPq.js","./assets/TicketsLettersHub-Cu2RDNqf.js","./assets/Toast-BNcCMb6T.js","./assets/ToolChecklistDrawer-DdDUntvB.js","./assets/Vazirmatn-Bold-_OhAJEdh.woff2","./assets/Vazirmatn-ExtraBold-DCjt2qDm.woff2","./assets/Vazirmatn-Medium-D86t5Axy.woff2","./assets/Vazirmatn-Regular-CtGL0YI-.woff2","./assets/WarehouseDesk-DgJ26B1C.js","./assets/WarehouseStageBadge-9zMOPYDT.js","./assets/backup-N46-P7wJ.js","./assets/capacity-Cv1ceez8.js","./assets/confetti.module-CAXNRs-2.js","./assets/coordinatorScope-Be7_hqjU.js","./assets/heic-to-D_6jDjAg.js","./assets/index-BjxHq26r.css","./assets/index-Blq9aIBA.js","./assets/jalali-DuJfGmYl.js","./assets/materialRequests-BVKSoKbA.js","./assets/multiDay-DHAWPrFg.js","./assets/navCounts-Dlcngpgy.js","./assets/nextStep-CyzsnoRA.js","./assets/offlineQueue-r8ejEr1O.js","./assets/planProgress-Ctq-_xCP.js","./assets/preload-helper-CRzLMJPS.js","./assets/productCounts-Cn_X4wLF.js","./assets/projectFilters-3ifWbixf.js","./assets/projectsReport-BDJvBQSv.js","./assets/qcWorkflow-BMg8aIML.js","./assets/rolldown-runtime-COiEfhsA.js","./assets/salesCapacity-Fkgsb6Q1.js","./assets/salesSignoff-DCy_n7on.js","./assets/sla-DKdrTbV-.js","./assets/supabase-CTkyQiCn.js","./assets/talaei-lion-gold-CJjLNXVc.png","./assets/talaei-lion-white-CYJkoG80.png","./assets/technicianName-DUTmhJF6.js","./assets/ui-BmxdxzIi.js","./assets/useEscapeKey-DwBg90NQ.js","./assets/vendor-icons-BEEIpSzN.js","./assets/vendor-react-TO3cgmuO.js","./assets/vendor-supabase-DtuMx0jC.js","./assets/warehouseHistory-QefeTR1m.js","./assets/workPhases-BWzSfSdd.js","./assets/xlsxReports-CME_3YxI.js","./badge-96.png","./black.webp","./favicon-16x16.png","./favicon-32x32.png","./favicon.svg","./fonts/Vazirmatn-Bold.woff2","./fonts/Vazirmatn-ExtraBold.woff2","./fonts/Vazirmatn-Medium.woff2","./fonts/Vazirmatn-Regular.woff2","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./icons.svg","./logo.webp","./logo2.webp","./manifest.json","./talaei-lion-gold.png","./talaei-lion-white.png","./talaei-lion.png","./user_uploaded_logo.png","./white.webp"];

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
