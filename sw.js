/* Talaei service worker — generated at build time. Do not edit by hand. */
const CACHE = 'talaie-shell-eab37c02d09b';
const PRECACHE = ["./","./apple-touch-icon.png","./assets/Button-BxbCyhQB.js","./assets/CeoMasterRegistry-BAxAJ8vm.js","./assets/ClientErrorsPanel-zjX_kkGW.js","./assets/ClientReferralLetter-HDZF6TZK.js","./assets/ContinuationPhaseModal-cv2M-2SQ.js","./assets/ContinuePickerModal-CodMlvVZ.js","./assets/CoordinatorWarehouseView-DDpGWpij.js","./assets/DailyLogModal-CAIlnK0v.js","./assets/EmptyState-C27L-nXM.js","./assets/FailedOperationsModal-DXTQ4S-l.js","./assets/HandoverCertificateModal-B-E4WQTp.js","./assets/IssuesDesk-DilD4Gix.js","./assets/MaterialCenter-BuJsnZMF.js","./assets/MaterialRequestModal-dP8jjDyi.js","./assets/MeasurementDashboard-BJks0zxA.js","./assets/MonthPlanner-VtZR17NV.js","./assets/OperationsControlCenter-DY-D8IQA.js","./assets/OverflowMenu-B1JljSIn.js","./assets/PageHeader-qYRl5m8L.js","./assets/PendingOperationsModal-PjkXRcqS.js","./assets/PersonnelEvaluationModal-uaDdgt2w.js","./assets/Portal-LAJJUenz.js","./assets/PreInstallationModal-C6pP5mH0.js","./assets/ProductCountsInput-B_AEAKEb.js","./assets/ProjectDetailReport-BM-XFUlC.js","./assets/ProjectDossierModal-Bhv3uMAG.js","./assets/ProjectFormModal-1CGvqTFp.js","./assets/ProjectManagerSheet-BthI48y8.js","./assets/ProjectPassportPrint-B1LKs_M7.js","./assets/ProjectsHub-KShlV-V9.js","./assets/ProposalViewerModal-DSVcXOvD.js","./assets/QcDesk-CQLdQB8C.js","./assets/ReferralLettersList-DmnM_-8V.js","./assets/ReportCompletionModal-Bddw62GU.js","./assets/ReportStuckModal-D9kJfoPX.js","./assets/SalesPortal-CGTqfMSD.js","./assets/ScheduleDaysPicker-D6NXT0X0.js","./assets/SegmentedControl-BDOcW5_A.js","./assets/SettingsView-BQAGnZXs.js","./assets/SignaturePad-B5fwTR7E.js","./assets/StatTile-BzWXfaFy.js","./assets/StuckProjectsDesk-dUFsSpUw.js","./assets/TabBar-B2iZ_rmM.js","./assets/TechniciansManager-ljdgv5ng.js","./assets/TicketCenter-CFPGfQqn.js","./assets/TicketModal-CkK_w8uz.js","./assets/TicketsLettersHub-D0A3h11p.js","./assets/Toast-joRUCZ08.js","./assets/ToolChecklistDrawer-CXG4dNPj.js","./assets/Vazirmatn-Bold-_OhAJEdh.woff2","./assets/Vazirmatn-ExtraBold-DCjt2qDm.woff2","./assets/Vazirmatn-Medium-D86t5Axy.woff2","./assets/Vazirmatn-Regular-CtGL0YI-.woff2","./assets/WarehouseDesk-DQu3yF5p.js","./assets/WarehouseStageBadge-D6VLm0K4.js","./assets/backup-N46-P7wJ.js","./assets/capacity-Cv1ceez8.js","./assets/confetti.module-CAXNRs-2.js","./assets/coordinatorScope-Be7_hqjU.js","./assets/heic-to-D_6jDjAg.js","./assets/index-CGybtgDZ.css","./assets/index-IvDc9SqD.js","./assets/jalali-DuJfGmYl.js","./assets/materialRequests-BVKSoKbA.js","./assets/multiDay-DHAWPrFg.js","./assets/navCounts-Dlcngpgy.js","./assets/nextStep-CYWNU2y5.js","./assets/offlineQueue-FWFH3SJj.js","./assets/planProgress-Ctq-_xCP.js","./assets/preload-helper-CRzLMJPS.js","./assets/productCounts-Cn_X4wLF.js","./assets/projectFilters-3ifWbixf.js","./assets/projectsReport-BDJvBQSv.js","./assets/qcWorkflow-BMg8aIML.js","./assets/rolldown-runtime-COiEfhsA.js","./assets/salesCapacity-B9WzQj3o.js","./assets/salesSignoff-DCy_n7on.js","./assets/sla-DKdrTbV-.js","./assets/supabase-B0d8bF6Z.js","./assets/talaei-lion-gold-CJjLNXVc.png","./assets/talaei-lion-white-CYJkoG80.png","./assets/technicianName-DUTmhJF6.js","./assets/ui-D60u8elv.js","./assets/useEscapeKey-DwBg90NQ.js","./assets/vendor-icons-DKWIMV5Y.js","./assets/vendor-react-TO3cgmuO.js","./assets/vendor-supabase-DtuMx0jC.js","./assets/warehouseHistory-LEZXz7ko.js","./assets/workPhases-BWzSfSdd.js","./assets/xlsxReports-DFpED0hJ.js","./badge-96.png","./black.webp","./favicon-16x16.png","./favicon-32x32.png","./favicon.svg","./fonts/Vazirmatn-Bold.woff2","./fonts/Vazirmatn-ExtraBold.woff2","./fonts/Vazirmatn-Medium.woff2","./fonts/Vazirmatn-Regular.woff2","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./icons.svg","./logo.webp","./logo2.webp","./manifest.json","./talaei-lion-gold.png","./talaei-lion-white.png","./talaei-lion.png","./user_uploaded_logo.png","./white.webp"];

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
