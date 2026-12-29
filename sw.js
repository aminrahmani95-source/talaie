/* Talaei service worker — generated at build time. Do not edit by hand. */
const CACHE = 'talaie-shell-5750652cbd2a';
const PRECACHE = ["./","./apple-touch-icon.png","./assets/Button-BlTBdMGN.js","./assets/CeoMasterRegistry-CuIL6BfZ.js","./assets/ClientErrorsPanel-kS_H7o6a.js","./assets/ClientReferralLetter-BhmVZFoO.js","./assets/ContinuationPhaseModal-CvfGSo3n.js","./assets/ContinuePickerModal-D-o2fvjo.js","./assets/CoordinatorWarehouseView-BopeFy75.js","./assets/EmptyState-D1Cu6Fyz.js","./assets/FailedOperationsModal-D9xE-aWb.js","./assets/HandoverCertificateModal-DcKdgmRb.js","./assets/InstallationReportModal-DqyJPi-a.js","./assets/InstallationReportsExportModal-CnJyiqI2.js","./assets/IssuesDesk-Dp7-Sd9u.js","./assets/LeaveRequestsManager-8BtxcpnP.js","./assets/MaterialCenter-DiaBuvnH.js","./assets/MaterialRequestModal-qlIB7oyy.js","./assets/MeasurementDashboard-DJRbkqW1.js","./assets/MonthPlanner-DxhDtKN_.js","./assets/OperationsControlCenter-1XStoPiV.js","./assets/OverflowMenu-C_NiS6ME.js","./assets/PageHeader-qYRl5m8L.js","./assets/PendingOperationsModal-BA0Kb5LT.js","./assets/PersonnelEvaluationModal-BM4exd8u.js","./assets/Portal-LAJJUenz.js","./assets/PreInstallationModal-B75EQtEe.js","./assets/ProductCountsInput-BDcDtLmm.js","./assets/ProjectDetailReport-_0KAkoI_.js","./assets/ProjectDossierModal-B6kMOS0g.js","./assets/ProjectFormModal-BwpLzatj.js","./assets/ProjectManagerSheet-DCFSl-Im.js","./assets/ProjectPassportPrint-obNIQNO1.js","./assets/ProjectsHub-CVX6O76r.js","./assets/ProposalViewerModal-BJNkY7Jg.js","./assets/QcDesk-ws2eantZ.js","./assets/ReferralLettersList-cEnIXA3_.js","./assets/ReportStuckModal-DWxPYBMp.js","./assets/SalesPortal-DH7eoi6g.js","./assets/ScheduleDaysPicker-DzI4XPwa.js","./assets/SegmentedControl-BDOcW5_A.js","./assets/SettingsView-BT08fj5F.js","./assets/SignaturePad-BR5W5E-T.js","./assets/StatTile-BzWXfaFy.js","./assets/StuckProjectsDesk-C3QKViWg.js","./assets/TabBar-B2iZ_rmM.js","./assets/TechniciansManager-Be1kowYX.js","./assets/TicketCenter-BQBY7ZaE.js","./assets/TicketModal-DTdNilXV.js","./assets/TicketsLettersHub-ZJHjlZat.js","./assets/ToolChecklistDrawer-CgRB1GC6.js","./assets/Vazirmatn-Bold-_OhAJEdh.woff2","./assets/Vazirmatn-ExtraBold-DCjt2qDm.woff2","./assets/Vazirmatn-Medium-D86t5Axy.woff2","./assets/Vazirmatn-Regular-CtGL0YI-.woff2","./assets/WarehouseDesk-BnzTZGzy.js","./assets/WarehouseStageBadge-BU0ksD2X.js","./assets/backup-N46-P7wJ.js","./assets/capacity-Lc6xJwsR.js","./assets/coordinatorScope-nCL4YLvd.js","./assets/index-BZUdsNxv.js","./assets/index-D7iSzk9j.css","./assets/jalali-DuJfGmYl.js","./assets/multiDay-DHAWPrFg.js","./assets/nextStep-BeQqAgkf.js","./assets/offlineQueue-CEwBVTJs.js","./assets/productCounts-Cn_X4wLF.js","./assets/projectFilters-B5kcod4o.js","./assets/qcWorkflow-DEJ7VzX1.js","./assets/reportExport-CMkfcWKJ.js","./assets/rolldown-runtime-COiEfhsA.js","./assets/talaei-lion-gold-CJjLNXVc.png","./assets/talaei-lion-white-CYJkoG80.png","./assets/technicianName-DUTmhJF6.js","./assets/ui-Bh4bSMEy.js","./assets/vendor-icons-KAmaDp4r.js","./assets/vendor-react-TO3cgmuO.js","./assets/vendor-supabase-DYU8GAka.js","./assets/warehouseHistory-Dhzc184Z.js","./assets/xlsxReports-b_Ycpj_D.js","./badge-96.png","./black.webp","./favicon-16x16.png","./favicon-32x32.png","./favicon.svg","./fonts/Vazirmatn-Bold.woff2","./fonts/Vazirmatn-ExtraBold.woff2","./fonts/Vazirmatn-Medium.woff2","./fonts/Vazirmatn-Regular.woff2","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./icons.svg","./logo.webp","./logo2.webp","./manifest.json","./talaei-lion-gold.png","./talaei-lion-white.png","./talaei-lion.png","./user_uploaded_logo.png","./white.webp"];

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
