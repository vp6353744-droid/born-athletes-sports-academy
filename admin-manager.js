// admin-manager.js
(function () {
  const STORAGE_KEY = "ba_admins_v1";
  const CURRENT_USER_KEY = "ba_current_user";
  const SESSION_KEY = "ba_admin_session_v1";

  // Default password hash (SHA-256) for initial setup; replace in production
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

  function loadAdmins() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_ADMINS));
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
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    window.dispatchEvent(new CustomEvent("ba:admins-updated", { detail: list }));
    if (typeof window.BA_ON_ADMINS_CHANGE === "function") {
      window.BA_ON_ADMINS_CHANGE(list);
    }
  }

  function getSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || s.loggedIn !== true || !s.username) return null;
      if (s.expiresAt && Date.now() > s.expiresAt) {
        localStorage.removeItem(SESSION_KEY);
        return null;
      }
      return s;
    } catch (_) {
      return null;
    }
  }

  // Fallback removed: koi default admin auto-assign nahi thay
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
    const session = {
      username: clean,
      loggedIn: true,
      expiresAt: Date.now() + 1000 * 60 * 60 * 24
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    localStorage.setItem(CURRENT_USER_KEY, clean);
    window.BA_CURRENT_USER = clean;
    syncAdminTriggerUI();
    return { ok: true, username: clean };
  }

  function logoutAdmin() {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(CURRENT_USER_KEY);
    delete window.BA_CURRENT_USER;
    const modal = document.getElementById("ba-admin-modal");
    if (modal) modal.remove();
    syncAdminTriggerUI();
  }

  function isAdmin(username) {
    if (!username) return isAuthenticatedAdmin();
    const target = normalizeUsername(username);
    return loadAdmins().some((a) => normalizeUsername(a.username) === target);
  }

  function hasPermission() {
    return isAuthenticatedAdmin();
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
    const target = admins.find((a) => normalizeUsername(a.username) === clean);
    if (!target) {
      return { ok: false, error: "Admin malyo nahi." };
    }
    const filtered = admins.filter((a) => normalizeUsername(a.username) !== clean);
    saveAdmins(filtered);
    return { ok: true, admins: filtered };
  }

  function syncAdminTriggerUI() {
    const authed = isAuthenticatedAdmin();
    const triggers = document.querySelectorAll("[data-manage-admins-btn], #manageAdminsBtn");
    triggers.forEach((el) => {
      el.style.display = authed ? "" : "none";
      el.disabled = !authed;
    });
  }

  function renderAdminModal(messageText, isError) {
    if (!isAuthenticatedAdmin()) {
      const existing = document.getElementById("ba-admin-modal");
      if (existing) existing.remove();
      alert("Unauthorized: Pehla Admin Login karo.");
      return;
    }

    let modal = document.getElementById("ba-admin-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "ba-admin-modal";
      modal.style.cssText =
        "position:fixed;inset:0;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;z-index:99999;padding:16px;";
      document.body.appendChild(modal);
    }

    const admins = loadAdmins();
    const current = getCurrentUser();
    const rows = admins
      .map((a) => {
        const safeUser = escapeHtml(a.username);
        const isSelf = a.username === current;
        return `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;border:1px solid #e5e7eb;border-radius:10px;margin-bottom:8px;background:#f9fafb;">
            <div>
              <div style="font-weight:700;color:#111827;">${safeUser} ${isSelf ? '<span style="font-size:11px;color:#2563eb;">(You)</span>' : ""}</div>
              <div style="font-size:12px;color:#059669;">Full Admin Access (Admin, Coach, Student, All)</div>
            </div>
            <button type="button" data-remove-admin="${safeUser}" ${admins.length <= 1 ? "disabled" : ""} style="background:${admins.length <= 1 ? "#9ca3af" : "#dc2626"};color:#fff;border:none;border-radius:8px;padding:7px 11px;cursor:pointer;font-size:12px;">
              Remove
            </button>
          </div>
        `;
      })
      .join("");

    modal.innerHTML = `
      <div style="background:#fff;color:#111827;width:100%;max-width:460px;max-height:85vh;overflow:auto;border-radius:16px;padding:18px;box-shadow:0 20px 45px rgba(0,0,0,.3);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <div>
            <h3 style="margin:0;font-size:18px;">Manage Admins</h3>
            <div style="font-size:12px;color:#6b7280;">Badha admins pase Main Admin jetli j satta che</div>
          </div>
          <button type="button" id="ba-close-admin-modal" style="border:none;background:#f3f4f6;color:#111827;border-radius:8px;padding:6px 10px;cursor:pointer;font-weight:700;">X</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:10px;">
          <input id="ba-new-admin-input" type="text" placeholder="new.admin username" autocomplete="off" style="padding:10px 12px;border:1px solid #d1d5db;border-radius:10px;font-size:14px;" />
          <div style="display:flex;gap:8px;">
            <input id="ba-new-admin-pass" type="password" placeholder="password (min 8 chars)" autocomplete="new-password" style="flex:1;padding:10px 12px;border:1px solid #d1d5db;border-radius:10px;font-size:14px;" />
            <button type="button" id="ba-add-admin-btn" style="background:#059669;color:#fff;border:none;border-radius:10px;padding:10px 14px;cursor:pointer;font-weight:600;">Add</button>
          </div>
        </div>
        <div id="ba-admin-msg" style="font-size:13px;margin-bottom:10px;min-height:18px;color:${isError ? "#b91c1c" : "#047857"};">${escapeHtml(messageText || "")}</div>
        <div>${rows}</div>
      </div>
    `;

    modal.querySelector("#ba-close-admin-modal").onclick = () => modal.remove();
    modal.onclick = (e) => {
      if (e.target === modal) modal.remove();
    };

    const userInput = modal.querySelector("#ba-new-admin-input");
    const passInput = modal.querySelector("#ba-new-admin-pass");
    const submitAdd = async () => {
      const res = await addAdmin(userInput.value, passInput.value);
      renderAdminModal(res.ok ? "New admin added with full privileges." : res.error, !res.ok);
    };

    modal.querySelector("#ba-add-admin-btn").onclick = submitAdd;
    passInput.onkeydown = (e) => {
      if (e.key === "Enter") submitAdd();
    };

    modal.querySelectorAll("[data-remove-admin]").forEach((btn) => {
      btn.onclick = () => {
        const res = removeAdmin(btn.getAttribute("data-remove-admin"));
        renderAdminModal(res.ok ? "Admin removed." : res.error, !res.ok);
      };
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    syncAdminTriggerUI();
    document.querySelectorAll("[data-manage-admins-btn], #manageAdminsBtn").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.preventDefault();
        renderAdminModal("", false);
      });
    });
  });

  window.BAAdminManager = {
    loadAdmins,
    loginAdmin,
    logoutAdmin,
    addAdmin,
    removeAdmin,
    isAdmin,
    isAuthenticatedAdmin,
    isCurrentUserAdmin: isAuthenticatedAdmin,
    hasPermission,
    getCurrentUser,
    syncAdminTriggerUI,
    openModal: () => renderAdminModal("", false)
  };
})();
