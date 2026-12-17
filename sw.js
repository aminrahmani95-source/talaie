/* Talaei service worker — generated at build time. Do not edit by hand. */
const CACHE = 'talaie-shell-34ad3513f719';
const PRECACHE = ["./","./apple-touch-icon.png","./assets/Button-v3_4o_Yt.js","./assets/CeoMasterRegistry-C8cGpPdh.js","./assets/ClientErrorsPanel-DdFao9Kx.js","./assets/ClientReferralLetter-44NNkdKp.js","./assets/ContinuationPhaseModal-wMypMA7d.js","./assets/ContinuePickerModal-DftISNq5.js","./assets/CoordinatorWarehouseView-nvbaOF_M.js","./assets/DailyLogModal-BDKSTti9.js","./assets/EmptyState-_AtoCRhp.js","./assets/FailedOperationsModal-C8MZdDkF.js","./assets/HandoverCertificateModal-DpVsyFLe.js","./assets/IssuesDesk-BIJIMKk4.js","./assets/MaterialCenter-KGPxwJZD.js","./assets/MaterialRequestModal-tUigpX55.js","./assets/MeasurementDashboard-CVzPaf2M.js","./assets/MonthPlanner-K-NCJJIt.js","./assets/OperationsControlCenter-DCBJ_MN1.js","./assets/OverflowMenu-CRG1M-PC.js","./assets/PageHeader-qYRl5m8L.js","./assets/PendingOperationsModal-IMJwZ7W-.js","./assets/PersonnelEvaluationModal-9q7zTVsk.js","./assets/Portal-LAJJUenz.js","./assets/PreInstallationModal-DDCJitR6.js","./assets/ProductCountsInput-DoyNDiOw.js","./assets/ProjectDetailReport-DIYw2sef.js","./assets/ProjectDossierModal-revLCNwt.js","./assets/ProjectFormModal-ugAUTHl4.js","./assets/ProjectManagerSheet-C-86J2WC.js","./assets/ProjectPassportPrint-DCUEt4JK.js","./assets/ProjectsHub-Belbu2e6.js","./assets/ProposalViewerModal-ChXFEaay.js","./assets/QcDesk-DU8Dbxco.js","./assets/ReferralLettersList-D0QP9zUp.js","./assets/ReportCompletionModal-DkQafKGV.js","./assets/ReportStuckModal-BnqNh2tY.js","./assets/SalesPortal-5m6alFIc.js","./assets/ScheduleDaysPicker-DZNGPSw5.js","./assets/SegmentedControl-BDOcW5_A.js","./assets/SettingsView-DzQOxfSS.js","./assets/SignaturePad-C9nfMybP.js","./assets/StuckProjectsDesk-ROwe75VI.js","./assets/TabBar-B2iZ_rmM.js","./assets/TechniciansManager-DckjIBw5.js","./assets/TicketCenter-BWtSTaWY.js","./assets/TicketModal-D4yzLnvh.js","./assets/TicketsLettersHub-BueWKQnX.js","./assets/Toast-wY3xrBFB.js","./assets/ToolChecklistDrawer-CMez2546.js","./assets/Vazirmatn-Bold-_OhAJEdh.woff2","./assets/Vazirmatn-ExtraBold-DCjt2qDm.woff2","./assets/Vazirmatn-Medium-D86t5Axy.woff2","./assets/Vazirmatn-Regular-CtGL0YI-.woff2","./assets/WarehouseDesk-mrfrfh71.js","./assets/WarehouseStageBadge-BpP_icA0.js","./assets/backup-N46-P7wJ.js","./assets/capacity-Cv1ceez8.js","./assets/confetti.module-CAXNRs-2.js","./assets/coordinatorScope-Be7_hqjU.js","./assets/heic-to-D_6jDjAg.js","./assets/index-BDZF84X_.js","./assets/index-DKKGtY4d.css","./assets/jalali-DuJfGmYl.js","./assets/materialRequests-BVKSoKbA.js","./assets/multiDay-DHAWPrFg.js","./assets/navCounts-Dlcngpgy.js","./assets/nextStep-CKRmRZu9.js","./assets/offlineQueue-FWFH3SJj.js","./assets/planProgress-Ctq-_xCP.js","./assets/preload-helper-CRzLMJPS.js","./assets/productCounts-Cn_X4wLF.js","./assets/projectFilters-3ifWbixf.js","./assets/projectsReport-BDJvBQSv.js","./assets/qcWorkflow-BMg8aIML.js","./assets/rolldown-runtime-COiEfhsA.js","./assets/salesCapacity-B9WzQj3o.js","./assets/salesSignoff-DCy_n7on.js","./assets/sla-DKdrTbV-.js","./assets/supabase-B0d8bF6Z.js","./assets/talaei-lion-gold-CJjLNXVc.png","./assets/talaei-lion-white-CYJkoG80.png","./assets/technicianName-DUTmhJF6.js","./assets/ui-CKNEJj-4.js","./assets/useEscapeKey-DwBg90NQ.js","./assets/vendor-icons-Dmhd7fUG.js","./assets/vendor-react-TO3cgmuO.js","./assets/vendor-supabase-DtuMx0jC.js","./assets/warehouseHistory-BU3rk-r0.js","./assets/workPhases-BWzSfSdd.js","./assets/xlsxReports-CPzZI0yg.js","./badge-96.png","./black.webp","./favicon-16x16.png","./favicon-32x32.png","./favicon.svg","./fonts/Vazirmatn-Bold.woff2","./fonts/Vazirmatn-ExtraBold.woff2","./fonts/Vazirmatn-Medium.woff2","./fonts/Vazirmatn-Regular.woff2","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./icons.svg","./logo.webp","./logo2.webp","./manifest.json","./talaei-lion-gold.png","./talaei-lion-white.png","./talaei-lion.png","./user_uploaded_logo.png","./white.webp"];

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
