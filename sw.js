/* Talaei service worker — generated at build time. Do not edit by hand. */
const CACHE = 'talaie-shell-518a9fbd33d2';
const PRECACHE = ["./","./apple-touch-icon.png","./assets/Button-BAMLV5wE.js","./assets/CeoMasterRegistry-BETopEHd.js","./assets/ClientErrorsPanel-DDawkE78.js","./assets/ClientReferralLetter-SDPEjGq_.js","./assets/ContinuationPhaseModal-D8I-IR3q.js","./assets/ContinuePickerModal-BGcPAX-o.js","./assets/CoordinatorWarehouseView-0lbga63g.js","./assets/EmptyState-XHBryQfn.js","./assets/FailedOperationsModal-BDxywoNu.js","./assets/HandoverCertificateModal-C3kpAnVj.js","./assets/InstallationReportModal-sa3DdRI6.js","./assets/InstallationReportsExportModal-fRxdV7lK.js","./assets/IssuesDesk-BllbHUFO.js","./assets/MaterialCenter-BTREUkYZ.js","./assets/MaterialRequestModal-DH8jheBj.js","./assets/MeasurementDashboard-DnohafO7.js","./assets/MonthPlanner-CORtSSot.js","./assets/OperationsControlCenter-DPLL66rT.js","./assets/OverflowMenu-Bk2UQQUz.js","./assets/PageHeader-qYRl5m8L.js","./assets/PendingOperationsModal-CZ-dId1S.js","./assets/PersonnelEvaluationModal-CitK-1sU.js","./assets/Portal-LAJJUenz.js","./assets/PreInstallationModal-iZgkkIQf.js","./assets/ProductCountsInput-DipiTlpd.js","./assets/ProjectDetailReport-BHkWB1bb.js","./assets/ProjectDossierModal-Cil6UrLx.js","./assets/ProjectFormModal-DvTi8Jk2.js","./assets/ProjectManagerSheet-Byn9tKBc.js","./assets/ProjectPassportPrint-BOoLaREd.js","./assets/ProjectsHub-jymCTNbO.js","./assets/ProposalViewerModal-BOZwEfOP.js","./assets/QcDesk-CSivG-Qo.js","./assets/ReferralLettersList-DZ_cb4Qh.js","./assets/ReportStuckModal-CDP1Ruda.js","./assets/SalesPortal-CKcN3j7F.js","./assets/ScheduleDaysPicker-DhvWgV3f.js","./assets/SegmentedControl-BDOcW5_A.js","./assets/SettingsView-CQlvsqJL.js","./assets/SignaturePad-Cq7QR6N6.js","./assets/StatTile-BzWXfaFy.js","./assets/StuckProjectsDesk-DRM6YI5H.js","./assets/TabBar-B2iZ_rmM.js","./assets/TechniciansManager-C9IN100d.js","./assets/TicketCenter-BIqwUege.js","./assets/TicketModal-BIKgoh7S.js","./assets/TicketsLettersHub-CboqWzpd.js","./assets/ToolChecklistDrawer-CbQF6GIJ.js","./assets/Vazirmatn-Bold-_OhAJEdh.woff2","./assets/Vazirmatn-ExtraBold-DCjt2qDm.woff2","./assets/Vazirmatn-Medium-D86t5Axy.woff2","./assets/Vazirmatn-Regular-CtGL0YI-.woff2","./assets/WarehouseDesk-BjCMEhbj.js","./assets/WarehouseStageBadge-AA83b-FZ.js","./assets/backup-N46-P7wJ.js","./assets/capacity-Cv1ceez8.js","./assets/coordinatorScope-Be7_hqjU.js","./assets/heic-to-D_6jDjAg.js","./assets/index-AOTHHNa1.css","./assets/index-wtY3YE1S.js","./assets/jalali-DuJfGmYl.js","./assets/multiDay-DHAWPrFg.js","./assets/nextStep-Bn_hL3eD.js","./assets/offlineQueue-r8ejEr1O.js","./assets/productCounts-Cn_X4wLF.js","./assets/projectFilters-C_nmPKOT.js","./assets/qcWorkflow-BMg8aIML.js","./assets/reportExport-CMkfcWKJ.js","./assets/rolldown-runtime-COiEfhsA.js","./assets/talaei-lion-gold-CJjLNXVc.png","./assets/talaei-lion-white-CYJkoG80.png","./assets/technicianName-DUTmhJF6.js","./assets/ui-B_d-yg7i.js","./assets/vendor-icons-eGjYSLJx.js","./assets/vendor-react-TO3cgmuO.js","./assets/vendor-supabase-DtuMx0jC.js","./assets/warehouseHistory-Bc6fb3XH.js","./assets/xlsxReports-DMqDKFz6.js","./badge-96.png","./black.webp","./favicon-16x16.png","./favicon-32x32.png","./favicon.svg","./fonts/Vazirmatn-Bold.woff2","./fonts/Vazirmatn-ExtraBold.woff2","./fonts/Vazirmatn-Medium.woff2","./fonts/Vazirmatn-Regular.woff2","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./icons.svg","./logo.webp","./logo2.webp","./manifest.json","./talaei-lion-gold.png","./talaei-lion-white.png","./talaei-lion.png","./user_uploaded_logo.png","./white.webp"];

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
