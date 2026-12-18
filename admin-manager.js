// admin-manager.js
(function () {
  const STORAGE_KEY = "ba_admins_v1";
  const CURRENT_USER_KEY = "ba_current_user";

  const DEFAULT_ADMINS = [
    {
      id: "main-admin",
      username: "admin.bornathletes",
      role: "admin",
      isPrimary: true,
      permissions: ["ALL"],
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

  function getCurrentUser() {
    return normalizeUsername(
      window.BA_CURRENT_USER ||
        localStorage.getItem(CURRENT_USER_KEY) ||
        "admin.bornathletes"
    );
  }

  function setCurrentUser(username) {
    const clean = normalizeUsername(username);
    if (clean) {
      localStorage.setItem(CURRENT_USER_KEY, clean);
      window.BA_CURRENT_USER = clean;
    }
  }

  function isAdmin(username) {
    const target = normalizeUsername(username || getCurrentUser());
    return loadAdmins().some((a) => normalizeUsername(a.username) === target);
  }

  function hasPermission() {
    return isAdmin();
  }

  function addAdmin(username) {
    if (!isAdmin()) {
      return { ok: false, error: "Matra admin j navo admin add kari shake chhe." };
    }
    const clean = normalizeUsername(username);
    if (!/^[a-z0-9._-]{3,40}$/.test(clean)) {
      return { ok: false, error: "Valid username lakho (3-40 chars)." };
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
        addedBy: getCurrentUser(),
        createdAt: new Date().toISOString()
      }
    ];
    saveAdmins(updated);
    return { ok: true, admins: updated };
  }

  function removeAdmin(username) {
    if (!isAdmin()) {
      return { ok: false, error: "Matra admin j admin remove kari shake chhe." };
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

  function renderAdminModal(messageText, isError) {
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
        <div style="display:flex;gap:8px;margin-bottom:10px;">
          <input id="ba-new-admin-input" type="text" placeholder="new.admin username" autocomplete="off" style="flex:1;padding:10px 12px;border:1px solid #d1d5db;border-radius:10px;font-size:14px;" />
          <button type="button" id="ba-add-admin-btn" style="background:#059669;color:#fff;border:none;border-radius:10px;padding:10px 14px;cursor:pointer;font-weight:600;">Add</button>
        </div>
        <div id="ba-admin-msg" style="font-size:13px;margin-bottom:10px;min-height:18px;color:${isError ? "#b91c1c" : "#047857"};">${escapeHtml(messageText || "")}</div>
        <div>${rows}</div>
      </div>
    `;

    modal.querySelector("#ba-close-admin-modal").onclick = () => modal.remove();
    modal.onclick = (e) => {
      if (e.target === modal) modal.remove();
    };
    const input = modal.querySelector("#ba-new-admin-input");
    const submitAdd = () => {
      const res = addAdmin(input.value);
      renderAdminModal(res.ok ? "New admin added with full privileges." : res.error, !res.ok);
    };
    modal.querySelector("#ba-add-admin-btn").onclick = submitAdd;
    input.onkeydown = (e) => {
      if (e.key === "Enter") submitAdd();
    };
    modal.querySelectorAll("[data-remove-admin]").forEach((btn) => {
      btn.onclick = () => {
        const res = removeAdmin(btn.getAttribute("data-remove-admin"));
        renderAdminModal(res.ok ? "Admin removed." : res.error, !res.ok);
      };
    });
  }

  window.BAAdminManager = {
    loadAdmins,
    addAdmin,
    removeAdmin,
    isAdmin,
    isCurrentUserAdmin: isAdmin,
    hasPermission,
    getCurrentUser,
    setCurrentUser,
    openModal: () => renderAdminModal("", false)
  };
})();
