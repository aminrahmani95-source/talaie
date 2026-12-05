/* Talaei service worker — generated at build time. Do not edit by hand. */
const CACHE = 'talaie-shell-f11d5df3f661';
const PRECACHE = ["./","./apple-touch-icon.png","./assets/Button-Dkjb_PKu.js","./assets/CeoMasterRegistry-FcF6itk9.js","./assets/ContinuationPhaseModal-CiDA16lI.js","./assets/CoordinatorWarehouseView-B2pFXs-W.js","./assets/DailyLogModal-BennplNo.js","./assets/EmptyState-BtmZjeLq.js","./assets/FailedOperationsModal-CHQZ_4_x.js","./assets/HandoverCertificateModal-DDmihfK6.js","./assets/IssuesDesk-6TuEEnNh.js","./assets/MaterialCenter-CeKG_NsA.js","./assets/MaterialRequestModal-B1hxtBbM.js","./assets/MeasurementDashboard-CfNa5UPz.js","./assets/MonthPlanner-BcSREdrW.js","./assets/OperationsControlCenter-Blwnrqay.js","./assets/PageHeader-BybD3Ela.js","./assets/PendingOperationsModal-B38ww-uC.js","./assets/PersonnelEvaluationModal-CxCxKoMQ.js","./assets/PreInstallationModal-Dw8khwvE.js","./assets/ProductCountsInput-CKg-WIKB.js","./assets/ProjectDossierModal-Dc3yoxsb.js","./assets/ProjectFormModal-Bo2YIu8v.js","./assets/ProjectManagerSheet-jd7yJyLs.js","./assets/ProjectPassportPrint-MkcPsJyB.js","./assets/ProjectsHub-D7qEl8BD.js","./assets/ProposalViewerModal-CzIzYmZU.js","./assets/QcDesk-Cw79YY1E.js","./assets/ReportCompletionModal-CvRIaUmm.js","./assets/ReportStuckModal-Cq87ni4P.js","./assets/SalesPortal-DwTdCGDN.js","./assets/ScheduleDaysPicker-Czn_3ZgF.js","./assets/SegmentedControl-BDOcW5_A.js","./assets/SettingsView-CTlDNl61.js","./assets/StuckProjectsDesk-j4vp1ZAS.js","./assets/TechniciansManager-hiR1glzD.js","./assets/TicketCenter-BNmsu67u.js","./assets/TicketModal-Cx73d1o5.js","./assets/Toast-lcOre1Gi.js","./assets/ToolChecklistDrawer-CSH3_UZq.js","./assets/Vazirmatn-Bold-_OhAJEdh.woff2","./assets/Vazirmatn-ExtraBold-DCjt2qDm.woff2","./assets/Vazirmatn-Medium-D86t5Axy.woff2","./assets/Vazirmatn-Regular-CtGL0YI-.woff2","./assets/WarehouseDesk-BPBWvQAv.js","./assets/WarehouseStageBadge-C90qYMZF.js","./assets/backup-N46-P7wJ.js","./assets/capacity-Cv1ceez8.js","./assets/confetti.module-CAXNRs-2.js","./assets/coordinatorScope-CdPga4iG.js","./assets/heic-to-D_6jDjAg.js","./assets/index-BWqafZF_.css","./assets/index-_FuCRdHF.js","./assets/jalali-DuJfGmYl.js","./assets/multiDay-DHAWPrFg.js","./assets/navCounts-DvESHdRt.js","./assets/nextStep-CztXLJlf.js","./assets/offlineQueue-FWFH3SJj.js","./assets/planProgress-Ctq-_xCP.js","./assets/preload-helper-CRzLMJPS.js","./assets/productCounts-Cn_X4wLF.js","./assets/qcWorkflow-LNzNZCGE.js","./assets/rolldown-runtime-COiEfhsA.js","./assets/salesCapacity-fhxlrviu.js","./assets/sla-Chs2xu3a.js","./assets/supabase-B0d8bF6Z.js","./assets/talaei-lion-gold-CJjLNXVc.png","./assets/talaei-lion-white-CYJkoG80.png","./assets/technicianName-DUTmhJF6.js","./assets/ui-c8xj0XKx.js","./assets/useToday-RqTGufnz.js","./assets/vendor-icons-Mn11Y5FO.js","./assets/vendor-react-TO3cgmuO.js","./assets/vendor-supabase-DtuMx0jC.js","./assets/warehouseHistory-CmxA5JwT.js","./assets/xlsxReports-Bg3JYi7p.js","./badge-96.png","./black.webp","./favicon-16x16.png","./favicon-32x32.png","./favicon.svg","./fonts/Vazirmatn-Bold.woff2","./fonts/Vazirmatn-ExtraBold.woff2","./fonts/Vazirmatn-Medium.woff2","./fonts/Vazirmatn-Regular.woff2","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./icons.svg","./logo.webp","./logo2.webp","./manifest.json","./talaei-lion-gold.png","./talaei-lion-white.png","./talaei-lion.png","./user_uploaded_logo.png","./white.webp"];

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
