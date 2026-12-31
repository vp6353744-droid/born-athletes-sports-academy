(() => {
  const APP_VERSION = "1.0.96";
  const STORAGE_SESSION_KEY = "born_athletes_session_v72";


  const STORAGE_ADMIN_LAYOUT_KEY = "born_athletes_admin_layout_v72";
  const STORAGE_COACH_LAYOUT_KEY = "born_athletes_coach_layout_v72";
  const STORAGE_ADMIN_TRASH_KEY = "born_athletes_admin_trash_v72";
  const STORAGE_COACH_TRASH_KEY = "born_athletes_coach_trash_v72";
  const STORAGE_ADMIN_ALERTS_SEEN_KEY = "born_athletes_admin_alerts_seen_v72";

  const FIREBASE_CONFIG = {
    apiKey: "AIzaSyAUwX-8HmcLP5Bk3mh9Y0o_rTf1wiuKHzg",
    authDomain: "born-athletes-sports-aca-60109.firebaseapp.com",
    projectId: "born-athletes-sports-aca-60109",
    storageBucket: "born-athletes-sports-aca-60109.firebasestorage.app",
    messagingSenderId: "636661290497",
    appId: "1:636661290497:web:4d1e41e57f7b2d09cb1200"
  };

  const DEFAULT_ADMIN_ICONS = [
    { id: "adminSessions", label: "Live Sessions", emoji: "⏱️", color: "#0f766e" },
    { id: "adminAttendance", label: "Attendance", emoji: "✅", color: "#2563eb" },
    { id: "adminCoachAddRemove", label: "Coach Add & Remove", emoji: "🏃", color: "#7c3aed" },
    { id: "adminAddAdmin", label: "Add Admin", emoji: "🛡️", color: "#9333ea" },
    { id: "adminStudentList", label: "Student Add & Remove", emoji: "🎓", color: "#0284c7" },
    { id: "adminStudentPickupDrop", label: "Pickup & Drop Log", emoji: "🕒", color: "#0891b2" },
    { id: "adminCoachList", label: "Coaches", emoji: "📋", color: "#6d28d9" },
    { id: "adminFees", label: "Fees & Dues", emoji: "💳", color: "#0d9488" },
    { id: "adminEquipment", label: "Equipment", emoji: "🏀", color: "#ea580c" },
    { id: "adminEvents", label: "Schedule & Camps", emoji: "📅", color: "#4f46e5" },
    { id: "adminLeave", label: "Leave Requests", emoji: "📝", color: "#be123c" },
    { id: "adminHistory", label: "History", emoji: "🗂️", color: "#334155" },
    { id: "adminLocation", label: "Location", emoji: "📍", color: "#059669" },
    { id: "adminUsers", label: "Users & Roles", emoji: "👥", color: "#b45309" },
    { id: "adminSettings", label: "Settings", emoji: "⚙️", color: "#1e293b" }
  ];

  const DEFAULT_COACH_ICONS = [
    { id: "coachCheckIn", label: "Check-In / Out", emoji: "📍", color: "#0f766e" },
    { id: "coachSessions", label: "My Sessions", emoji: "⏱️", color: "#2563eb" },
    { id: "coachStudents", label: "My Students", emoji: "🎓", color: "#7c3aed" },
    { id: "coachHistory", label: "My History", emoji: "🗂️", color: "#334155" },
    { id: "coachSettings", label: "Settings", emoji: "⚙️", color: "#1e293b" }
  ];

  const PAGE_SLOTS_BY_SIZE = {
    compact: 12,
    medium: 9,
    large: 6
  };

  let db = null;
  let currentUser = null;
  let activeRoleView = null;
  let editMode = { admin: false, coach: false };
  let currentPage = { admin: 0, coach: 0 };
  let editingTarget = null;
  let trashRole = null;
  let dragState = null;
  let isRecordingAttendance = false;
  let lastAttendanceSubmitAt = 0;
  let recentAttendanceCache = [];

  const $ = (id) => document.getElementById(id);

      let currentActiveScreenId = "welcomeScreen";
  let isHandlingPopState = false;

  function resolveScreensMap() {
    return {
      welcomeScreen: $("welcomeScreen"),
      loginScreen: $("loginScreen"),
      adminScreen: $("adminScreen"),
      coachScreen: $("coachScreen"),
      featureScreen: $("featureScreen")
    };
  }

  function applyScreenVisibility(screenId) {
    currentActiveScreenId = screenId;
    const map = resolveScreensMap();
    Object.entries(map).forEach(([id, sec]) => {
      if (!sec) return;
      if (id === screenId) {
        sec.classList.remove("hidden");
        sec.style.display = "";
      } else {
        sec.classList.add("hidden");
      }
    });
  }

  function pushAppState(screenId, extra = {}) {
    try {
      const targetHash = "#" + screenId;
      window.history.pushState({ baScreen: screenId, baApp: true, ...extra }, "", targetHash);
    } catch (_) {
      try { window.location.hash = "#" + screenId; } catch (_) {}
    }
  }

  function ensureSiteStayGuard(screenId) {
    try {
      const targetHash = "#" + screenId;
      window.history.replaceState({ baScreen: screenId, baApp: true, baAnchor: true }, "", targetHash);
      window.history.pushState({ baScreen: screenId, baApp: true, baGuard: true }, "", targetHash);
      window.history.pushState({ baScreen: screenId, baApp: true, baGuard2: true }, "", targetHash);
    } catch (_) {
      try { window.location.hash = "#" + screenId; } catch (_) {}
    }
  }

  function showScreen(screenId) {
    const prevScreen = currentActiveScreenId;
    applyScreenVisibility(screenId);
    if (!isHandlingPopState && prevScreen !== screenId) {
      pushAppState(screenId);
    }
  }

  function getRoleHomeScreen() {
    if (!currentUser) return null;
    return currentUser.role === "admin" ? "adminScreen" : "coachScreen";
  }

  function handleBrowserBackButton(eventState) {
    isHandlingPopState = true;
    try {
      const homeScreen = getRoleHomeScreen();

      if (currentActiveScreenId === "featureScreen") {
        const dest = homeScreen || (activeRoleView === "coach" ? "coachScreen" : "adminScreen");
        if (dest === "adminScreen" && currentUser?.role === "admin") {
          try { renderLauncher("admin"); refreshAdminAlertBadge(); } catch (_) {}
        } else if (dest === "coachScreen" && currentUser) {
          try { renderLauncher("coach"); } catch (_) {}
        }
        applyScreenVisibility(dest);
        ensureSiteStayGuard(dest);
        return;
      }

      if (homeScreen) {
        if (homeScreen === "adminScreen") {
          try { renderLauncher("admin"); refreshAdminAlertBadge(); } catch (_) {}
        } else {
          try { renderLauncher("coach"); } catch (_) {}
        }
        applyScreenVisibility(homeScreen);
        ensureSiteStayGuard(homeScreen);
        return;
      }

      if (currentActiveScreenId === "loginScreen") {
        applyScreenVisibility("welcomeScreen");
        ensureSiteStayGuard("welcomeScreen");
        return;
      }

      applyScreenVisibility("welcomeScreen");
      ensureSiteStayGuard("welcomeScreen");
    } finally {
      isHandlingPopState = false;
    }
  }

  ensureSiteStayGuard("welcomeScreen");

  window.addEventListener("popstate", (ev) => {
    handleBrowserBackButton(ev?.state || null);
  });

  window.addEventListener("hashchange", () => {
    if (!isHandlingPopState) {
      handleBrowserBackButton(window.history.state || null);
    }
  });

  function initFirebase() {
    try {
      if (typeof firebase === "undefined" || !firebase || !Array.isArray(firebase.apps)) {
        return false;
      }
      if (!firebase.apps.length) {
        firebase.initializeApp(FIREBASE_CONFIG);
      }
      db = firebase.firestore();
      return true;
    } catch (_) {
      return false;
    }
  }

  async function ensureDefaultAdmin() {
    if (!db) return null;
    const defaultAdmin = {
      username: "admin.bornathletes",
      name: "Born Athletes Admin",
      academyName: "Born Athletes Sports Academy For Special Needs Children",
      role: "admin",
      password: "admin123",
      active: true
    };
    try {
      const adminRef = db.collection("ba_users").doc("admin.bornathletes");
      const snap = await adminRef.get();
      if (!snap.exists) {
        await adminRef.set(defaultAdmin);
        return defaultAdmin;
      }
      return { ...defaultAdmin, ...snap.data(), active: snap.data().active !== false };
    } catch (_) {
      return null;
    }
  }

  async function ensureDefaultConfig() {
    if (!db) return;
    try {
      const cfgRef = db.collection("ba_config").doc("academy");
      const cfgSnap = await cfgRef.get();
      if (!cfgSnap.exists) {
        await cfgRef.set({
          academyName: "Born Athletes Sports Academy For Special Needs Children",
          centerLat: null,
          centerLng: null,
          radiusMeters: 50,
          checkInLive: false
        });
      }
    } catch (_) {}
  }

  function getDefaultLayout(role) {
    const items = (role === "admin" ? DEFAULT_ADMIN_ICONS : DEFAULT_COACH_ICONS).map((x) => ({ ...x }));
    return {
      iconSize: "medium",
      pages: [items]
    };
  }

  function pruneEmptyPages(layout, keepActivePage = -1) {
    const cleaned = [];
    layout.pages.forEach((p, idx) => {
      const hasItems = Array.isArray(p) && p.length > 0;
      if (hasItems || idx === 0 || idx === keepActivePage) {
        cleaned.push(Array.isArray(p) ? p : []);
      }
    });
    if (!cleaned.length) cleaned.push([]);
    layout.pages = cleaned;
    return layout;
  }

  function getLayout(role) {
    const key = role === "admin" ? STORAGE_ADMIN_LAYOUT_KEY : STORAGE_COACH_LAYOUT_KEY;
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || "null");
      if (parsed && Array.isArray(parsed.pages) && parsed.pages.length) {
        const layout = {
          iconSize: ["compact", "medium", "large"].includes(parsed.iconSize) ? parsed.iconSize : "medium",
          pages: parsed.pages.map((p) => (Array.isArray(p) ? p : []))
        };
        const removedIds = new Set(["adminAlerts", "coachHandover", "coachStudentPickupDrop", "coachEquipment", "coachEvents", "coachLeave"]);
        layout.pages = layout.pages.map((p) => p.filter((it) => it && !removedIds.has(it.id)));
        return pruneEmptyPages(layout);
      }
    } catch (_) {}
    return getDefaultLayout(role);
  }

  function saveLayout(role, layout, keepActivePage = -1) {
    pruneEmptyPages(layout, keepActivePage);
    const key = role === "admin" ? STORAGE_ADMIN_LAYOUT_KEY : STORAGE_COACH_LAYOUT_KEY;
    localStorage.setItem(key, JSON.stringify(layout));
  }

  function getTrash(role) {
    const key = role === "admin" ? STORAGE_ADMIN_TRASH_KEY : STORAGE_COACH_TRASH_KEY;
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveTrash(role, list) {
    const key = role === "admin" ? STORAGE_ADMIN_TRASH_KEY : STORAGE_COACH_TRASH_KEY;
    localStorage.setItem(key, JSON.stringify(list));
    updateTrashBadge(role);
  }

  function updateTrashBadge(role) {
    const count = getTrash(role).length;
    const el = role === "admin" ? $("adminTrashCount") : $("coachTrashCount");
    if (el) el.textContent = String(count);
  }

  function openTrashModal(role) {
    trashRole = role;
    renderTrashList();
    if ($("trashModal")) $("trashModal").classList.remove("hidden");
  }

  function closeTrashModal() {
    trashRole = null;
    if ($("trashModal")) $("trashModal").classList.add("hidden");
  }

  function renderTrashList() {
    const listEl = $("trashList");
    if (!listEl || !trashRole) return;
    const trash = getTrash(trashRole);
    listEl.innerHTML = "";

    if (!trash.length) {
      listEl.innerHTML = `<p class="muted">Trash Bin is empty.</p>`;
      return;
    }

    trash.forEach((entry, idx) => {
      const row = document.createElement("div");
      row.className = "trash-item";

      const info = document.createElement("div");
      info.innerHTML = `<strong>Empty Page #${(entry.pageNumber || idx + 1)}</strong><div class="muted">Removed extra page</div>`;

      const restoreBtn = document.createElement("button");
      restoreBtn.type = "button";
      restoreBtn.className = "btn btn-primary btn-sm";
      restoreBtn.textContent = "Restore";
      restoreBtn.addEventListener("click", () => restoreFromTrash(trashRole, idx));

      row.appendChild(info);
      row.appendChild(restoreBtn);
      listEl.appendChild(row);
    });
  }

  function restoreFromTrash(role, trashIdx) {
    const trash = getTrash(role);
    const entry = trash[trashIdx];
    if (!entry) return;

    const layout = getLayout(role);
    layout.pages.push([]);
    saveLayout(role, layout, layout.pages.length - 1);
    currentPage[role] = layout.pages.length - 1;

    trash.splice(trashIdx, 1);
    saveTrash(role, trash);
    renderLauncher(role);
    renderTrashList();
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function calculateDistanceMeters(lat1, lng1, lat2, lng2) {
    const toRad = (v) => (v * Math.PI) / 180;
    const R = 6371000;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c);
  }

  function getCurrentGpsPosition() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("Geolocation is not supported on this device."));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          resolve({
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
            accuracy: Math.round(pos.coords.accuracy || 0)
          });
        },
        (err) => reject(new Error(err?.message || "Unable to read GPS location.")),
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
      );
    });
  }

  async function fetchAcademyConfig() {
    if (!db && !initFirebase()) return null;
    try {
      const snap = await db.collection("ba_config").doc("academy").get();
      return snap.exists ? snap.data() : null;
    } catch (_) {
      return null;
    }
  }

  function renderLocationModule(bodyEl) {
    bodyEl.innerHTML = `
      <h3>Academy Geofence Location (<code>ba_config/academy</code>)</h3>
      <p class="muted mt-1">Set academy center GPS coordinates, allowed radius (meters), and live check-in status.</p>
      <div id="currentConfigBox" class="gps-summary mt-3"><p class="muted">Loading academy location config...</p></div>
      <form id="locationConfigForm" class="mt-3">
        <div class="form-grid-2">
          <div class="field">
            <label for="centerLatInput">Center Latitude</label>
            <input id="centerLatInput" type="number" step="any" placeholder="23.022505" />
          </div>
          <div class="field">
            <label for="centerLngInput">Center Longitude</label>
            <input id="centerLngInput" type="number" step="any" placeholder="72.571362" />
          </div>
          <div class="field">
            <label for="radiusMetersInput">Geofence Radius (meters)</label>
            <input id="radiusMetersInput" type="number" min="10" max="5000" value="50" />
          </div>
        </div>
        <label class="checkbox-row mt-3">
          <input id="checkInLiveToggle" type="checkbox" checked />
          <span>Enable Coach Check-In / Out</span>
        </label>
        <div class="row mt-3">
          <button id="captureCurrentGpsBtn" type="button" class="btn btn-outline btn-sm">Use My Current GPS</button>
          <button id="saveLocationBtn" type="submit" class="btn btn-primary btn-sm">Save Location</button>
        </div>
        <p id="locationModuleStatus" class="status-text mt-2"></p>
      </form>
    `;

    const statusEl = $("locationModuleStatus");

  
  async function autoCheckUpdateBanner() {
    try {
      const cfg = await fetchAcademyConfig();
      const cloudVer = String(cfg?.latestAppVersion || "").trim();
      if (!cloudVer || compareSemver(cloudVer, APP_VERSION) <= 0) return;
      const apkUrl = String(cfg?.latestApkUrl || LATEST_APK_DOWNLOAD_URL).trim();
      if (document.getElementById("globalUpdateBanner")) return;
      const banner = document.createElement("div");
      banner.id = "globalUpdateBanner";
      banner.className = "gps-summary mt-2";
      banner.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:10px;background:#fef3c7;border:1px solid #f59e0b;color:#78350f;padding:10px 12px;border-radius:10px;";
      banner.innerHTML = `
        <div><strong>App Update v${escapeHtml(cloudVer)} Available!</strong><div class="muted" style="color:#92400e;">Install directly without uninstalling old app.</div></div>
        <a href="${escapeHtml(apkUrl)}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">Update Now</a>
      `;
      const root = document.getElementById("appRoot");
      if (root) root.insertBefore(banner, root.firstChild);
    } catch (_) {}
  }

  (async () => {
      const cfg = await fetchAcademyConfig();
      const box = $("currentConfigBox");
      if (cfg) {
        if ($("centerLatInput")) $("centerLatInput").value = cfg.centerLat ?? "";
        if ($("centerLngInput")) $("centerLngInput").value = cfg.centerLng ?? "";
        if ($("radiusMetersInput")) $("radiusMetersInput").value = cfg.radiusMeters ?? 50;
        if ($("checkInLiveToggle")) $("checkInLiveToggle").checked = cfg.checkInLive !== false;
        if (box) {
          const hasCoords = typeof cfg.centerLat === "number" && typeof cfg.centerLng === "number";
          box.innerHTML = hasCoords
            ? `<strong>Configured Geofence:</strong> Lat <code>${cfg.centerLat}</code>, Lng <code>${cfg.centerLng}</code> • Radius: <strong>${cfg.radiusMeters || 50}m</strong> • Status: <strong>${cfg.checkInLive !== false ? "LIVE" : "PAUSED"}</strong>`
            : `<strong>Geofence not set yet.</strong> Tap <em>Use My Current GPS</em> or enter coordinates and save.`;
        }
      }
    })();

    if ($("captureCurrentGpsBtn")) {
      $("captureCurrentGpsBtn").addEventListener("click", async () => {
        if (statusEl) statusEl.textContent = "Reading device GPS...";
        try {
          const pos = await getCurrentGpsPosition();
          if ($("centerLatInput")) $("centerLatInput").value = pos.lat;
          if ($("centerLngInput")) $("centerLngInput").value = pos.lng;
          if (statusEl) statusEl.textContent = `GPS captured (±${pos.accuracy}m). Tap Save Location to store.`;
        } catch (err) {
          if (statusEl) statusEl.textContent = err.message;
        }
      });
    }

    if ($("locationConfigForm")) {
      $("locationConfigForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const latVal = parseFloat($("centerLatInput")?.value);
        const lngVal = parseFloat($("centerLngInput")?.value);
        const radVal = parseInt($("radiusMetersInput")?.value || "50", 10);
        const isLive = !!$("checkInLiveToggle")?.checked;

        if (Number.isNaN(latVal) || Number.isNaN(lngVal)) {
          if (statusEl) statusEl.textContent = "Please enter valid latitude and longitude.";
          return;
        }
        if (Number.isNaN(radVal) || radVal < 10) {
          if (statusEl) statusEl.textContent = "Radius must be at least 10 meters.";
          return;
        }
        if (!db && !initFirebase()) {
          if (statusEl) statusEl.textContent = "Firebase unavailable.";
          return;
        }

        try {
          if (statusEl) statusEl.textContent = "Saving academy geofence...";
          await db.collection("ba_config").doc("academy").set({
            academyName: "Born Athletes Sports Academy For Special Needs Children",
            centerLat: latVal,
            centerLng: lngVal,
            radiusMeters: radVal,
            checkInLive: isLive,
            updatedAt: Date.now()
          }, { merge: true });
          if (statusEl) statusEl.textContent = "Academy geofence saved.";
          renderLocationModule(bodyEl);
        } catch (_) {
          if (statusEl) statusEl.textContent = "Failed to save location config.";
        }
      });
    }
  }

  function dedupeAttendanceList(rows) {
    const sorted = [...(rows || [])].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    const kept = [];
    for (const r of sorted) {
      const act = String(r.action || "").toLowerCase();
      const ts = Number(r.timestamp || 0);
      const isDuplicate = kept.some((existing) => {
        const exAct = String(existing.action || "").toLowerCase();
        const exTs = Number(existing.timestamp || 0);
        return exAct === act && Math.abs(exTs - ts) <= 5000;
      });
      if (!isDuplicate) {
        kept.push(r);
      }
    }
    return kept;
  }

  function mergeAttendanceRows(remoteRows, cachedRows, username) {
    const all = [...(remoteRows || []), ...(cachedRows || [])].filter(
      (r) => String(r?.username || "").toLowerCase() === String(username || "").toLowerCase()
    );
    return dedupeAttendanceList(all);
  }

  async function fetchCoachAttendanceRows(username) {
    if (!username) return [];
    let remoteRows = [];
    if (db || initFirebase()) {
      try {
        const snap = await db.collection("ba_attendance").get();
        snap.forEach((d) => {
          const data = d.data() || {};
          if (String(data.username || "").toLowerCase() === String(username).toLowerCase()) {
            remoteRows.push({ id: d.id, ...data });
          }
        });
      } catch (_) {}
    }
    return mergeAttendanceRows(remoteRows, recentAttendanceCache, username);
  }

  function renderAttendanceRowsList(rows) {
    const logEl = $("coachAttendanceLogs");
    if (!logEl) return;
    rows = dedupeAttendanceList(rows);

    if (!rows.length) {
      logEl.innerHTML = `<p class="muted">No check-in / out logs yet.</p>`;
      return;
    }

    logEl.innerHTML = "";
    rows.slice(0, 8).forEach((r) => {
      const div = document.createElement("div");
      div.className = "user-row-card";
      const timeStr = r.timestamp ? new Date(r.timestamp).toLocaleString() : "";
      div.innerHTML = `
        <div>
          <strong>${escapeHtml(String(r.action || "").toUpperCase())}</strong>
          <div class="muted">${escapeHtml(timeStr)} • Distance: ${r.distanceMeters ?? "-"}m</div>
        </div>
        <span class="pill-role ${r.withinRadius ? "pill-active" : "pill-inactive"}">${r.withinRadius ? "IN ZONE" : "OUTSIDE"}</span>
      `;
      logEl.appendChild(div);
    });
  }

  async function loadCoachAttendanceLogs() {
    if (!currentUser) return;
    const rows = await fetchCoachAttendanceRows(currentUser.username);
    recentAttendanceCache = mergeAttendanceRows(rows, recentAttendanceCache, currentUser.username);
    const dedupedCa = dedupeAttendanceList(rows);
    const latestCa = dedupedCa[0] || null;
    const isCheckedInCa = latestCa && String(latestCa.action || "").toLowerCase() === "check-in";
    const inCountCa = dedupedCa.filter((r) => String(r.action || "").toLowerCase() === "check-in").length;
    const outCountCa = dedupedCa.filter((r) => String(r.action || "").toLowerCase() === "check-out").length;
    if ($("coachAttStatusBanner")) {
      $("coachAttStatusBanner").innerHTML = `
        <div class="stat-card"><div class="muted">Current Status</div><div class="stat-value">${isCheckedInCa ? "CHECKED IN" : "CHECKED OUT"}</div></div>
        <div class="stat-card"><div class="muted">Check-Ins / Outs</div><div class="stat-value">${inCountCa} / ${outCountCa}</div></div>
        <div class="stat-card"><div class="muted">Last Activity</div><div class="stat-value">${latestCa?.timestamp ? escapeHtml(new Date(Number(latestCa.timestamp)).toLocaleTimeString()) : "-"}</div></div>
      `;
    }
    renderAttendanceRowsList(rows);
  }

  function renderCoachCheckInModule(bodyEl) {
    bodyEl.innerHTML = `
      <h3>GPS Check-In / Check-Out (<code>ba_attendance</code>)</h3>
      <p class="muted mt-1">Verify your live GPS distance against the academy geofence and record Check-In or Check-Out.</p>
      <div id="coachFenceInfo" class="gps-summary mt-3"><p class="muted">Checking geofence settings...</p></div>
      <div class="row mt-3">
        <button id="doCheckInBtn" type="button" class="btn btn-primary btn-sm">Check-In Now</button>
        <button id="doCheckOutBtn" type="button" class="btn btn-outline btn-sm">Check-Out Now</button>
        <button id="refreshCoachAttBtn" type="button" class="btn btn-outline btn-sm">Refresh Logs</button>
      </div>
      <p id="checkInStatusMsg" class="status-text mt-3"></p>
      <div id="coachAttStatusBanner" class="stat-grid mt-3"></div>
      <div class="row mt-4"><h3>Recent Activity</h3><span id="coachAttCountBadge" class="pill-role">0</span></div>
      <div id="coachAttendanceLogs" class="user-list mt-2"><p class="muted">Loading logs...</p></div>
    `;

    const statusEl = $("checkInStatusMsg");
    const checkInBtn = $("doCheckInBtn");
    const checkOutBtn = $("doCheckOutBtn");

    const setButtonsDisabled = (disabled) => {
      if (checkInBtn) checkInBtn.disabled = disabled;
      if (checkOutBtn) checkOutBtn.disabled = disabled;
    };

    (async () => {
      const cfg = await fetchAcademyConfig();
      const infoEl = $("coachFenceInfo");
      if (!infoEl) return;
      if (!cfg || typeof cfg.centerLat !== "number" || typeof cfg.centerLng !== "number") {
        infoEl.innerHTML = `<strong>Academy GPS not configured yet.</strong> Ask Admin to set location in <em>Location</em>.`;
        return;
      }
      infoEl.innerHTML = `
        <div>Geofence Center: <code>${cfg.centerLat}, ${cfg.centerLng}</code></div>
        <div class="muted mt-1">Allowed Radius: <strong>${cfg.radiusMeters || 50}m</strong> • Check-In Status: <strong>${cfg.checkInLive !== false ? "OPEN" : "CLOSED"}</strong></div>
      `;
    })();

    const recordEvent = async (actionType) => {
      const now = Date.now();
      if (isRecordingAttendance) return;
      if (now - lastAttendanceSubmitAt < 10000) {
        if (statusEl) statusEl.textContent = "Please wait a few seconds before recording again.";
        return;
      }

      isRecordingAttendance = true;
      lastAttendanceSubmitAt = now;
      setButtonsDisabled(true);

      try {
        const cfg = await fetchAcademyConfig();
        if (!cfg || typeof cfg.centerLat !== "number" || typeof cfg.centerLng !== "number") {
          if (statusEl) statusEl.textContent = "Academy geofence location is not configured yet.";
          return;
        }
        if (actionType === "check-in" && cfg.checkInLive === false) {
          if (statusEl) statusEl.textContent = "Check-In is currently closed by Admin.";
          return;
        }

        const uname = String(currentUser?.username || "coach.unknown").toLowerCase();
        const existingRows = await fetchCoachAttendanceRows(uname);
        const latestRow = existingRows[0];
        if (latestRow && latestRow.action === actionType) {
          const label = actionType === "check-in" ? "already Checked In" : "already Checked Out";
          if (statusEl) statusEl.textContent = `You are ${label}. Tap ${actionType === "check-in" ? "Check-Out Now" : "Check-In Now"} next.`;
          return;
        }

        if (statusEl) statusEl.textContent = `Fetching GPS for ${actionType}...`;
        const pos = await getCurrentGpsPosition();
        const radius = Number(cfg.radiusMeters || 50);
        const distanceMeters = calculateDistanceMeters(pos.lat, pos.lng, cfg.centerLat, cfg.centerLng);
        const withinRadius = distanceMeters <= radius;

        if (!withinRadius) {
          if (statusEl) statusEl.textContent = `Outside geofence (${distanceMeters}m away; max ${radius}m). Move closer to academy.`;
          return;
        }

        const entryTimestamp = Date.now();
        const todayStr = getTodayLocalDateStr(entryTimestamp);
        const alreadyCheckedInToday = existingRows.some((r) => {
          const rDate = r.dateStr || (r.timestamp ? getTodayLocalDateStr(Number(r.timestamp)) : "");
          return rDate === todayStr && String(r.action || "").toLowerCase() === "check-in";
        });
        const isFirstCheckInOfDay = actionType === "check-in" && !alreadyCheckedInToday;
        const newEntry = {
          id: `local_${entryTimestamp}_${actionType}`,
          username: uname,
          coachName: currentUser?.name || uname,
          action: actionType,
          firstCheckInOfDay: isFirstCheckInOfDay,
          dateStr: todayStr,
          lat: pos.lat,
          lng: pos.lng,
          accuracyMeters: pos.accuracy,
          distanceMeters,
          radiusMeters: radius,
          withinRadius,
          timestamp: entryTimestamp
        };

        recentAttendanceCache = mergeAttendanceRows([newEntry], recentAttendanceCache, uname);
        renderAttendanceRowsList(recentAttendanceCache);

        if (db || initFirebase()) {
          try {
            const { id: _localId, ...firestorePayload } = newEntry;
            const docRef = await db.collection("ba_attendance").add(firestorePayload);
            recentAttendanceCache = recentAttendanceCache.filter((item) => item.id !== newEntry.id);
            const savedDoc = { ...firestorePayload, id: docRef.id };
            recentAttendanceCache = mergeAttendanceRows([savedDoc], recentAttendanceCache, uname);
          } catch (_) {}
        }

        if (statusEl) statusEl.textContent = `${actionType === "check-in" ? (isFirstCheckInOfDay ? "First Check-In of the day recorded — Daily Attendance marked & Admin notified" : "Checked In") : "Checked Out"} (${distanceMeters}m from center).`;
        await loadCoachAttendanceLogs();
    loadCoachAttendanceLogs();
      } catch (err) {
        if (statusEl) statusEl.textContent = err.message;
      } finally {
        isRecordingAttendance = false;
        setButtonsDisabled(false);
      }
    };

    if (checkInBtn) checkInBtn.addEventListener("click", () => recordEvent("check-in"));
    if (checkOutBtn) checkOutBtn.addEventListener("click", () => recordEvent("check-out"));

    if ($("refreshCoachAttBtn")) $("refreshCoachAttBtn").addEventListener("click", loadCoachAttendanceLogs);
    loadCoachAttendanceLogs();
  }

  function generateCoachCredentialsFromFullName(fullName, existingIds = []) {
    const cleanParts = String(fullName || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9\s.-]/g, " ")
      .split(/\s+/)
      .filter(Boolean);

    const firstName = (cleanParts[0] || "coach").replace(/[^a-z0-9]/g, "") || "coach";
    const lastNameRaw = cleanParts.length > 1 ? cleanParts[cleanParts.length - 1] : cleanParts[0] || "coach";
    const lastNameAlpha = lastNameRaw.replace(/[^a-z0-9]/g, "") || "coach";
    const lastNameCap = lastNameAlpha.charAt(0).toUpperCase() + lastNameAlpha.slice(1);

    const existingSet = new Set(existingIds.map((x) => String(x || "").trim().toLowerCase()));
    let candidateId = `coach.${firstName}`;
    if (existingSet.has(candidateId) && cleanParts.length > 1) {
      const candidateWithInitial = `coach.${firstName}${lastNameAlpha.charAt(0)}`;
      if (!existingSet.has(candidateWithInitial)) {
        candidateId = candidateWithInitial;
      } else {
        let counter = 2;
        while (existingSet.has(`${candidateId}${counter}`)) {
          counter += 1;
        }
        candidateId = `${candidateId}${counter}`;
      }
    } else if (existingSet.has(candidateId)) {
      let counter = 2;
      while (existingSet.has(`${candidateId}${counter}`)) {
        counter += 1;
      }
      candidateId = `${candidateId}${counter}`;
    }

    const generatedPassword = `${lastNameCap}@2007`;
    return {
      username: candidateId,
      password: generatedPassword
    };
  }

  async function loadUsersList() {
    const listEl = $("usersListContainer");
    const statusEl = $("usersModuleStatus");
    if (!listEl) return;
    if (!db && !initFirebase()) {
      if (statusEl) statusEl.textContent = "Firebase unavailable.";
      return;
    }
    try {
      const snap = await db.collection("ba_users").get();
      const users = [];
      snap.forEach((doc) => {
        users.push({ id: doc.id, ...doc.data() });
      });
      users.sort((a, b) => String(a.username || a.id).localeCompare(String(b.username || b.id)));

      if (!users.length) {
        listEl.innerHTML = `<p class="muted">No users found in <code>ba_users</code>.</p>`;
        return;
      }

      listEl.innerHTML = "";
      users.forEach((u) => {
        const uname = String(u.username || u.id).toLowerCase();
        const isActive = u.active !== false;
        const isDefaultAdmin = uname === "admin.bornathletes";

        const card = document.createElement("div");
        card.className = "user-row-card";

        const left = document.createElement("div");
        left.innerHTML = `
          <div class="row">
            <strong>${escapeHtml(u.name || uname)}</strong>
            <span class="pill-role">${escapeHtml(String(u.role || "coach").toUpperCase())}</span>
            <span class="pill-role ${isActive ? "pill-active" : "pill-inactive"}">${isActive ? "ACTIVE" : "INACTIVE"}</span>
          </div>
          <div class="muted mt-1">ID: <code>${escapeHtml(uname)}</code>${u.gender ? ` • Gender: <strong>${escapeHtml(u.gender)}</strong>` : ""} • Pass: <code>${escapeHtml(u.password || "")}</code></div>
        `;

        const right = document.createElement("div");
        right.className = "row";

        const toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.className = "btn btn-outline btn-sm";
        toggleBtn.textContent = isActive ? "Disable" : "Enable";
        toggleBtn.addEventListener("click", async () => {
          try {
            await db.collection("ba_users").doc(uname).set({ active: !isActive }, { merge: true });
            if (statusEl) statusEl.textContent = `Updated ${uname} status.`;
            loadUsersList();
          } catch (_) {
            if (statusEl) statusEl.textContent = "Failed to update status.";
          }
        });

        right.appendChild(toggleBtn);

        if (!isDefaultAdmin) {
          const delBtn = document.createElement("button");
          delBtn.type = "button";
          delBtn.className = "btn btn-danger btn-sm";
          delBtn.textContent = "Delete";
          delBtn.addEventListener("click", async () => {
            try {
              await db.collection("ba_users").doc(uname).delete();
              if (statusEl) statusEl.textContent = `Deleted ${uname}.`;
              loadUsersList();
            } catch (_) {
              if (statusEl) statusEl.textContent = "Failed to delete user.";
            }
          });
          right.appendChild(delBtn);
        }

        card.appendChild(left);
        card.appendChild(right);
        listEl.appendChild(card);
      });
    } catch (_) {
      if (statusEl) statusEl.textContent = "Error loading ba_users.";
    }
  }

  function renderUsersModule(bodyEl) {
    bodyEl.innerHTML = `
      <h3>Admin &amp; Coach Accounts (<code>ba_users</code>)</h3>
      <p class="muted mt-1">For <strong>Coach</strong> accounts, just type <strong>Full Name</strong> (e.g. <code>Vishal Parmar</code>) — Coach ID (<code>coach.vishal</code>) and Password (<code>Parmar@2007</code>) are generated automatically. Or create/update <strong>Admin</strong> (<code>admin.</code>) accounts.</p>
      <form id="createCoachForm" class="mt-3">
        <div class="form-grid-2">
          <div class="field">
            <label for="userRoleSelect">Account Role</label>
            <select id="userRoleSelect" required>
              <option value="coach">Coach (Auto ID &amp; Password)</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div class="field">
            <label for="coachNameInput" id="userNameLabel">Coach Full Name</label>
            <input id="coachNameInput" type="text" placeholder="Vishal Parmar" required />
          </div>
          <div class="field">
            <label for="coachGenderSelect">Gender</label>
            <select id="coachGenderSelect" required>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
            </select>
          </div>
          <div class="field" id="manualIdFieldWrap" style="display:none;">
            <label for="coachIdInput" id="userIdLabel">Admin User ID</label>
            <input id="coachIdInput" type="text" placeholder="admin.vishal" />
          </div>
          <div class="field" id="manualPassFieldWrap" style="display:none;">
            <label for="coachPassInput">Password</label>
            <input id="coachPassInput" type="text" placeholder="admin123" />
          </div>
        </div>
        <div id="autoCoachPreviewBox" class="gps-summary mt-3">
          <strong>Auto Preview:</strong> ID: <code id="autoCoachIdPreview">coach.vishal</code> • Password: <code id="autoCoachPassPreview">Parmar@2007</code>
        </div>
        <div class="row mt-3">
          <button id="saveCoachBtn" type="submit" class="btn btn-primary btn-sm">Create Coach Account</button>
          <button id="refreshUsersBtn" type="button" class="btn btn-outline btn-sm">Refresh List</button>
        </div>
        <p id="usersModuleStatus" class="status-text mt-2"></p>
      </form>
      <div id="usersListContainer" class="user-list mt-4"><p class="muted">Loading users...</p></div>
    `;

    const syncRoleAndPreview = () => {
      const roleVal = ($("userRoleSelect")?.value || "coach").trim().toLowerCase();
      const isCoachRole = roleVal !== "admin";
      if ($("manualIdFieldWrap")) $("manualIdFieldWrap").style.display = isCoachRole ? "none" : "";
      if ($("manualPassFieldWrap")) $("manualPassFieldWrap").style.display = isCoachRole ? "none" : "";
      if ($("autoCoachPreviewBox")) $("autoCoachPreviewBox").style.display = isCoachRole ? "" : "none";
      if ($("userNameLabel")) $("userNameLabel").textContent = isCoachRole ? "Coach Full Name" : "Admin Full Name";
      if ($("saveCoachBtn")) $("saveCoachBtn").textContent = isCoachRole ? "Create Coach Account" : "Save Admin Account";
      if (isCoachRole) {
        const fullNameVal = ($("coachNameInput")?.value || "").trim() || "Vishal Parmar";
        const preview = generateCoachCredentialsFromFullName(fullNameVal, []);
        if ($("autoCoachIdPreview")) $("autoCoachIdPreview").textContent = preview.username;
        if ($("autoCoachPassPreview")) $("autoCoachPassPreview").textContent = preview.password;
      }
    };

    $("userRoleSelect")?.addEventListener("change", syncRoleAndPreview);
    $("coachNameInput")?.addEventListener("input", syncRoleAndPreview);
    syncRoleAndPreview();

    const form = $("createCoachForm");
    if (form) {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const statusEl = $("usersModuleStatus");
        const selectedRole = ($("userRoleSelect")?.value || "coach").trim().toLowerCase() === "admin" ? "admin" : "coach";
        const userName = ($("coachNameInput")?.value || "").trim();
        const gender = ($("coachGenderSelect")?.value || "Male").trim();

        if (!userName) {
          if (statusEl) statusEl.textContent = "Full name is required.";
          return;
        }
        if (!db && !initFirebase()) {
          if (statusEl) statusEl.textContent = "Firebase unavailable.";
          return;
        }

        try {
          if (selectedRole === "coach") {
            if (statusEl) statusEl.textContent = "Generating coach ID & password...";
            const existingUsers = await fetchCollectionSafe("ba_users");
            const existingIds = existingUsers.map((u) => String(u.username || u.id || "").toLowerCase());
            const generated = generateCoachCredentialsFromFullName(userName, existingIds);

            await db.collection("ba_users").doc(generated.username).set({
              username: generated.username,
              name: userName,
              gender,
              academyName: "Born Athletes Sports Academy For Special Needs Children",
              role: "coach",
              password: generated.password,
              active: true,
              updatedAt: Date.now()
            }, { merge: true });

            if (statusEl) {
              statusEl.textContent = `Created Coach ${userName} → ID: ${generated.username} | Password: ${generated.password}`;
            }
            if ($("coachNameInput")) $("coachNameInput").value = "";
            syncRoleAndPreview();
            loadUsersList();
          } else {
            const rawId = ($("coachIdInput")?.value || "").trim().toLowerCase();
            const pass = ($("coachPassInput")?.value || "").trim();
            const strippedId = rawId.replace(/^admin\./, "");
            const normalizedId = `admin.${strippedId}`;
            if (!/^admin\.[a-z0-9_.-]+$/i.test(normalizedId)) {
              if (statusEl) statusEl.textContent = "Enter valid admin ID (e.g. admin.vishal).";
              return;
            }
            if (pass.length < 4) {
              if (statusEl) statusEl.textContent = "Password (min 4 chars) required.";
              return;
            }
            if (statusEl) statusEl.textContent = "Saving admin account...";
            await db.collection("ba_users").doc(normalizedId).set({
              username: normalizedId,
              name: userName,
              gender,
              academyName: "Born Athletes Sports Academy For Special Needs Children",
              role: "admin",
              password: pass,
              active: true,
              updatedAt: Date.now()
            }, { merge: true });
            if (statusEl) statusEl.textContent = `Saved ADMIN account: ${normalizedId} (${userName}).`;
            if ($("coachIdInput")) $("coachIdInput").value = "";
            if ($("coachNameInput")) $("coachNameInput").value = "";
            if ($("coachPassInput")) $("coachPassInput").value = "";
            syncRoleAndPreview();
            loadUsersList();
          }
        } catch (_) {
          if (statusEl) statusEl.textContent = `Error saving ${selectedRole} account.`;
        }
      });
    }

    if ($("refreshUsersBtn")) {
      $("refreshUsersBtn").addEventListener("click", loadUsersList);
    }

    loadUsersList();
  }


  async function fetchCollectionSafe(colName) {
    if (!db && !initFirebase()) return [];
    try {
      const snap = await db.collection(colName).get();
      const rows = [];
      snap.forEach((doc) => rows.push({ id: doc.id, ...doc.data() }));
      return rows;
    } catch (_) {
      return [];
    }
  }

  async function renderAdminAttendanceModule(bodyEl) {
    bodyEl.innerHTML = `
      <h3>All Coaches Attendance (<code>ba_attendance</code>)</h3>
      <p class="muted mt-1">Live check-in, auto check-out, and same-day auto check-in logs across coaches.</p>
      <div class="form-grid-2 mt-3">
        <div class="field">
          <label for="attCoachFilter">Filter by Coach</label>
          <select id="attCoachFilter"><option value="">All Coaches</option></select>
        </div>
        <div class="field">
          <label for="attActionFilter">Filter by Action</label>
          <select id="attActionFilter">
            <option value="">All Actions</option>
            <option value="check-in">CHECK-IN</option>
            <option value="check-out">CHECK-OUT</option>
          </select>
        </div>
        <div class="field">
          <label for="attFromDate">From Date</label>
          <input id="attFromDate" type="date" />
        </div>
        <div class="field">
          <label for="attToDate">To Date</label>
          <input id="attToDate" type="date" />
        </div>
      </div>
      <div class="row mt-3">
        <button type="button" class="btn btn-outline btn-sm att-date-preset" data-preset="today">Today</button>
        <button type="button" class="btn btn-outline btn-sm att-date-preset" data-preset="7d">Last 7 Days</button>
        <button type="button" class="btn btn-outline btn-sm att-date-preset" data-preset="all">All Dates</button>
      </div>
      <div class="row mt-2">
        <button id="refreshAdminAttBtn" type="button" class="btn btn-outline btn-sm">Refresh Logs</button>
        <button id="resetAdminAttFiltersBtn" type="button" class="btn btn-outline btn-sm">Reset Filters</button>
        <button id="exportAdminAttCsvBtn" type="button" class="btn btn-outline btn-sm">Export Attendance CSV</button>
      </div>
      <div id="adminAttSummaryGrid" class="stat-grid mt-3"></div>
      <div id="adminAttSummaryGrid" class="stat-grid mt-3"></div>
      <div id="adminAttList" class="user-list mt-3"><p class="muted">Loading attendance logs...</p></div>
    `;

    const coachSel = $("attCoachFilter");
    const actSel = $("attActionFilter");
    const listEl = $("adminAttList");

    const loadAndRender = async () => {
      const rows = await fetchCollectionSafe("ba_attendance");
      rows.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

      if (coachSel) {
        const prevVal = coachSel.value;
        const coaches = Array.from(new Set(rows.map((r) => String(r.username || "").toLowerCase()).filter(Boolean))).sort();
        coachSel.innerHTML = `<option value="">All Coaches</option>` + coaches.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
        if (coaches.includes(prevVal)) coachSel.value = prevVal;
      }

      const selectedCoach = coachSel?.value || "";
      const selectedAction = actSel?.value || "";
      const fromStr = $("attFromDate")?.value || "";
      const toStr = $("attToDate")?.value || "";
      const fromMs = fromStr ? new Date(`${fromStr}T00:00:00`).getTime() : 0;
      const toMs = toStr ? new Date(`${toStr}T23:59:59.999`).getTime() : Number.MAX_SAFE_INTEGER;

      const filtered = rows.filter((r) => {
        const ts = Number(r.timestamp || 0);
        const uMatch = !selectedCoach || String(r.username || "").toLowerCase() === selectedCoach;
        const aMatch = !selectedAction || String(r.action || "").toLowerCase() === selectedAction;
        const dMatch = ts >= fromMs && ts <= toMs;
        return uMatch && aMatch && dMatch;
      });

      const checkInCount = filtered.filter((r) => String(r.action || "").toLowerCase() === "check-in").length;
      const checkOutCount = filtered.filter((r) => String(r.action || "").toLowerCase() === "check-out").length;
      if ($("adminAttSummaryGrid")) {
        $("adminAttSummaryGrid").innerHTML = `
          <div class="stat-card"><div class="muted">Filtered Logs</div><div class="stat-value">${filtered.length}</div></div>
          <div class="stat-card"><div class="muted">Check-Ins</div><div class="stat-value">${checkInCount}</div></div>
          <div class="stat-card"><div class="muted">Check-Outs</div><div class="stat-value">${checkOutCount}</div></div>
        `;
      }
      const sumEl = $("adminAttSummaryGrid");
      if (sumEl) {
        sumEl.innerHTML = `
          <div class="stat-card"><div class="muted">Total Logs</div><div class="stat-value">${filtered.length}</div></div>
          <div class="stat-card"><div class="muted">Check-Ins</div><div class="stat-value">${checkInCount}</div></div>
          <div class="stat-card"><div class="muted">Check-Outs</div><div class="stat-value">${checkOutCount}</div></div>
          <div class="stat-card"><div class="muted">In Geofence</div><div class="stat-value">${filtered.filter((r) => !!r.withinRadius).length}</div></div>
        `;
      }

      if ($("exportAdminAttCsvBtn")) {
        $("exportAdminAttCsvBtn").onclick = () => {
          const csvRows = filtered.map((r) => [
            r.coachName || r.username || "",
            r.username || "",
            String(r.action || "").toUpperCase(),
            r.distanceMeters ?? "",
            r.withinRadius ? "IN_ZONE" : "OUTSIDE",
            r.timestamp ? new Date(r.timestamp).toISOString() : ""
          ]);
          downloadCsvFile("born_athletes_attendance.csv", ["CoachName", "Username", "Action", "DistanceMeters", "ZoneStatus", "TimestampISO"], csvRows);
        };
      }

      if ($("filteredStudentsBadge")) $("filteredStudentsBadge").textContent = `${filteredRows.length} shown`;
      if (!listEl) return;
      if (!filtered.length) {
        listEl.innerHTML = `<p class="muted">No attendance logs match this filter.</p>`;
        return;
      }

      listEl.innerHTML = "";
      filtered.slice(0, 30).forEach((r) => {
        const card = document.createElement("div");
        card.className = "user-row-card";
        const timeStr = r.timestamp ? new Date(r.timestamp).toLocaleString() : "";
        const isAuto = !!(r.autoCheckout || r.autoCheckIn);
        card.innerHTML = `
          <div>
            <strong>${escapeHtml(r.coachName || r.username || "Coach")}</strong> • <strong>${escapeHtml(String(r.action || "").toUpperCase())}</strong>
            <div class="muted">${escapeHtml(r.username || "")} • ${escapeHtml(timeStr)} • Dist: ${r.distanceMeters ?? "-"}m</div>
          </div>
          <span class="pill-role ${r.withinRadius ? "pill-active" : "pill-inactive"}">${r.withinRadius ? "IN ZONE" : "OUTSIDE"}</span>
        `;
        listEl.appendChild(card);
      });

      const noteSel = $("noteStudentSelect");
      if (noteSel) {
        const prev = noteSel.value;
        noteSel.innerHTML = `<option value="">Select student...</option>` + rows
          .map((s) => `<option value="${escapeHtml(s.name || s.id)}">${escapeHtml(s.name || s.id)}</option>`)
          .join("");
        if (rows.some((s) => (s.name || s.id) === prev)) noteSel.value = prev;
      }
    };

    if (isCoachView && $("coachStudentNoteForm")) {
      $("coachStudentNoteForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const studentName = ($("noteStudentSelect")?.value || "").trim();
        const noteText = ($("studentProgressInput")?.value || "").trim();
        if (!studentName || !noteText) return;
        if (!db && !initFirebase()) {
          if (statusEl) statusEl.textContent = "Firebase unavailable.";
          return;
        }
        try {
          const uname = String(currentUser?.username || "coach.unknown").toLowerCase();
          await db.collection("ba_session_notes").add({
            studentName,
            note: noteText,
            username: uname,
            coachName: currentUser?.name || uname,
            createdAt: Date.now()
          });
          if (statusEl) statusEl.textContent = `Saved progress note for ${studentName}.`;
          if ($("studentProgressInput")) $("studentProgressInput").value = "";
          await loadProgressNotes();
        } catch (_) {
          if (statusEl) statusEl.textContent = "Could not save progress note.";
        }
      });
    }

    if (coachSel) coachSel.addEventListener("change", loadAndRender);
    if (actSel) actSel.addEventListener("change", loadAndRender);
    if ($("attFromDate")) $("attFromDate").addEventListener("change", loadAndRender);
    if ($("attToDate")) $("attToDate").addEventListener("change", loadAndRender);
    bodyEl.querySelectorAll(".att-date-preset").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = btn.getAttribute("data-preset");
        const now = new Date();
        const pad = (n) => String(n).padStart(2, "0");
        const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        if (p === "today") {
          const t = fmt(now);
          if ($("attFromDate")) $("attFromDate").value = t;
          if ($("attToDate")) $("attToDate").value = t;
        } else if (p === "7d") {
          const past = new Date(now.getTime() - 6 * 86400000);
          if ($("attFromDate")) $("attFromDate").value = fmt(past);
          if ($("attToDate")) $("attToDate").value = fmt(now);
        } else {
          if ($("attFromDate")) $("attFromDate").value = "";
          if ($("attToDate")) $("attToDate").value = "";
        }
        loadAndRender();
      });
    });
    if ($("refreshAdminAttBtn")) $("refreshAdminAttBtn").addEventListener("click", loadAndRender);
    if ($("resetAdminAttFiltersBtn")) {
      $("resetAdminAttFiltersBtn").addEventListener("click", () => {
        if (coachSel) coachSel.value = "";
        if (actSel) actSel.value = "";
        if ($("attFromDate")) $("attFromDate").value = "";
        if ($("attToDate")) $("attToDate").value = "";
        loadAndRender();
      });
    }

    await loadAndRender();
  }

  async function renderSessionsModule(bodyEl, isCoachView) {
    const uname = String(currentUser?.username || "admin").toLowerCase();
    const SESSION_DURATION_MIN = 65;
    const SESSION_TOTAL_MS = SESSION_DURATION_MIN * 60 * 1000;
    const POST_SESSION_BUFFER_MS = 10 * 60 * 1000;
    const HANDOVER_REQ_COL = "ba_session_handover_requests";

    const getRemainingMs = (sessObj, nowMs = Date.now()) => {
      const startedAt = Number(sessObj?.startedAt || nowMs);
      const totalMs = Number(sessObj?.durationMinutes || SESSION_DURATION_MIN) * 60 * 1000;
      return Math.max(0, totalMs - Math.max(0, nowMs - startedAt));
    };

    const formatRemaining = (ms) => {
      const totalSec = Math.max(0, Math.floor(ms / 1000));
      const mins = Math.floor(totalSec / 60);
      const secs = totalSec % 60;
      return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    };

    // After 65-minute session completes/ends/transfers, keep 10-minute buffer before marking coach Free
    const isCoachFreeAfter10mBuffer = (coachId, allSessions, nowMs = Date.now()) => {
      const cid = String(coachId || "").trim().toLowerCase();
      if (!cid) return true;
      for (const s of allSessions) {
        const sCoach = String(s.assignedCoach || s.username || "").trim().toLowerCase();
        if (sCoach !== cid) continue;
        const startedAt = Number(s.startedAt || 0);
        const totalMs = Number(s.durationMinutes || SESSION_DURATION_MIN) * 60 * 1000;
        const plannedEndAt = startedAt + totalMs;

        if (s.status === "active") {
          if (nowMs < plannedEndAt + POST_SESSION_BUFFER_MS) {
            return false;
          }
        } else if (s.status === "completed" || s.status === "transferred") {
          const baseTime = Math.max(plannedEndAt, Number(s.endedAt || s.transferredAt || plannedEndAt));
          if (nowMs < baseTime + POST_SESSION_BUFFER_MS) {
            return false;
          }
        }
      }
      return true;
    };

    const getBufferRemainingMs = (coachId, allSessions, nowMs = Date.now()) => {
      const cid = String(coachId || "").trim().toLowerCase();
      let maxWaitMs = 0;
      for (const s of allSessions) {
        const sCoach = String(s.assignedCoach || s.username || "").trim().toLowerCase();
        if (sCoach !== cid) continue;
        const startedAt = Number(s.startedAt || 0);
        const totalMs = Number(s.durationMinutes || SESSION_DURATION_MIN) * 60 * 1000;
        const plannedEndAt = startedAt + totalMs;
        const baseTime = (s.status === "active")
          ? plannedEndAt
          : Math.max(plannedEndAt, Number(s.endedAt || s.transferredAt || plannedEndAt));
        const freeAt = baseTime + POST_SESSION_BUFFER_MS;
        if (nowMs < freeAt) {
          maxWaitMs = Math.max(maxWaitMs, freeAt - nowMs);
        }
      }
      return maxWaitMs;
    };

    bodyEl.innerHTML = `
      <div class="module-brand-strip"><img src="./logo.jpg" alt="Academy Logo" onerror="this.style.display='none'" /><span class="muted">Born Athletes • 1-on-1 Coaching Sessions (65 min)</span></div>
      <h3>Coaching Sessions — 1 Student &amp; 1 Coach (<code>ba_sessions</code>)</h3>
      <p class="muted mt-1">Assign <strong>1 Student</strong> and <strong>1 Coach</strong> for a <strong>65-minute</strong> session, continue active student sessions across coaches, and hold Free Coach status for <strong>10 minutes</strong> after 65m.</p>
      <div id="incomingContinueRequestsBox" class="user-list mt-3"></div>
      <form id="sessionForm" class="mt-3">
        <div class="form-grid-2">
          <div class="field">
            <label for="sessionStudentSelect">Assigned Student (1 Student)</label>
            <select id="sessionStudentSelect" required><option value="">Select student...</option></select>
          </div>
          <div class="field">
            <label for="sessionCoachSelect">Assigned Coach (1 Coach)</label>
            <select id="sessionCoachSelect" required><option value="">Select coach...</option></select>
          </div>
          <div class="field">
            <label for="sessionDurationInput">Session Length (Minutes)</label>
            <input id="sessionDurationInput" type="number" min="65" max="65" value="65" readonly required />
          </div>
        </div>
        <div class="row mt-3">
          <button id="startSessionBtn" type="submit" class="btn btn-primary btn-sm">Start / Continue Session (65m)</button>
          <button id="stopLatestActiveSessionBtn" type="button" class="btn btn-danger btn-sm">End Session</button>
          <button id="refreshSessionsBtn" type="button" class="btn btn-outline btn-sm">Refresh</button>
        </div>
        <p id="sessionStatusMsg" class="status-text mt-2"></p>
      </form>
      <div id="sessionCountsGrid" class="stat-grid mt-3"></div>
      <div id="freeCoachesPanel" class="user-list mt-3"><p class="muted">Checking coach availability (10m post-session buffer)...</p></div>
      <div id="sessionsListEl" class="user-list mt-3"><p class="muted">Loading sessions...</p></div>
    `;

    const statusEl = $("sessionStatusMsg");
    const listEl = $("sessionsListEl");
    const reqBoxEl = $("incomingContinueRequestsBox");
    const freePanelEl = $("freeCoachesPanel");

    const populateAssignmentDropdowns = async () => {
      const [students, users] = await Promise.all([
        fetchCollectionSafe("ba_students"),
        fetchCollectionSafe("ba_users")
      ]);
      const stSel = $("sessionStudentSelect");
      if (stSel) {
        stSel.innerHTML = `<option value="">Select student...</option>` + students
          .map((st) => `<option value="${escapeHtml(st.name || st.id)}">${escapeHtml(st.name || st.id)}</option>`)
          .join("");
      }
      const coSel = $("sessionCoachSelect");
      if (coSel) {
        const coaches = users.filter((u) => String(u.role || "").toLowerCase() === "coach");
        const opts = [];
        if (isCoachView) opts.push({ id: uname, label: `${currentUser?.name || uname} (${uname})` });
        coaches.forEach((c) => {
          const cid = String(c.username || c.id || "").toLowerCase();
          if (cid && !opts.some((o) => o.id === cid)) opts.push({ id: cid, label: `${c.name || cid} (${cid})` });
        });
        coSel.innerHTML = `<option value="">Select coach...</option>` + opts
          .map((o) => `<option value="${escapeHtml(o.id)}">${escapeHtml(o.label)}</option>`)
          .join("");
        if (isCoachView && opts.length) coSel.value = opts[0].id;
      }
    };

    const endSessionById = async (sessObj) => {
      if (!sessObj?.id || (!db && !initFirebase())) return;
      const endedAtTs = Date.now();
      await db.collection("ba_sessions").doc(sessObj.id).set({
        status: "completed",
        sessionState: "ended",
        endedAt: endedAtTs
      }, { merge: true });
      if (statusEl) {
        statusEl.textContent = `Session ended: ${sessObj.studentName || "Student"} with ${sessObj.coachName || sessObj.username || "Coach"}. 10m buffer active before Free Coach status.`;
      }
      await loadSessions();
    };

    const acceptContinueRequest = async (reqObj) => {
      if (!reqObj || (!db && !initFirebase())) return;
      const nowMs = Date.now();
      const totalMins = Number(reqObj.durationMinutes || SESSION_DURATION_MIN);

      if (reqObj.sessionId) {
        await db.collection("ba_sessions").doc(reqObj.sessionId).set({
          status: "transferred",
          sessionState: "transferred",
          transferredAt: nowMs,
          transferredToCoach: reqObj.toCoachId
        }, { merge: true });
      }

      // Preserve original startedAt and 65-minute total so remaining time continues directly for the new coach
      await db.collection("ba_sessions").add({
        studentName: reqObj.studentName,
        assignedCoach: reqObj.toCoachId,
        username: reqObj.toCoachId,
        coachName: reqObj.toCoachName || reqObj.toCoachId,
        startedBy: reqObj.fromCoachId,
        continuedFromCoach: reqObj.fromCoachId,
        sport: reqObj.sport || "Coaching Session",
        durationMinutes: totalMins,
        status: "active",
        sessionState: "started",
        startedAt: Number(reqObj.startedAt || nowMs),
        endedAt: null
      });

      await db.collection(HANDOVER_REQ_COL).doc(reqObj.id).set({
        status: "accepted",
        acceptedAt: nowMs
      }, { merge: true });

      if (statusEl) {
        statusEl.textContent = `Continued ${reqObj.studentName} to ${reqObj.toCoachName || reqObj.toCoachId} with remaining 65m session time.`;
      }
      await loadSessions();
    };

    const renderIncomingContinueRequests = async () => {
      if (!reqBoxEl) return;
      const allReqs = await fetchCollectionSafe(HANDOVER_REQ_COL);
      const pending = allReqs.filter((r) => {
        if (r.status !== "pending") return false;
        if (!isCoachView) return true;
        return String(r.fromCoachId || "").toLowerCase() === uname;
      });

      if (!pending.length) {
        reqBoxEl.innerHTML = "";
        return;
      }

      const nowMs = Date.now();
      reqBoxEl.innerHTML = "";
      pending.forEach((r) => {
        const remText = formatRemaining(getRemainingMs(r, nowMs));
        const card = document.createElement("div");
        card.className = "user-row-card";
        card.innerHTML = `
          <div>
            <div class="row">
              <strong>Continue Request: ${escapeHtml(r.studentName || "Student")}</strong>
              <span class="pill-role pill-active">REM ${escapeHtml(remText)} / 65m</span>
            </div>
            <div class="muted mt-1">From <code>${escapeHtml(r.fromCoachId || "")}</code> → New Coach <strong>${escapeHtml(r.toCoachName || r.toCoachId || "")}</strong></div>
          </div>
        `;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn btn-primary btn-sm";
        btn.textContent = "Continue";
        btn.addEventListener("click", () => acceptContinueRequest(r));
        card.appendChild(btn);
        reqBoxEl.appendChild(card);
      });
    };

    const renderFreeCoachesAvailability = async (allSessions) => {
      if (!freePanelEl) return;
      const [users, attRows] = await Promise.all([
        fetchCollectionSafe("ba_users"),
        fetchCollectionSafe("ba_attendance")
      ]);
      const coaches = users.filter((u) => String(u.role || "").toLowerCase() === "coach" && u.active !== false);
      const nowMs = Date.now();
      const todayStr = getTodayLocalDateStr();

      if (!coaches.length) {
        freePanelEl.innerHTML = `<p class="muted">No coaches found.</p>`;
        return;
      }

      const fmtTime = (ts) => {
        if (!ts) return "-";
        const d = new Date(Number(ts));
        if (Number.isNaN(d.getTime())) return "-";
        return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true });
      };

      const fmtDur = (ms) => {
        const totalMin = Math.max(0, Math.floor(Number(ms || 0) / 60000));
        const hrs = Math.floor(totalMin / 60);
        const mins = totalMin % 60;
        if (hrs > 0) return `${hrs}h ${mins}m`;
        return `${mins}m`;
      };

      // Group today's attendance chronologically per coach
      const todayLogsByCoach = {};
      attRows
        .filter((r) => {
          const rDate = r.dateStr || (r.timestamp ? getTodayLocalDateStr(Number(r.timestamp)) : "");
          return rDate === todayStr;
        })
        .sort((a, b) => Number(a.timestamp || 0) - Number(b.timestamp || 0))
        .forEach((r) => {
          const cid = String(r.username || r.coachId || "").toLowerCase();
          if (!cid) return;
          if (!todayLogsByCoach[cid]) todayLogsByCoach[cid] = [];
          todayLogsByCoach[cid].push(r);
        });

      let countFree = 0;
      let countInSession = 0;
      let countOut = 0;
      let countNotIn = 0;

      const cardsHtml = coaches.map((c) => {
        const cid = String(c.username || c.id || "").toLowerCase();
        const label = c.name || cid;
        const logs = todayLogsByCoach[cid] || [];
        const firstInLog = logs.find((r) => String(r.action || "").toLowerCase() === "check-in");
        const latestLog = logs.length ? logs[logs.length - 1] : null;
        const latestAction = latestLog ? String(latestLog.action || "").toLowerCase() : "";
        const isCheckedInToday = latestAction === "check-in";

        // Build out -> return pairs (away trips) for today
        const awayTrips = [];
        let pendingOutTs = null;
        logs.forEach((r) => {
          const act = String(r.action || "").toLowerCase();
          const ts = Number(r.timestamp || 0);
          if (act === "check-out") {
            pendingOutTs = ts;
          } else if (act === "check-in" && pendingOutTs) {
            awayTrips.push({ outAt: pendingOutTs, backAt: ts, durMs: Math.max(0, ts - pendingOutTs) });
            pendingOutTs = null;
          }
        });

        // Sessions for this coach
        const coachSessions = allSessions.filter((sess) => {
          const scid = String(sess.assignedCoach || sess.username || "").toLowerCase();
          return scid === cid;
        });
        const activeSession = coachSessions.find((sess) => String(sess.status || "").toLowerCase() === "active");
        const isFreeAfterBuffer = isCoachFreeAfter10mBuffer(cid, allSessions, nowMs);

        // Compute free-since timestamp (after latest session+10m buffer OR today's latest check-in)
        let lastSessionFreeAt = 0;
        coachSessions.forEach((sess) => {
          const st = String(sess.status || "").toLowerCase();
          if (st === "completed" || st === "transferred") {
            const baseEnd = Number(sess.endedAt || sess.updatedAt || sess.startedAt || 0);
            if (baseEnd) lastSessionFreeAt = Math.max(lastSessionFreeAt, baseEnd + POST_SESSION_BUFFER_MS);
          }
        });

        let statusBadge = "";
        let primaryLine = "";
        if (activeSession) {
          countInSession += 1;
          statusBadge = `<span class="pill-role" style="background:rgba(37,99,235,0.14);color:#1d4ed8;">IN SESSION</span>`;
          const startedAt = Number(activeSession.startedAt || 0);
          const plannedEnd = Number(activeSession.plannedEndAt || (startedAt ? startedAt + 65 * 60 * 1000 : 0));
          const remMs = Math.max(0, plannedEnd - nowMs);
          primaryLine = `With <strong>${escapeHtml(activeSession.studentName || activeSession.studentId || "Student")}</strong> • Started ${fmtTime(startedAt)} • ${formatRemaining(remMs)} left`;
        } else if (!isFreeAfterBuffer) {
          countInSession += 1;
          const waitMs = getBufferRemainingMs(cid, allSessions, nowMs);
          statusBadge = `<span class="pill-role" style="background:rgba(217,119,6,0.16);color:#b45309;">10M HOLD</span>`;
          primaryLine = `Buffer cooldown • Free in <strong>${formatRemaining(waitMs)}</strong>`;
        } else if (isCheckedInToday) {
          countFree += 1;
          const freeSinceTs = Math.max(
            Number(firstInLog?.timestamp || 0),
            Number(latestLog?.timestamp || 0),
            lastSessionFreeAt > nowMs ? 0 : lastSessionFreeAt
          );
          const freeFor = freeSinceTs ? fmtDur(nowMs - freeSinceTs) : "-";
          statusBadge = `<span class="pill-role pill-active">FREE</span>`;
          primaryLine = `Free since <strong>${fmtTime(freeSinceTs)}</strong> (${freeFor} free)`;
        } else if (latestAction === "check-out") {
          countOut += 1;
          const outAt = Number(latestLog?.timestamp || 0);
          statusBadge = `<span class="pill-role pill-inactive">AWAY / OUT</span>`;
          primaryLine = `Out since <strong>${fmtTime(outAt)}</strong> (${fmtDur(nowMs - outAt)} away)`;
        } else {
          countNotIn += 1;
          statusBadge = `<span class="pill-role">NOT IN YET</span>`;
          primaryLine = `Has not checked in today`;
        }

        const arrivalLine = firstInLog
          ? `Arrival: <strong>${fmtTime(firstInLog.timestamp)}</strong>`
          : `Arrival: -`;

        let tripsHtml = "";
        if (awayTrips.length) {
          const tripStrs = awayTrips.slice(-3).map(
            (t) => `Out ${fmtTime(t.outAt)} → Back ${fmtTime(t.backAt)} (<strong>${fmtDur(t.durMs)}</strong>)`
          );
          tripsHtml = `<div class="muted mt-1" style="font-size:var(--fs-xs);">Breaks/Away: ${tripStrs.join(" • ")}</div>`;
        } else if (pendingOutTs && latestAction === "check-out") {
          tripsHtml = `<div class="muted mt-1" style="font-size:var(--fs-xs);">Currently outside since ${fmtTime(pendingOutTs)}</div>`;
        }

        return `
          <div class="user-row-card" style="display:block;">
            <div class="row-between">
              <div><strong>${escapeHtml(label)}</strong> <span class="muted" style="font-size:var(--fs-xs);">(${escapeHtml(cid)})</span></div>
              ${statusBadge}
            </div>
            <div class="mt-1" style="font-size:var(--fs-sm);">${primaryLine}</div>
            <div class="muted mt-1" style="font-size:var(--fs-xs);">${arrivalLine}</div>
            ${tripsHtml}
          </div>
        `;
      }).join("");

      freePanelEl.innerHTML = `
        <div class="stat-grid mt-2">
          <div class="stat-card"><div class="muted">Free Now</div><div class="stat-value">${countFree}</div></div>
          <div class="stat-card"><div class="muted">In Session</div><div class="stat-value" style="color:#1d4ed8;">${countInSession}</div></div>
          <div class="stat-card"><div class="muted">Away / Out</div><div class="stat-value" style="color:#b91c1c;">${countOut}</div></div>
          <div class="stat-card"><div class="muted">Not In Yet</div><div class="stat-value" style="color:#475569;">${countNotIn}</div></div>
        </div>
        <div class="user-list mt-2">${cardsHtml}</div>
      `;
    };

    const loadSessions = async () => {
      const all = await fetchCollectionSafe("ba_sessions");
      const nowMs = Date.now();
      const scoped = isCoachView
        ? all.filter((s) => String(s.assignedCoach || s.username || "").toLowerCase() === uname)
        : all;
      const startedCount = scoped.filter((s) => s.status === "active").length;
      const endedCount = scoped.filter((s) => s.status === "completed" || s.status === "transferred").length;

      if ($("sessionCountsGrid")) {
        $("sessionCountsGrid").innerHTML = `
          <div class="stat-card"><div class="muted">Total</div><div class="stat-value">${scoped.length}</div></div>
          <div class="stat-card"><div class="muted">Session Started</div><div class="stat-value">${startedCount}</div></div>
          <div class="stat-card"><div class="muted">Session Ended</div><div class="stat-value">${endedCount}</div></div>
        `;
      }

      const activeList = scoped.filter((s) => s.status === "active").sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
      if ($("stopLatestActiveSessionBtn")) {
        $("stopLatestActiveSessionBtn").disabled = activeList.length === 0;
        $("stopLatestActiveSessionBtn").onclick = () => activeList[0] && endSessionById(activeList[0]);
      }

      await renderIncomingContinueRequests();
      await renderFreeCoachesAvailability(all);

      if (!listEl) return;
      if (!scoped.length) {
        listEl.innerHTML = `<p class="muted">No sessions recorded yet.</p>`;
        return;
      }

      listEl.innerHTML = "";
      scoped.sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0)).slice(0, 25).forEach((s) => {
        const isOpen = s.status === "active";
        const targetMins = Number(s.durationMinutes || SESSION_DURATION_MIN);
        const remStr = isOpen ? formatRemaining(getRemainingMs(s, nowMs)) : "00:00";
        const startTimeStr = s.startedAt ? new Date(Number(s.startedAt)).toLocaleTimeString() : "-";
        const endTimeStr = s.endedAt
          ? new Date(Number(s.endedAt)).toLocaleTimeString()
          : (s.status === "transferred" ? "Continued to New Coach" : (isOpen ? `Remaining ${remStr}` : "-"));
        const badgeText = isOpen
          ? `ACTIVE (${remStr} left)`
          : (s.status === "transferred" ? "CONTINUED" : "SESSION ENDED");

        const card = document.createElement("div");
        card.className = "user-row-card";
        card.innerHTML = `
          <div>
            <div class="row">
              <strong>${escapeHtml(s.studentName || "Student")} ↔ ${escapeHtml(s.coachName || s.assignedCoach || s.username || "Coach")}</strong>
              <span class="pill-role ${isOpen ? "pill-active" : ""}">${escapeHtml(badgeText)}</span>
            </div>
            <div class="muted mt-1">Sport: <strong>${escapeHtml(s.sport || "Session")}</strong> • Total: ${targetMins}m • Start: ${escapeHtml(startTimeStr)} • Status: ${escapeHtml(endTimeStr)}${s.continuedFromCoach ? ` • From: <code>${escapeHtml(s.continuedFromCoach)}</code>` : ""}</div>
          </div>
        `;
        if (isOpen) {
          const endBtn = document.createElement("button");
          endBtn.type = "button";
          endBtn.className = "btn btn-danger btn-sm";
          endBtn.textContent = "End Session";
          endBtn.addEventListener("click", () => endSessionById(s));
          card.appendChild(endBtn);
        }
        listEl.appendChild(card);
      });
    };

    $("sessionForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const studentName = ($("sessionStudentSelect")?.value || "").trim();
      const assignedCoach = ($("sessionCoachSelect")?.value || "").trim().toLowerCase();
      const durationMinutes = SESSION_DURATION_MIN;
      if (!studentName || !assignedCoach || (!db && !initFirebase())) return;

      const [users, allSessions] = await Promise.all([
        fetchCollectionSafe("ba_users"),
        fetchCollectionSafe("ba_sessions")
      ]);
      const matched = users.find((u) => String(u.username || u.id || "").toLowerCase() === assignedCoach);
      const toCoachName = matched?.name || assignedCoach;

      // Check if this student already has an active session with another coach
      const existingActiveForStudent = allSessions.find(
        (s) => s.status === "active" && String(s.studentName || "").trim().toLowerCase() === studentName.toLowerCase()
      );
      if (existingActiveForStudent) {
        const curCoachId = String(existingActiveForStudent.assignedCoach || existingActiveForStudent.username || "").toLowerCase();
        if (curCoachId !== assignedCoach) {
          await db.collection(HANDOVER_REQ_COL).add({
            sessionId: existingActiveForStudent.id,
            studentName,
            sport: sport || existingActiveForStudent.sport || "",
            durationMinutes: Number(existingActiveForStudent.durationMinutes || SESSION_DURATION_MIN),
            startedAt: Number(existingActiveForStudent.startedAt || Date.now()),
            fromCoachId: curCoachId,
            fromCoachName: existingActiveForStudent.coachName || curCoachId,
            toCoachId: assignedCoach,
            toCoachName,
            status: "pending",
            createdAt: Date.now()
          });
          if (statusEl) {
            statusEl.textContent = `Continue request sent to ${curCoachId} for ${studentName}. Once they click Continue, ${studentName} will appear with remaining time (total 65m).`;
          }
          await loadSessions();
          return;
        }
      }

      const startedAtTs = Date.now();
      await db.collection("ba_sessions").add({
        studentName,
        assignedCoach,
        username: assignedCoach,
        coachName: toCoachName,
        startedBy: uname,
        durationMinutes,
        status: "active",
        sessionState: "started",
        startedAt: startedAtTs,
        endedAt: null
      });
      await db.collection("ba_student_handover_logs").add({
        studentName,
        coachId: assignedCoach,
        coachName: toCoachName,
        eventType: "PICKUP",
        status: "PICKED UP",
        pickedUpAt: startedAtTs,
        outAt: null,
        droppedEarly: false,
        createdAt: startedAtTs
      });
      if (statusEl) statusEl.textContent = `Session started (65m): ${studentName} with ${toCoachName}.`;
      await loadSessions();
    });

    $("refreshSessionsBtn")?.addEventListener("click", async () => {
      await populateAssignmentDropdowns();
      await loadSessions();
    });

    populateAssignmentDropdowns().then(loadSessions);
  }

  async function renderAdminCoachListModule(bodyEl) {
    bodyEl.innerHTML = `
      <div class="row"><h3>Coaches Directory &amp; Add Coach (<code>ba_users</code>)</h3><span id="coachDirCountBadge" class="pill-role">0</span></div>
      <p class="muted mt-1">Enter <strong>Coach Full Name</strong> (e.g. <code>Vishal Parmar</code>) — Coach ID (<code>coach.vishal</code>) and Password (<code>Parmar@2007</code>) are generated automatically.</p>
      <form id="quickAddCoachForm" class="mt-3">
        <div class="form-grid-2">
          <div class="field">
            <label for="quickCoachNameInput">Coach Full Name</label>
            <input id="quickCoachNameInput" type="text" placeholder="Vishal Parmar" required />
          </div>
          <div class="field">
            <label for="quickCoachGenderSelect">Gender</label>
            <select id="quickCoachGenderSelect" required>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
            </select>
          </div>
        </div>
        <div id="quickCoachPreviewBox" class="gps-summary mt-3">
          <strong>Auto Preview:</strong> ID: <code id="quickCoachIdPreview">coach.vishal</code> • Password: <code id="quickCoachPassPreview">Parmar@2007</code>
        </div>
        <div class="row mt-3">
          <button id="quickSaveCoachBtn" type="submit" class="btn btn-primary btn-sm">Add Coach Account</button>
        </div>
        <p id="quickCoachStatusMsg" class="status-text mt-2"></p>
      </form>
      <div class="field mt-3">
        <label for="coachDirSearchInput">Search Coach Name or ID</label>
        <input id="coachDirSearchInput" type="text" placeholder="Type coach name or coach.id..." />
      </div>
      <div id="coachDirList" class="user-list mt-3"><p class="muted">Loading coaches...</p></div>
    `;
    const listEl = $("coachDirList");
    const users = await fetchCollectionSafe("ba_users");
    const allCoaches = users
      .filter((u) => String(u.role || "").toLowerCase() === "coach")
      .sort((a, b) => String(a.name || a.username || "").localeCompare(String(b.name || b.username || "")));

    const paintCoaches = () => {
      const q = String($("coachDirSearchInput")?.value || "").trim().toLowerCase();
      const coaches = !q
        ? allCoaches
        : allCoaches.filter((c) => `${c.name || ""} ${c.username || c.id || ""}`.toLowerCase().includes(q));
      if ($("coachDirCountBadge")) $("coachDirCountBadge").textContent = String(coaches.length);

      if (!listEl) return;
      if (!coaches.length) {
        listEl.innerHTML = `<p class="muted">No matching coaches found.</p>`;
        return;
      }

      listEl.innerHTML = "";
      coaches.forEach((c) => {
        const uname = String(c.username || c.id).toLowerCase();
        const isActive = c.active !== false;
        const card = document.createElement("div");
        card.className = "user-row-card";
        card.innerHTML = `
          <div>
            <strong>${escapeHtml(c.name || uname)}</strong>
            <div class="muted">ID: <code>${escapeHtml(uname)}</code>${c.gender ? ` • Gender: <strong>${escapeHtml(c.gender)}</strong>` : ""}</div>
          </div>
          <span class="pill-role ${isActive ? "pill-active" : "pill-inactive"}">${isActive ? "ACTIVE" : "INACTIVE"}</span>
        `;
        listEl.appendChild(card);
      });
    };

    const syncQuickCoachPreview = () => {
      const nameVal = ($("quickCoachNameInput")?.value || "").trim() || "Vishal Parmar";
      const prev = generateCoachCredentialsFromFullName(nameVal, allCoaches.map((c) => c.username || c.id));
      if ($("quickCoachIdPreview")) $("quickCoachIdPreview").textContent = prev.username;
      if ($("quickCoachPassPreview")) $("quickCoachPassPreview").textContent = prev.password;
    };
    $("quickCoachNameInput")?.addEventListener("input", syncQuickCoachPreview);
    syncQuickCoachPreview();

    if ($("quickAddCoachForm")) {
      $("quickAddCoachForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const stEl = $("quickCoachStatusMsg");
        const coachName = ($("quickCoachNameInput")?.value || "").trim();
        const gender = ($("quickCoachGenderSelect")?.value || "Male").trim();
        if (!coachName) {
          if (stEl) stEl.textContent = "Coach full name is required.";
          return;
        }
        if (!db && !initFirebase()) {
          if (stEl) stEl.textContent = "Firebase unavailable.";
          return;
        }
        try {
          if (stEl) stEl.textContent = "Generating coach ID & password...";
          const latestUsers = await fetchCollectionSafe("ba_users");
          const generated = generateCoachCredentialsFromFullName(coachName, latestUsers.map((u) => u.username || u.id));
          await db.collection("ba_users").doc(generated.username).set({
            username: generated.username,
            name: coachName,
            gender,
            academyName: "Born Athletes Sports Academy For Special Needs Children",
            role: "coach",
            password: generated.password,
            active: true,
            updatedAt: Date.now()
          }, { merge: true });
          if (stEl) stEl.textContent = `Created ${coachName} → ID: ${generated.username} | Password: ${generated.password}`;
          if ($("quickCoachNameInput")) $("quickCoachNameInput").value = "";
          renderAdminCoachListModule(bodyEl);
        } catch (_) {
          if (stEl) stEl.textContent = "Error saving coach account.";
        }
      });
    }
    if ($("coachDirSearchInput")) $("coachDirSearchInput").addEventListener("input", paintCoaches);
    paintCoaches();
  }

  async function renderStudentsModule(bodyEl, isCoachView) {
    bodyEl.innerHTML = `
      <div class="module-brand-strip"><img src="./logo.jpg" alt="Academy Logo" onerror="this.style.display='none'" /><span class="muted">Born Athletes • Students</span></div>
      <div class="row"><h3>${isCoachView ? "My Students" : "Students Directory"} (<code>ba_students</code>)</h3><span id="studentsCountBadge" class="pill-role">0</span></div>
      <p class="muted mt-1">${isCoachView ? "View students and add progress notes." : "Add and manage special needs students and assigned coaches."}</p>
      ${!isCoachView ? `
        <form id="addStudentForm" class="mt-3">
          <div class="form-grid-2">
            <div class="field">
              <label for="studentNameInput">Student Name</label>
              <input id="studentNameInput" type="text" placeholder="Student name" required />
            </div>
            <div class="field">
              <label for="studentGenderSelect">Gender</label>
              <select id="studentGenderSelect" required>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
              </select>
            </div>
            <div class="field">
              <label for="studentCoachInput">Assigned Coach ID</label>
              <input id="studentCoachInput" type="text" placeholder="coach.id (optional)" />
            </div>
          </div>
          <div class="row mt-3">
            <button id="addStudentSubmitBtn" type="submit" class="btn btn-primary btn-sm">Add Student</button>
          </div>
          <p id="studentStatusMsg" class="status-text mt-2"></p>
        </form>
      ` : `
        <form id="coachStudentNoteForm" class="mt-3">
          <div class="form-grid-2">
            <div class="field">
              <label for="noteStudentSelect">Student</label>
              <select id="noteStudentSelect"><option value="">Select student...</option></select>
            </div>
            <div class="field">
              <label for="studentProgressInput">Session / Progress Note</label>
              <input id="studentProgressInput" type="text" placeholder="Good balance drill & participation" required />
            </div>
          </div>
          <div class="row mt-3">
            <button type="submit" class="btn btn-primary btn-sm">Save Progress Note</button>
          </div>
        </form>
        <p id="studentStatusMsg" class="status-text mt-2"></p>
        <div class="form-grid-2 mt-3">
          <div class="field">
            <label for="filterNotesStudentSelect">Filter Progress Notes by Student</label>
            <select id="filterNotesStudentSelect"><option value="">All Students</option></select>
          </div>
          <div class="field">
            <label for="filterNotesKeywordInput">Search Progress Notes</label>
            <input id="filterNotesKeywordInput" type="text" placeholder="Keyword or student name..." />
          </div>
        </div>
        <div class="row mt-3">
          <button id="clearNoteFilterBtn" type="button" class="btn btn-outline btn-sm">All Students Notes</button>
          <button id="exportNotesCsvBtn" type="button" class="btn btn-outline btn-sm">Export Progress Notes CSV</button>
          <span id="notesCountBadge" class="pill-role">0</span>
        </div>
        <div id="coachProgressNotesList" class="user-list mt-3"><p class="muted">Loading recent progress notes...</p></div>
      `}
      <div class="form-grid-2 mt-3">
        <div class="field">
          <label for="studentCoachFilterSelect">Filter by Assigned Coach</label>
          <select id="studentCoachFilterSelect"><option value="">All Coaches</option></select>
        </div>
      </div>
      <div class="row mt-2">
        <button id="resetStudentFiltersBtn" type="button" class="btn btn-outline btn-sm">Reset Student Filters</button>
        <span id="filteredStudentsBadge" class="pill-role">0 shown</span>
      </div>
      <div id="studentsListEl" class="user-list mt-3"><p class="muted">Loading students...</p></div>
    `;

    const statusEl = $("studentStatusMsg");
    const listEl = $("studentsListEl");

    const loadStudents = async () => {
      const rows = await fetchCollectionSafe("ba_students");
      if ($("studentsCountBadge")) $("studentsCountBadge").textContent = String(rows.length);
      const coachSel = $("studentCoachFilterSelect");
      if (coachSel) {
        const prevCoach = coachSel.value;
        const coaches = Array.from(new Set(rows.map((s) => String(s.assignedCoach || "").trim().toLowerCase()).filter(Boolean))).sort();
        coachSel.innerHTML = `<option value="">All Coaches</option>` + coaches.map((co) => `<option value="${escapeHtml(co)}">${escapeHtml(co)}</option>`).join("");
        if (coaches.includes(prevCoach)) coachSel.value = prevCoach;
      }
      const selectedCoach = coachSel?.value || "";
      const q = String($("studentSearchInput")?.value || "").trim().toLowerCase();
      const filteredRows = rows
        .filter((st) => {
          if (selectedCoach && String(st.assignedCoach || "").trim().toLowerCase() !== selectedCoach) return false;
          if (!q) return true;
          const n = String(st.name || "").toLowerCase();
          const sp = String(st.sport || "").toLowerCase();
          const co = String(st.assignedCoach || "").toLowerCase();
          return n.includes(q) || sp.includes(q) || co.includes(q);
        })
        .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
      if (!listEl) return;
      if (!filteredRows.length) {
        listEl.innerHTML = `<p class="muted">No matching students found.</p>`;
        return;
      }
      listEl.innerHTML = "";
      filteredRows.forEach((st) => {
        const card = document.createElement("div");
        card.className = "user-row-card";
        const left = document.createElement("div");
        left.innerHTML = `
          <strong>${escapeHtml(st.name || "Student")}</strong>
          <div class="muted">${st.gender ? `Gender: <strong>${escapeHtml(st.gender)}</strong> • ` : ""}Program: ${escapeHtml(st.sport || "-")} • Coach: <code>${escapeHtml(st.assignedCoach || "Unassigned")}</code></div>
        `;
        card.appendChild(left);

        if (!isCoachView) {
          const delBtn = document.createElement("button");
          delBtn.type = "button";
          delBtn.className = "btn btn-danger btn-sm";
          delBtn.textContent = "Remove";
          delBtn.addEventListener("click", async () => {
            try {
              await db.collection("ba_students").doc(st.id).delete();
              if (statusEl) statusEl.textContent = `Removed ${st.name || "student"}.`;
              loadStudents();
            } catch (_) {
              if (statusEl) statusEl.textContent = "Could not remove student.";
            }
          });
          card.appendChild(delBtn);
        }
        listEl.appendChild(card);
      });

      const noteSel = $("noteStudentSelect");
      if (noteSel) {
        const prev = noteSel.value;
        noteSel.innerHTML = `<option value="">Select student...</option>` + rows
          .map((s) => `<option value="${escapeHtml(s.name || s.id)}">${escapeHtml(s.name || s.id)}</option>`)
          .join("");
        if (rows.some((s) => (s.name || s.id) === prev)) noteSel.value = prev;
      }
    };

    if (isCoachView && $("coachStudentNoteForm")) {
      $("coachStudentNoteForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const studentName = ($("noteStudentSelect")?.value || "").trim();
        const noteText = ($("studentProgressInput")?.value || "").trim();
        if (!studentName || !noteText) return;
        if (!db && !initFirebase()) {
          if (statusEl) statusEl.textContent = "Firebase unavailable.";
          return;
        }
        try {
          const uname = String(currentUser?.username || "coach.unknown").toLowerCase();
          await db.collection("ba_session_notes").add({
            studentName,
            note: noteText,
            username: uname,
            coachName: currentUser?.name || uname,
            createdAt: Date.now()
          });
          if (statusEl) statusEl.textContent = `Saved progress note for ${studentName}.`;
          if ($("studentProgressInput")) $("studentProgressInput").value = "";
          await loadProgressNotes();
        } catch (_) {
          if (statusEl) statusEl.textContent = "Could not save progress note.";
        }
      });
    }

    if (!isCoachView && $("addStudentForm")) {
      $("addStudentForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const name = ($("studentNameInput")?.value || "").trim();
        const gender = ($("studentGenderSelect")?.value || "Male").trim();
        const assignedCoach = ($("studentCoachInput")?.value || "").trim().toLowerCase();
        if (!name) return;
        if (!db && !initFirebase()) {
          if (statusEl) statusEl.textContent = "Firebase unavailable.";
          return;
        }
        try {
          await db.collection("ba_students").add({
            name,
            gender,
            assignedCoach: assignedCoach || "",
            createdAt: Date.now()
          });
          if (statusEl) statusEl.textContent = `Added student: ${name}.`;
          if ($("studentNameInput")) $("studentNameInput").value = "";
          if ($("studentCoachInput")) $("studentCoachInput").value = "";
          loadStudents();
        } catch (_) {
          if (statusEl) statusEl.textContent = "Failed to add student.";
        }
      });
    }

    const loadProgressNotes = async () => {
      const notesBox = $("coachProgressNotesList");
      if (!notesBox) return;
      const allNotes = await fetchCollectionSafe("ba_session_notes");
      const uname = String(currentUser?.username || "").toLowerCase();
      const baseNotes = (isCoachView
        ? allNotes.filter((n) => String(n.username || "").toLowerCase() === uname)
        : allNotes
      ).sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));

      const noteFilterSel = $("filterNotesStudentSelect");
      if (noteFilterSel) {
        const prevFilter = noteFilterSel.value;
        const names = Array.from(new Set(baseNotes.map((n) => String(n.studentName || "").trim()).filter(Boolean))).sort();
        noteFilterSel.innerHTML = `<option value="">All Students</option>` + names.map((nm) => `<option value="${escapeHtml(nm)}">${escapeHtml(nm)}</option>`).join("");
        if (names.includes(prevFilter)) noteFilterSel.value = prevFilter;
      }

      const selectedNoteStudent = noteFilterSel?.value || "";
      const noteKw = String($("filterNotesKeywordInput")?.value || "").trim().toLowerCase();
      const mine = baseNotes.filter((n) => {
        const stOk = !selectedNoteStudent || String(n.studentName || "").trim() === selectedNoteStudent;
        const kwOk = !noteKw || `${n.studentName || ""} ${n.note || ""} ${n.coachName || ""}`.toLowerCase().includes(noteKw);
        return stOk && kwOk;
      });
      if ($("notesCountBadge")) $("notesCountBadge").textContent = String(mine.length);

      if ($("exportNotesCsvBtn")) {
        $("exportNotesCsvBtn").onclick = () => {
          const csvRows = mine.map((n) => [
            n.studentName || "",
            n.note || "",
            n.coachName || n.username || "",
            n.createdAt ? new Date(Number(n.createdAt)).toISOString() : ""
          ]);
          downloadCsvFile("born_athletes_student_notes.csv", ["StudentName", "ProgressNote", "Coach", "CreatedAtISO"], csvRows);
        };
      }

      if (!mine.length) {
        notesBox.innerHTML = `<p class="muted">No progress notes saved yet.</p>`;
        return;
      }

      notesBox.innerHTML = "";
      mine.slice(0, 10).forEach((n) => {
        const card = document.createElement("div");
        card.className = "user-row-card";
        const dt = n.createdAt ? new Date(Number(n.createdAt)).toLocaleString() : "";
        card.innerHTML = `
          <div>
            <strong>${escapeHtml(n.studentName || "Student")}</strong>
            <div class="mt-1">${escapeHtml(n.note || "")}</div>
            <div class="muted mt-1">${escapeHtml(dt)}</div>
          </div>
        `;
        notesBox.appendChild(card);
      });
    };

    if ($("studentSearchInput")) $("studentSearchInput").addEventListener("input", loadStudents);
    if ($("studentCoachFilterSelect")) $("studentCoachFilterSelect").addEventListener("change", loadStudents);
    if ($("resetStudentFiltersBtn")) {
      $("resetStudentFiltersBtn").addEventListener("click", () => {
        if ($("studentSearchInput")) $("studentSearchInput").value = "";
        if ($("studentCoachFilterSelect")) $("studentCoachFilterSelect").value = "";
        loadStudents();
      });
    }
    await loadStudents();
    if (isCoachView) {
      if ($("filterNotesStudentSelect")) $("filterNotesStudentSelect").addEventListener("change", loadProgressNotes);
      if ($("filterNotesKeywordInput")) $("filterNotesKeywordInput").addEventListener("input", loadProgressNotes);
      if ($("clearNoteFilterBtn")) {
        $("clearNoteFilterBtn").addEventListener("click", () => {
          if ($("filterNotesStudentSelect")) $("filterNotesStudentSelect").value = "";
          if ($("filterNotesKeywordInput")) $("filterNotesKeywordInput").value = "";
          loadProgressNotes();
        });
      }
      await loadProgressNotes();
    }
  }

  async function renderHistoryModule(bodyEl, isCoachView) {
    const uname = String(currentUser?.username || "").toLowerCase();
    bodyEl.innerHTML = `
      <div class="module-brand-strip"><img src="./logo.jpg" alt="Academy Logo" onerror="this.style.display='none'" /><span class="muted">Born Athletes • History</span></div>
      <h3>${isCoachView ? "My Activity History" : "Academy History"}</h3>
      <p class="muted mt-1">Combined summary of attendance check-ins/outs and coaching sessions.</p>
      <div class="form-grid-2 mt-3">
        <div class="field">
          <label for="historyCategoryFilter">Filter History</label>
          <select id="historyCategoryFilter">
            <option value="all">All Records</option>
            <option value="att">Attendance Only</option>
            <option value="sess">Sessions Only</option>
          </select>
        </div>
        <div class="field">
          <label for="historySearchInput">Search History</label>
          <input id="historySearchInput" type="text" placeholder="Coach, action, sport or distance..." />
        </div>
      </div>
      <div class="row mt-3">
        <button id="exportHistoryCsvBtn" type="button" class="btn btn-outline btn-sm">Export History CSV</button>
      </div>
      <div id="historyStatsEl" class="stat-grid mt-3"></div>
      <div id="historyFeedEl" class="user-list mt-4"><p class="muted">Loading history...</p></div>
    `;

    const [attRows, sessRows] = await Promise.all([
      fetchCollectionSafe("ba_attendance"),
      fetchCollectionSafe("ba_sessions")
    ]);

    const myAtt = isCoachView ? attRows.filter((r) => String(r.username || "").toLowerCase() === uname) : attRows;
    const mySess = isCoachView ? sessRows.filter((s) => String(s.username || "").toLowerCase() === uname) : sessRows;

    const statsEl = $("historyStatsEl");
    if (statsEl) {
      statsEl.innerHTML = `
        <div class="stat-card"><div class="muted">Attendance Logs</div><div class="stat-value">${myAtt.length}</div></div>
        <div class="stat-card"><div class="muted">Sessions</div><div class="stat-value">${mySess.length}</div></div>
      `;
    }

    const allCombined = [
      ...myAtt.map((r) => ({
        ts: Number(r.timestamp || 0),
        kind: "att",
        title: `${r.coachName || r.username || "Coach"} • ${String(r.action || "").toUpperCase()}${(r.autoCheckout || r.autoCheckIn) ? " (AUTO)" : ""}`,
        sub: `${r.timestamp ? new Date(Number(r.timestamp)).toLocaleString() : ""} • Dist: ${r.distanceMeters ?? "-"}m`
      })),
      ...mySess.map((s) => ({
        ts: Number(s.startedAt || 0),
        kind: "sess",
        title: `Session: ${s.sport || "Session"} (${String(s.status || "").toUpperCase()})`,
        sub: `${s.coachName || s.username || ""} • ${s.startedAt ? new Date(Number(s.startedAt)).toLocaleString() : ""}`
      }))
    ].sort((a, b) => b.ts - a.ts);

    const paintHistory = () => {
      const hKind = $("historyCategoryFilter")?.value || "all";
      const hQuery = String($("historySearchInput")?.value || "").trim().toLowerCase();
      const combined = allCombined.filter((x) => {
        const kOk = hKind === "all" || x.kind === hKind;
        const qOk = !hQuery || `${x.title || ""} ${x.sub || ""}`.toLowerCase().includes(hQuery);
        return kOk && qOk;
      });

      if ($("exportHistoryCsvBtn")) {
        $("exportHistoryCsvBtn").onclick = () => {
          const csvRows = combined.map((it) => [
            it.title,
            it.sub,
            it.ts ? new Date(it.ts).toISOString() : ""
          ]);
          downloadCsvFile("born_athletes_history.csv", ["Activity", "Details", "TimestampISO"], csvRows);
        };
      }

      const feedEl = $("historyFeedEl");
      if (!feedEl) return;
      if (!combined.length) {
        feedEl.innerHTML = `<p class="muted">No history records found.</p>`;
        return;
      }

      feedEl.innerHTML = "";
      combined.slice(0, 25).forEach((item) => {
        const card = document.createElement("div");
        card.className = "user-row-card";
        card.innerHTML = `
          <div>
            <strong>${escapeHtml(item.title)}</strong>
            <div class="muted">${escapeHtml(item.sub)}</div>
          </div>
        `;
        feedEl.appendChild(card);
      });
    };

    if ($("historyCategoryFilter")) $("historyCategoryFilter").addEventListener("change", paintHistory);
    if ($("historySearchInput")) $("historySearchInput").addEventListener("input", paintHistory);
    paintHistory();
  }


  function downloadCsvFile(filename, headers, rows) {
    const safeRows = Array.isArray(rows) ? rows : [];
    const confirmed = window.confirm(
      `Download CSV file "${filename}" with ${safeRows.length} record(s)?`
    );
    if (!confirmed) return;

    const escapeCsv = (val) => {
      const s = String(val ?? "");
      if (/[",\n\r]/.test(s)) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };
    const csvLines = [
      headers.map(escapeCsv).join(","),
      ...safeRows.map((r) => (Array.isArray(r) ? r.map(escapeCsv).join(",") : escapeCsv(r)))
    ];
    const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function renderAdminAlertsModule(bodyEl) {
    bodyEl.innerHTML = `
      <div class="module-brand-strip"><img src="./logo.jpg" alt="Academy Logo" onerror="this.style.display='none'" /><span class="muted">Born Athletes • Alerts</span></div>
      <div class="row"><h3>Admin In-App Alerts &amp; Activity Feed</h3><span id="alertsFilteredCountBadge" class="pill-role">0</span></div>
      <p class="muted mt-1">Unread badge tracks new check-ins, auto 50m check-outs/ins, daily attendance check-ins, sessions, and leave requests.</p>
      <div class="field mt-3">
        <label for="alertTypeFilterSelect">Filter Alert Type</label>
        <select id="alertTypeFilterSelect">
          <option value="">All Activity</option>
          <option value="CHECK-IN">Check-In / Auto Check-In</option>
          <option value="CHECK-OUT">Check-Out / Auto Check-Out</option>
          <option value="LEAVE">Leave Request</option>
          <option value="SESSION">Session</option>
        </select>
      </div>
      <div class="row mt-3">
        <button id="refreshAlertsBtn" type="button" class="btn btn-primary btn-sm">Refresh Alerts</button>
        <button id="markAlertsReadBtn" type="button" class="btn btn-outline btn-sm">Mark All as Read</button>
        <button id="exportAlertsCsvBtn" type="button" class="btn btn-outline btn-sm">Export CSV</button>
      </div>
      <p id="alertsStatusMsg" class="status-text mt-2"></p>
      <div id="adminAlertsFeed" class="user-list mt-3"><p class="muted">Loading alerts...</p></div>
    `;

    const feedEl = $("adminAlertsFeed");
    const statusEl = $("alertsStatusMsg");
    let latestExportRows = [];
    let latestMaxTs = 0;

    const loadAlerts = async () => {
      const [attRows, sessRows, leaveRows] = await Promise.all([
        fetchCollectionSafe("ba_attendance"),
        fetchCollectionSafe("ba_sessions"),
        fetchCollectionSafe("ba_leave_requests")
      ]);

      const lastSeen = getLastSeenAlertTs();
      const feed = [
        ...attRows.map((r) => {
          const actUpper = String(r.action || "ATTENDANCE").toUpperCase();
          const autoTag = (r.auto || r.autoCheckout || r.autoCheckIn) ? " (AUTO 50m)" : "";
          const dailyTag = r.firstCheckInOfDay ? " • FIRST CHECK-IN (ATTENDANCE MARKED)" : "";
          return {
            ts: Number(r.timestamp || 0),
            tag: actUpper,
            title: `${r.coachName || r.username || "Coach"} • ${actUpper}${autoTag}${dailyTag}`,
            sub: `${r.timestamp ? new Date(r.timestamp).toLocaleString() : ""} • Dist: ${r.distanceMeters ?? "-"}m (${r.withinRadius !== false ? "IN ZONE" : "OUTSIDE"})`,
            active: String(r.action || "").toLowerCase() === "check-in"
          };
        }),
        ...leaveRows.map((lr) => {
          const datesText = Array.isArray(lr.dates) && lr.dates.length ? lr.dates.join(", ") : (lr.dateStr || "-");
          return {
            ts: Number(lr.createdAt || 0),
            tag: "LEAVE",
            title: `Leave Request: ${lr.coachName || lr.username || "Coach"} (${String(lr.status || "pending").toUpperCase()})`,
            sub: `Date(s): ${datesText} • Reason: ${lr.reason || "-"}`,
            active: String(lr.status || "pending").toLowerCase() === "pending"
          };
        }),
        ...sessRows.map((s) => ({
          ts: Number(s.startedAt || 0),
          tag: "SESSION",
          title: `${s.studentName || s.sport || "Session"} (${String(s.status || "active").toUpperCase()})`,
          sub: `${s.coachName || s.username || "Coach"} • ${s.startedAt ? new Date(Number(s.startedAt)).toLocaleString() : ""}`,
          active: s.status === "active"
        }))
      ].sort((a, b) => b.ts - a.ts);

      const selectedAlertType = $("alertTypeFilterSelect")?.value || "";
      const filteredFeed = selectedAlertType
        ? feed.filter((it) => String(it.tag || "").toUpperCase() === selectedAlertType)
        : feed;

      if ($("alertsFilteredCountBadge")) $("alertsFilteredCountBadge").textContent = String(filteredFeed.length);
      latestMaxTs = feed.reduce((m, x) => Math.max(m, Number(x.ts || 0)), 0);
      latestExportRows = filteredFeed.map((item) => [
        item.tag,
        item.title,
        item.sub,
        item.ts ? new Date(item.ts).toISOString() : ""
      ]);

      if (!feedEl) return;
      if (!filteredFeed.length) {
        feedEl.innerHTML = `<p class="muted">No matching alerts or activity items.</p>`;
        return;
      }

      feedEl.innerHTML = "";
      filteredFeed.slice(0, 30).forEach((item) => {
        const isUnread = Number(item.ts || 0) > lastSeen;
        const card = document.createElement("div");
        card.className = "user-row-card";
        card.innerHTML = `
          <div>
            <div class="row">
              <strong>${escapeHtml(item.title)}</strong>
              ${isUnread ? `<span class="pill-role pill-inactive">NEW</span>` : ""}
            </div>
            <div class="muted mt-1">${escapeHtml(item.sub)}</div>
          </div>
          <span class="pill-role ${item.active ? "pill-active" : ""}">${escapeHtml(item.tag)}</span>
        `;
        feedEl.appendChild(card);
      });
    };

    if ($("alertTypeFilterSelect")) $("alertTypeFilterSelect").addEventListener("change", loadAlerts);
    if ($("refreshAlertsBtn")) $("refreshAlertsBtn").addEventListener("click", async () => {
      await loadAlerts();
      await refreshAdminAlertBadge();
      if (statusEl) statusEl.textContent = "Alerts refreshed.";
    });

    if ($("markAlertsReadBtn")) {
      $("markAlertsReadBtn").addEventListener("click", async () => {
        setLastSeenAlertTs(latestMaxTs || Date.now());
        await refreshAdminAlertBadge();
        await loadAlerts();
        if (statusEl) statusEl.textContent = "All alerts marked as read.";
      });
    }

    if ($("exportAlertsCsvBtn")) {
      $("exportAlertsCsvBtn").addEventListener("click", () => {
        downloadCsvFile("born_athletes_alerts.csv", ["Type", "Title", "Details", "TimestampISO"], latestExportRows);
      });
    }

    await loadAlerts();
  }


  function getLastSeenAlertTs() {
    try {
      return Number(localStorage.getItem(STORAGE_ADMIN_ALERTS_SEEN_KEY) || "0") || 0;
    } catch (_) {
      return 0;
    }
  }

  function setLastSeenAlertTs(ts) {
    try {
      localStorage.setItem(STORAGE_ADMIN_ALERTS_SEEN_KEY, String(Number(ts || Date.now())));
    } catch (_) {}
  }

  async function refreshAdminAlertBadge() {
    const badgeEl = $("adminAlertBadgeCount");
    if (!badgeEl) return;
    const [attRows, sessRows, leaveRows] = await Promise.all([
      fetchCollectionSafe("ba_attendance"),
      fetchCollectionSafe("ba_sessions"),
      fetchCollectionSafe("ba_leave_requests")
    ]);
    const allTs = [
      ...attRows.map((r) => Number(r.timestamp || 0)),
      ...sessRows.map((s) => Number(s.startedAt || 0)),
      ...leaveRows.map((lr) => Number(lr.createdAt || 0))
    ].filter((t) => t > 0);

    const lastSeen = getLastSeenAlertTs();
    const unreadCount = allTs.filter((t) => t > lastSeen).length;
    badgeEl.textContent = String(unreadCount);
  }

  function openAdminAlertsScreen() {
    activeRoleView = "admin";
    if ($("featureRoleBadge")) $("featureRoleBadge").textContent = "ADMIN • ALERTS";
    if ($("featureTitle")) $("featureTitle").textContent = "🔔 Alerts";
    if ($("featureSubtitle")) $("featureSubtitle").textContent = `Signed in as ${currentUser?.username || "admin"}`;
    const bodyEl = $("featureBody");
    if (bodyEl) {
      renderAdminAlertsModule(bodyEl);
    }
    showScreen("featureScreen");
  }


  async function renderFeesModule(bodyEl) {
    bodyEl.innerHTML = `
      <div class="module-brand-strip"><img src="./logo.jpg" alt="Academy Logo" onerror="this.style.display='none'" /><span class="muted">Born Athletes • Fees &amp; Dues</span></div>
      <div class="row"><h3>Student Fees &amp; Dues (<code>ba_fees</code>)</h3><span id="feesCountBadge" class="pill-role">0</span></div>
      <p class="muted mt-1">Record monthly/program fee payments, track pending dues, and export fee logs.</p>
      <form id="addFeeForm" class="mt-3">
        <div class="form-grid-2">
          <div class="field">
            <label for="feeStudentInput">Student Name</label>
            <input id="feeStudentInput" type="text" placeholder="Student name" required />
          </div>
          <div class="field">
            <label for="feeAmountInput">Amount (INR)</label>
            <input id="feeAmountInput" type="number" min="0" step="any" placeholder="1500" required />
          </div>
          <div class="field">
            <label for="feeMonthInput">Month / Batch</label>
            <input id="feeMonthInput" type="text" placeholder="Dec 2026" />
          </div>
          <div class="field">
            <label for="feeStatusSelect">Payment Status</label>
            <select id="feeStatusSelect">
              <option value="paid">PAID</option>
              <option value="pending">PENDING</option>
              <option value="partial">PARTIAL</option>
            </select>
          </div>
        </div>
        <div class="row mt-3">
          <button type="submit" class="btn btn-primary btn-sm">Save Fee Record</button>
          <button id="exportFeesCsvBtn" type="button" class="btn btn-outline btn-sm">Export Fees CSV</button>
        </div>
        <p id="feeStatusMsg" class="status-text mt-2"></p>
      </form>
      <div class="form-grid-2 mt-3">
        <div class="field">
          <label for="feeFilterStatus">Filter Status</label>
          <select id="feeFilterStatus">
            <option value="">All Statuses</option>
            <option value="paid">PAID</option>
            <option value="pending">PENDING</option>
            <option value="partial">PARTIAL</option>
          </select>
        </div>
        <div class="field">
          <label for="feeSearchInput">Search Student or Month</label>
          <input id="feeSearchInput" type="text" placeholder="Type name or month..." />
        </div>
      </div>
      <div id="feesStatsGrid" class="stat-grid mt-3"></div>
      <div id="feesListEl" class="user-list mt-3"><p class="muted">Loading fee records...</p></div>
    `;

    const statusEl = $("feeStatusMsg");
    const listEl = $("feesListEl");

    const loadFees = async () => {
      const rows = await fetchCollectionSafe("ba_fees");
      const fStatus = String($("feeFilterStatus")?.value || "").toLowerCase();
      const q = String($("feeSearchInput")?.value || "").trim().toLowerCase();

      const filtered = rows
        .filter((r) => {
          const stOk = !fStatus || String(r.status || "").toLowerCase() === fStatus;
          const qOk = !q || `${r.studentName || ""} ${r.monthLabel || ""}`.toLowerCase().includes(q);
          return stOk && qOk;
        })
        .sort((a, b) => Number(b.updatedAt || b.createdAt || 0) - Number(a.updatedAt || a.createdAt || 0));

      if ($("feesCountBadge")) $("feesCountBadge").textContent = String(filtered.length);
      const totalAmt = filtered.reduce((acc, r) => acc + (Number(r.amount) || 0), 0);
      const paidAmt = filtered
        .filter((r) => String(r.status || "").toLowerCase() === "paid")
        .reduce((acc, r) => acc + (Number(r.amount) || 0), 0);
      const pendingAmt = filtered
        .filter((r) => String(r.status || "").toLowerCase() !== "paid")
        .reduce((acc, r) => acc + (Number(r.amount) || 0), 0);

      if ($("feesStatsGrid")) {
        $("feesStatsGrid").innerHTML = `
          <div class="stat-card"><div class="muted">Total Shown</div><div class="stat-value">₹${totalAmt}</div></div>
          <div class="stat-card"><div class="muted">Paid</div><div class="stat-value">₹${paidAmt}</div></div>
          <div class="stat-card"><div class="muted">Pending / Partial</div><div class="stat-value">₹${pendingAmt}</div></div>
        `;
      }

      if ($("exportFeesCsvBtn")) {
        $("exportFeesCsvBtn").onclick = () => {
          const csvRows = filtered.map((r) => [
            r.studentName || "",
            r.monthLabel || "",
            r.amount ?? 0,
            String(r.status || "pending").toUpperCase(),
            r.updatedAt ? new Date(Number(r.updatedAt)).toISOString() : ""
          ]);
          downloadCsvFile("born_athletes_fees.csv", ["StudentName", "Month", "AmountINR", "Status", "UpdatedAtISO"], csvRows);
        };
      }

      if (!listEl) return;
      if (!filtered.length) {
        listEl.innerHTML = `<p class="muted">No fee records match this filter.</p>`;
        return;
      }

      listEl.innerHTML = "";
      filtered.slice(0, 30).forEach((r) => {
        const st = String(r.status || "pending").toLowerCase();
        const card = document.createElement("div");
        card.className = "user-row-card";
        const left = document.createElement("div");
        left.innerHTML = `
          <div class="row">
            <strong>${escapeHtml(r.studentName || "Student")}</strong>
            <span class="pill-role ${st === "paid" ? "pill-active" : "pill-inactive"}">${escapeHtml(st.toUpperCase())}</span>
          </div>
          <div class="muted mt-1">Amount: <strong>₹${escapeHtml(String(r.amount ?? 0))}</strong>${r.monthLabel ? ` • ${escapeHtml(r.monthLabel)}` : ""}</div>
        `;
        const right = document.createElement("div");
        right.className = "row";

        const toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.className = "btn btn-outline btn-sm";
        toggleBtn.textContent = st === "paid" ? "Mark Pending" : "Mark Paid";
        toggleBtn.addEventListener("click", async () => {
          try {
            const nextStatus = st === "paid" ? "pending" : "paid";
            await db.collection("ba_fees").doc(r.id).set({ status: nextStatus, updatedAt: Date.now() }, { merge: true });
            loadFees();
          } catch (_) {
            if (statusEl) statusEl.textContent = "Failed to update fee status.";
          }
        });
        right.appendChild(toggleBtn);
        card.appendChild(left);
        card.appendChild(right);
        listEl.appendChild(card);
      });
    };

    if ($("addFeeForm")) {
      $("addFeeForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const studentName = ($("feeStudentInput")?.value || "").trim();
        const amount = Number($("feeAmountInput")?.value || 0);
        const monthLabel = ($("feeMonthInput")?.value || "").trim();
        const status = $("feeStatusSelect")?.value || "paid";
        if (!studentName || Number.isNaN(amount)) return;
        if (!db && !initFirebase()) {
          if (statusEl) statusEl.textContent = "Firebase unavailable.";
          return;
        }
        try {
          await db.collection("ba_fees").add({
            studentName,
            amount,
            monthLabel,
            status,
            createdAt: Date.now(),
            updatedAt: Date.now()
          });
          if (statusEl) statusEl.textContent = `Saved fee record for ${studentName}.`;
          if ($("feeStudentInput")) $("feeStudentInput").value = "";
          if ($("feeAmountInput")) $("feeAmountInput").value = "";
          if ($("feeMonthInput")) $("feeMonthInput").value = "";
          loadFees();
        } catch (_) {
          if (statusEl) statusEl.textContent = "Could not save fee record.";
        }
      });
    }

    if ($("feeFilterStatus")) $("feeFilterStatus").addEventListener("change", loadFees);
    if ($("feeSearchInput")) $("feeSearchInput").addEventListener("input", loadFees);
    await loadFees();
  }

  async function renderEquipmentModule(bodyEl, isCoachView) {
    bodyEl.innerHTML = `
      <div class="module-brand-strip"><img src="./logo.jpg" alt="Academy Logo" onerror="this.style.display='none'" /><span class="muted">Born Athletes • Equipment</span></div>
      <div class="row"><h3>Sports Equipment &amp; Stock (<code>ba_equipment</code>)</h3><span id="eqCountBadge" class="pill-role">0</span></div>
      <p class="muted mt-1">Track training gear, cones, balls, and adaptive aids; adjust quantity or log condition.</p>
      <form id="addEquipmentForm" class="mt-3">
        <div class="form-grid-2">
          <div class="field">
            <label for="eqItemNameInput">Equipment / Gear Name</label>
            <input id="eqItemNameInput" type="text" placeholder="Agility Cones / Sensory Balls" required />
          </div>
          <div class="field">
            <label for="eqQtyInput">Quantity</label>
            <input id="eqQtyInput" type="number" min="0" value="10" required />
          </div>
          <div class="field">
            <label for="eqConditionSelect">Condition</label>
            <select id="eqConditionSelect">
              <option value="good">GOOD</option>
              <option value="needs_repair">NEEDS REPAIR</option>
              <option value="low_stock">LOW STOCK</option>
            </select>
          </div>
        </div>
        <div class="row mt-3">
          <button type="submit" class="btn btn-primary btn-sm">Add / Save Gear</button>
          <button id="exportEqCsvBtn" type="button" class="btn btn-outline btn-sm">Export Equipment CSV</button>
        </div>
        <p id="eqStatusMsg" class="status-text mt-2"></p>
      </form>
      <div class="field mt-3">
        <label for="eqSearchInput">Search Equipment</label>
        <input id="eqSearchInput" type="text" placeholder="Search gear name or condition..." />
      </div>
      <div id="eqStatsGrid" class="stat-grid mt-3"></div>
      <div id="eqListEl" class="user-list mt-3"><p class="muted">Loading equipment...</p></div>
    `;

    const statusEl = $("eqStatusMsg");
    const listEl = $("eqListEl");

    const loadEquipment = async () => {
      const rows = await fetchCollectionSafe("ba_equipment");
      const q = String($("eqSearchInput")?.value || "").trim().toLowerCase();
      const filtered = rows
        .filter((r) => !q || `${r.name || ""} ${r.condition || ""}`.toLowerCase().includes(q))
        .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));

      if ($("eqCountBadge")) $("eqCountBadge").textContent = String(filtered.length);
      const totalUnits = filtered.reduce((acc, r) => acc + (Number(r.quantity) || 0), 0);
      const repairCount = filtered.filter((r) => String(r.condition || "").toLowerCase() === "needs_repair").length;

      if ($("eqStatsGrid")) {
        $("eqStatsGrid").innerHTML = `
          <div class="stat-card"><div class="muted">Items</div><div class="stat-value">${filtered.length}</div></div>
          <div class="stat-card"><div class="muted">Total Units</div><div class="stat-value">${totalUnits}</div></div>
          <div class="stat-card"><div class="muted">Needs Repair</div><div class="stat-value">${repairCount}</div></div>
        `;
      }

      if ($("exportEqCsvBtn")) {
        $("exportEqCsvBtn").onclick = () => {
          const csvRows = filtered.map((r) => [
            r.name || "",
            r.quantity ?? 0,
            String(r.condition || "good").toUpperCase(),
            r.updatedBy || ""
          ]);
          downloadCsvFile("born_athletes_equipment.csv", ["ItemName", "Quantity", "Condition", "UpdatedBy"], csvRows);
        };
      }

      if (!listEl) return;
      if (!filtered.length) {
        listEl.innerHTML = `<p class="muted">No equipment items found.</p>`;
        return;
      }

      listEl.innerHTML = "";
      filtered.forEach((r) => {
        const qty = Number(r.quantity) || 0;
        const cond = String(r.condition || "good").toLowerCase();
        const card = document.createElement("div");
        card.className = "user-row-card";
        const left = document.createElement("div");
        left.innerHTML = `
          <div class="row">
            <strong>${escapeHtml(r.name || "Gear")}</strong>
            <span class="pill-role ${cond === "good" ? "pill-active" : "pill-inactive"}">${escapeHtml(cond.replace("_", " ").toUpperCase())}</span>
          </div>
          <div class="muted mt-1">Stock: <strong>${qty}</strong>${r.updatedBy ? ` • By ${escapeHtml(r.updatedBy)}` : ""}</div>
        `;
        const right = document.createElement("div");
        right.className = "row";

        const minusBtn = document.createElement("button");
        minusBtn.type = "button";
        minusBtn.className = "btn btn-outline btn-sm";
        minusBtn.textContent = "-1";
        minusBtn.addEventListener("click", async () => {
          try {
            const nextQty = Math.max(0, qty - 1);
            await db.collection("ba_equipment").doc(r.id).set({
              quantity: nextQty,
              updatedBy: currentUser?.username || "user",
              updatedAt: Date.now()
            }, { merge: true });
            loadEquipment();
          } catch (_) {}
        });

        const plusBtn = document.createElement("button");
        plusBtn.type = "button";
        plusBtn.className = "btn btn-outline btn-sm";
        plusBtn.textContent = "+1";
        plusBtn.addEventListener("click", async () => {
          try {
            await db.collection("ba_equipment").doc(r.id).set({
              quantity: qty + 1,
              updatedBy: currentUser?.username || "user",
              updatedAt: Date.now()
            }, { merge: true });
            loadEquipment();
          } catch (_) {}
        });

        right.appendChild(minusBtn);
        right.appendChild(plusBtn);
        if (!isCoachView) {
          const delBtn = document.createElement("button");
          delBtn.type = "button";
          delBtn.className = "btn btn-danger btn-sm";
          delBtn.textContent = "Delete";
          delBtn.addEventListener("click", async () => {
            try {
              await db.collection("ba_equipment").doc(r.id).delete();
              loadEquipment();
            } catch (_) {}
          });
          right.appendChild(delBtn);
        }

        card.appendChild(left);
        card.appendChild(right);
        listEl.appendChild(card);
      });
    };

    if ($("addEquipmentForm")) {
      $("addEquipmentForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const name = ($("eqItemNameInput")?.value || "").trim();
        const quantity = Math.max(0, parseInt($("eqQtyInput")?.value || "0", 10));
        const condition = $("eqConditionSelect")?.value || "good";
        if (!name) return;
        if (!db && !initFirebase()) {
          if (statusEl) statusEl.textContent = "Firebase unavailable.";
          return;
        }
        try {
          await db.collection("ba_equipment").add({
            name,
            quantity,
            condition,
            updatedBy: currentUser?.username || "user",
            createdAt: Date.now(),
            updatedAt: Date.now()
          });
          if (statusEl) statusEl.textContent = `Saved ${name}.`;
          if ($("eqItemNameInput")) $("eqItemNameInput").value = "";
          loadEquipment();
        } catch (_) {
          if (statusEl) statusEl.textContent = "Could not save equipment.";
        }
      });
    }

    if ($("eqSearchInput")) $("eqSearchInput").addEventListener("input", loadEquipment);
    await loadEquipment();
  }

  async function renderEventsModule(bodyEl, isCoachView) {
    bodyEl.innerHTML = `
      <div class="module-brand-strip"><img src="./logo.jpg" alt="Academy Logo" onerror="this.style.display='none'" /><span class="muted">Born Athletes • Schedule</span></div>
      <div class="row"><h3>Training Schedule &amp; Events (<code>ba_events</code>)</h3><span id="eventsCountBadge" class="pill-role">0</span></div>
      <p class="muted mt-1">Plan upcoming camps, trials, matches, or special training sessions.</p>
      ${!isCoachView ? `
        <form id="addEventForm" class="mt-3">
          <div class="form-grid-2">
            <div class="field">
              <label for="eventTitleInput">Event / Camp Title</label>
              <input id="eventTitleInput" type="text" placeholder="Special Needs Athletics Camp" required />
            </div>
            <div class="field">
              <label for="eventDateInput">Date</label>
              <input id="eventDateInput" type="date" required />
            </div>
            <div class="field">
              <label for="eventVenueInput">Venue / Ground</label>
              <input id="eventVenueInput" type="text" placeholder="Academy Ground" />
            </div>
          </div>
          <div class="row mt-3">
            <button type="submit" class="btn btn-primary btn-sm">Add Event</button>
            <button id="exportEventsCsvBtn" type="button" class="btn btn-outline btn-sm">Export Schedule CSV</button>
          </div>
          <p id="eventStatusMsg" class="status-text mt-2"></p>
        </form>
      ` : `
        <div class="row mt-3">
          <button id="exportEventsCsvBtn" type="button" class="btn btn-outline btn-sm">Export Schedule CSV</button>
        </div>
        <p id="eventStatusMsg" class="status-text mt-2"></p>
      `}
      <div id="eventsListEl" class="user-list mt-3"><p class="muted">Loading schedule...</p></div>
    `;

    const statusEl = $("eventStatusMsg");
    const listEl = $("eventsListEl");

    const loadEvents = async () => {
      const rows = await fetchCollectionSafe("ba_events");
      rows.sort((a, b) => String(a.dateStr || "").localeCompare(String(b.dateStr || "")));
      if ($("eventsCountBadge")) $("eventsCountBadge").textContent = String(rows.length);

      if ($("exportEventsCsvBtn")) {
        $("exportEventsCsvBtn").onclick = () => {
          const csvRows = rows.map((ev) => [
            ev.title || "",
            ev.dateStr || "",
            ev.venue || "",
            String(ev.status || "upcoming").toUpperCase()
          ]);
          downloadCsvFile("born_athletes_schedule.csv", ["Title", "Date", "Venue", "Status"], csvRows);
        };
      }

      if (!listEl) return;
      if (!rows.length) {
        listEl.innerHTML = `<p class="muted">No events scheduled yet.</p>`;
        return;
      }

      listEl.innerHTML = "";
      rows.forEach((ev) => {
        const isDone = String(ev.status || "").toLowerCase() === "completed";
        const card = document.createElement("div");
        card.className = "user-row-card";
        const left = document.createElement("div");
        left.innerHTML = `
          <div class="row">
            <strong>${escapeHtml(ev.title || "Event")}</strong>
            <span class="pill-role ${isDone ? "" : "pill-active"}">${escapeHtml(isDone ? "COMPLETED" : "UPCOMING")}</span>
          </div>
          <div class="muted mt-1">Date: <strong>${escapeHtml(ev.dateStr || "-")}</strong>${ev.venue ? ` • Venue: ${escapeHtml(ev.venue)}` : ""}</div>
        `;
        card.appendChild(left);

        if (!isCoachView) {
          const doneBtn = document.createElement("button");
          doneBtn.type = "button";
          doneBtn.className = "btn btn-outline btn-sm";
          doneBtn.textContent = isDone ? "Reopen" : "Mark Done";
          doneBtn.addEventListener("click", async () => {
            try {
              await db.collection("ba_events").doc(ev.id).set({
                status: isDone ? "upcoming" : "completed",
                updatedAt: Date.now()
              }, { merge: true });
              loadEvents();
            } catch (_) {}
          });
          card.appendChild(doneBtn);
        }

        listEl.appendChild(card);
      });
    };

    if (!isCoachView && $("addEventForm")) {
      $("addEventForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const title = ($("eventTitleInput")?.value || "").trim();
        const dateStr = ($("eventDateInput")?.value || "").trim();
        const venue = ($("eventVenueInput")?.value || "").trim();
        if (!title || !dateStr) return;
        if (!db && !initFirebase()) {
          if (statusEl) statusEl.textContent = "Firebase unavailable.";
          return;
        }
        try {
          await db.collection("ba_events").add({
            title,
            dateStr,
            venue,
            status: "upcoming",
            createdBy: currentUser?.username || "admin",
            createdAt: Date.now()
          });
          if (statusEl) statusEl.textContent = `Added event: ${title}.`;
          if ($("eventTitleInput")) $("eventTitleInput").value = "";
          if ($("eventDateInput")) $("eventDateInput").value = "";
          if ($("eventVenueInput")) $("eventVenueInput").value = "";
          loadEvents();
        } catch (_) {
          if (statusEl) statusEl.textContent = "Failed to add event.";
        }
      });
    }

    await loadEvents();
  }

  async function renderLeaveModule(bodyEl, isCoachView) {
    const uname = String(currentUser?.username || "").toLowerCase();
    bodyEl.innerHTML = `
      <div class="module-brand-strip"><img src="./logo.jpg" alt="Academy Logo" onerror="this.style.display='none'" /><span class="muted">Born Athletes • Leave Requests</span></div>
      <div class="row-between" style="flex-wrap:wrap;gap:8px;">
        <div class="row"><h3>Leave &amp; Shift Requests (<code>ba_leave_requests</code>)</h3><span id="leaveCountBadge" class="pill-role">0</span></div>
        <button id="enableLeaveNotifBtn" type="button" class="btn btn-outline btn-sm">🔔 Enable Notifications</button>
      </div>
      <p class="muted mt-1">${isCoachView ? "Select a single date, multiple dates, or a date range (and optionally tick specific days like Sun/Mon in that range)." : "Review and approve or reject coach leave requests."}</p>
      ${isCoachView ? `
        <form id="leaveRequestForm" class="mt-3">
          <div class="form-grid-2">
            <div class="field">
              <label for="leaveModeSelect">Date Selection Mode</label>
              <select id="leaveModeSelect">
                <option value="range">Date Range (From – To)</option>
                <option value="multi">Multiple Specific Dates</option>
                <option value="single">Single Date</option>
              </select>
            </div>
            <div class="field" id="leaveSingleWrap" style="display:none;">
              <label for="leaveDateInput">Leave Date</label>
              <input id="leaveDateInput" type="date" />
            </div>
            <div class="field" id="leaveFromWrap">
              <label for="leaveFromDateInput">From Date</label>
              <input id="leaveFromDateInput" type="date" />
            </div>
            <div class="field" id="leaveToWrap">
              <label for="leaveToDateInput">To Date</label>
              <input id="leaveToDateInput" type="date" />
            </div>
          </div>

          <div id="leaveWeekdayFilterWrap" class="mt-2">
            <label class="muted">Filter Specific Day(s) inside Date Range (leave unticked for all days in range, or tick only the day(s) you want):</label>
            <div class="row mt-1" style="flex-wrap:wrap;gap:8px;">
              <label class="checkbox-row"><input type="checkbox" class="leave-wd-cb" value="0" /><span>Sun</span></label>
              <label class="checkbox-row"><input type="checkbox" class="leave-wd-cb" value="1" /><span>Mon</span></label>
              <label class="checkbox-row"><input type="checkbox" class="leave-wd-cb" value="2" /><span>Tue</span></label>
              <label class="checkbox-row"><input type="checkbox" class="leave-wd-cb" value="3" /><span>Wed</span></label>
              <label class="checkbox-row"><input type="checkbox" class="leave-wd-cb" value="4" /><span>Thu</span></label>
              <label class="checkbox-row"><input type="checkbox" class="leave-wd-cb" value="5" /><span>Fri</span></label>
              <label class="checkbox-row"><input type="checkbox" class="leave-wd-cb" value="6" /><span>Sat</span></label>
            </div>
          </div>

          <div id="leaveMultiWrap" class="mt-2" style="display:none;">
            <div class="row">
              <input id="leavePickMultiDateInput" type="date" style="max-width:200px;" />
              <button id="addMultiLeaveDateBtn" type="button" class="btn btn-outline btn-sm">+ Add Date</button>
              <button id="clearMultiLeaveDatesBtn" type="button" class="btn btn-outline btn-sm">Clear Dates</button>
            </div>
            <div id="selectedMultiDatesChips" class="row mt-2" style="flex-wrap:wrap;gap:6px;"></div>
          </div>

          <div id="leaveSelectedDatesPreview" class="gps-summary mt-2">
            <div class="row-between" style="flex-wrap:wrap;gap:6px;">
              <div><strong>Selected Leave Dates:</strong> <span id="leavePreviewText">None selected</span></div>
              <div class="row" id="leaveRangeQuickBtns" style="gap:6px;">
                <button id="leaveIncludeAllRangeBtn" type="button" class="btn btn-outline btn-sm">Select All</button>
                <button id="leaveClearExcludedBtn" type="button" class="btn btn-outline btn-sm hidden">Reset Skipped</button>
              </div>
            </div>
            <p class="muted mt-1" id="leaveChipHint" style="font-size:12px;">Tap any date chip below to skip/unselect a day you will attend.</p>
            <div id="leaveRangeDateChips" class="leave-date-chips-wrap"></div>
          </div>

          <div class="field mt-2">
            <label for="leaveReasonInput">Reason</label>
            <input id="leaveReasonInput" type="text" placeholder="Personal / Medical / Camp" required />
          </div>
          <div class="row mt-3">
            <button type="submit" class="btn btn-primary btn-sm">Submit Leave Request</button>
          </div>
          <p id="leaveStatusMsg" class="status-text mt-2"></p>
        </form>
      ` : `<p id="leaveStatusMsg" class="status-text mt-2"></p>`}
      <div id="leaveListEl" class="user-list mt-3"><p class="muted">Loading leave requests...</p></div>
    `;

    const statusEl = $("leaveStatusMsg");
    const listEl = $("leaveListEl");
    let customMultiDates = [];
    let excludedRangeDates = new Set();

    const fmtLocalYmd = (d) => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${y}-${m}-${day}`;
    };

    const computeRangeBaseDates = () => {
      const fromStr = ($("leaveFromDateInput")?.value || "").trim();
      const toStr = ($("leaveToDateInput")?.value || "").trim();
      if (!fromStr || !toStr) return [];
      const start = new Date(`${fromStr}T00:00:00`);
      const end = new Date(`${toStr}T00:00:00`);
      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return [];

      const checkedDays = Array.from(bodyEl.querySelectorAll(".leave-wd-cb:checked")).map((cb) => Number(cb.value));
      const out = [];
      const cur = new Date(start.getTime());
      let safety = 0;
      while (cur <= end && safety < 366) {
        if (!checkedDays.length || checkedDays.includes(cur.getDay())) {
          out.push(fmtLocalYmd(cur));
        }
        cur.setDate(cur.getDate() + 1);
        safety += 1;
      }
      return out;
    };

    const computeSelectedDates = () => {
      const mode = $("leaveModeSelect")?.value || "range";
      if (mode === "single") {
        const v = ($("leaveDateInput")?.value || "").trim();
        return v ? [v] : [];
      }
      if (mode === "multi") {
        return [...customMultiDates].sort();
      }
      return computeRangeBaseDates().filter((dt) => !excludedRangeDates.has(dt));
    };

    const dayLabelShort = (ymd) => {
      const d = new Date(`${ymd}T00:00:00`);
      if (Number.isNaN(d.getTime())) return ymd;
      const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      return `${ymd} (${days[d.getDay()]})`;
    };

    const updateLeaveDatePreview = () => {
      const mode = $("leaveModeSelect")?.value || "range";
      const baseRange = mode === "range" ? computeRangeBaseDates() : [];
      const dates = computeSelectedDates();
      const prevEl = $("leavePreviewText");
      const chipsWrap = $("leaveRangeDateChips");
      const hintEl = $("leaveChipHint");
      const quickBtns = $("leaveRangeQuickBtns");
      const clearExcBtn = $("leaveClearExcludedBtn");

      if (prevEl) {
        prevEl.textContent = dates.length ? `${dates.length} day(s): ${dates.join(", ")}` : "None selected";
      }

      if (quickBtns) quickBtns.style.display = mode === "range" && baseRange.length ? "flex" : "none";
      if (clearExcBtn) clearExcBtn.classList.toggle("hidden", excludedRangeDates.size === 0);
      if (hintEl) hintEl.style.display = mode === "range" && baseRange.length ? "" : "none";

      if (chipsWrap) {
        chipsWrap.innerHTML = "";
        if (mode === "range" && baseRange.length) {
          baseRange.forEach((dt) => {
            const isExcluded = excludedRangeDates.has(dt);
            const chip = document.createElement("button");
            chip.type = "button";
            chip.className = `leave-date-chip${isExcluded ? " excluded" : ""}`;
            chip.textContent = isExcluded ? `${dayLabelShort(dt)} +` : `${dayLabelShort(dt)} ✓`;
            chip.title = isExcluded ? "Tap to include this date in leave" : "Tap to skip/unselect (attending this day)";
            chip.addEventListener("click", () => {
              if (excludedRangeDates.has(dt)) {
                excludedRangeDates.delete(dt);
              } else {
                excludedRangeDates.add(dt);
              }
              updateLeaveDatePreview();
            });
            chipsWrap.appendChild(chip);
          });
        }
      }
    };

    const renderMultiChips = () => {
      const wrap = $("selectedMultiDatesChips");
      if (!wrap) return;
      if (!customMultiDates.length) {
        wrap.innerHTML = `<span class="muted">No individual dates added yet.</span>`;
        return;
      }
      wrap.innerHTML = "";
      customMultiDates.sort().forEach((dt) => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "btn btn-outline btn-sm";
        chip.textContent = `${dt} ✕`;
        chip.addEventListener("click", () => {
          customMultiDates = customMultiDates.filter((x) => x !== dt);
          renderMultiChips();
          updateLeaveDatePreview();
        });
        wrap.appendChild(chip);
      });
    };

    const loadLeaves = async () => {
      const rows = await fetchCollectionSafe("ba_leave_requests");
      const scoped = isCoachView
        ? rows.filter((r) => String(r.username || "").toLowerCase() === uname)
        : rows;
      scoped.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
      if ($("leaveCountBadge")) $("leaveCountBadge").textContent = String(scoped.length);

      if (!listEl) return;
      if (!scoped.length) {
        listEl.innerHTML = `<p class="muted">No leave requests found.</p>`;
        return;
      }

      listEl.innerHTML = "";
      scoped.forEach((lr) => {
        const st = String(lr.status || "pending").toLowerCase();
        const datesDisplay = Array.isArray(lr.dates) && lr.dates.length
          ? `${lr.dates.join(", ")} (${lr.dates.length} day${lr.dates.length > 1 ? "s" : ""})`
          : (lr.dateStr || "-");
        const card = document.createElement("div");
        card.className = "user-row-card";
        const left = document.createElement("div");
        left.innerHTML = `
          <div class="row">
            <strong>${escapeHtml(lr.coachName || lr.username || "Coach")}</strong>
            <span class="pill-role ${st === "approved" ? "pill-active" : st === "rejected" ? "pill-inactive" : ""}">${escapeHtml(st.toUpperCase())}</span>
          </div>
          <div class="muted mt-1">Date(s): <strong>${escapeHtml(datesDisplay)}</strong> • Reason: ${escapeHtml(lr.reason || "-")}</div>
        `;
        card.appendChild(left);

        if (!isCoachView) {
          const right = document.createElement("div");
          right.className = "row";

          const appBtn = document.createElement("button");
          appBtn.type = "button";
          appBtn.className = "btn btn-primary btn-sm";
          appBtn.textContent = "Approve";
          appBtn.addEventListener("click", async () => {
            try {
              await db.collection("ba_leave_requests").doc(lr.id).set({ status: "approved", reviewedAt: Date.now() }, { merge: true });
              loadLeaves();
            } catch (_) {}
          });

          const rejBtn = document.createElement("button");
          rejBtn.type = "button";
          rejBtn.className = "btn btn-danger btn-sm";
          rejBtn.textContent = "Reject";
          rejBtn.addEventListener("click", async () => {
            try {
              await db.collection("ba_leave_requests").doc(lr.id).set({ status: "rejected", reviewedAt: Date.now() }, { merge: true });
              loadLeaves();
            } catch (_) {}
          });

          right.appendChild(appBtn);
          right.appendChild(rejBtn);
          card.appendChild(right);
        }

        listEl.appendChild(card);
      });
    };

    if (isCoachView && $("leaveRequestForm")) {
      $("leaveModeSelect")?.addEventListener("change", () => {
        const mode = $("leaveModeSelect")?.value || "range";
        if ($("leaveSingleWrap")) $("leaveSingleWrap").style.display = mode === "single" ? "" : "none";
        if ($("leaveFromWrap")) $("leaveFromWrap").style.display = mode === "range" ? "" : "none";
        if ($("leaveToWrap")) $("leaveToWrap").style.display = mode === "range" ? "" : "none";
        if ($("leaveWeekdayFilterWrap")) $("leaveWeekdayFilterWrap").style.display = mode === "range" ? "" : "none";
        if ($("leaveMultiWrap")) $("leaveMultiWrap").style.display = mode === "multi" ? "" : "none";
        updateLeaveDatePreview();
      });

      $("leaveDateInput")?.addEventListener("change", updateLeaveDatePreview);
      $("leaveFromDateInput")?.addEventListener("change", updateLeaveDatePreview);
      $("leaveToDateInput")?.addEventListener("change", updateLeaveDatePreview);
      bodyEl.querySelectorAll(".leave-wd-cb").forEach((cb) => cb.addEventListener("change", updateLeaveDatePreview));

      $("addMultiLeaveDateBtn")?.addEventListener("click", () => {
        const val = ($("leavePickMultiDateInput")?.value || "").trim();
        if (val && !customMultiDates.includes(val)) {
          customMultiDates.push(val);
          renderMultiChips();
          updateLeaveDatePreview();
        }
      });

      $("clearMultiLeaveDatesBtn")?.addEventListener("click", () => {
        customMultiDates = [];
        renderMultiChips();
        updateLeaveDatePreview();
      });

      $("leaveIncludeAllRangeBtn")?.addEventListener("click", () => {
        excludedRangeDates.clear();
        updateLeaveDatePreview();
      });

      $("leaveClearExcludedBtn")?.addEventListener("click", () => {
        excludedRangeDates.clear();
        updateLeaveDatePreview();
      });

      renderMultiChips();
      updateLeaveDatePreview();

      $("leaveRequestForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const selectedDates = computeSelectedDates();
        const reason = ($("leaveReasonInput")?.value || "").trim();
        if (!selectedDates.length) {
          if (statusEl) statusEl.textContent = "Please select at least one valid leave date.";
          return;
        }
        if (!reason) return;
        if (!db && !initFirebase()) {
          if (statusEl) statusEl.textContent = "Firebase unavailable.";
          return;
        }
        try {
          const dateSummary = selectedDates.length === 1
            ? selectedDates[0]
            : `${selectedDates[0]} to ${selectedDates[selectedDates.length - 1]} (${selectedDates.length} days)`;
          await db.collection("ba_leave_requests").add({
            username: uname,
            coachName: currentUser?.name || uname,
            dateStr: dateSummary,
            dates: selectedDates,
            reason,
            status: "pending",
            createdAt: Date.now()
          });
          if (statusEl) statusEl.textContent = `Leave request submitted for ${selectedDates.length} date(s).`;
          if ($("leaveDateInput")) $("leaveDateInput").value = "";
          if ($("leaveFromDateInput")) $("leaveFromDateInput").value = "";
          if ($("leaveToDateInput")) $("leaveToDateInput").value = "";
          if ($("leaveReasonInput")) $("leaveReasonInput").value = "";
          customMultiDates = [];
          excludedRangeDates.clear();
          bodyEl.querySelectorAll(".leave-wd-cb").forEach((cb) => { cb.checked = false; });
          renderMultiChips();
          updateLeaveDatePreview();
          loadLeaves();
        } catch (_) {
          if (statusEl) statusEl.textContent = "Failed to submit leave request.";
        }
      });
    }

    const notifBtn = $("enableLeaveNotifBtn");
    if (notifBtn) {
      const syncNotifBtn = () => {
        if (!("Notification" in window)) {
          notifBtn.textContent = "🔔 In-App Alerts On";
          notifBtn.disabled = true;
        } else if (Notification.permission === "granted") {
          notifBtn.textContent = "🔔 Notifications On";
          notifBtn.disabled = true;
        } else if (Notification.permission === "denied") {
          notifBtn.textContent = "🔕 Notifications Blocked";
          notifBtn.disabled = true;
        } else {
          notifBtn.textContent = "🔔 Enable Notifications";
          notifBtn.disabled = false;
        }
      };
      syncNotifBtn();
      notifBtn.addEventListener("click", async () => {
        if ("Notification" in window && Notification.permission === "default") {
          try { await Notification.requestPermission(); } catch (_) {}
          syncNotifBtn();
        }
      });
    }

    await loadLeaves();
  }

  let __coachGeofenceTimer = null;
  let __lastAutoFenceState = null;

  function stopCoachGeofenceMonitor() {
    if (__coachGeofenceTimer) {
      clearInterval(__coachGeofenceTimer);
      __coachGeofenceTimer = null;
    }
    __lastAutoFenceState = null;
  }

  function getTodayLocalDateStr(ts = Date.now()) {
    const d = new Date(ts);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  async function evaluateCoach50mGeofenceOnce() {
    if (!currentUser || String(currentUser.role || "").toLowerCase() !== "coach") return;
    if (!navigator.geolocation || (!db && !initFirebase())) return;
    const cfg = await fetchAcademyConfig();
    if (!cfg || typeof cfg.centerLat !== "number" || typeof cfg.centerLng !== "number") return;
    const fenceRadiusMeters = Number(cfg.radiusMeters || 50) || 50;
    const coachId = String(currentUser.username || currentUser.id || "").toLowerCase();
    const coachName = currentUser.name || coachId;

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const dist = calculateDistanceMeters(lat, lng, cfg.centerLat, cfg.centerLng);
        const insideFence = dist <= fenceRadiusMeters;
        const nextState = insideFence ? "IN" : "OUT";
        const todayStr = getTodayLocalDateStr();

        const existingRows = await fetchCoachAttendanceRows(coachId);
        const todayRows = existingRows.filter((r) => {
          const rDate = r.dateStr || (r.timestamp ? getTodayLocalDateStr(Number(r.timestamp)) : "");
          return rDate === todayStr;
        });
        const hasCheckedInToday = todayRows.some((r) => String(r.action || "").toLowerCase() === "check-in");
        const latestToday = todayRows[0] || null;
        const latestTodayAction = latestToday ? String(latestToday.action || "").toLowerCase() : "";

        // Auto Check-Out / Auto Check-In only applies after the coach's first check-in of the day
        if (!hasCheckedInToday) {
          __lastAutoFenceState = nextState;
          return;
        }

        if (!insideFence && latestTodayAction === "check-in") {
          __lastAutoFenceState = "OUT";
          const nowTs = Date.now();
          const entry = {
            username: coachId,
            coachName,
            action: "check-out",
            auto: true,
            autoCheckout: true,
            source: "auto-geofence-50m",
            lat,
            lng,
            distanceMeters: dist,
            radiusMeters: fenceRadiusMeters,
            withinRadius: false,
            timestamp: nowTs,
            dateStr: todayStr
          };
          const docRef = await db.collection("ba_attendance").add(entry);
          recentAttendanceCache = mergeAttendanceRows([{ id: docRef.id, ...entry }], recentAttendanceCache, coachId);
          await db.collection("ba_config").doc("academy").set({
            coachCheckInStatus: {
              ...(cfg.coachCheckInStatus || {}),
              [coachId]: { checkedIn: false, autoOut: true, outAt: nowTs, distanceMeters: dist }
            }
          }, { merge: true });
          if ($("checkInStatusMsg")) {
            $("checkInStatusMsg").textContent = `Auto Checked-Out (${dist}m > ${fenceRadiusMeters}m). Admin notified.`;
            await loadCoachAttendanceLogs();
          }
          return;
        }

        if (insideFence && latestTodayAction === "check-out") {
          __lastAutoFenceState = "IN";
          const nowTs = Date.now();
          const entry = {
            username: coachId,
            coachName,
            action: "check-in",
            auto: true,
            autoCheckIn: true,
            source: "auto-geofence-50m",
            lat,
            lng,
            distanceMeters: dist,
            radiusMeters: fenceRadiusMeters,
            withinRadius: true,
            timestamp: nowTs,
            dateStr: todayStr
          };
          const docRef = await db.collection("ba_attendance").add(entry);
          recentAttendanceCache = mergeAttendanceRows([{ id: docRef.id, ...entry }], recentAttendanceCache, coachId);
          await db.collection("ba_config").doc("academy").set({
            coachCheckInStatus: {
              ...(cfg.coachCheckInStatus || {}),
              [coachId]: { checkedIn: true, autoIn: true, inAt: nowTs, distanceMeters: dist }
            }
          }, { merge: true });
          if ($("checkInStatusMsg")) {
            $("checkInStatusMsg").textContent = `Same-day Auto Checked-In (${dist}m ≤ ${fenceRadiusMeters}m). Admin notified.`;
            await loadCoachAttendanceLogs();
          }
          return;
        }

        __lastAutoFenceState = nextState;
      },
      () => {},
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 5000 }
    );
  }

  function startCoachGeofenceMonitor() {
    stopCoachGeofenceMonitor();
    evaluateCoach50mGeofenceOnce();
    __coachGeofenceTimer = setInterval(evaluateCoach50mGeofenceOnce, 20000);
  }

  async function renderCoachAddRemoveModule(bodyEl) {
    bodyEl.innerHTML = `
      <div class="module-brand-strip"><img src="./logo.jpg" alt="Academy Logo" onerror="this.style.display='none'" /><span class="muted">Born Athletes • Coach Add &amp; Remove</span></div>
      <div class="row"><h3>Coach Add &amp; Remove (<code>ba_users</code>)</h3><span id="coachManageCountBadge" class="pill-role">0</span></div>
      <p class="muted mt-1">Enter <strong>Coach Full Name</strong> (e.g. <code>Vishal Parmar</code>) — Coach ID (<code>coach.vishal</code>) and Password (<code>Parmar@2007</code>) are generated automatically.</p>
      <form id="coachManageForm" class="mt-3">
        <div class="form-grid-2">
          <div class="field"><label for="cmCoachNameInput">Coach Full Name</label><input id="cmCoachNameInput" type="text" placeholder="Vishal Parmar" required /></div>
          <div class="field"><label for="cmCoachGenderSelect">Gender</label><select id="cmCoachGenderSelect" required><option value="Male">Male</option><option value="Female">Female</option></select></div>
        </div>
        <div id="cmCoachPreviewBox" class="gps-summary mt-3">
          <strong>Auto Preview:</strong> ID: <code id="cmCoachIdPreview">coach.vishal</code> • Password: <code id="cmCoachPassPreview">Parmar@2007</code>
        </div>
        <div class="row mt-3"><button type="submit" class="btn btn-primary btn-sm">Add Coach</button></div>
        <p id="cmStatusMsg" class="status-text mt-2"></p>
      </form>
      <div id="cmCoachList" class="user-list mt-3"><p class="muted">Loading coaches...</p></div>
    `;

    const loadCoaches = async () => {
      const users = await fetchCollectionSafe("ba_users");
      const coaches = users.filter((u) => String(u.role || "").toLowerCase() === "coach");
      if ($("coachManageCountBadge")) $("coachManageCountBadge").textContent = String(coaches.length);
      const listEl = $("cmCoachList");
      if (!listEl) return;
      if (!coaches.length) {
        listEl.innerHTML = `<p class="muted">No coaches added yet.</p>`;
        return;
      }
      listEl.innerHTML = "";
      coaches.forEach((c) => {
        const uname = String(c.username || c.id || "").toLowerCase();
        const card = document.createElement("div");
        card.className = "user-row-card";
        card.innerHTML = `<div><strong>${escapeHtml(c.name || uname)}</strong><div class="muted">ID: <code>${escapeHtml(uname)}</code>${c.gender ? ` • Gender: <strong>${escapeHtml(c.gender)}</strong>` : ""} • Pass: <code>${escapeHtml(String(c.password || ""))}</code></div></div>`;
        const rmBtn = document.createElement("button");
        rmBtn.type = "button";
        rmBtn.className = "btn btn-danger btn-sm";
        rmBtn.textContent = "Remove";
        rmBtn.addEventListener("click", async () => {
          await db.collection("ba_users").doc(uname).delete();
          if ($("cmStatusMsg")) $("cmStatusMsg").textContent = `Removed ${uname}.`;
          loadCoaches();
        });
        card.appendChild(rmBtn);
        listEl.appendChild(card);
      });
    };

    const syncCmPreview = () => {
      const nameVal = ($("cmCoachNameInput")?.value || "").trim() || "Vishal Parmar";
      const prev = generateCoachCredentialsFromFullName(nameVal, []);
      if ($("cmCoachIdPreview")) $("cmCoachIdPreview").textContent = prev.username;
      if ($("cmCoachPassPreview")) $("cmCoachPassPreview").textContent = prev.password;
    };
    $("cmCoachNameInput")?.addEventListener("input", syncCmPreview);
    syncCmPreview();

    $("coachManageForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const coachName = ($("cmCoachNameInput")?.value || "").trim();
      const gender = ($("cmCoachGenderSelect")?.value || "Male").trim();
      if (!coachName) return;
      if (!db && !initFirebase()) return;
      const latestUsers = await fetchCollectionSafe("ba_users");
      const generated = generateCoachCredentialsFromFullName(coachName, latestUsers.map((u) => u.username || u.id));
      await db.collection("ba_users").doc(generated.username).set({
        username: generated.username,
        name: coachName,
        gender,
        academyName: "Born Athletes Sports Academy For Special Needs Children",
        role: "coach",
        password: generated.password,
        active: true,
        updatedAt: Date.now()
      }, { merge: true });
      if ($("cmStatusMsg")) $("cmStatusMsg").textContent = `Created ${coachName} → ID: ${generated.username} | Password: ${generated.password}`;
      $("coachManageForm").reset();
      syncCmPreview();
      loadCoaches();
    });

    await loadCoaches();
  }

  async function renderStudentPickupDropModule(bodyEl, isCoachView) {
    const uname = String(currentUser?.username || "admin").toLowerCase();
    bodyEl.innerHTML = `
      <div class="module-brand-strip"><img src="./logo.jpg" alt="Academy Logo" onerror="this.style.display='none'" /><span class="muted">Born Athletes • Student Pickup, Out &amp; Early Drop Log</span></div>
      <div class="row"><h3>Student Pickup, Out &amp; Early Drop Timing (<code>ba_student_handover_logs</code>)</h3><span id="pdCountBadge" class="pill-role">0</span></div>
      <p class="muted mt-1">Record which coach picked up which student and at what time, when checked out / dropped early, and why.</p>
      <form id="pickupDropForm" class="mt-3">
        <div class="form-grid-2">
          <div class="field"><label for="pdStudentSelect">Student</label><select id="pdStudentSelect" required><option value="">Select student...</option></select></div>
          <div class="field"><label for="pdCoachSelect">Coach</label><select id="pdCoachSelect" required><option value="">Select coach...</option></select></div>
          <div class="field">
            <label for="pdEventTypeSelect">Timing Event</label>
            <select id="pdEventTypeSelect">
              <option value="PICKUP">Picked Up By Coach (Time)</option>
              <option value="OUT">Session / Day Out (Time)</option>
              <option value="EARLY_DROP">Left / Dropped Half-Time / Early (Time)</option>
            </select>
          </div>
          <div class="field"><label for="pdReasonInput">Notes / Reason (if Early Drop)</label><input id="pdReasonInput" type="text" placeholder="Picked up early by parent / fatigue" /></div>
        </div>
        <div class="row mt-3"><button type="submit" class="btn btn-primary btn-sm">Log Timing</button></div>
        <p id="pdStatusMsg" class="status-text mt-2"></p>
      </form>
      <div id="pdLogsList" class="user-list mt-3"><p class="muted">Loading pickup &amp; drop logs...</p></div>
    `;

    const [students, users] = await Promise.all([
      fetchCollectionSafe("ba_students"),
      fetchCollectionSafe("ba_users")
    ]);
    const stSel = $("pdStudentSelect");
    if (stSel) {
      stSel.innerHTML = `<option value="">Select student...</option>` + students
        .map((s) => `<option value="${escapeHtml(s.name || s.id)}">${escapeHtml(s.name || s.id)}</option>`)
        .join("");
    }
    const coSel = $("pdCoachSelect");
    if (coSel) {
      const coaches = users.filter((u) => String(u.role || "").toLowerCase() === "coach");
      coSel.innerHTML = `<option value="">Select coach...</option>` + coaches
        .map((c) => {
          const cid = String(c.username || c.id || "").toLowerCase();
          return `<option value="${escapeHtml(cid)}">${escapeHtml(c.name || cid)} (${escapeHtml(cid)})</option>`;
        })
        .join("");
      if (isCoachView && uname) coSel.value = uname;
    }

    const loadPdLogs = async () => {
      const rows = await fetchCollectionSafe("ba_student_handover_logs");
      const scoped = isCoachView
        ? rows.filter((r) => String(r.coachId || "").toLowerCase() === uname)
        : rows;
      scoped.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
      if ($("pdCountBadge")) $("pdCountBadge").textContent = String(scoped.length);
      const listEl = $("pdLogsList");
      if (!listEl) return;
      if (!scoped.length) {
        listEl.innerHTML = `<p class="muted">No student pickup or drop timing logs yet.</p>`;
        return;
      }
      listEl.innerHTML = "";
      scoped.slice(0, 30).forEach((r) => {
        const ev = String(r.eventType || "PICKUP").toUpperCase();
        const tmStr = r.createdAt ? new Date(Number(r.createdAt)).toLocaleTimeString() : "-";
        const dtStr = r.createdAt ? new Date(Number(r.createdAt)).toLocaleDateString() : "";
        const card = document.createElement("div");
        card.className = "user-row-card";
        card.innerHTML = `
          <div>
            <div class="row">
              <strong>${escapeHtml(r.studentName || "Student")}</strong>
              <span class="pill-role ${ev === "EARLY_DROP" ? "pill-inactive" : "pill-active"}">${escapeHtml(ev === "EARLY_DROP" ? "DROPPED EARLY" : ev === "OUT" ? "OUT TIME" : "PICKED UP")}</span>
            </div>
            <div class="muted mt-1">Coach: <strong>${escapeHtml(r.coachName || r.coachId || "Coach")}</strong> • Time: <strong>${escapeHtml(tmStr)}</strong> (${escapeHtml(dtStr)})${r.notes ? ` • ${escapeHtml(r.notes)}` : ""}</div>
          </div>
        `;
        listEl.appendChild(card);
      });
    };

    $("pickupDropForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const studentName = ($("pdStudentSelect")?.value || "").trim();
      const coachId = ($("pdCoachSelect")?.value || "").trim().toLowerCase();
      const eventType = $("pdEventTypeSelect")?.value || "PICKUP";
      const notes = ($("pdReasonInput")?.value || "").trim();
      if (!studentName || !coachId || (!db && !initFirebase())) return;
      const matched = users.find((u) => String(u.username || u.id || "").toLowerCase() === coachId);
      const nowTs = Date.now();
      await db.collection("ba_student_handover_logs").add({
        studentName,
        coachId,
        coachName: matched?.name || coachId,
        eventType,
        droppedEarly: eventType === "EARLY_DROP",
        createdAt: nowTs
      });
      if ($("pdStatusMsg")) $("pdStatusMsg").textContent = `Logged ${eventType} for ${studentName} at ${new Date(nowTs).toLocaleTimeString()}.`;
      if ($("pdReasonInput")) $("pdReasonInput").value = "";
      await loadPdLogs();
    });

    await loadPdLogs();
  }

  function openFeaturePreview(role, iconItem) {
    activeRoleView = role;
    if ($("featureRoleBadge")) $("featureRoleBadge").textContent = `${role.toUpperCase()} • ${iconItem.id}`;
    if ($("featureTitle")) $("featureTitle").textContent = `${iconItem.emoji} ${iconItem.label}`;
    if ($("featureSubtitle")) $("featureSubtitle").textContent = `Signed in as ${currentUser?.username || role}`;
    const bodyEl = $("featureBody");
    if (!bodyEl) {
      showScreen("featureScreen");
      return;
    }

  async function renderAddAdminModule(bodyEl) {
    bodyEl.innerHTML = `
      <div class="module-brand-strip"><img src="./logo.jpg" alt="Academy Logo" onerror="this.style.display='none'" /><span class="muted">Born Athletes • Add Admin</span></div>
      <div class="row"><h3>Add New Admin Account (<code>ba_users</code>)</h3><span id="adminAcctCountBadge" class="pill-role">0</span></div>
      <p class="muted mt-1">Create or update an <strong>Admin</strong> account (ID format: <code>admin.&lt;name&gt;</code>).</p>
      <form id="addAdminAccountForm" class="mt-3">
        <div class="form-grid-2">
          <div class="field">
            <label for="newAdminNameInput">Admin Full Name</label>
            <input id="newAdminNameInput" type="text" placeholder="Admin Full Name" required />
          </div>
          <div class="field">
            <label for="newAdminIdInput">Admin User ID</label>
            <input id="newAdminIdInput" type="text" placeholder="admin.name" required />
          </div>
          <div class="field">
            <label for="newAdminPassInput">Password</label>
            <input id="newAdminPassInput" type="text" placeholder="Minimum 4 characters" required />
          </div>
          <div class="field">
            <label for="newAdminGenderSelect">Gender</label>
            <select id="newAdminGenderSelect" required>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
            </select>
          </div>
        </div>
        <div class="row mt-3">
          <button type="submit" class="btn btn-primary btn-sm">Add Admin Account</button>
          <button id="refreshAdminsListBtn" type="button" class="btn btn-outline btn-sm">Refresh Admins</button>
        </div>
        <p id="addAdminStatusMsg" class="status-text mt-2"></p>
      </form>
      <div id="adminsListContainer" class="user-list mt-4"><p class="muted">Loading admins...</p></div>
    `;

    const statusEl = $("addAdminStatusMsg");
    const listEl = $("adminsListContainer");

    const loadAdmins = async () => {
      if (!listEl) return;
      const users = await fetchCollectionSafe("ba_users");
      const admins = users
        .filter((u) => String(u.role || "").toLowerCase() === "admin")
        .sort((a, b) => String(a.username || a.id || "").localeCompare(String(b.username || b.id || "")));

      if ($("adminAcctCountBadge")) $("adminAcctCountBadge").textContent = String(admins.length);
      if (!admins.length) {
        listEl.innerHTML = `<p class="muted">No admin accounts found.</p>`;
        return;
      }

      listEl.innerHTML = "";
      admins.forEach((adm) => {
        const uname = String(adm.username || adm.id || "").toLowerCase();
        const isActive = adm.active !== false;
        const isDefaultAdmin = uname === "admin.bornathletes";

        const card = document.createElement("div");
        card.className = "user-row-card";

        const left = document.createElement("div");
        left.innerHTML = `
          <div class="row">
            <strong>${escapeHtml(adm.name || uname)}</strong>
            <span class="pill-role">ADMIN</span>
            <span class="pill-role ${isActive ? "pill-active" : "pill-inactive"}">${isActive ? "ACTIVE" : "INACTIVE"}</span>
          </div>
          <div class="muted mt-1">ID: <code>${escapeHtml(uname)}</code>${adm.gender ? ` • Gender: <strong>${escapeHtml(adm.gender)}</strong>` : ""} • Pass: <code>${escapeHtml(String(adm.password || ""))}</code></div>
        `;

        const right = document.createElement("div");
        right.className = "row";

        const toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.className = "btn btn-outline btn-sm";
        toggleBtn.textContent = isActive ? "Disable" : "Enable";
        toggleBtn.addEventListener("click", async () => {
          try {
            await db.collection("ba_users").doc(uname).set({ active: !isActive }, { merge: true });
            if (statusEl) statusEl.textContent = `Updated ${uname} status.`;
            loadAdmins();
          } catch (_) {
            if (statusEl) statusEl.textContent = "Failed to update admin status.";
          }
        });
        right.appendChild(toggleBtn);

        if (!isDefaultAdmin) {
          const delBtn = document.createElement("button");
          delBtn.type = "button";
          delBtn.className = "btn btn-danger btn-sm";
          delBtn.textContent = "Delete";
          delBtn.addEventListener("click", async () => {
            try {
              await db.collection("ba_users").doc(uname).delete();
              if (statusEl) statusEl.textContent = `Deleted ${uname}.`;
              loadAdmins();
            } catch (_) {
              if (statusEl) statusEl.textContent = "Failed to delete admin.";
            }
          });
          right.appendChild(delBtn);
        }

        card.appendChild(left);
        card.appendChild(right);
        listEl.appendChild(card);
      });
    };

    $("addAdminAccountForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const adminName = ($("newAdminNameInput")?.value || "").trim();
      const rawId = ($("newAdminIdInput")?.value || "").trim().toLowerCase();
      const pass = ($("newAdminPassInput")?.value || "").trim();
      const gender = ($("newAdminGenderSelect")?.value || "Male").trim();

      const strippedId = rawId.replace(/^admin\./, "");
      const normalizedId = `admin.${strippedId}`;

      if (!adminName) {
        if (statusEl) statusEl.textContent = "Admin full name is required.";
        return;
      }
      if (!/^admin\.[a-z0-9_.-]+$/i.test(normalizedId)) {
        if (statusEl) statusEl.textContent = "Enter a valid admin ID (e.g. admin.name).";
        return;
      }
      if (pass.length < 4) {
        if (statusEl) statusEl.textContent = "Password must be at least 4 characters.";
        return;
      }
      if (!db && !initFirebase()) {
        if (statusEl) statusEl.textContent = "Firebase unavailable.";
        return;
      }

      try {
        if (statusEl) statusEl.textContent = "Saving new admin account...";
        await db.collection("ba_users").doc(normalizedId).set({
          username: normalizedId,
          name: adminName,
          gender,
          academyName: "Born Athletes Sports Academy For Special Needs Children",
          role: "admin",
          password: pass,
          active: true,
          updatedAt: Date.now()
        }, { merge: true });

        if (statusEl) statusEl.textContent = `Added Admin account: ${normalizedId} (${adminName}).`;
        if ($("newAdminNameInput")) $("newAdminNameInput").value = "";
        if ($("newAdminIdInput")) $("newAdminIdInput").value = "";
        if ($("newAdminPassInput")) $("newAdminPassInput").value = "";
        await loadAdmins();
      } catch (_) {
        if (statusEl) statusEl.textContent = "Could not save admin account.";
      }
    });

    $("refreshAdminsListBtn")?.addEventListener("click", loadAdmins);
    await loadAdmins();
  }


  const GITHUB_REPO_OWNER = "Vishal040802";
  const GITHUB_REPO_NAME = "born-athletes-sports-academy";
  const LATEST_APK_DOWNLOAD_URL = `https://github.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases/download/latest/born-athletes-latest.apk`;

  function compareSemver(v1, v2) {
    const a = String(v1 || "0").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
    const b = String(v2 || "0").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const x = a[i] || 0;
      const y = b[i] || 0;
      if (x > y) return 1;
      if (x < y) return -1;
    }
    return 0;
  }

  async function checkAppUpdateFromCloud(statusEl, actionWrapEl) {
    if (statusEl) statusEl.textContent = "Checking for latest app update...";
    try {
      const cfg = await fetchAcademyConfig();
      const cloudVersion = String(cfg?.latestAppVersion || "").trim();
      const apkUrl = String(cfg?.latestApkUrl || LATEST_APK_DOWNLOAD_URL).trim();
      const releaseNotes = String(cfg?.releaseNotes || "").trim();

      if (!cloudVersion) {
        if (statusEl) {
          statusEl.textContent = `Current App Version: v${APP_VERSION}. You can also download the latest APK directly below.`;
        }
        if (actionWrapEl) {
          actionWrapEl.innerHTML = `<a href="${escapeHtml(apkUrl)}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">Download Latest APK</a>`;
        }
        return;
      }

      const cmp = compareSemver(cloudVersion, APP_VERSION);
      if (cmp > 0) {
        if (statusEl) {
          statusEl.textContent = `New Update Available: v${cloudVersion} (Installed: v${APP_VERSION})${releaseNotes ? " — " + releaseNotes : ""}`;
        }
        if (actionWrapEl) {
          actionWrapEl.innerHTML = `<a href="${escapeHtml(apkUrl)}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">Download &amp; Install v${escapeHtml(cloudVersion)}</a>`;
        }
      } else {
        if (statusEl) {
          statusEl.textContent = `Your app is up to date (v${APP_VERSION}).`;
        }
        if (actionWrapEl) {
          actionWrapEl.innerHTML = `<a href="${escapeHtml(apkUrl)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">Re-download Latest APK</a>`;
        }
      }
    } catch (_) {
      if (statusEl) statusEl.textContent = `Installed: v${APP_VERSION}. Tap below to fetch latest APK.`;
      if (actionWrapEl) {
        actionWrapEl.innerHTML = `<a href="${escapeHtml(LATEST_APK_DOWNLOAD_URL)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">Download Latest APK</a>`;
      }
    }
  }

  async function renderSettingsModule(bodyEl, isCoachView) {
    const uname = String(currentUser?.username || (isCoachView ? "coach" : "admin")).toLowerCase();
    const roleStr = isCoachView ? "coach" : "admin";
    const layout = getLayout(roleStr);

    bodyEl.innerHTML = `
      <div class="module-brand-strip"><img src="./logo.jpg" alt="Academy Logo" onerror="this.style.display='none'" /><span class="muted">Born Athletes • Settings</span></div>
      <h3>${isCoachView ? "Coach Settings" : "Admin & Academy Settings"}</h3>
      <p class="muted mt-1">Manage your account password, launcher preferences, alerts, and ${isCoachView ? "check-in rules" : "academy geofence &amp; check-in settings"} in one place.</p>

      <div class="user-row-card mt-3" style="display:block;">
        <h4>App Update &amp; Version (v${escapeHtml(APP_VERSION)})</h4>
        <p class="muted mt-1">Check for the latest APK update and install directly over the existing app without uninstalling.</p>
        <div class="row mt-2">
          <button id="checkAppUpdateBtn" type="button" class="btn btn-primary btn-sm">Check for Update</button>
          <span id="appUpdateActionWrap"></span>
        </div>
        <p id="appUpdateStatusMsg" class="status-text mt-2"></p>
        ${!isCoachView ? `
          <form id="publishAppVersionForm" class="mt-3">
            <div class="form-grid-2">
              <div class="field">
                <label for="cloudLatestVerInput">Publish Latest Version (Admin)</label>
                <input id="cloudLatestVerInput" type="text" placeholder="1.0.97" value="${escapeHtml(APP_VERSION)}" />
              </div>
              <div class="field">
                <label for="cloudReleaseNotesInput">Update Notes (Optional)</label>
                <input id="cloudReleaseNotesInput" type="text" placeholder="New feature / bug fix" />
              </div>
            </div>
            <div class="row mt-2">
              <button type="submit" class="btn btn-outline btn-sm">Notify All Users of New Version</button>
            </div>
            <p id="publishVersionStatusMsg" class="status-text mt-1"></p>
          </form>
        ` : ``}
      </div>

      <div class="user-row-card mt-3" style="display:block;">
        <h4>1. Set New Password (<code>ba_users</code>)</h4>
        <p class="muted mt-1">Account ID: <code>${escapeHtml(uname)}</code></p>
        <form id="setNewPasswordForm" class="mt-2">
          <div class="form-grid-2">
            ${isCoachView ? `
              <div class="field">
                <label for="currentPasswordInput">Current Password</label>
                <input id="currentPasswordInput" type="password" placeholder="Enter current password" required />
              </div>
            ` : ``}
            <div class="field">
              <label for="newPasswordInput">New Password</label>
              <input id="newPasswordInput" type="password" placeholder="Minimum 4 characters" required />
            </div>
            <div class="field">
              <label for="confirmNewPasswordInput">Confirm New Password</label>
              <input id="confirmNewPasswordInput" type="password" placeholder="Re-enter new password" required />
            </div>
          </div>
          <div class="row mt-3">
            <button type="submit" class="btn btn-primary btn-sm">Update Password</button>
          </div>
          <p id="passwordChangeStatusMsg" class="status-text mt-2"></p>
        </form>
      </div>

      <div class="user-row-card mt-3" style="display:block;">
        <h4>2. App Launcher &amp; Icon Settings</h4>
        <div class="form-grid-2 mt-2">
          <div class="field">
            <label for="settingsIconSizeSelect">Launcher Grid Density</label>
            <select id="settingsIconSizeSelect">
              <option value="compact" ${layout.iconSize === "compact" ? "selected" : ""}>Compact (12 slots)</option>
              <option value="medium" ${layout.iconSize === "medium" ? "selected" : ""}>Medium (9 slots)</option>
              <option value="large" ${layout.iconSize === "large" ? "selected" : ""}>Large (6 slots)</option>
            </select>
          </div>
        </div>
        <div class="row mt-3">
          <button id="settingsToggleEditBtn" type="button" class="btn btn-outline btn-sm">${editMode[roleStr] ? "Exit Icon Edit Mode" : "Edit / Arrange Icons"}</button>
          <button id="settingsResetLayoutBtn" type="button" class="btn btn-outline btn-sm">Reset Default Icons</button>
          <button id="settingsOpenTrashBtn" type="button" class="btn btn-outline btn-sm">Trash Bin (${getTrash(roleStr).length})</button>
        </div>
        <p id="launcherSettingsStatusMsg" class="status-text mt-2"></p>
      </div>

      ${!isCoachView ? `
        <div class="user-row-card mt-3" style="display:block;">
          <h4>3. Academy Geofence &amp; Check-In Settings (<code>ba_config/academy</code>)</h4>
          <div id="settingsFenceSummary" class="gps-summary mt-2"><p class="muted">Loading academy geofence config...</p></div>
          <form id="settingsLocationForm" class="mt-2">
            <div class="form-grid-2">
              <div class="field">
                <label for="settingsCenterLatInput">Center Latitude</label>
                <input id="settingsCenterLatInput" type="number" step="any" placeholder="23.022505" />
              </div>
              <div class="field">
                <label for="settingsCenterLngInput">Center Longitude</label>
                <input id="settingsCenterLngInput" type="number" step="any" placeholder="72.571362" />
              </div>
              <div class="field">
                <label for="settingsRadiusInput">Geofence Radius (meters)</label>
                <input id="settingsRadiusInput" type="number" min="10" max="5000" value="50" />
              </div>
            </div>
            <label class="checkbox-row mt-3">
              <input id="settingsCheckInLiveToggle" type="checkbox" checked />
              <span>Enable Coach Check-In / Out</span>
            </label>
            <div class="row mt-3">
              <button id="settingsUseGpsBtn" type="button" class="btn btn-outline btn-sm">Use My Current GPS</button>
              <button type="submit" class="btn btn-primary btn-sm">Save Geofence Settings</button>
            </div>
            <p id="settingsLocationStatusMsg" class="status-text mt-2"></p>
          </form>
        </div>

        <div class="user-row-card mt-3" style="display:block;">
          <h4>4. Alerts &amp; Notification Settings</h4>
          <p class="muted mt-1">Manage unread alert badge and review recent activity alerts.</p>
          <div class="row mt-2">
            <button id="settingsMarkAlertsReadBtn" type="button" class="btn btn-outline btn-sm">Mark All Alerts Read</button>
            <button id="settingsOpenAlertsModuleBtn" type="button" class="btn btn-primary btn-sm">Open Alerts Feed</button>
          </div>
          <p id="settingsAlertsStatusMsg" class="status-text mt-2"></p>
        </div>
      ` : `
        <div class="user-row-card mt-3" style="display:block;">
          <h4>3. GPS Check-In Geofence Rules</h4>
          <div id="coachSettingsFenceInfo" class="gps-summary mt-2"><p class="muted">Loading geofence rules...</p></div>
          <div class="row mt-3">
            <button id="coachSettingsOpenCheckInBtn" type="button" class="btn btn-primary btn-sm">Go to Check-In / Out</button>
          </div>
        </div>
      `}
    `;

    $("checkAppUpdateBtn")?.addEventListener("click", () => {
      checkAppUpdateFromCloud($("appUpdateStatusMsg"), $("appUpdateActionWrap"));
    });

    $("publishAppVersionForm")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const pubMsg = $("publishVersionStatusMsg");
      const newVer = ($("cloudLatestVerInput")?.value || "").trim().replace(/^v/i, "");
      const notes = ($("cloudReleaseNotesInput")?.value || "").trim();
      if (!newVer) {
        if (pubMsg) pubMsg.textContent = "Enter a valid version number (e.g. 1.0.97).";
        return;
      }
      if (!db && !initFirebase()) {
        if (pubMsg) pubMsg.textContent = "Firebase unavailable.";
        return;
      }
      try {
        await db.collection("ba_config").doc("academy").set({
          latestAppVersion: newVer,
          latestApkUrl: LATEST_APK_DOWNLOAD_URL,
          releaseNotes: notes,
          versionPublishedAt: Date.now()
        }, { merge: true });
        if (pubMsg) pubMsg.textContent = `Published v${newVer}! Coaches & Admins can now update directly from Settings.`;
      } catch (_) {
        if (pubMsg) pubMsg.textContent = "Failed to publish version.";
      }
    });

        const passMsgEl = $("passwordChangeStatusMsg");
    $("setNewPasswordForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const curPass = ($("currentPasswordInput")?.value || "").trim();
      const newPass = ($("newPasswordInput")?.value || "").trim();
      const confPass = ($("confirmNewPasswordInput")?.value || "").trim();

      if (newPass.length < 4) {
        if (passMsgEl) passMsgEl.textContent = "New password must be at least 4 characters.";
        return;
      }
      if (newPass !== confPass) {
        if (passMsgEl) passMsgEl.textContent = "New password and confirm password do not match.";
        return;
      }
      if (!db && !initFirebase()) {
        if (passMsgEl) passMsgEl.textContent = "Firebase unavailable.";
        return;
      }

      try {
        if (isCoachView) {
          const snap = await db.collection("ba_users").doc(uname).get();
          const storedPass = snap.exists ? String(snap.data()?.password || "").trim() : String(currentUser?.password || "").trim();
          if (storedPass && curPass !== storedPass) {
            if (passMsgEl) passMsgEl.textContent = "Current password is incorrect.";
            return;
          }
        }

        await db.collection("ba_users").doc(uname).set({
          password: newPass,
          updatedAt: Date.now()
        }, { merge: true });

        if (currentUser) {
          currentUser.password = newPass;
        }
        if (passMsgEl) passMsgEl.textContent = "New password updated successfully.";
        if ($("currentPasswordInput")) $("currentPasswordInput").value = "";
        if ($("newPasswordInput")) $("newPasswordInput").value = "";
        if ($("confirmNewPasswordInput")) $("confirmNewPasswordInput").value = "";
      } catch (_) {
        if (passMsgEl) passMsgEl.textContent = "Could not update password.";
      }
    });

    $("settingsIconSizeSelect")?.addEventListener("change", (ev) => {
      const nextLayout = getLayout(roleStr);
      nextLayout.iconSize = ev.target.value;
      saveLayout(roleStr, nextLayout, -1);
      currentPage[roleStr] = 0;
      renderLauncher(roleStr);
      if ($("launcherSettingsStatusMsg")) $("launcherSettingsStatusMsg").textContent = `Updated grid size to ${ev.target.value}.`;
    });

    $("settingsToggleEditBtn")?.addEventListener("click", () => {
      editMode[roleStr] = !editMode[roleStr];
      renderLauncher(roleStr);
      showScreen(isCoachView ? "coachScreen" : "adminScreen");
    });

    $("settingsResetLayoutBtn")?.addEventListener("click", () => {
      localStorage.removeItem(roleStr === "admin" ? STORAGE_ADMIN_LAYOUT_KEY : STORAGE_COACH_LAYOUT_KEY);
      currentPage[roleStr] = 0;
      renderLauncher(roleStr);
      if ($("launcherSettingsStatusMsg")) $("launcherSettingsStatusMsg").textContent = "Reset launcher icons to default.";
    });

    $("settingsOpenTrashBtn")?.addEventListener("click", () => openTrashModal(roleStr));

    if (!isCoachView) {
      const locStatusEl = $("settingsLocationStatusMsg");
      const cfg = await fetchAcademyConfig();
      if (cfg) {
        if ($("settingsCenterLatInput")) $("settingsCenterLatInput").value = cfg.centerLat ?? "";
        if ($("settingsCenterLngInput")) $("settingsCenterLngInput").value = cfg.centerLng ?? "";
        if ($("settingsRadiusInput")) $("settingsRadiusInput").value = cfg.radiusMeters ?? 50;
        if ($("settingsCheckInLiveToggle")) $("settingsCheckInLiveToggle").checked = cfg.checkInLive !== false;
        if ($("settingsFenceSummary")) {
          const hasCoords = typeof cfg.centerLat === "number" && typeof cfg.centerLng === "number";
          $("settingsFenceSummary").innerHTML = hasCoords
            ? `<strong>Current Geofence:</strong> Lat <code>${cfg.centerLat}</code>, Lng <code>${cfg.centerLng}</code> • Radius: <strong>${cfg.radiusMeters || 50}m</strong> • Check-In: <strong>${cfg.checkInLive !== false ? "OPEN" : "PAUSED"}</strong>`
            : `<strong>Geofence not configured yet.</strong>`;
        }
      }

      $("settingsUseGpsBtn")?.addEventListener("click", async () => {
        if (locStatusEl) locStatusEl.textContent = "Reading device GPS...";
        try {
          const pos = await getCurrentGpsPosition();
          if ($("settingsCenterLatInput")) $("settingsCenterLatInput").value = pos.lat;
          if ($("settingsCenterLngInput")) $("settingsCenterLngInput").value = pos.lng;
          if (locStatusEl) locStatusEl.textContent = `Captured GPS (±${pos.accuracy}m). Click Save Geofence Settings.`;
        } catch (err) {
          if (locStatusEl) locStatusEl.textContent = err.message;
        }
      });

      $("settingsLocationForm")?.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const latVal = parseFloat($("settingsCenterLatInput")?.value);
        const lngVal = parseFloat($("settingsCenterLngInput")?.value);
        const radVal = parseInt($("settingsRadiusInput")?.value || "50", 10);
        const isLive = !!$("settingsCheckInLiveToggle")?.checked;

        if (Number.isNaN(latVal) || Number.isNaN(lngVal)) {
          if (locStatusEl) locStatusEl.textContent = "Enter valid latitude and longitude.";
          return;
        }
        if (Number.isNaN(radVal) || radVal < 10) {
          if (locStatusEl) locStatusEl.textContent = "Radius must be at least 10 meters.";
          return;
        }
        if (!db && !initFirebase()) {
          if (locStatusEl) locStatusEl.textContent = "Firebase unavailable.";
          return;
        }
        try {
          await db.collection("ba_config").doc("academy").set({
            academyName: "Born Athletes Sports Academy For Special Needs Children",
            centerLat: latVal,
            centerLng: lngVal,
            radiusMeters: radVal,
            checkInLive: isLive,
            updatedAt: Date.now()
          }, { merge: true });
          if (locStatusEl) locStatusEl.textContent = "Geofence settings saved.";
        } catch (_) {
          if (locStatusEl) locStatusEl.textContent = "Failed to save geofence settings.";
        }
      });

      $("settingsMarkAlertsReadBtn")?.addEventListener("click", async () => {
        setLastSeenAlertTs(Date.now());
        await refreshAdminAlertBadge();
        if ($("settingsAlertsStatusMsg")) $("settingsAlertsStatusMsg").textContent = "All alerts marked as read.";
      });

      $("settingsOpenAlertsModuleBtn")?.addEventListener("click", openAdminAlertsScreen);
    } else {
      const cfg = await fetchAcademyConfig();
      if ($("coachSettingsFenceInfo")) {
        if (cfg && typeof cfg.centerLat === "number" && typeof cfg.centerLng === "number") {
          $("coachSettingsFenceInfo").innerHTML = `
            <div>Academy Geofence: <code>${cfg.centerLat}, ${cfg.centerLng}</code></div>
            <div class="muted mt-1">Allowed Radius: <strong>${cfg.radiusMeters || 50}m</strong> • Check-In Status: <strong>${cfg.checkInLive !== false ? "OPEN" : "CLOSED"}</strong></div>
          `;
        } else {
          $("coachSettingsFenceInfo").innerHTML = `<span class="muted">Geofence not configured yet by Admin.</span>`;
        }
      }

      $("coachSettingsOpenCheckInBtn")?.addEventListener("click", () => {
        openFeaturePreview("coach", { id: "coachCheckIn", label: "Check-In / Out", emoji: "📍", color: "#0f766e" });
      });
    }
  }

    if (role === "admin" && iconItem.id === "adminSettings") {
      renderSettingsModule(bodyEl, false);
    } else if (role === "coach" && iconItem.id === "coachSettings") {
      renderSettingsModule(bodyEl, true);
    } else if (role === "admin" && iconItem.id === "adminAddAdmin") {
      renderAddAdminModule(bodyEl);
    } else if (role === "admin" && iconItem.id === "adminUsers") {
      renderUsersModule(bodyEl);
    } else if (role === "admin" && iconItem.id === "adminLocation") {
      renderLocationModule(bodyEl);
    } else if (role === "admin" && iconItem.id === "adminAttendance") {
      renderAdminAttendanceModule(bodyEl);
    } else if (role === "admin" && iconItem.id === "adminSessions") {
      renderSessionsModule(bodyEl, false);
    } else if (role === "admin" && iconItem.id === "adminCoachAddRemove") {
      renderCoachAddRemoveModule(bodyEl);
    } else if (role === "admin" && iconItem.id === "adminStudentPickupDrop") {
      renderStudentPickupDropModule(bodyEl, false);
    } else if (role === "coach" && iconItem.id === "coachStudentPickupDrop") {
      renderStudentPickupDropModule(bodyEl, true);
    } else if (role === "admin" && iconItem.id === "adminCoachList") {
      renderAdminCoachListModule(bodyEl);
    } else if (role === "admin" && iconItem.id === "adminStudentList") {
      renderStudentsModule(bodyEl, false);
    } else if (role === "admin" && iconItem.id === "adminFees") {
      renderFeesModule(bodyEl);
    } else if (role === "admin" && iconItem.id === "adminEquipment") {
      renderEquipmentModule(bodyEl, false);
    } else if (role === "admin" && iconItem.id === "adminEvents") {
      renderEventsModule(bodyEl, false);
    } else if (role === "admin" && iconItem.id === "adminLeave") {
      renderLeaveModule(bodyEl, false);
    } else if (role === "coach" && iconItem.id === "coachEquipment") {
      renderEquipmentModule(bodyEl, true);
    } else if (role === "coach" && iconItem.id === "coachEvents") {
      renderEventsModule(bodyEl, true);
    } else if (role === "coach" && iconItem.id === "coachLeave") {
      renderLeaveModule(bodyEl, true);
    } else if (role === "admin" && iconItem.id === "adminHistory") {
      renderHistoryModule(bodyEl, false);
    } else if (role === "admin" && iconItem.id === "adminAlerts") {
      renderAdminAlertsModule(bodyEl);
    } else if (role === "coach" && iconItem.id === "coachCheckIn") {
      renderCoachCheckInModule(bodyEl);
    } else if (role === "coach" && iconItem.id === "coachSessions") {
      renderSessionsModule(bodyEl, true);
    } else if (role === "coach" && iconItem.id === "coachStudents") {
      renderStudentsModule(bodyEl, true);
    } else if (role === "coach" && iconItem.id === "coachHistory") {
      renderHistoryModule(bodyEl, true);
    } else {
      bodyEl.innerHTML = `<p class="muted"><strong>${escapeHtml(iconItem.label)}</strong> module is ready.</p>`;
    }

    showScreen("featureScreen");
  }

  function openIconModal(role, pageIdx, slotIdx) {
    const layout = getLayout(role);
    const target = layout.pages[pageIdx]?.[slotIdx];
    if (!target) return;
    editingTarget = { role, pageIdx, slotIdx };
    if ($("iconLabelInput")) $("iconLabelInput").value = target.label;
    if ($("iconEmojiInput")) $("iconEmojiInput").value = target.emoji;
    if ($("iconColorInput")) $("iconColorInput").value = target.color || "#0f766e";
    if ($("iconEditorModal")) $("iconEditorModal").classList.remove("hidden");
  }

  function closeIconModal() {
    editingTarget = null;
    if ($("iconEditorModal")) $("iconEditorModal").classList.add("hidden");
  }

  function setPage(role, nextPage) {
    const layout = getLayout(role);
    const maxPage = Math.max(0, layout.pages.length - 1);
    const clamped = Math.max(0, Math.min(maxPage, nextPage));
    currentPage[role] = clamped;
    const track = role === "admin" ? $("adminPagesTrack") : $("coachPagesTrack");
    const dotsWrap = role === "admin" ? $("adminPageDots") : $("coachPageDots");
    if (track) {
      track.style.transform = `translateX(-${clamped * 100}%)`;
    }
    if (dotsWrap) {
      Array.from(dotsWrap.children).forEach((dot, i) => {
        dot.classList.toggle("active", i === clamped);
      });
    }
  }

  function moveOrSwapItem(role, fromPage, fromSlot, toPage, toSlot) {
    const layout = getLayout(role);
    const slotCount = PAGE_SLOTS_BY_SIZE[layout.iconSize] || 9;

    while (layout.pages.length <= toPage) {
      layout.pages.push([]);
    }

    const sourceArr = layout.pages[fromPage];
    if (!sourceArr || !sourceArr[fromSlot]) return;

    let resolvedPage = toPage;
    if (fromPage !== toPage && layout.pages[resolvedPage].length >= slotCount) {
      layout.pages.push([]);
      resolvedPage = layout.pages.length - 1;
    }

    const [item] = sourceArr.splice(fromSlot, 1);
    const targetArr = layout.pages[resolvedPage];
    const insertAt = Math.min(targetArr.length, Math.max(0, toSlot));
    targetArr.splice(insertAt, 0, item);

    saveLayout(role, layout, -1);
    currentPage[role] = Math.min(resolvedPage, layout.pages.length - 1);
    renderLauncher(role);
  }

  function removeCurrentEmptyPage(role) {
    const layout = getLayout(role);
    const pIdx = currentPage[role] || 0;
    const pageItems = layout.pages[pIdx] || [];
    if (pIdx === 0 || pageItems.length > 0) return;

    const trash = getTrash(role);
    trash.unshift({ type: "page", pageNumber: pIdx + 1, deletedAt: Date.now() });
    saveTrash(role, trash);

    layout.pages.splice(pIdx, 1);
    saveLayout(role, layout, -1);
    currentPage[role] = Math.max(0, pIdx - 1);
    renderLauncher(role);
  }

  function startTouchDrag(e, role, pageIdx, slotIdx, item) {
    if (!editMode[role]) return;
    if (e.touches && e.touches.length > 1) return;
    const touch = e.touches ? e.touches[0] : e;
    const ghost = $("dragGhost");
    if (ghost) {
      ghost.innerHTML = `<div class="app-circle-icon" style="--circle-bg:${item.color || "#0f766e"}">${item.emoji}</div><div class="app-circle-label">${item.label}</div>`;
      ghost.style.left = `${touch.clientX}px`;
      ghost.style.top = `${touch.clientY}px`;
      ghost.classList.remove("hidden");
    }

    dragState = {
      role,
      fromPage: pageIdx,
      fromSlot: slotIdx,
      startX: touch.clientX,
      startY: touch.clientY,
      moved: false,
      item
    };
  }

  function moveTouchDrag(e) {
    if (!dragState) return;
    const touch = e.touches ? e.touches[0] : e;
    const dx = Math.abs(touch.clientX - dragState.startX);
    const dy = Math.abs(touch.clientY - dragState.startY);
    if (dx > 6 || dy > 6) {
      dragState.moved = true;
    }
    if (e.cancelable) e.preventDefault();

    const ghost = $("dragGhost");
    if (ghost) {
      ghost.style.left = `${touch.clientX}px`;
      ghost.style.top = `${touch.clientY}px`;
    }

    document.querySelectorAll(".phone-app-slot.drag-over").forEach((el) => el.classList.remove("drag-over"));
    const targetEl = document.elementFromPoint(touch.clientX, touch.clientY)?.closest("[data-drop-page]");
    if (targetEl) {
      targetEl.classList.add("drag-over");
    }
  }

  function endTouchDrag(e) {
    if (!dragState) return;
    const touch = (e.changedTouches && e.changedTouches[0]) || e.touches?.[0];
    const ghost = $("dragGhost");
    if (ghost) ghost.classList.add("hidden");

    document.querySelectorAll(".phone-app-slot.drag-over").forEach((el) => el.classList.remove("drag-over"));

    const state = dragState;
    dragState = null;

    if (!state.moved) {
      openIconModal(state.role, state.fromPage, state.fromSlot);
      return;
    }

    if (touch) {
      const dropEl = document.elementFromPoint(touch.clientX, touch.clientY)?.closest("[data-drop-page]");
      if (dropEl) {
        const toPage = Number(dropEl.getAttribute("data-drop-page"));
        const toSlot = Number(dropEl.getAttribute("data-drop-slot"));
        if (!(toPage === state.fromPage && toSlot === state.fromSlot)) {
          moveOrSwapItem(state.role, state.fromPage, state.fromSlot, toPage, toSlot);
        }
      } else {
        const layout = getLayout(state.role);
        const nextPageIdx = layout.pages.length;
        moveOrSwapItem(state.role, state.fromPage, state.fromSlot, nextPageIdx, 0);
      }
    }
  }

  function bindSwipeViewport(viewportEl, role) {
    if (!viewportEl || viewportEl.dataset.swipeBound === "1") return;
    viewportEl.dataset.swipeBound = "1";
    let startX = 0;
    let startY = 0;

    viewportEl.addEventListener("touchstart", (e) => {
      if (dragState) return;
      if (e.touches.length !== 1) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
    }, { passive: true });

    viewportEl.addEventListener("touchend", (e) => {
      if (dragState) return;
      if (!e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - startX;
      const dy = e.changedTouches[0].clientY - startY;
      if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        if (dx < 0) setPage(role, currentPage[role] + 1);
        else setPage(role, currentPage[role] - 1);
      }
    }, { passive: true });
  }

  function renderLauncher(role) {
    const track = role === "admin" ? $("adminPagesTrack") : $("coachPagesTrack");
    const dotsWrap = role === "admin" ? $("adminPageDots") : $("coachPageDots");
    const editBar = role === "admin" ? $("adminEditBar") : $("coachEditBar");
    const editBtn = role === "admin" ? $("adminEditIconsBtn") : $("coachEditIconsBtn");
    const sizeSelect = role === "admin" ? $("adminIconSizeSelect") : $("coachIconSizeSelect");
    const removeEmptyBtn = role === "admin" ? $("adminRemoveEmptyPageBtn") : $("coachRemoveEmptyPageBtn");
    const viewport = role === "admin" ? $("adminPagesViewport") : $("coachPagesViewport");
    if (!track) return;

    updateTrashBadge(role);
    const layout = getLayout(role);
    const isEditing = !!editMode[role];
    const slotCount = PAGE_SLOTS_BY_SIZE[layout.iconSize] || 9;

    if (editBar) {
      if (isEditing) editBar.classList.remove("hidden");
      else editBar.classList.add("hidden");
    }
    if (editBtn) {
      editBtn.textContent = isEditing ? "Done" : "Edit Icons";
    }
    if (sizeSelect) {
      sizeSelect.value = layout.iconSize;
    }

    const activePageIdx = Math.min(currentPage[role] || 0, layout.pages.length - 1);
    const activePageItems = layout.pages[activePageIdx] || [];
    if (removeEmptyBtn) {
      const canRemove = isEditing && activePageIdx > 0 && activePageItems.length === 0;
      removeEmptyBtn.classList.toggle("hidden", !canRemove);
    }

    bindSwipeViewport(viewport, role);
    track.innerHTML = "";

    layout.pages.forEach((pageItems, pIdx) => {
      const pageEl = document.createElement("div");
      pageEl.className = `launcher-page size-${layout.iconSize}`;

      for (let sIdx = 0; sIdx < slotCount; sIdx += 1) {
        const item = pageItems[sIdx];
        const slotEl = document.createElement("div");
        slotEl.setAttribute("data-drop-page", String(pIdx));
        slotEl.setAttribute("data-drop-slot", String(sIdx));

        if (item) {
          slotEl.className = `phone-app-slot ${isEditing ? "editing-wobble" : ""}`;
          const circle = document.createElement("div");
          circle.className = "app-circle-icon";
          circle.style.setProperty("--circle-bg", item.color || "#0f766e");
          circle.textContent = item.emoji;

          const label = document.createElement("div");
          label.className = "app-circle-label";
          label.textContent = item.label;

          slotEl.appendChild(circle);
          slotEl.appendChild(label);

          if (isEditing) {
            slotEl.addEventListener("touchstart", (e) => startTouchDrag(e, role, pIdx, sIdx, item), { passive: false });
            slotEl.addEventListener("click", () => openIconModal(role, pIdx, sIdx));
          } else {
            slotEl.addEventListener("click", () => openFeaturePreview(role, item));
          }
        } else {
          slotEl.className = "phone-app-slot empty-slot";
        }

        pageEl.appendChild(slotEl);
      }

      track.appendChild(pageEl);
    });

    if (dotsWrap) {
      dotsWrap.innerHTML = "";
      layout.pages.forEach((_, pIdx) => {
        const dot = document.createElement("button");
        dot.type = "button";
        dot.className = `page-dot ${pIdx === activePageIdx ? "active" : ""}`;
        dot.setAttribute("aria-label", `Page ${pIdx + 1}`);
        dot.addEventListener("click", () => setPage(role, pIdx));
        dotsWrap.appendChild(dot);
      });
    }

    setPage(role, activePageIdx);
  }


  const STORAGE_SAVED_CREDS_KEY = "ba_saved_login_creds";
  const STORAGE_COACH_LEAVE_SEEN_KEY = "ba_coach_leave_review_seen_";
  let leaveNotifUnsub = null;
  let lastKnownPendingLeaveCount = 0;

  function loadSavedLoginCreds() {
    try {
      const raw = localStorage.getItem(STORAGE_SAVED_CREDS_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.username && parsed.password) return parsed;
    } catch (_) {}
    return null;
  }

  function saveLoginCreds(username, password, shouldSave) {
    try {
      if (shouldSave && username && password) {
        localStorage.setItem(STORAGE_SAVED_CREDS_KEY, JSON.stringify({ username, password }));
      } else {
        localStorage.removeItem(STORAGE_SAVED_CREDS_KEY);
      }
    } catch (_) {}
  }

  function applySavedCredsToForm() {
    const saved = loadSavedLoginCreds();
    const uEl = $("loginUsername");
    const pEl = $("loginPassword");
    const cbEl = $("savePasswordCheck");
    if (saved) {
      if (uEl) uEl.value = saved.username;
      if (pEl) pEl.value = saved.password;
      if (cbEl) cbEl.checked = true;
    }
  }

  function fireLeaveDeviceNotification(title, body) {
    try {
      if ("Notification" in window && Notification.permission === "granted") {
        new Notification(title, { body, icon: "./logo.jpg" });
      }
    } catch (_) {}
  }

  function stopLeaveNotificationMonitor() {
    if (typeof leaveNotifUnsub === "function") {
      try { leaveNotifUnsub(); } catch (_) {}
      leaveNotifUnsub = null;
    }
  }

  function startLeaveNotificationMonitor(role, username) {
    stopLeaveNotificationMonitor();
    if (!db && !initFirebase()) return;
    const normUser = String(username || "").toLowerCase();
    const adminBanner = $("adminLeaveNotifBanner");
    const coachBanner = $("coachLeaveNotifBanner");
    if (adminBanner) adminBanner.classList.add("hidden");
    if (coachBanner) coachBanner.classList.add("hidden");

    try {
      leaveNotifUnsub = db.collection("ba_leave_requests").onSnapshot((snap) => {
        const docs = snap.docs.map((d) => ({ id: d.id, ...(d.data() || {}) }));
        if (role === "admin") {
          const pending = docs.filter((r) => String(r.status || "pending").toLowerCase() === "pending");
          if (pending.length > lastKnownPendingLeaveCount && lastKnownPendingLeaveCount >= 0) {
            const newest = pending.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))[0];
            if (newest) {
              fireLeaveDeviceNotification(
                "New Leave Request",
                `${newest.coachName || newest.username}: ${newest.dateStr || ""}`
              );
            }
          }
          lastKnownPendingLeaveCount = pending.length;
          if (adminBanner) {
            if (pending.length > 0) {
              adminBanner.className = "leave-notif-banner mt-3";
              adminBanner.innerHTML = `
                <div><strong>🔔 ${pending.length} Pending Leave Request${pending.length > 1 ? "s" : ""}</strong><div class="muted" style="font-size:12px;">Tap View to approve or reject.</div></div>
                <div class="leave-notif-actions">
                  <button type="button" id="adminOpenLeaveFromBannerBtn" class="btn btn-primary btn-sm">View Requests</button>
                </div>
              `;
              adminBanner.classList.remove("hidden");
              const openBtn = adminBanner.querySelector("#adminOpenLeaveFromBannerBtn");
              if (openBtn) {
                openBtn.onclick = () => {
                  const iconItem = DEFAULT_ADMIN_ICONS.find((i) => i.id === "adminLeave") || { id: "adminLeave", label: "Leave Requests", emoji: "📝" };
                  openFeaturePreview("admin", iconItem);
                };
              }
            } else {
              adminBanner.classList.add("hidden");
            }
          }
          try { refreshAdminAlertBadge(); } catch (_) {}
      try { startLeaveNotificationMonitor("admin", user.username); } catch (_) {}
        } else {
          const seenKey = STORAGE_COACH_LEAVE_SEEN_KEY + normUser;
          const seenTs = Number(localStorage.getItem(seenKey) || "0");
          const reviewed = docs
            .filter((r) =>
              String(r.username || "").toLowerCase() === normUser &&
              ["approved", "rejected"].includes(String(r.status || "").toLowerCase()) &&
              Number(r.reviewedAt || 0) > seenTs
            )
            .sort((a, b) => Number(b.reviewedAt || 0) - Number(a.reviewedAt || 0));

          if (reviewed.length && coachBanner) {
            const latest = reviewed[0];
            const st = String(latest.status || "").toLowerCase();
            coachBanner.className = `leave-notif-banner ${st === "approved" ? "notif-approved" : "notif-rejected"} mt-3`;
            coachBanner.innerHTML = `
              <div><strong>${st === "approved" ? "✅" : "❌"} Leave Request ${st.toUpperCase()}</strong><div style="font-size:12px;">${escapeHtml(latest.dateStr || "")}</div></div>
              <div class="leave-notif-actions">
                <button type="button" id="coachDismissLeaveBannerBtn" class="btn btn-outline btn-sm">Dismiss</button>
              </div>
            `;
            coachBanner.classList.remove("hidden");
            fireLeaveDeviceNotification(
              `Leave Request ${st.toUpperCase()}`,
              `${latest.dateStr || ""}`
            );
            const disBtn = coachBanner.querySelector("#coachDismissLeaveBannerBtn");
            if (disBtn) {
              disBtn.onclick = () => {
                try { localStorage.setItem(seenKey, String(Number(latest.reviewedAt || Date.now()))); } catch (_) {}
                coachBanner.classList.add("hidden");
              };
            }
          } else if (coachBanner) {
            coachBanner.classList.add("hidden");
          }
        }
      });
    } catch (_) {}
  }

  function enterRoleScreen(user) {
    currentUser = user;
    const role = String(user?.role || "").toLowerCase() === "admin" ? "admin" : "coach";
    if (role === "admin") {
      activeRoleView = "admin";
      stopCoachGeofenceMonitor();
      try {
        const curLayout = getLayout("admin");
        const existingIds = new Set(curLayout.pages.flat().map((it) => it?.id).filter(Boolean));
        const missingDefaults = DEFAULT_ADMIN_ICONS.filter((defIt) => !existingIds.has(defIt.id));
        if (missingDefaults.length) {
          curLayout.pages[0] = [...(curLayout.pages[0] || []), ...missingDefaults.map((x) => ({ ...x }))];
          saveLayout("admin", curLayout, -1);
        }
      } catch (_) {}
      if ($("adminUserLabel")) $("adminUserLabel").textContent = `Signed in: ${user.username}`;
      showScreen("adminScreen");
      try { renderLauncher("admin"); } catch (_) {}
      try { refreshAdminAlertBadge(); } catch (_) {}
    } else {
      activeRoleView = "coach";
      if ($("coachUserLabel")) $("coachUserLabel").textContent = `Signed in: ${user.username}`;
      showScreen("coachScreen");
      try { renderLauncher("coach"); } catch (_) {}
      try { startCoachGeofenceMonitor(); } catch (_) {}
      try { startLeaveNotificationMonitor("coach", user.username); } catch (_) {}
    }
  }

  async function handleLogin(rawUser, rawPass, stayLoggedIn) {
    const username = String(rawUser || "").trim().toLowerCase();
    const password = String(rawPass || "").trim();
    const statusEl = $("loginStatus");

    if (!/^(admin|coach)\.[a-z0-9_.-]+$/i.test(username)) {
      if (statusEl) statusEl.textContent = "ID must be admin.<name> or coach.<name>";
      return;
    }
    if (!password) {
      if (statusEl) statusEl.textContent = "Please enter password.";
      return;
    }

    if (statusEl) statusEl.textContent = "Checking credentials...";

    try {
      if (!db && !initFirebase()) {
        if (statusEl) statusEl.textContent = "Firebase unavailable.";
        return;
      }

      if (username === "admin.bornathletes" && password === "admin123") {
        const seededAdmin = await ensureDefaultAdmin();
        ensureDefaultConfig();
        const userData = seededAdmin || {
          username: "admin.bornathletes",
          name: "Born Athletes Admin",
          academyName: "Born Athletes Sports Academy For Special Needs Children",
          role: "admin",
          password: "admin123",
          active: true
        };
        if (userData.active === false) {
          if (statusEl) statusEl.textContent = "Account is inactive.";
          return;
        }
        if (stayLoggedIn) {
          localStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify({ username: userData.username }));
        } else {
          localStorage.removeItem(STORAGE_SESSION_KEY);
        }
        saveLoginCreds(userData.username, password, !!($("savePasswordCheck") ? $("savePasswordCheck").checked : true));
        if (statusEl) statusEl.textContent = "";
        enterRoleScreen(userData);
        return;
      }

      const snap = await db.collection("ba_users").doc(username).get();
      if (!snap.exists || String(snap.data().password || "").trim() !== password) {
        if (statusEl) statusEl.textContent = "Invalid ID or password.";
        return;
      }

      const userData = snap.data();
      if (userData.active === false) {
        if (statusEl) statusEl.textContent = "Account is inactive.";
        return;
      }
      if (userData.role !== "admin" && userData.role !== "coach") {
        if (statusEl) statusEl.textContent = "Only admin or coach login is allowed.";
        return;
      }

      if (stayLoggedIn) {
        localStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify({ username: userData.username }));
      } else {
        localStorage.removeItem(STORAGE_SESSION_KEY);
      }
      saveLoginCreds(userData.username, password, !!($("savePasswordCheck") ? $("savePasswordCheck").checked : true));

      if (statusEl) statusEl.textContent = "";
      enterRoleScreen(userData);
    } catch (_) {
      if (statusEl) statusEl.textContent = "Firestore error: Check Firestore rules or connection.";
    }
  }

  function logout() {
    currentUser = null;
    activeRoleView = null;
    editMode = { admin: false, coach: false };
    recentAttendanceCache = [];
    stopCoachGeofenceMonitor();
    stopLeaveNotificationMonitor();
    localStorage.removeItem(STORAGE_SESSION_KEY);
    const savedCreds = loadSavedLoginCreds();
    if (savedCreds) {
      applySavedCredsToForm();
    } else if ($("loginPassword")) {
      $("loginPassword").value = "";
    }
    if ($("loginStatus")) $("loginStatus").textContent = "";
    showScreen("loginScreen");
  }

  function bindEvents() {
    document.addEventListener("touchmove", moveTouchDrag, { passive: false });
    document.addEventListener("touchend", endTouchDrag, { passive: false });
    document.addEventListener("touchcancel", endTouchDrag, { passive: false });

    if ($("goLoginBtn")) {
      $("goLoginBtn").addEventListener("click", () => {
        if ($("loginStatus")) $("loginStatus").textContent = "";
        applySavedCredsToForm();
        showScreen("loginScreen");
      });
    }

    if ($("backToWelcomeBtn")) {
      $("backToWelcomeBtn").addEventListener("click", () => {
        showScreen("welcomeScreen");
      });
    }

    if ($("togglePassBtn")) {
      $("togglePassBtn").addEventListener("click", () => {
        const input = $("loginPassword");
        if (!input) return;
        const isPass = input.type === "password";
        input.type = isPass ? "text" : "password";
        $("togglePassBtn").textContent = isPass ? "Hide" : "Show";
      });
    }

    const loginFormEl = $("loginForm");
    if (loginFormEl) {
      if (!$("forgotPasswordTriggerBtn")) {
        const fpWrap = document.createElement("div");
        fpWrap.className = "mt-2";
        fpWrap.innerHTML = `
          <button id="forgotPasswordTriggerBtn" type="button" class="btn btn-outline btn-sm">Forgot Password?</button>
          <div id="forgotPasswordBox" class="user-row-card mt-2 hidden" style="display:none;">
            <div>
              <strong>Reset Forgotten Password</strong>
              <p class="muted mt-1">Enter your ID (<code>admin.&lt;name&gt;</code> or <code>coach.&lt;name&gt;</code>) and Registered Full Name to set a new password.</p>
              <div class="form-grid-2 mt-2">
                <div class="field">
                  <label for="fpUserIdInput">User ID</label>
                  <input id="fpUserIdInput" type="text" placeholder="admin.name or coach.name" />
                </div>
                <div class="field">
                  <label for="fpFullNameInput">Registered Full Name</label>
                  <input id="fpFullNameInput" type="text" placeholder="Enter your full name" />
                </div>
                <div class="field">
                  <label for="fpNewPassInput">New Password</label>
                  <input id="fpNewPassInput" type="password" placeholder="Minimum 4 characters" />
                </div>
                <div class="field">
                  <label for="fpConfirmPassInput">Confirm New Password</label>
                  <input id="fpConfirmPassInput" type="password" placeholder="Re-enter new password" />
                </div>
              </div>
              <div class="row mt-2">
                <button id="fpSubmitResetBtn" type="button" class="btn btn-primary btn-sm">Reset Password</button>
                <button id="fpCloseBoxBtn" type="button" class="btn btn-outline btn-sm">Cancel</button>
              </div>
              <p id="fpStatusMsg" class="status-text mt-2"></p>
            </div>
          </div>
        `;
        loginFormEl.insertAdjacentElement("afterend", fpWrap);

        $("forgotPasswordTriggerBtn")?.addEventListener("click", () => {
          const box = $("forgotPasswordBox");
          if (!box) return;
          const isHidden = box.style.display === "none" || box.classList.contains("hidden");
          box.classList.toggle("hidden", !isHidden);
          box.style.display = isHidden ? "block" : "none";
          if (isHidden && $("loginUsername")?.value && $("fpUserIdInput")) {
            $("fpUserIdInput").value = $("loginUsername").value.trim().toLowerCase();
          }
        });

        $("fpCloseBoxBtn")?.addEventListener("click", () => {
          const box = $("forgotPasswordBox");
          if (box) {
            box.classList.add("hidden");
            box.style.display = "none";
          }
        });

        $("fpSubmitResetBtn")?.addEventListener("click", async () => {
          const fpMsg = $("fpStatusMsg");
          const uid = ($("fpUserIdInput")?.value || "").trim().toLowerCase();
          const fullName = ($("fpFullNameInput")?.value || "").trim().toLowerCase();
          const newP = ($("fpNewPassInput")?.value || "").trim();
          const confP = ($("fpConfirmPassInput")?.value || "").trim();

          if (!/^(admin|coach)\.[a-z0-9_.-]+$/i.test(uid)) {
            if (fpMsg) fpMsg.textContent = "Enter valid ID (admin.<name> or coach.<name>).";
            return;
          }
          if (!fullName) {
            if (fpMsg) fpMsg.textContent = "Enter your registered full name to verify identity.";
            return;
          }
          if (newP.length < 4) {
            if (fpMsg) fpMsg.textContent = "New password must be at least 4 characters.";
            return;
          }
          if (newP !== confP) {
            if (fpMsg) fpMsg.textContent = "New password and confirm password do not match.";
            return;
          }
          if (!db && !initFirebase()) {
            if (fpMsg) fpMsg.textContent = "Firebase unavailable.";
            return;
          }

          try {
            const snap = await db.collection("ba_users").doc(uid).get();
            if (!snap.exists) {
              if (fpMsg) fpMsg.textContent = "Account ID not found.";
              return;
            }
            const uData = snap.data() || {};
            if (uData.active === false) {
              if (fpMsg) fpMsg.textContent = "Account is inactive. Contact Admin.";
              return;
            }
            const storedName = String(uData.name || "").trim().toLowerCase();
            if (storedName && storedName !== fullName) {
              if (fpMsg) fpMsg.textContent = "Full name does not match our records.";
              return;
            }

            await db.collection("ba_users").doc(uid).set({
              password: newP,
              updatedAt: Date.now()
            }, { merge: true });

            if ($("loginUsername")) $("loginUsername").value = uid;
            if ($("loginPassword")) $("loginPassword").value = "";
            if (fpMsg) fpMsg.textContent = "Password reset successful! You can now log in with your new password.";
          } catch (_) {
            if (fpMsg) fpMsg.textContent = "Could not reset password.";
          }
        });
      }

      loginFormEl.addEventListener("submit", (e) => {
        e.preventDefault();
        handleLogin(
          $("loginUsername") ? $("loginUsername").value : "",
          $("loginPassword") ? $("loginPassword").value : "",
          $("stayLoggedIn") ? $("stayLoggedIn").checked : false
        );
      });
    }

    if ($("adminEditIconsBtn")) {
      $("adminEditIconsBtn").addEventListener("click", () => {
        editMode.admin = !editMode.admin;
        renderLauncher("admin");
      });
    }

    if ($("coachEditIconsBtn")) {
      $("coachEditIconsBtn").addEventListener("click", () => {
        editMode.coach = !editMode.coach;
        renderLauncher("coach");
      });
    }

    if ($("adminIconSizeSelect")) {
      $("adminIconSizeSelect").addEventListener("change", (e) => {
        const layout = getLayout("admin");
        layout.iconSize = e.target.value;
        saveLayout("admin", layout, -1);
        currentPage.admin = 0;
        renderLauncher("admin");
      });
    }

    if ($("coachIconSizeSelect")) {
      $("coachIconSizeSelect").addEventListener("change", (e) => {
        const layout = getLayout("coach");
        layout.iconSize = e.target.value;
        saveLayout("coach", layout, -1);
        currentPage.coach = 0;
        renderLauncher("coach");
      });
    }

    if ($("adminRemoveEmptyPageBtn")) {
      $("adminRemoveEmptyPageBtn").addEventListener("click", () => removeCurrentEmptyPage("admin"));
    }

    if ($("coachRemoveEmptyPageBtn")) {
      $("coachRemoveEmptyPageBtn").addEventListener("click", () => removeCurrentEmptyPage("coach"));
    }

    if ($("adminAlertsCornerBtn")) {
      $("adminAlertsCornerBtn").addEventListener("click", openAdminAlertsScreen);
    }

    if ($("adminTrashBtn")) {
      $("adminTrashBtn").addEventListener("click", () => openTrashModal("admin"));
    }

    if ($("coachTrashBtn")) {
      $("coachTrashBtn").addEventListener("click", () => openTrashModal("coach"));
    }

    if ($("closeTrashBtn")) {
      $("closeTrashBtn").addEventListener("click", closeTrashModal);
    }

    if ($("adminResetIconsBtn")) {
      $("adminResetIconsBtn").addEventListener("click", () => {
        localStorage.removeItem(STORAGE_ADMIN_LAYOUT_KEY);
        currentPage.admin = 0;
        renderLauncher("admin");
      });
    }

    if ($("coachResetIconsBtn")) {
      $("coachResetIconsBtn").addEventListener("click", () => {
        localStorage.removeItem(STORAGE_COACH_LAYOUT_KEY);
        currentPage.coach = 0;
        renderLauncher("coach");
      });
    }

    if ($("saveIconEditBtn")) {
      $("saveIconEditBtn").addEventListener("click", () => {
        if (!editingTarget) return;
        const { role, pageIdx, slotIdx } = editingTarget;
        const layout = getLayout(role);
        const target = layout.pages[pageIdx]?.[slotIdx];
        if (!target) return;
        const newLabel = ($("iconLabelInput")?.value || "").trim();
        const newEmoji = ($("iconEmojiInput")?.value || "").trim();
        const newColor = $("iconColorInput")?.value || "#0f766e";
        if (newLabel) target.label = newLabel;
        if (newEmoji) target.emoji = newEmoji;
        target.color = newColor;
        saveLayout(role, layout, -1);
        closeIconModal();
        renderLauncher(role);
      });
    }

    if ($("cancelIconEditBtn")) {
      $("cancelIconEditBtn").addEventListener("click", closeIconModal);
    }

    if ($("featureBackBtn")) {
      $("featureBackBtn").addEventListener("click", () => {
        if (activeRoleView === "coach") showScreen("coachScreen");
        else showScreen("adminScreen");
      });
    }

    if ($("adminLogoutBtn")) $("adminLogoutBtn").addEventListener("click", logout);
    if ($("coachLogoutBtn")) $("coachLogoutBtn").addEventListener("click", logout);
  }

  document.addEventListener("click", (e) => {
    const goBtn = e.target && e.target.closest ? e.target.closest("#goLoginBtn") : null;
    if (goBtn) {
      e.preventDefault();
      if ($("loginStatus")) $("loginStatus").textContent = "";
      showScreen("loginScreen");
    }
  });

  window.addEventListener("error", () => {
    try {
      const map = resolveScreensMap();
      const visible = Object.entries(map).find(([, el]) => el && !el.classList.contains("hidden"));
      if (!visible && map.welcomeScreen) {
        applyScreenVisibility("welcomeScreen");
      }
    } catch (_) {}
  });

  (async () => {
    bindEvents();
    showScreen("welcomeScreen");
    if (!initFirebase()) return;
    await ensureDefaultAdmin();
    await ensureDefaultConfig();
    autoCheckUpdateBanner();

    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_SESSION_KEY) || "null");
      if (saved && saved.username) {
        const snap = await db.collection("ba_users").doc(saved.username).get();
        if (snap.exists && snap.data().active !== false && (snap.data().role === "admin" || snap.data().role === "coach")) {
          enterRoleScreen(snap.data());
        }
      }
    } catch (_) {}
  })();
})();


// Self-service forgot-password guard (drop-in patch)
const fpBox = document.getElementById("forgotPasswordBox");
if (fpBox) {
  fpBox.classList.add("hidden");
  fpBox.style.display = "none";
}
const fpSubmitBtn = document.getElementById("fpSubmitResetBtn");
if (fpSubmitBtn) {
  fpSubmitBtn.disabled = true;
  fpSubmitBtn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopImmediatePropagation();
    const msg = document.getElementById("loginStatus");
    if (msg) {
      msg.textContent =
        "Self-service password reset disabled chhe. Admin pase thi ID/password laine login karo ane Settings mathi potano password badlo.";
    }
  }, true);
}
document.getElementById("forgotPasswordTriggerBtn")?.addEventListener("click", (e) => {
  e.preventDefault();
  const msg = document.getElementById("loginStatus");
  if (msg) {
    msg.textContent =
      "Self-service password reset disabled chhe. Admin pase thi ID/password laine login karo ane Settings mathi potano password badlo.";
  }
}, true);

// =========================================================================
// Three.js Hero (60-30-10 Sports Geometry) + ScrollTrigger Reveal System
// Gracefully falls back when offline or WebGL is unavailable.
// =========================================================================
(function () {
  function initBornAthletesHero3D() {
    const canvas = document.getElementById("welcomeHeroCanvas");
    if (!canvas || !window.THREE) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let renderer;
    try {
      renderer = new window.THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    } catch (_) {
      return;
    }

    const parent = canvas.parentElement;
    const width = (parent && parent.clientWidth) || 340;
    const height = (parent && parent.clientHeight) || 224;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);

    const scene = new window.THREE.Scene();
    const camera = new window.THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.z = 5.2;

    const ambient = new window.THREE.AmbientLight(0xffffff, 0.72);
    scene.add(ambient);
    const keyLight = new window.THREE.DirectionalLight(0x0d9488, 0.9);
    keyLight.position.set(4, 3, 5);
    scene.add(keyLight);

    // Subtle 10% accent torus ring + floating secondary icosahedron
    const ringGeo = new window.THREE.TorusGeometry(1.18, 0.08, 16, 48);
    const ringMat = new window.THREE.MeshStandardMaterial({
      color: 0x0f766e,
      roughness: 0.32,
      metalness: 0.25,
      transparent: true,
      opacity: 0.58
    });
    const ring = new window.THREE.Mesh(ringGeo, ringMat);
    ring.position.set(1.65, 0.08, -0.5);
    scene.add(ring);

    const orbGeo = new window.THREE.IcosahedronGeometry(0.42, 1);
    const orbMat = new window.THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.4,
      metalness: 0.35,
      wireframe: true,
      transparent: true,
      opacity: 0.28
    });
    const orb = new window.THREE.Mesh(orbGeo, orbMat);
    orb.position.set(1.65, 0.08, -0.4);
    scene.add(orb);

    const dotGeo = new window.THREE.SphereGeometry(0.11, 16, 16);
    const dotMat = new window.THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.2 });
    const dot = new window.THREE.Mesh(dotGeo, dotMat);
    scene.add(dot);

    let rafId = 0;
    const animate = (t) => {
      const sec = t * 0.001;
      ring.rotation.x = sec * 0.32 + 0.5;
      ring.rotation.y = sec * 0.24;
      orb.rotation.y = -sec * 0.45;
      orb.rotation.x = sec * 0.2;
      dot.position.set(1.65 + Math.cos(sec * 0.9) * 1.18, 0.08 + Math.sin(sec * 0.9) * 0.72, -0.2);
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);

    const handleResize = () => {
      if (!parent) return;
      const w = parent.clientWidth || width;
      const h = parent.clientHeight || height;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    window.addEventListener("resize", handleResize);
    window.addEventListener("beforeunload", () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
      renderer.dispose();
    });
  }

  function initScrollTriggerReveals() {
    if (!("IntersectionObserver" in window)) return;
    const selector = ".user-row-card, .stat-card, .feature-box, .gps-summary, .leave-notif-banner";
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: "0px 0px -16px 0px" }
    );

    const scan = (root) => {
      (root || document).querySelectorAll(selector).forEach((el) => {
        if (!el.classList.contains("scroll-reveal")) {
          el.classList.add("scroll-reveal");
          observer.observe(el);
        }
      });
    };

    scan(document);
    if ("MutationObserver" in window) {
      const mo = new MutationObserver(() => scan(document));
      mo.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      initBornAthletesHero3D();
      initScrollTriggerReveals();
    });
  } else {
    initBornAthletesHero3D();
    initScrollTriggerReveals();
  }
  window.addEventListener("load", initBornAthletesHero3D, { once: true });
})();
