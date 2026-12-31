// admin-manager.js
(function () {
  const STORAGE_KEYS = {
    ADMINS: "ba_admins_v1",
    CURRENT_USER: "ba_current_user",
    SESSION: "ba_admin_session_v1",
    SETTINGS: "ba_app_settings_v1"
  };

  const DEFAULT_ADMINS = [
    {
      id: "main-admin",
      username: "admin.bornathletes",
      role: "admin",
      isPrimary: true,
      permissions: ["ALL"],
      passHash: "8f5c7b2b5c8c7f7c9d2e1a4b6c8d0e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d",
      createdAt: "2026-01-01T00:00:00.000Z"
    }
  ];

  const DEFAULT_SETTINGS = {
    language: "gu-latn",        // gu-latn | en | hi
    theme: "system",             // light | dark | system
    compactMode: false,
    notifications: {
      attendance: true,
      announcements: true,
      buildAlerts: false
    },
    sessionTimeoutHours: 24,
    autoExportJson: false
  };

  function normalizeUsername(u) {
    return String(u || "").trim().toLowerCase();
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  async function sha256(text) {
    const data = new TextEncoder().encode(String(text || ""));
    const buf = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      if (!raw) return { ...DEFAULT_SETTINGS, notifications: { ...DEFAULT_SETTINGS.notifications } };
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        notifications: {
          ...DEFAULT_SETTINGS.notifications,
          ...(parsed && parsed.notifications ? parsed.notifications : {})
        }
      };
    } catch (_) {
      return { ...DEFAULT_SETTINGS, notifications: { ...DEFAULT_SETTINGS.notifications } };
    }
  }

  function saveSettings(next) {
    const merged = {
      ...DEFAULT_SETTINGS,
      ...next,
      notifications: {
        ...DEFAULT_SETTINGS.notifications,
        ...(next && next.notifications ? next.notifications : {})
      }
    };
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(merged));
    applyTheme(merged.theme);
    window.dispatchEvent(new CustomEvent("ba:settings-updated", { detail: merged }));
    return merged;
  }

  function applyTheme(theme) {
    const root = document.documentElement;
    root.setAttribute("data-ba-theme", theme || "system");
    if (theme === "dark") {
      root.classList.add("dark-theme");
    } else if (theme === "light") {
      root.classList.remove("dark-theme");
    } else {
      const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
      root.classList.toggle("dark-theme", prefersDark);
    }
  }

  function loadAdmins() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.ADMINS);
      if (!raw) {
        localStorage.setItem(STORAGE_KEYS.ADMINS, JSON.stringify(DEFAULT_ADMINS));
        return DEFAULT_ADMINS.map((a) => ({ ...a }));
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        return DEFAULT_ADMINS.map((a) => ({ ...a }));
      }
      return parsed.map((a) => ({
        id: a.id || "adm_" + normalizeUsername(a.username),
        username: normalizeUsername(a.username),
        role: "admin",
        isPrimary: Boolean(a.isPrimary),
        permissions: ["ALL"],
        passHash: a.passHash || "",
        addedBy: a.addedBy || "admin.bornathletes",
        createdAt: a.createdAt || new Date().toISOString()
      }));
    } catch (_) {
      return DEFAULT_ADMINS.map((a) => ({ ...a }));
    }
  }

  function saveAdmins(list) {
    localStorage.setItem(STORAGE_KEYS.ADMINS, JSON.stringify(list));
    window.dispatchEvent(new CustomEvent("ba:admins-updated", { detail: list }));
    if (typeof window.BA_ON_ADMINS_CHANGE === "function") {
      window.BA_ON_ADMINS_CHANGE(list);
    }
  }

  function getSession() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SESSION);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || s.loggedIn !== true || !s.username) return null;
      if (s.expiresAt && Date.now() > s.expiresAt) {
        localStorage.removeItem(STORAGE_KEYS.SESSION);
        return null;
      }
      return s;
    } catch (_) {
      return null;
    }
  }

  function getCurrentUser() {
    const session = getSession();
    return session ? normalizeUsername(session.username) : "";
  }

  function isAuthenticatedAdmin() {
    const current = getCurrentUser();
    if (!current) return false;
    return loadAdmins().some((a) => normalizeUsername(a.username) === current);
  }

  async function loginAdmin(username, password) {
    const clean = normalizeUsername(username);
    const admins = loadAdmins();
    const match = admins.find((a) => normalizeUsername(a.username) === clean);
    if (!match || !match.passHash) {
      return { ok: false, error: "Invalid admin username or credentials." };
    }
    const hash = await sha256(password);
    if (hash !== match.passHash) {
      return { ok: false, error: "Invalid password." };
    }
    const hours = Number(loadSettings().sessionTimeoutHours) || 24;
    const session = {
      username: clean,
      loggedIn: true,
      expiresAt: Date.now() + hours * 3600 * 1000
    };
    localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(session));
    localStorage.setItem(STORAGE_KEYS.CURRENT_USER, clean);
    window.BA_CURRENT_USER = clean;
    syncUI();
    window.dispatchEvent(new CustomEvent("ba:auth-changed", { detail: { loggedIn: true, username: clean } }));
    return { ok: true, username: clean };
  }

  function logoutAdmin() {
    localStorage.removeItem(STORAGE_KEYS.SESSION);
    localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
    delete window.BA_CURRENT_USER;
    closeSettingsModal();
    syncUI();
    window.dispatchEvent(new CustomEvent("ba:auth-changed", { detail: { loggedIn: false, username: "" } }));
  }

  async function changeOwnPassword(currentPassword, newPassword) {
    if (!isAuthenticatedAdmin()) return { ok: false, error: "Pehla login karo." };
    if (String(newPassword || "").length < 8) {
      return { ok: false, error: "Nava password kam ma kam 8 chars no rakho." };
    }
    const currentUser = getCurrentUser();
    const admins = loadAdmins();
    const idx = admins.findIndex((a) => normalizeUsername(a.username) === currentUser);
    if (idx === -1) return { ok: false, error: "Admin malyo nahi." };

    const curHash = await sha256(currentPassword);
    if (admins[idx].passHash && curHash !== admins[idx].passHash) {
      return { ok: false, error: "Current password khoto chhe." };
    }
    admins[idx].passHash = await sha256(newPassword);
    saveAdmins(admins);
    return { ok: true };
  }

  async function addAdmin(username, password) {
    if (!isAuthenticatedAdmin()) {
      return { ok: false, error: "Pehla authenticated admin login karo." };
    }
    const clean = normalizeUsername(username);
    if (!/^[a-z0-9._-]{3,40}$/.test(clean)) {
      return { ok: false, error: "Valid username lakho (3-40 chars)." };
    }
    if (String(password || "").length < 8) {
      return { ok: false, error: "Password kam ma kam 8 characters no rakho." };
    }
    const admins = loadAdmins();
    if (admins.some((a) => normalizeUsername(a.username) === clean)) {
      return { ok: false, error: "Aa admin already list ma chhe." };
    }
    const updated = [
      ...admins,
      {
        id: "adm_" + Date.now(),
        username: clean,
        role: "admin",
        isPrimary: false,
        permissions: ["ALL"],
        passHash: await sha256(password),
        addedBy: getCurrentUser(),
        createdAt: new Date().toISOString()
      }
    ];
    saveAdmins(updated);
    return { ok: true, admins: updated };
  }

  function removeAdmin(username) {
    if (!isAuthenticatedAdmin()) {
      return { ok: false, error: "Pehla authenticated admin login karo." };
    }
    const clean = normalizeUsername(username);
    const admins = loadAdmins();
    if (admins.length <= 1) {
      return { ok: false, error: "Kam ma kam 1 admin rakhvo jaroori chhe." };
    }
    const filtered = admins.filter((a) => normalizeUsername(a.username) !== clean);
    if (filtered.length === admins.length) {
      return { ok: false, error: "Admin malyo nahi." };
    }
    saveAdmins(filtered);
    return { ok: true, admins: filtered };
  }

  function exportAllLocalData() {
    const payload = {
      exportedAt: new Date().toISOString(),
      settings: loadSettings(),
      admins: loadAdmins().map(({ passHash, ...rest }) => rest)
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "born-athletes-settings-backup.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function resetSettingsOnly() {
    const fresh = saveSettings(DEFAULT_SETTINGS);
    return fresh;
  }

  function syncUI() {
    const authed = isAuthenticatedAdmin();
    // Welcome/Login screen par Manage Admins button kadhi/chhupavi do
    document.querySelectorAll("[data-manage-admins-btn], #manageAdminsBtn").forEach((el) => {
      el.style.display = "none";
      el.disabled = true;
    });
    // App ni andar Settings button matra logged-in admin mate dekhaado
    document.querySelectorAll("[data-open-settings-btn], #openSettingsBtn").forEach((el) => {
      el.style.display = authed ? "" : "none";
      el.disabled = !authed;
    });
    if (!authed) closeSettingsModal();
  }

  function closeSettingsModal() {
    const m = document.getElementById("ba-settings-modal");
    if (m) m.remove();
  }

  function openSettingsModal(initialTab) {
    if (!isAuthenticatedAdmin()) {
      closeSettingsModal();
      alert("Settings kholva pehla Admin Login karo.");
      return;
    }

    const settings = loadSettings();
    const admins = loadAdmins();
    const currentUser = getCurrentUser();
    const activeTab = initialTab || "general";

    let modal = document.getElementById("ba-settings-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "ba-settings-modal";
      modal.style.cssText =
        "position:fixed;inset:0;background:rgba(0,0,0,.62);display:flex;align-items:center;justify-content:center;z-index:99999;padding:14px;";
      document.body.appendChild(modal);
    }

    const tabBtnStyle = (name) =>
      `padding:8px 11px;border-radius:9px;border:1px solid ${activeTab === name ? "#0f766e" : "#d1d5db"};background:${activeTab === name ? "#0f766e" : "#f9fafb"};color:${activeTab === name ? "#fff" : "#111827"};font-size:12px;font-weight:600;cursor:pointer;`;

    let bodyHtml = "";

    if (activeTab === "general") {
      bodyHtml = `
        <div style="display:flex;flex-direction:column;gap:12px;">
          <label style="display:flex;flex-direction:column;gap:4px;font-size:13px;">
            <strong>Language</strong>
            <select id="ba-set-lang" style="padding:9px;border:1px solid #d1d5db;border-radius:8px;">
              <option value="gu-latn" ${settings.language === "gu-latn" ? "selected" : ""}>Gujarati (Latin)</option>
              <option value="en" ${settings.language === "en" ? "selected" : ""}>English</option>
              <option value="hi" ${settings.language === "hi" ? "selected" : ""}>Hindi</option>
            </select>
          </label>
          <label style="display:flex;flex-direction:column;gap:4px;font-size:13px;">
            <strong>Theme</strong>
            <select id="ba-set-theme" style="padding:9px;border:1px solid #d1d5db;border-radius:8px;">
              <option value="system" ${settings.theme === "system" ? "selected" : ""}>System Default</option>
              <option value="light" ${settings.theme === "light" ? "selected" : ""}>Light</option>
              <option value="dark" ${settings.theme === "dark" ? "selected" : ""}>Dark</option>
            </select>
          </label>
          <label style="display:flex;align-items:center;gap:8px;font-size:13px;">
            <input id="ba-set-compact" type="checkbox" ${settings.compactMode ? "checked" : ""} />
            Compact UI spacing
          </label>
          <button id="ba-save-general" type="button" style="padding:10px;border:none;border-radius:9px;background:#0f766e;color:#fff;font-weight:600;cursor:pointer;">Save General Settings</button>
        </div>
      `;
    } else if (activeTab === "notifications") {
      bodyHtml = `
        <div style="display:flex;flex-direction:column;gap:10px;font-size:13px;">
          <label style="display:flex;align-items:center;gap:8px;">
            <input id="ba-notif-att" type="checkbox" ${settings.notifications.attendance ? "checked" : ""} />
            Attendance & check-in alerts
          </label>
          <label style="display:flex;align-items:center;gap:8px;">
            <input id="ba-notif-ann" type="checkbox" ${settings.notifications.announcements ? "checked" : ""} />
            Academy announcements
          </label>
          <label style="display:flex;align-items:center;gap:8px;">
            <input id="ba-notif-bld" type="checkbox" ${settings.notifications.buildAlerts ? "checked" : ""} />
            APK / GitHub Actions build alerts
          </label>
          <button id="ba-save-notif" type="button" style="margin-top:4px;padding:10px;border:none;border-radius:9px;background:#0f766e;color:#fff;font-weight:600;cursor:pointer;">Save Notifications</button>
        </div>
      `;
    } else if (activeTab === "security") {
      bodyHtml = `
        <div style="display:flex;flex-direction:column;gap:10px;font-size:13px;">
          <label style="display:flex;flex-direction:column;gap:4px;">
            <strong>Session Timeout (hours)</strong>
            <input id="ba-set-timeout" type="number" min="1" max="168" value="${Number(settings.sessionTimeoutHours) || 24}" style="padding:9px;border:1px solid #d1d5db;border-radius:8px;" />
          </label>
          <div style="border-top:1px solid #e5e7eb;padding-top:10px;display:flex;flex-direction:column;gap:8px;">
            <strong>Change Password (${escapeHtml(currentUser)})</strong>
            <input id="ba-cur-pass" type="password" placeholder="Current password" style="padding:9px;border:1px solid #d1d5db;border-radius:8px;" />
            <input id="ba-new-pass" type="password" placeholder="New password (min 8 chars)" style="padding:9px;border:1px solid #d1d5db;border-radius:8px;" />
            <button id="ba-change-pass-btn" type="button" style="padding:9px;border:none;border-radius:8px;background:#2563eb;color:#fff;font-weight:600;cursor:pointer;">Update Password</button>
          </div>
          <button id="ba-save-security" type="button" style="padding:9px;border:none;border-radius:8px;background:#0f766e;color:#fff;font-weight:600;cursor:pointer;">Save Session Timeout</button>
          <button id="ba-logout-btn" type="button" style="padding:9px;border:1px solid #dc2626;border-radius:8px;background:#fff;color:#dc2626;font-weight:600;cursor:pointer;">Logout</button>
        </div>
      `;
    } else if (activeTab === "admins") {
      const rows = admins
        .map((a) => {
          const safeUser = escapeHtml(a.username);
          const isSelf = a.username === currentUser;
          const canRemove = admins.length > 1;
          return `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px 11px;border:1px solid #e5e7eb;border-radius:9px;background:#f9fafb;">
              <div>
                <strong style="font-size:13px;">${safeUser}</strong> ${isSelf ? '<span style="font-size:11px;color:#2563eb;">(You)</span>' : ""}
                <div style="font-size:11px;color:#059669;">Equal Full Admin Access</div>
              </div>
              <button type="button" data-remove-admin="${safeUser}" ${canRemove ? "" : "disabled"} style="padding:6px 10px;border:none;border-radius:7px;background:${canRemove ? "#dc2626" : "#9ca3af"};color:#fff;font-size:12px;cursor:pointer;">Remove</button>
            </div>
          `;
        })
        .join("");

      bodyHtml = `
        <div style="display:flex;flex-direction:column;gap:8px;">
          <input id="ba-new-admin-user" type="text" placeholder="new.admin username" style="padding:9px;border:1px solid #d1d5db;border-radius:8px;" />
          <div style="display:flex;gap:8px;">
            <input id="ba-new-admin-pass" type="password" placeholder="password (min 8 chars)" style="flex:1;padding:9px;border:1px solid #d1d5db;border-radius:8px;" />
            <button id="ba-add-admin-btn" type="button" style="padding:9px 13px;border:none;border-radius:8px;background:#059669;color:#fff;font-weight:600;cursor:pointer;">Add</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:7px;max-height:220px;overflow:auto;margin-top:4px;">${rows}</div>
        </div>
      `;
    } else {
      bodyHtml = `
        <div style="display:flex;flex-direction:column;gap:10px;font-size:13px;">
          <button id="ba-export-json" type="button" style="padding:10px;border:none;border-radius:9px;background:#0f766e;color:#fff;font-weight:600;cursor:pointer;">Export Settings Backup (JSON)</button>
          <button id="ba-reset-settings" type="button" style="padding:10px;border:1px solid #d97706;border-radius:9px;background:#fffbeb;color:#b45309;font-weight:600;cursor:pointer;">Reset All Settings to Default</button>
          <div style="font-size:12px;color:#6b7280;padding-top:6px;border-top:1px solid #e5e7eb;">
            App: Born Athletes Sports Academy<br/>
            Active Admin: ${escapeHtml(currentUser)}
          </div>
        </div>
      `;
    }

    modal.innerHTML = `
      <div style="background:#fff;color:#111827;width:100%;max-width:500px;max-height:88vh;overflow:auto;border-radius:16px;padding:18px;box-shadow:0 20px 45px rgba(0,0,0,.35);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <div>
            <h3 style="margin:0;font-size:18px;">Settings</h3>
            <div style="font-size:12px;color:#6b7280;">Signed in as ${escapeHtml(currentUser)}</div>
          </div>
          <button id="ba-close-settings" type="button" style="border:none;background:#f3f4f6;color:#111827;border-radius:8px;padding:6px 10px;cursor:pointer;font-weight:700;">X</button>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">
          <button type="button" data-tab="general" style="${tabBtnStyle("general")}">General</button>
          <button type="button" data-tab="notifications" style="${tabBtnStyle("notifications")}">Notifications</button>
          <button type="button" data-tab="security" style="${tabBtnStyle("security")}">Security</button>
          <button type="button" data-tab="admins" style="${tabBtnStyle("admins")}">Manage Admins</button>
          <button type="button" data-tab="data" style="${tabBtnStyle("data")}">Data & About</button>
        </div>
        <div id="ba-settings-msg" style="font-size:13px;min-height:18px;margin-bottom:8px;color:#047857;"></div>
        ${bodyHtml}
      </div>
    `;

    const setMsg = (txt, isErr) => {
      const el = modal.querySelector("#ba-settings-msg");
      if (!el) return;
      el.style.color = isErr ? "#b91c1c" : "#047857";
      el.textContent = txt;
    };

    modal.querySelector("#ba-close-settings").onclick = closeSettingsModal;
    modal.onclick = (e) => {
      if (e.target === modal) closeSettingsModal();
    };
    modal.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.onclick = () => {
        openSettingsModal(btn.getAttribute("data-tab") || "general");
      };
    });

    const saveGeneralBtn = modal.querySelector("#ba-save-general");
    if (saveGeneralBtn) {
      saveGeneralBtn.onclick = () => {
        const next = loadSettings();
        next.language = modal.querySelector("#ba-set-lang")?.value || "en";
        next.theme = modal.querySelector("#ba-set-theme")?.value || "light";
        next.compactMode = !!modal.querySelector("#ba-set-compact")?.checked;
        saveSettings(next);
        setMsg("General settings saved.");
      };
    }

    const saveNotifBtn = modal.querySelector("#ba-save-notif");
    if (saveNotifBtn) {
      saveNotifBtn.onclick = () => {
        const next = loadSettings();
        next.notifications = {
          attendance: !!modal.querySelector("#ba-notif-att")?.checked,
          announcements: !!modal.querySelector("#ba-notif-ann")?.checked,
          buildAlerts: !!modal.querySelector("#ba-notif-bld")?.checked
        };
        saveSettings(next);
        setMsg("Notification settings saved.");
      };
    }

    const saveSecurityBtn = modal.querySelector("#ba-save-security");
    if (saveSecurityBtn) {
      saveSecurityBtn.onclick = () => {
        const next = loadSettings();
        const hrs = Number(modal.querySelector("#ba-set-timeout")?.value || 24);
        next.sessionTimeoutHours = Math.max(1, Math.min(168, hrs));
        saveSettings(next);
        setMsg("Security settings saved.");
      };
    }

    const changePassBtn = modal.querySelector("#ba-change-pass-btn");
    if (changePassBtn) {
      changePassBtn.onclick = async () => {
        const cur = modal.querySelector("#ba-cur-pass")?.value || "";
        const nxt = modal.querySelector("#ba-new-pass")?.value || "";
        const res = await changeOwnPassword(cur, nxt);
        setMsg(res.ok ? "Password updated successfully." : (res.error || "Could not update password."), !res.ok);
      };
    }

    const logoutBtn = modal.querySelector("#ba-logout-btn");
    if (logoutBtn) {
      logoutBtn.onclick = () => {
        logoutAdmin();
        closeSettingsModal();
      };
    }

    const addAdminBtn = modal.querySelector("#ba-add-admin-btn");
    if (addAdminBtn) {
      addAdminBtn.onclick = async () => {
        const u = modal.querySelector("#ba-new-admin-user")?.value || "";
        const p = modal.querySelector("#ba-new-admin-pass")?.value || "";
        const res = await addAdmin(u, p);
        if (res.ok) {
          openSettingsModal("admins");
        } else {
          setMsg(res.error || "Could not add admin.", true);
        }
      };
    }

    modal.querySelectorAll("[data-remove-admin]").forEach((btn) => {
      btn.onclick = () => {
        const u = btn.getAttribute("data-remove-admin");
        const res = removeAdmin(u);
        if (res.ok) {
          openSettingsModal("admins");
        } else {
          setMsg(res.error || "Could not remove admin.", true);
        }
      };
    });

    const exportBtn = modal.querySelector("#ba-export-json");
    if (exportBtn) {
      exportBtn.onclick = () => {
        exportAllLocalData();
        setMsg("Local backup exported.");
      };
    }

    const resetBtn = modal.querySelector("#ba-reset-settings");
    if (resetBtn) {
      resetBtn.onclick = () => {
        resetSettingsOnly();
        openSettingsModal("data");
      };
    }
  }

  window.BAAdminManager = {
    loadSettings,
    saveSettings,
    applyTheme,
    loadAdmins,
    getSession,
    getCurrentUser,
    isAuthenticatedAdmin,
    loginAdmin,
    logoutAdmin,
    changeOwnPassword,
    addAdmin,
    removeAdmin,
    exportAllLocalData,
    resetSettingsOnly,
    syncUI,
    openSettingsModal,
    closeSettingsModal
  };
})();
