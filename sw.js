/* Talaei service worker — generated at build time. Do not edit by hand. */
const CACHE = 'talaie-shell-ca0394f55877';
const PRECACHE = ["./","./apple-touch-icon.png","./assets/Button-C166WCk0.js","./assets/CeoMasterRegistry-CyEvF6oL.js","./assets/ClientErrorsPanel-Bg_hATQu.js","./assets/ClientReferralLetter-CrLitDoN.js","./assets/ContinuationPhaseModal-BYOdlJ-5.js","./assets/CoordinatorWarehouseView-BkQvIwwV.js","./assets/DailyLogModal-CMYyUOBR.js","./assets/EmptyState-bSQ3AXgw.js","./assets/FailedOperationsModal-BZUIRvPc.js","./assets/HandoverCertificateModal-BnJSodWY.js","./assets/IssuesDesk-CzTdWanV.js","./assets/MaterialCenter-BjCgqrBX.js","./assets/MaterialRequestModal-D59Q9Gyw.js","./assets/MeasurementDashboard-CXOu_N-p.js","./assets/MonthPlanner-IWUeNHw6.js","./assets/OperationsControlCenter-6ykrubwo.js","./assets/PageHeader-B9dHV-QO.js","./assets/PendingOperationsModal-_cIjT_Rq.js","./assets/PersonnelEvaluationModal-yQXKqHcG.js","./assets/PreInstallationModal-yMsmYWA3.js","./assets/ProductCountsInput-DoyNDiOw.js","./assets/ProjectDetailReport-vwR7JKpB.js","./assets/ProjectDossierModal-eSJ-A3kE.js","./assets/ProjectFormModal-Da23fe0V.js","./assets/ProjectManagerSheet-BIsAL1SL.js","./assets/ProjectPassportPrint-Bfx1Ydra.js","./assets/ProjectsHub-DHo2auE_.js","./assets/ProposalViewerModal-CVUnX07R.js","./assets/QcDesk-ChVTeNOy.js","./assets/ReferralLettersList-BW7oh1js.js","./assets/ReportCompletionModal-SS9c5rg-.js","./assets/ReportStuckModal-S8QapVnZ.js","./assets/SalesPortal-BMEkreuW.js","./assets/ScheduleDaysPicker-CuJvCpg5.js","./assets/SegmentedControl-BDOcW5_A.js","./assets/SettingsView-BjUTF8rO.js","./assets/SignaturePad-C9nfMybP.js","./assets/StuckProjectsDesk-C1lFkwlW.js","./assets/TabBar-B2iZ_rmM.js","./assets/TechniciansManager-GPhsEDlZ.js","./assets/TicketCenter-hWeM8BBH.js","./assets/TicketModal-7f3zLzSW.js","./assets/TicketsLettersHub-Dr1oMNrV.js","./assets/Toast-wY3xrBFB.js","./assets/ToolChecklistDrawer-BmG0E_Fb.js","./assets/Vazirmatn-Bold-_OhAJEdh.woff2","./assets/Vazirmatn-ExtraBold-DCjt2qDm.woff2","./assets/Vazirmatn-Medium-D86t5Axy.woff2","./assets/Vazirmatn-Regular-CtGL0YI-.woff2","./assets/WarehouseDesk-CFtdIJGO.js","./assets/WarehouseStageBadge-6vGh4U65.js","./assets/backup-N46-P7wJ.js","./assets/capacity-Cv1ceez8.js","./assets/confetti.module-CAXNRs-2.js","./assets/coordinatorScope-Be7_hqjU.js","./assets/heic-to-D_6jDjAg.js","./assets/index-DqkF1LSu.css","./assets/index-uLlBGWqM.js","./assets/jalali-DuJfGmYl.js","./assets/materialRequests-tIfzLo1b.js","./assets/multiDay-DHAWPrFg.js","./assets/navCounts-CRh7rOfV.js","./assets/nextStep-CUgK5b28.js","./assets/offlineQueue-FWFH3SJj.js","./assets/planProgress-Ctq-_xCP.js","./assets/preload-helper-CRzLMJPS.js","./assets/productCounts-Cn_X4wLF.js","./assets/projectFilters-CmKo91DH.js","./assets/projectsReport-BDJvBQSv.js","./assets/qcWorkflow-BMg8aIML.js","./assets/rolldown-runtime-COiEfhsA.js","./assets/salesCapacity-CMM9Kxya.js","./assets/salesSignoff-DCy_n7on.js","./assets/sla-DKdrTbV-.js","./assets/supabase-B0d8bF6Z.js","./assets/talaei-lion-gold-CJjLNXVc.png","./assets/talaei-lion-white-CYJkoG80.png","./assets/technicianName-DUTmhJF6.js","./assets/ui-IlGTlmLt.js","./assets/useEscapeKey-DwBg90NQ.js","./assets/useToday-RqTGufnz.js","./assets/vendor-icons-Dmhd7fUG.js","./assets/vendor-react-TO3cgmuO.js","./assets/vendor-supabase-DtuMx0jC.js","./assets/warehouseHistory-4aC3p__4.js","./assets/workPhases-BWzSfSdd.js","./assets/xlsxReports-nQc29sB8.js","./badge-96.png","./black.webp","./favicon-16x16.png","./favicon-32x32.png","./favicon.svg","./fonts/Vazirmatn-Bold.woff2","./fonts/Vazirmatn-ExtraBold.woff2","./fonts/Vazirmatn-Medium.woff2","./fonts/Vazirmatn-Regular.woff2","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./icons.svg","./logo.webp","./logo2.webp","./manifest.json","./talaei-lion-gold.png","./talaei-lion-white.png","./talaei-lion.png","./user_uploaded_logo.png","./white.webp"];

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
