/* Talaei service worker — generated at build time. Do not edit by hand. */
const CACHE = 'talaie-shell-4b5eaeb91360';
const PRECACHE = ["./","./apple-touch-icon.png","./assets/Button-CGnWAKKH.js","./assets/CeoCalendarView-BKoFgw_2.js","./assets/CeoClientReportModal-CHaeMcZZ.js","./assets/CeoExecutiveHome-53gCD9SB.js","./assets/CeoInsightsView-DZ8HtJIH.js","./assets/CeoMasterRegistry-B01j3ptW.js","./assets/CeoProjectsArchive-DS6-bhsp.js","./assets/ClientErrorsPanel-DRMPkiq4.js","./assets/ClientReferralLetter-CkKSu2nV.js","./assets/ContinuationPhaseModal-Dcv5BEYZ.js","./assets/ContinuePickerModal-BcS6IxRD.js","./assets/CoordinatorWarehouseView-DVWw-pn6.js","./assets/EmptyState-B9EmbXoS.js","./assets/FailedOperationsModal-BDSqHod1.js","./assets/HandoverCertificateModal-QQ9OdnEv.js","./assets/InstallationReportModal-2xrAGp1U.js","./assets/InstallationReportsExportModal-CmGbB0S_.js","./assets/IssuesDesk-jI30D9h3.js","./assets/LeaveRequestsManager-vXUAtzQM.js","./assets/MaterialCenter-84wdQNPG.js","./assets/MaterialRequestModal-DQcFJuZK.js","./assets/MeasurementDashboard-C6HlJhuE.js","./assets/MonthPlanner-C3MnVr9P.js","./assets/OperationsControlCenter-CkzWD356.js","./assets/OverflowMenu-C6S5FnGd.js","./assets/PageHeader-qYRl5m8L.js","./assets/PendingOperationsModal-BXY8TPLW.js","./assets/PersonnelEvaluationModal-CI6iM2xo.js","./assets/Portal-LAJJUenz.js","./assets/PreInstallationModal-DWFTbp9-.js","./assets/ProductCountsInput-D1HlbKBa.js","./assets/ProjectDetailReport-DwXPmJZ1.js","./assets/ProjectDossierModal-D9oP9Tl3.js","./assets/ProjectFormModal-kAlrNpW2.js","./assets/ProjectManagerSheet-DFCvkstW.js","./assets/ProjectPassportPrint-DPAbRmEh.js","./assets/ProjectsHub-DNruFgvN.js","./assets/ProposalViewerModal-GNDPfm4U.js","./assets/QcDesk-DwZ-r2Lw.js","./assets/ReferralLettersList-BZTrbNns.js","./assets/ReportStuckModal-zhLxL0Py.js","./assets/SalesPortal-BcuB-yEc.js","./assets/ScheduleDaysPicker-CNlGfeXw.js","./assets/SegmentedControl-BDOcW5_A.js","./assets/SettingsView-DxYPmpJv.js","./assets/SignaturePad-CpbaodHn.js","./assets/StatTile-BzWXfaFy.js","./assets/StuckProjectsDesk-BmQvK-Ro.js","./assets/TabBar-B2iZ_rmM.js","./assets/TechniciansManager-DeoXZJnS.js","./assets/TicketCenter-DGeaaUsF.js","./assets/TicketModal-BhjYLHpA.js","./assets/TicketsLettersHub-C5pVIFuu.js","./assets/ToolChecklistDrawer-BoFt6Pt4.js","./assets/Vazirmatn-Bold-_OhAJEdh.woff2","./assets/Vazirmatn-ExtraBold-DCjt2qDm.woff2","./assets/Vazirmatn-Medium-D86t5Axy.woff2","./assets/Vazirmatn-Regular-CtGL0YI-.woff2","./assets/WarehouseDesk-DZZ9vzOH.js","./assets/WarehouseStageBadge-DqkcOxlD.js","./assets/backup-N46-P7wJ.js","./assets/capacity-BJjI7Fdv.js","./assets/ceoExecutive-BPtAlHH2.js","./assets/coordinatorScope-nCL4YLvd.js","./assets/executiveAnalytics-CTECDA00.js","./assets/index-4D5Bla9m.js","./assets/index-DtyAwDLp.css","./assets/jalali-DuJfGmYl.js","./assets/multiDay-nu_XTZpn.js","./assets/nextStep-B0xwZSgH.js","./assets/offlineQueue-CEwBVTJs.js","./assets/productCounts-Cn_X4wLF.js","./assets/projectFilters-DxoHQvjT.js","./assets/qcWorkflow-DEJ7VzX1.js","./assets/reportExport-CMkfcWKJ.js","./assets/rolldown-runtime-COiEfhsA.js","./assets/talaei-lion-gold-CJjLNXVc.png","./assets/talaei-lion-white-CYJkoG80.png","./assets/technicianName-DUTmhJF6.js","./assets/ui-BPGct8J3.js","./assets/vendor-icons-EJ5KjaBr.js","./assets/vendor-react-TO3cgmuO.js","./assets/vendor-supabase-DYU8GAka.js","./assets/warehouseHistory-B5f4lNPH.js","./assets/xlsxReports-Dd-lGQ20.js","./badge-96.png","./black.webp","./favicon-16x16.png","./favicon-32x32.png","./favicon.svg","./fonts/Vazirmatn-Bold.woff2","./fonts/Vazirmatn-ExtraBold.woff2","./fonts/Vazirmatn-Medium.woff2","./fonts/Vazirmatn-Regular.woff2","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./icons.svg","./logo.webp","./logo2.webp","./manifest.json","./talaei-lion-gold.png","./talaei-lion-white.png","./talaei-lion.png","./user_uploaded_logo.png","./white.webp"];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then(async (cache) => {
      // Ensure core shell './' is cached first (fail install if core shell itself fails so we don't replace a working cache)
      await cache.add(new Request('./', { cache: 'reload' }));
      // Precache remaining chunks in small batches of 4 so slow 3G connections don't choke
      const rest = PRECACHE.filter((u) => u !== './');
      for (let i = 0; i < rest.length; i += 4) {
        await Promise.all(
          rest.slice(i, i + 4).map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined))
        );
      }
    })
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

  // Pages: network first (always fresh after a deploy), cached shell when offline, slow, or HTTP 4xx/5xx error.
  if (req.mode === 'navigate') {
    event.respondWith(
      Promise.race([fetch(req), timeout(5000)])
        .then((res) => {
          if (!res || !res.ok) {
            throw new Error('non-ok-navigation-' + (res ? res.status : 0));
          }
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
