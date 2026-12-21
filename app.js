/* ==========================================================================
   Life OS — Interactive StatMaxx Dashboard Application
   Zero-dependency vanilla JS with automatic localStorage persistence.
   ========================================================================== */

(function () {
  "use strict";

  const STORAGE_KEY = window.LIFE_OS_STORAGE_KEY || "lifeos_statmaxx_v1";
  const TODAY_ISO = window.LIFE_OS_TODAY || getTodayISO();

  const TAB_THEMES = {
    overview: "overview",
    today: "today",
    habits: "habits",
    calendar: "calendar",
    uni: "uni",
    projects: "projects",
    fitness: "fitness",
    travel: "travel"
  };

  let state = loadState();

  /* -------------------- Utilities -------------------- */
  function uid(prefix = "id") {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getTodayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function parseISO(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function formatShortDate(iso) {
    const d = parseISO(iso);
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }

  function daysUntil(iso) {
    const target = parseISO(iso);
    const today = parseISO(TODAY_ISO);
    return Math.round((target - today) / (1000 * 60 * 60 * 24));
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return window.createDefaultState();
      const parsed = JSON.parse(raw);
      return Object.assign(window.createDefaultState(), parsed);
    } catch {
      return window.createDefaultState();
    }
  }

  const CLOUD_CFG_KEY = "lifeos_cloud_cfg_v1";
  let cloudCfg = loadCloudCfg();
  let cloudPushTimer = null;
  let cloudSyncInFlight = false;
  let cloudPushPending = false;
  let lastCloudPullAttempt = 0;

  function loadCloudCfg() {
    try {
      const raw = localStorage.getItem(CLOUD_CFG_KEY);
      if (!raw) return { url: "", token: "", enabled: false, lastSynced: 0, lastRemoteTs: 0, dirty: false, lastError: "" };
      return Object.assign({ url: "", token: "", enabled: false, lastSynced: 0, lastRemoteTs: 0, dirty: false, lastError: "" }, JSON.parse(raw));
    } catch {
      return { url: "", token: "", enabled: false, lastSynced: 0, lastRemoteTs: 0, dirty: false, lastError: "" };
    }
  }

  function saveCloudCfg() {
    try {
      localStorage.setItem(CLOUD_CFG_KEY, JSON.stringify(cloudCfg));
    } catch {
      // ignore quota errors
    }
  }

  function updateSyncIndicator(mode, text) {
    const dot = document.getElementById("syncDot");
    const label = document.getElementById("syncStatusText");
    if (!dot || !label) return;
    dot.classList.remove("syncing", "error", "off");
    if (mode === "syncing") {
      dot.classList.add("syncing");
      label.textContent = text || "Syncing…";
    } else if (mode === "error") {
      dot.classList.add("error");
      label.textContent = text || "Sync error — click";
    } else if (mode === "synced") {
      const t = cloudCfg.lastSynced
        ? new Date(cloudCfg.lastSynced).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
        : "now";
      label.textContent = text || `Synced · ${t}`;
    } else {
      dot.classList.add("off");
      label.textContent = text || "Saved locally · Sync";
    }
  }

  function saveState(opts = {}) {
    if (!opts.skipCloud) {
      state._updatedAt = Date.now();
      if (cloudCfg.enabled && cloudCfg.url) {
        cloudCfg.dirty = true;
        saveCloudCfg();
      }
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota errors
    }
    if (!opts.skipCloud && cloudCfg.enabled && cloudCfg.url) {
      scheduleCloudPush();
    }
  }

  function scheduleCloudPush() {
    clearTimeout(cloudPushTimer);
    cloudPushPending = true;
    updateSyncIndicator("syncing", "Pending sync…");
    cloudPushTimer = setTimeout(() => {
      pushToCloud({ silent: true });
    }, 1200);
  }

  async function pushToCloud(opts = {}) {
    if (!cloudCfg.url) return false;
    if (cloudSyncInFlight && opts.silent) {
      cloudPushPending = true;
      return false;
    }
    cloudSyncInFlight = true;
    cloudPushPending = false;
    updateSyncIndicator("syncing", "Saving to Drive…");
    try {
      const ts = Math.max(Date.now(), Number(state._updatedAt || 0));
      state._updatedAt = ts;
      const res = await fetch(cloudCfg.url, {
        method: "POST",
        redirect: "follow",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "save",
          token: cloudCfg.token || "",
          state,
          updatedAt: ts
        })
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      let data;
      try { data = JSON.parse(text); } catch {
        throw new Error("Non-JSON response — redeploy Apps Script as Web App (Anyone).");
      }
      if (!data.ok) throw new Error(data.error || "Cloud save failed.");
      cloudCfg.lastSynced = Date.now();
      cloudCfg.lastRemoteTs = Number(data.updatedAt || ts);
      cloudCfg.dirty = false;
      cloudCfg.lastError = "";
      saveCloudCfg();
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* ignore */ }
      updateSyncIndicator("synced");
      if (!opts.silent) showToast("Saved to Google Drive");
      return true;
    } catch (err) {
      cloudCfg.lastError = err.message || "Could not reach Apps Script.";
      saveCloudCfg();
      updateSyncIndicator("error", "Sync error — click");
      if (!opts.silent) showToast(`Push failed: ${cloudCfg.lastError}`);
      return false;
    } finally {
      cloudSyncInFlight = false;
      if (cloudPushPending && cloudCfg.enabled && cloudCfg.url) {
        scheduleCloudPush();
      }
    }
  }

  async function fetchCloudSnapshot(url, token) {
    const u = new URL(String(url || "").trim());
    u.searchParams.set("action", "load");
    u.searchParams.set("_t", String(Date.now()));
    if (token) u.searchParams.set("token", token);
    const res = await fetch(u.toString(), { redirect: "follow", cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch {
      throw new Error("Non-JSON response — check Web App access (Anyone) & redeploy New version.");
    }
    if (!data.ok) throw new Error(data.error || "Cloud load failed.");
    return data;
  }

  async function pullFromCloud(opts = {}) {
    if (!cloudCfg.url) return { ok: false };
    if (cloudSyncInFlight && opts.silent) return { ok: false };
    cloudSyncInFlight = true;
    lastCloudPullAttempt = Date.now();
    updateSyncIndicator("syncing", "Checking cloud…");
    try {
      const data = await fetchCloudSnapshot(cloudCfg.url, cloudCfg.token);
      const remoteTs = Number(data.updatedAt || 0);
      const localTs = Number(state._updatedAt || 0);
      const knownRemoteTs = Number(cloudCfg.lastRemoteTs || 0);
      const isRemoteChanged = remoteTs > 0 && remoteTs !== knownRemoteTs;
      const shouldPull = opts.force || (!cloudCfg.dirty && (isRemoteChanged || remoteTs > localTs));

      if (data.empty || !data.state) {
        cloudCfg.lastSynced = Date.now();
        cloudCfg.lastError = "";
        saveCloudCfg();
        if (opts.pushIfEmpty) {
          cloudSyncInFlight = false;
          await pushToCloud({ silent: !!opts.silent });
        } else {
          updateSyncIndicator("synced");
          if (!opts.silent) showToast("Cloud is empty — push this device first");
        }
        return { ok: true, empty: true };
      }

      if (shouldPull) {
        const keepTab = state.activeTab || "overview";
        const keepCollapsed = !!state.sidebarCollapsed;
        state = Object.assign(window.createDefaultState(), data.state);
        state._updatedAt = remoteTs || Date.now();
        if (!opts.force) {
          state.activeTab = keepTab;
          state.sidebarCollapsed = keepCollapsed;
        }
        cloudCfg.lastSynced = Date.now();
        cloudCfg.lastRemoteTs = remoteTs;
        cloudCfg.dirty = false;
        cloudCfg.lastError = "";
        saveCloudCfg();
        saveState({ skipCloud: true });
        applySidebarState();
        setTab(state.activeTab || "overview", { skipSave: true });
        updateSyncIndicator("synced");
        if (!opts.silent || isRemoteChanged || remoteTs > localTs) showToast("Synced latest data from cloud");
        return { ok: true, updated: true };
      }

      cloudCfg.lastSynced = Date.now();
      cloudCfg.lastError = "";
      if (!cloudCfg.dirty && remoteTs) cloudCfg.lastRemoteTs = remoteTs;
      saveCloudCfg();
      if (opts.autoPushIfNewer && (cloudCfg.dirty || localTs > remoteTs)) {
        cloudSyncInFlight = false;
        await pushToCloud({ silent: true });
        return { ok: true, pushed: true };
      }
      updateSyncIndicator("synced");
      if (!opts.silent) showToast("Already up to date");
      return { ok: true, updated: false };
    } catch (err) {
      cloudCfg.lastError = err.message || "Could not load from cloud.";
      saveCloudCfg();
      updateSyncIndicator("error", "Sync error — click");
      if (!opts.silent) showToast(`Pull failed: ${cloudCfg.lastError}`);
      return { ok: false, error: cloudCfg.lastError };
    } finally {
      cloudSyncInFlight = false;
    }
  }

  function openCloudSyncModal() {
    const gasFeed = (state.externalCalendars || []).find((f) => f.sourceType === "gas" && f.url);
    const connected = !!cloudCfg.enabled && !!cloudCfg.url;
    const statusHtml = connected
      ? `<div class="cal-source-item" style="margin-bottom:14px;">
          <span class="sync-dot ${cloudCfg.lastError ? "error" : ""}"></span>
          <div class="cal-source-info">
            <div class="cal-source-name">Connected to Google Drive (<code>life-os-sync.json</code>)</div>
            <div class="cal-source-meta">${
              cloudCfg.lastError
                ? `<span style="color:var(--danger);">${esc(cloudCfg.lastError)}</span>`
                : `Last synced: ${cloudCfg.lastSynced ? new Date(cloudCfg.lastSynced).toLocaleString() : "Ready"} · Auto-sync v2 (${cloudCfg.dirty ? "unsynced local edits" : "up to date"})`
            }</div>
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;">
          <button type="button" class="btn btn-sm btn-primary" id="btnCloudPull">↓ Pull from Cloud</button>
          <button type="button" class="btn btn-sm" id="btnCloudPush">↑ Push This Device</button>
          <button type="button" class="btn btn-sm" id="btnCloudDisconnect" style="color:var(--danger);">Disconnect</button>
        </div>`
      : "";

    openModal(
      "PC ↔ Phone Cloud Sync",
      `<div>
        <div class="cal-guide">
          Syncs your <strong>entire Life OS</strong> (tasks, colors, habits, sleep, workouts, trips, calendar labels) privately via a single file (<code>life-os-sync.json</code>) inside <strong>your own Google Drive</strong>. No third-party servers.
          <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm" id="btnCopySyncScript">Copy Updated Apps Script</button>
            ${gasFeed ? `<button type="button" class="btn btn-sm" id="btnReuseGasUrl">Use My Calendar Script URL</button>` : ""}
          </div>
        </div>
        ${statusHtml}
        <form id="cloudSyncForm">
          <div class="form-field">
            <label class="form-label">Google Apps Script Web App URL</label>
            <input class="input" name="url" id="cloudUrlInput" value="${esc(cloudCfg.url || "")}" placeholder="https://script.google.com/macros/s/.../exec" required />
          </div>
          <div class="form-field">
            <label class="form-label">Secret Token (optional — must match SECRET_TOKEN)</label>
            <input class="input" name="token" id="cloudTokenInput" value="${esc(cloudCfg.token || "")}" placeholder="Leave blank if SECRET_TOKEN is empty" />
          </div>
          <div class="cal-guide" style="margin-top:6px;">
            <strong>Already using Google Calendar sync?</strong> Paste the updated <code>google-calendar-sync.gs</code> into your project at <a href="https://script.google.com" target="_blank" rel="noopener">script.google.com</a>, then click <strong>Deploy → Manage deployments → Edit → New version → Deploy</strong> (keeps the same URL) and approve Drive access.
            <br/><span style="display:inline-block;margin-top:6px;"><strong>On your phone:</strong> Open your GitHub Pages link → add to Home Screen → open Cloud Sync → paste the same URL → click <strong>Pull</strong>.</span>
          </div>
          <div class="modal-actions" style="justify-content:flex-end;">
            <button type="submit" class="btn btn-primary" id="btnCloudConnect">${connected ? "Update & Sync" : "Connect Cloud Sync"}</button>
          </div>
        </form>
      </div>`,
      (fd) => {
        const url = String(fd.get("url") || "").trim();
        const token = String(fd.get("token") || "").trim();
        if (!/^https:\/\/script\.google\.com\//i.test(url)) {
          showToast("URL must start with https://script.google.com/");
          return false;
        }
        const btn = document.getElementById("btnCloudConnect");
        if (btn) { btn.textContent = "Checking Drive…"; btn.disabled = true; }
        fetchCloudSnapshot(url, token)
          .then((data) => {
            cloudCfg = { url, token, enabled: true, lastSynced: Date.now(), lastError: "" };
            saveCloudCfg();
            if (data.empty || !data.state) {
              pushToCloud({ silent: true }).then(() => {
                openCloudSyncModal();
                showToast("Connected & uploaded this device!");
              });
              return;
            }
            // Ask safely whether to pull existing cloud state or push this device!
            modalBody.innerHTML = `
              <div class="cal-guide">
                <strong>Existing Life OS backup found in Google Drive!</strong><br/>
                Last updated: <strong>${data.updatedAt ? new Date(data.updatedAt).toLocaleString() : "Unknown"}</strong><br/>
                Which copy do you want to keep?
              </div>
              <div style="display:flex;flex-direction:column;gap:8px;">
                <button type="button" class="btn btn-primary" id="btnChoosePull" style="justify-content:center;">↓ Use Cloud Data (recommended on Phone / new device)</button>
                <button type="button" class="btn" id="btnChoosePush" style="justify-content:center;">↑ Upload This Device's Data (overwrite cloud)</button>
              </div>
            `;
            document.getElementById("btnChoosePull").addEventListener("click", () => {
              state = Object.assign(window.createDefaultState(), data.state);
              state._updatedAt = Number(data.updatedAt || Date.now());
              saveState({ skipCloud: true });
              applySidebarState();
              setTab(state.activeTab || "overview");
              updateSyncIndicator("synced");
              closeModal();
              showToast("Loaded your Life OS from Google Drive!");
            });
            document.getElementById("btnChoosePush").addEventListener("click", async () => {
              await pushToCloud({ silent: false });
              closeModal();
            });
          })
          .catch((err) => {
            cloudCfg.lastError = err.message || "Could not connect.";
            saveCloudCfg();
            updateSyncIndicator("error", "Sync error — click");
            showToast(cloudCfg.lastError);
            if (btn) { btn.textContent = "Connect Cloud Sync"; btn.disabled = false; }
          });
        return false;
      },
      { wide: true, autoFocus: false }
    );

    document.getElementById("btnCopySyncScript")?.addEventListener("click", () => {
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(GAS_SNIPPET).then(() => showToast("Apps Script copied!")).catch(() => showToast("Copy google-calendar-sync.gs manually"));
      } else {
        showToast("Open google-calendar-sync.gs to copy");
      }
    });
    document.getElementById("btnReuseGasUrl")?.addEventListener("click", () => {
      if (!gasFeed) return;
      document.getElementById("cloudUrlInput").value = gasFeed.url || "";
      document.getElementById("cloudTokenInput").value = gasFeed.token || "";
      showToast("Filled from Calendar Script!");
    });
    document.getElementById("btnCloudPull")?.addEventListener("click", async () => {
      await pullFromCloud({ force: true, silent: false });
      openCloudSyncModal();
    });
    document.getElementById("btnCloudPush")?.addEventListener("click", async () => {
      await pushToCloud({ silent: false });
      openCloudSyncModal();
    });
    document.getElementById("btnCloudDisconnect")?.addEventListener("click", () => {
      cloudCfg.enabled = false;
      saveCloudCfg();
      updateSyncIndicator("off");
      openCloudSyncModal();
      showToast("Cloud sync disconnected");
    });
  }

  document.getElementById("btnCloudSync")?.addEventListener("click", openCloudSyncModal);

  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove("show"), 2100);
  }

  function tagClass(category) {
    if (category === "Uni HQ") return "tag-uni";
    if (category === "Gympulse") return "tag-gympulse";
    if (category === "Fitness") return "tag-fitness";
    return "tag-worklife";
  }

  /* -------------------- Computed Metrics -------------------- */
  function getAvgSleep() {
    const arr = state.sleepHours || [];
    if (!arr.length) return "0.0";
    const sum = arr.reduce((a, b) => a + Number(b || 0), 0);
    return (sum / arr.length).toFixed(1);
  }

  function getGymCount() {
    const vals = Object.values(state.gymCompleted || {});
    return vals.filter(Boolean).length;
  }

  function getHiitCount() {
    return (state.hiitSessions || []).filter((s) => s.done).length;
  }

  function getHabitsPct() {
    const habits = state.habits || [];
    let total = 0;
    let done = 0;
    habits.forEach((h) => {
      (h.days || []).forEach((v) => {
        total++;
        if (v) done++;
      });
    });
    return total ? Math.round((done / total) * 100) : 0;
  }

  function getTodayPendingCount() {
    const top3 = (state.todayTop3 || []).filter((x) => !x.done).length;
    const urgent = (state.needsYou || []).filter((x) => !x.done).length;
    return top3 + urgent;
  }

  function updateSidebarBadges() {
    const badge = document.getElementById("badgeToday");
    if (badge) badge.textContent = String(getTodayPendingCount());

    const d = parseISO(TODAY_ISO);
    const full = d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
    const short = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    const sd = document.getElementById("sidebarDate");
    const md = document.getElementById("mobileDate");
    if (sd) sd.textContent = full.replace(", ", " · ");
    if (md) md.textContent = short;
  }

  /* -------------------- Modal Engine -------------------- */
  const modalOverlay = document.getElementById("modalOverlay");
  const modalTitle = document.getElementById("modalTitle");
  const modalBody = document.getElementById("modalBody");
  let currentModalSubmit = null;

  function openModal(title, html, onSubmit, opts = {}) {
    modalTitle.textContent = title;
    modalBody.innerHTML = html;
    currentModalSubmit = onSubmit;
    const card = modalOverlay.querySelector(".modal-card");
    if (card) card.classList.toggle("wide", !!opts.wide);
    modalOverlay.hidden = false;
    const firstInput = modalBody.querySelector("input, select, textarea");
    if (firstInput && opts.autoFocus !== false) setTimeout(() => firstInput.focus(), 40);
  }

  function closeModal() {
    modalOverlay.hidden = true;
    modalBody.innerHTML = "";
    currentModalSubmit = null;
    const card = modalOverlay.querySelector(".modal-card");
    if (card) card.classList.remove("wide");
  }

  document.getElementById("modalCloseBtn").addEventListener("click", closeModal);
  modalOverlay.addEventListener("click", (e) => {
    if (e.target === modalOverlay) closeModal();
  });
  modalBody.addEventListener("submit", (e) => {
    e.preventDefault();
    let result;
    if (typeof currentModalSubmit === "function") {
      const fd = new FormData(e.target);
      result = currentModalSubmit(fd, e.target);
    }
    if (result !== false) closeModal();
  });

  const CUSTOM_CSS_VARS = [
    "--bg", "--bg-subtle", "--surface", "--surface-2",
    "--ink", "--ink-muted", "--border", "--border-strong",
    "--accent", "--accent-ink", "--accent-soft",
    "--sidebar-bg", "--sidebar-active-bg", "--sidebar-active-ink",
    "--ring-track", "--first-move-bg", "--first-move-ink",
    "--first-move-muted", "--first-move-border", "color-scheme"
  ];

  let themeScope = "tab"; // "tab" | "all"

  function hexToRgb(hex) {
    const clean = String(hex || "#000000").replace("#", "").trim();
    const full = clean.length === 3
      ? clean.split("").map((c) => c + c).join("")
      : clean.padEnd(6, "0").slice(0, 6);
    const num = parseInt(full, 16);
    return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
  }

  function rgbToHex(r, g, b) {
    const to = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
    return `#${to(r)}${to(g)}${to(b)}`;
  }

  function mixHex(a, b, t) {
    const ca = hexToRgb(a);
    const cb = hexToRgb(b);
    return rgbToHex(
      ca.r + (cb.r - ca.r) * t,
      ca.g + (cb.g - ca.g) * t,
      ca.b + (cb.b - ca.b) * t
    );
  }

  function rgbaStr(hex, alpha) {
    const { r, g, b } = hexToRgb(hex);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function luminance(hex) {
    const { r, g, b } = hexToRgb(hex);
    const lin = (c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  }

  function contrastInk(bgHex) {
    return luminance(bgHex) > 0.42 ? "#181412" : "#faf7f2";
  }

  function getActivePalette(tab = state.activeTab) {
    const custom = state.customThemes && state.customThemes[tab];
    const def = (window.LIFE_OS_DEFAULT_PALETTES && window.LIFE_OS_DEFAULT_PALETTES[tab]) || {
      bg: "#f5efe4", surface: "#fcf9f3", sidebarBg: "#eee5d6", ink: "#241913", accent: "#8c5633"
    };
    return Object.assign({}, def, custom || {});
  }

  function applyTheme(tab = state.activeTab) {
    const body = document.body;
    body.dataset.theme = TAB_THEMES[tab] || "overview";

    const custom = state.customThemes && state.customThemes[tab];
    if (!custom) {
      CUSTOM_CSS_VARS.forEach((v) => body.style.removeProperty(v));
    } else {
      const p = getActivePalette(tab);
      const isDark = luminance(p.bg) < 0.35;
      const surface2 = mixHex(p.surface, p.ink, isDark ? 0.09 : 0.055);
      const bgSubtle = mixHex(p.bg, p.ink, isDark ? 0.07 : 0.045);
      const inkMuted = mixHex(p.ink, p.bg, 0.38);
      const accentInk = contrastInk(p.accent);
      const firstMoveBg = isDark ? surface2 : p.ink;
      const firstMoveInk = isDark ? p.ink : p.surface;

      body.style.setProperty("color-scheme", isDark ? "dark" : "only light");
      body.style.setProperty("--bg", p.bg);
      body.style.setProperty("--bg-subtle", bgSubtle);
      body.style.setProperty("--surface", p.surface);
      body.style.setProperty("--surface-2", surface2);
      body.style.setProperty("--ink", p.ink);
      body.style.setProperty("--ink-muted", inkMuted);
      body.style.setProperty("--border", rgbaStr(p.ink, isDark ? 0.13 : 0.12));
      body.style.setProperty("--border-strong", rgbaStr(p.ink, isDark ? 0.25 : 0.24));
      body.style.setProperty("--accent", p.accent);
      body.style.setProperty("--accent-ink", accentInk);
      body.style.setProperty("--accent-soft", rgbaStr(p.accent, isDark ? 0.18 : 0.12));
      body.style.setProperty("--sidebar-bg", p.sidebarBg);
      body.style.setProperty("--sidebar-active-bg", p.accent);
      body.style.setProperty("--sidebar-active-ink", accentInk);
      body.style.setProperty("--ring-track", rgbaStr(p.ink, isDark ? 0.16 : 0.13));
      body.style.setProperty("--first-move-bg", firstMoveBg);
      body.style.setProperty("--first-move-ink", firstMoveInk);
      body.style.setProperty("--first-move-muted", rgbaStr(firstMoveInk, 0.72));
      body.style.setProperty("--first-move-border", rgbaStr(firstMoveInk, 0.28));
    }

    updateThemeSwatches();
  }

  function updateThemeSwatches() {
    const el = document.getElementById("themeTriggerSwatches");
    if (!el) return;
    const p = getActivePalette(state.activeTab);
    el.innerHTML = `<i style="background:${p.bg}"></i><i style="background:${p.ink}"></i><i style="background:${p.accent}"></i>`;
  }

  function paletteMatches(a, b) {
    const keys = ["bg", "surface", "sidebarBg", "ink", "accent"];
    return keys.every((k) => String(a[k] || "").toLowerCase() === String(b[k] || "").toLowerCase());
  }

  function renderThemeDrawer() {
    const body = document.getElementById("themeDrawerBody");
    if (!body) return;
    const tab = state.activeTab;
    const tabLabel = (window.LIFE_OS_TAB_LABELS && window.LIFE_OS_TAB_LABELS[tab]) || tab;
    const current = getActivePalette(tab);
    const presets = window.LIFE_OS_THEME_PRESETS || [];

    const fields = [
      { key: "bg", label: "Page Background" },
      { key: "surface", label: "Card Surface" },
      { key: "sidebarBg", label: "Sidebar Background" },
      { key: "ink", label: "Text Color" },
      { key: "accent", label: "Accent & Buttons" }
    ];

    body.innerHTML = `
      <div class="theme-tip">
        Tip: Browser dark-mode extensions (like Dark Reader) can invert light colors into muddy tones. Pause it for this page or pick a dark preset below.
      </div>

      <div class="scope-toggle" role="group" aria-label="Apply colors to">
        <button type="button" class="${themeScope === "tab" ? "active" : ""}" data-theme-scope="tab">${esc(tabLabel)}</button>
        <button type="button" class="${themeScope === "all" ? "active" : ""}" data-theme-scope="all">All Tabs</button>
      </div>

      <div class="drawer-section-label">Presets</div>
      <div class="preset-grid">
        ${presets.map((pr) => `
          <button type="button" class="preset-card ${paletteMatches(current, pr) ? "active" : ""}" data-theme-preset="${esc(pr.id)}">
            <div class="preset-swatches">
              <span style="background:${pr.bg}"></span>
              <span style="background:${pr.surface}"></span>
              <span style="background:${pr.ink}"></span>
              <span style="background:${pr.accent}"></span>
            </div>
            <span class="preset-name">${esc(pr.name)}</span>
          </button>
        `).join("")}
      </div>

      <div class="drawer-section-label">Custom Palette</div>
      <div class="color-picker-list">
        ${fields.map((f) => `
          <label class="color-picker-row">
            <span class="color-picker-label">${f.label}</span>
            <span class="color-picker-control">
              <span class="color-hex" data-hex-for="${f.key}">${esc(current[f.key])}</span>
              <input class="color-input" type="color" value="${esc(current[f.key])}" data-color-key="${f.key}" />
            </span>
          </label>
        `).join("")}
      </div>

      <div class="drawer-reset-row">
        <button type="button" class="btn btn-sm" data-theme-action="reset-tab">Reset Tab</button>
        <button type="button" class="btn btn-sm" data-theme-action="reset-all">Reset All Tabs</button>
      </div>
    `;
  }

  function openThemeDrawer() {
    renderThemeDrawer();
    document.getElementById("themeDrawer").hidden = false;
    document.getElementById("themeBackdrop").hidden = false;
    document.getElementById("sidebar").classList.remove("open");
    document.getElementById("sidebarBackdrop").classList.remove("open");
  }

  function closeThemeDrawer() {
    document.getElementById("themeDrawer").hidden = true;
    document.getElementById("themeBackdrop").hidden = true;
  }

  function savePalette(palette) {
    if (!state.customThemes) state.customThemes = {};
    if (themeScope === "all") {
      Object.keys(TAB_THEMES).forEach((t) => {
        state.customThemes[t] = Object.assign({}, palette);
      });
    } else {
      state.customThemes[state.activeTab] = Object.assign({}, palette);
    }
    saveState();
    applyTheme(state.activeTab);
  }

  document.getElementById("btnOpenTheme").addEventListener("click", openThemeDrawer);
  document.getElementById("mobileThemeBtn")?.addEventListener("click", openThemeDrawer);
  document.getElementById("themeCloseBtn").addEventListener("click", closeThemeDrawer);
  document.getElementById("themeBackdrop").addEventListener("click", closeThemeDrawer);

  document.getElementById("themeDrawerBody").addEventListener("click", (e) => {
    const scopeBtn = e.target.closest("[data-theme-scope]");
    if (scopeBtn) {
      themeScope = scopeBtn.dataset.themeScope;
      renderThemeDrawer();
      return;
    }

    const presetBtn = e.target.closest("[data-theme-preset]");
    if (presetBtn) {
      const pr = (window.LIFE_OS_THEME_PRESETS || []).find((x) => x.id === presetBtn.dataset.themePreset);
      if (pr) {
        savePalette({
          bg: pr.bg,
          surface: pr.surface,
          sidebarBg: pr.sidebarBg,
          ink: pr.ink,
          accent: pr.accent
        });
        renderThemeDrawer();
        showToast(themeScope === "all" ? `Applied ${pr.name} to all tabs` : `Applied ${pr.name}`);
      }
      return;
    }

    const actionBtn = e.target.closest("[data-theme-action]");
    if (actionBtn) {
      if (!state.customThemes) state.customThemes = {};
      if (actionBtn.dataset.themeAction === "reset-tab") {
        delete state.customThemes[state.activeTab];
        showToast("Tab colors reset");
      } else {
        state.customThemes = {};
        showToast("All tab colors reset");
      }
      saveState();
      applyTheme(state.activeTab);
      renderThemeDrawer();
    }
  });

  document.getElementById("themeDrawerBody").addEventListener("input", (e) => {
    const input = e.target.closest("[data-color-key]");
    if (!input) return;
    const key = input.dataset.colorKey;
    const next = Object.assign({}, getActivePalette(state.activeTab), { [key]: input.value });
    savePalette(next);
    const hexEl = document.querySelector(`[data-hex-for="${key}"]`);
    if (hexEl) hexEl.textContent = input.value;
    document.querySelectorAll(".preset-card.active").forEach((c) => c.classList.remove("active"));
  });

  /* -------------------- Navigation -------------------- */
  function setTab(tab, opts = {}) {
    if (!TAB_THEMES[tab]) tab = "overview";
    state.activeTab = tab;
    if (!opts.skipSave) {
      saveState({ skipCloud: true });
    }
    applyTheme(tab);

    document.querySelectorAll(".nav-pill").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === tab);
    });

    // Close mobile sidebar
    document.getElementById("sidebar").classList.remove("open");
    document.getElementById("sidebarBackdrop").classList.remove("open");

    render();
    if (!document.getElementById("themeDrawer").hidden) {
      renderThemeDrawer();
    }
    document.getElementById("mainViewport").scrollTo?.({ top: 0 });
    window.scrollTo({ top: 0 });
  }

  document.getElementById("navList").addEventListener("click", (e) => {
    const pill = e.target.closest(".nav-pill");
    if (pill) setTab(pill.dataset.tab);
  });

  function applySidebarState() {
    document.body.classList.toggle("sidebar-collapsed", !!state.sidebarCollapsed);
  }

  function toggleSidebar(force) {
    state.sidebarCollapsed = typeof force === "boolean" ? force : !state.sidebarCollapsed;
    saveState({ skipCloud: true });
    applySidebarState();
    if (state.activeTab === "calendar") render();
  }

  document.getElementById("btnCollapseSidebar")?.addEventListener("click", () => toggleSidebar(true));
  document.getElementById("btnExpandSidebar")?.addEventListener("click", () => toggleSidebar(false));
  document.addEventListener("keydown", (e) => {
    const tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable) return;
    if (e.key === "[" && !e.metaKey && !e.ctrlKey && !e.altKey) {
      toggleSidebar();
    }
  });

  document.getElementById("mobileMenuBtn").addEventListener("click", () => {
    document.getElementById("sidebar").classList.toggle("open");
    document.getElementById("sidebarBackdrop").classList.toggle("open");
  });
  document.getElementById("sidebarBackdrop").addEventListener("click", () => {
    document.getElementById("sidebar").classList.remove("open");
    document.getElementById("sidebarBackdrop").classList.remove("open");
  });

  /* -------------------- Export / Import / Reset -------------------- */
  document.getElementById("btnExport").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `life-os-backup-${TODAY_ISO}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Backup exported");
  });

  document.getElementById("btnImportTrigger").addEventListener("click", () => {
    document.getElementById("importFileInput").click();
  });

  document.getElementById("importFileInput").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = JSON.parse(String(reader.result));
        state = Object.assign(window.createDefaultState(), imported);
        saveState();
        setTab(state.activeTab || "overview");
        showToast("Backup restored");
      } catch {
        showToast("Invalid JSON file");
      }
      e.target.value = "";
    };
    reader.readAsText(file);
  });

  document.getElementById("btnReset").addEventListener("click", () => {
    if (confirm("Reset Life OS back to the starter layout? Your current local changes will be replaced.")) {
      state = window.createDefaultState();
      saveState();
      setTab("overview");
      showToast("Reset to defaults");
    }
  });

  /* ==========================================================================
     VIEW RENDERERS
     ========================================================================== */

  function render() {
    updateSidebarBadges();
    const container = document.getElementById("viewContainer");
    const renderers = {
      overview: renderOverview,
      today: renderToday,
      habits: renderHabits,
      calendar: renderCalendar,
      uni: renderUni,
      projects: renderProjects,
      fitness: renderFitness,
      travel: renderTravel
    };
    const fn = renderers[state.activeTab] || renderOverview;
    container.innerHTML = fn();
    // Re-trigger subtle transition animation cleanly
    container.style.animation = "none";
    void container.offsetWidth;
    container.style.animation = "";
  }

  /* -------------------- 1. THE OVERVIEW (HOME) -------------------- */
  function renderOverview() {
    const questsHtml = state.quests.map((q, i) => `
      <div class="quest-card">
        <div class="quest-top">
          <div>
            <div class="quest-num">MAIN QUEST 0${i + 1}</div>
            <h3 class="quest-title">${esc(q.title)}</h3>
          </div>
          <span class="quest-pct">${q.progress}%</span>
        </div>
        <p class="quest-milestone">${esc(q.milestone)}</p>
        <div class="progress-track">
          <div class="progress-fill" style="width:${q.progress}%"></div>
        </div>
        <div class="quest-controls">
          <input class="quest-slider" type="range" min="0" max="100" value="${q.progress}" data-action="quest-slide" data-id="${q.id}" aria-label="Update progress for ${esc(q.title)}" />
          <button class="btn btn-sm" data-action="goto-tab" data-tab="${q.targetTab}">Open HQ →</button>
        </div>
      </div>
    `).join("");

    const dueSorted = [...state.dueSoon].sort((a, b) => a.date.localeCompare(b.date));
    const dueHtml = dueSorted.map((d) => {
      const diff = daysUntil(d.date);
      const label = diff < 0 ? `${Math.abs(diff)}d ago` : diff === 0 ? "Today" : `${diff}d left`;
      const urgent = diff <= 3 && diff >= 0;
      return `
        <div class="due-item">
          <div>
            <div class="due-title">${esc(d.title)}</div>
            <div class="due-date">${formatShortDate(d.date)} · ${esc(d.tag)}</div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;">
            <span class="due-countdown ${urgent ? "urgent" : ""}">${label}</span>
            <button class="row-delete" data-action="delete-due" data-id="${d.id}" title="Remove">×</button>
          </div>
        </div>
      `;
    }).join("") || `<p style="color:var(--ink-muted);margin:0;">Nothing urgent coming up.</p>`;

    return `
      <div class="page-header">
        <div>
          <div class="page-eyebrow">Home · Quiet Focus</div>
          <h2 class="page-title">The <em>Overview</em></h2>
          <p class="page-subtitle">One main thing at a time. Track your three big arcs and pick the highest-leverage move today.</p>
        </div>
        <div class="header-actions">
          <button class="btn" data-action="add-due">+ Add Countdown</button>
          <button class="btn btn-primary" data-action="goto-tab" data-tab="today">Open Today →</button>
        </div>
      </div>

      <div class="split-main-rail">
        <div class="stack">
          <section class="card">
            <div class="card-header">
              <div>
                <div class="card-kicker">Big Picture</div>
                <h3 class="card-title">Main Quests</h3>
              </div>
              <span class="pill pill-mono">${state.quests.length} active</span>
            </div>
            <div class="stack-sm" style="gap:14px;">
              ${questsHtml}
            </div>
          </section>

          <div class="overview-stat-strip">
            <div class="mini-stat" style="cursor:pointer" data-action="goto-tab" data-tab="habits">
              <div class="mini-stat-label">Avg Sleep</div>
              <div class="mini-stat-value">${getAvgSleep()}h</div>
            </div>
            <div class="mini-stat" style="cursor:pointer" data-action="goto-tab" data-tab="fitness">
              <div class="mini-stat-label">Gym / HIIT</div>
              <div class="mini-stat-value">${getGymCount()}/4 · ${getHiitCount()}/3</div>
            </div>
            <div class="mini-stat" style="cursor:pointer" data-action="goto-tab" data-tab="habits">
              <div class="mini-stat-label">Habits Done</div>
              <div class="mini-stat-value">${getHabitsPct()}%</div>
            </div>
          </div>
        </div>

        <aside class="stack">
          <section class="card first-move-card">
            <div class="card-kicker">First Move</div>
            <div class="first-move-task ${state.firstMove.done ? "done" : ""}">${esc(state.firstMove.text)}</div>
            <div class="first-move-meta">${esc(state.firstMove.context)}</div>
            <div class="first-move-actions">
              <button class="btn btn-invert" data-action="toggle-first-move">${state.firstMove.done ? "Completed ✓" : "Mark Done"}</button>
              <button class="btn btn-ghost-inv" data-action="edit-first-move">Swap</button>
            </div>
          </section>

          <section class="card">
            <div class="card-header">
              <div>
                <div class="card-kicker">Horizon</div>
                <h3 class="card-title card-title-sm">Due Soon</h3>
              </div>
              <button class="btn btn-sm" data-action="goto-tab" data-tab="calendar">Calendar</button>
            </div>
            <div>${dueHtml}</div>
          </section>
        </aside>
      </div>
    `;
  }

  /* -------------------- 2. TODAY -------------------- */
  function renderToday() {
    const frog = state.todayTop3.find((x) => x.isFrog) || state.todayTop3[0];
    const secondary = state.todayTop3.filter((x) => x.id !== frog?.id);

    const groupedSteps = {};
    state.questSteps.forEach((s) => {
      if (!groupedSteps[s.quest]) groupedSteps[s.quest] = [];
      groupedSteps[s.quest].push(s);
    });

    const stepsHtml = Object.entries(groupedSteps).map(([quest, items]) => `
      <div class="quest-step-group">
        <div class="quest-step-heading">${esc(quest)}</div>
        ${items.map((item) => `
          <div class="check-row ${item.done ? "done" : ""}">
            <input type="checkbox" class="check-box" ${item.done ? "checked" : ""} data-action="toggle-step" data-id="${item.id}" />
            <div class="check-content">
              <div class="check-text">${esc(item.text)}</div>
              <div class="check-meta"><span class="pill pill-mono">${esc(item.duration)}</span></div>
            </div>
            <button class="row-delete" data-action="delete-step" data-id="${item.id}">×</button>
          </div>
        `).join("")}
      </div>
    `).join("");

    const needsHtml = state.needsYou.map((n) => `
      <div class="check-row urgent-item ${n.done ? "done" : ""}">
        <input type="checkbox" class="check-box" ${n.done ? "checked" : ""} data-action="toggle-needs" data-id="${n.id}" />
        <div class="check-content">
          <div class="check-text">${esc(n.text)}</div>
          <div class="check-meta"><span class="pill pill-danger">${esc(n.tag)}</span></div>
        </div>
        <button class="row-delete" data-action="delete-needs" data-id="${n.id}">×</button>
      </div>
    `).join("") || `<p style="color:var(--ink-muted);margin:0;">Inbox zero. Nothing urgent waiting on you.</p>`;

    const morningDone = state.adminMorning.filter((x) => x.done).length;
    const nightDone = state.adminNight.filter((x) => x.done).length;

    return `
      <div class="page-header">
        <div>
          <div class="page-eyebrow">Daily Command Center · Deep Focus</div>
          <h2 class="page-title"><em>Today</em></h2>
          <p class="page-subtitle">Eat the frog first, move each quest forward in 5–25 minutes, and close out clean.</p>
        </div>
        <div class="header-actions">
          <button class="btn" data-action="reset-admin">Reset Morning / Night</button>
          <button class="btn btn-primary" data-action="add-quest-step">+ Quest Step</button>
        </div>
      </div>

      <div class="split-main-rail">
        <div class="stack">
          <section class="card">
            <div class="card-header">
              <div>
                <div class="card-kicker">Priorities</div>
                <h3 class="card-title">Today's 3</h3>
              </div>
              <button class="btn btn-sm" data-action="edit-top3">Edit Top 3</button>
            </div>
            ${frog ? `
              <div class="frog-card">
                <div class="frog-label">★ Eat the frog first</div>
                <div class="frog-row ${frog.done ? "done" : ""}">
                  <input type="checkbox" class="check-box" ${frog.done ? "checked" : ""} data-action="toggle-top3" data-id="${frog.id}" style="width:22px;height:22px;" />
                  <div class="frog-title">${esc(frog.text)}</div>
                </div>
                <div style="font-size:12.5px;color:var(--ink-muted);margin:8px 0 0 36px;">${esc(frog.meta || "")}</div>
              </div>
            ` : ""}
            ${secondary.map((item, idx) => `
              <div class="top3-secondary ${item.done ? "done" : ""}">
                <span class="top3-num">0${idx + 2}</span>
                <input type="checkbox" class="check-box" ${item.done ? "checked" : ""} data-action="toggle-top3" data-id="${item.id}" />
                <div style="flex:1;min-width:0;">
                  <div class="top3-text">${esc(item.text)}</div>
                  <div style="font-size:12px;color:var(--ink-muted);">${esc(item.meta || "")}</div>
                </div>
              </div>
            `).join("")}
          </section>

          <section class="card">
            <div class="card-header">
              <div>
                <div class="card-kicker">Micro-Actions (5–25 min)</div>
                <h3 class="card-title">Next Step on Each Quest</h3>
              </div>
            </div>
            ${stepsHtml}
          </section>
        </div>

        <aside class="stack">
          <section class="card">
            <div class="card-header">
              <div>
                <div class="card-kicker">Action Required</div>
                <h3 class="card-title card-title-sm">Needs You</h3>
              </div>
              <button class="btn btn-sm" data-action="add-needs">+ Add</button>
            </div>
            ${needsHtml}
          </section>

          <section class="card">
            <div class="card-header">
              <div>
                <div class="card-kicker">Admin Checklists</div>
                <h3 class="card-title card-title-sm">Morning</h3>
              </div>
              <span class="pill pill-mono">${morningDone}/${state.adminMorning.length}</span>
            </div>
            ${state.adminMorning.map((a) => `
              <div class="check-row ${a.done ? "done" : ""}">
                <input type="checkbox" class="check-box" ${a.done ? "checked" : ""} data-action="toggle-admin" data-period="morning" data-id="${a.id}" />
                <div class="check-content"><div class="check-text">${esc(a.text)}</div></div>
              </div>
            `).join("")}
          </section>

          <section class="card">
            <div class="card-header">
              <div>
                <div class="card-kicker">Admin Checklists</div>
                <h3 class="card-title card-title-sm">Night</h3>
              </div>
              <span class="pill pill-mono">${nightDone}/${state.adminNight.length}</span>
            </div>
            ${state.adminNight.map((a) => `
              <div class="check-row ${a.done ? "done" : ""}">
                <input type="checkbox" class="check-box" ${a.done ? "checked" : ""} data-action="toggle-admin" data-period="night" data-id="${a.id}" />
                <div class="check-content"><div class="check-text">${esc(a.text)}</div></div>
              </div>
            `).join("")}
          </section>
        </aside>
      </div>
    `;
  }

  /* -------------------- 3. HABITS & WELLBEING -------------------- */
  function renderHabits() {
    const avgSleep = getAvgSleep();
    const gymCount = getGymCount();
    const hiitCount = getHiitCount();
    const habitsPct = getHabitsPct();
    const selDay = Number(state.selectedSleepDay ?? 6);
    const maxHours = 10;
    const targetPct = (7.5 / maxHours) * 100; // 7.5h dashed line

    const barsHtml = state.daysLabels.map((day, idx) => {
      const h = Number(state.sleepHours[idx] ?? 0);
      const pct = Math.max(4, Math.min(100, (h / maxHours) * 100));
      return `
        <div class="sleep-bar-col ${idx === selDay ? "selected" : ""}" data-action="select-sleep-day" data-idx="${idx}">
          <span class="sleep-bar-val">${h.toFixed(1)}h</span>
          <div class="sleep-bar-track">
            <div class="sleep-bar-fill ${h < 7 ? "low" : ""}" style="height:${pct}%"></div>
          </div>
          <span class="sleep-bar-day">${day}</span>
        </div>
      `;
    }).join("");

    const dayHeaders = state.daysLabels.map((d) => `<th>${d}</th>`).join("");
    const moodRow = state.moodRatings.map((v, idx) =>
      `<td><button class="rating-cell" data-action="cycle-rating" data-type="mood" data-idx="${idx}" data-v="${v}" title="Click to cycle 1–5">${v}</button></td>`
    ).join("");
    const energyRow = state.energyRatings.map((v, idx) =>
      `<td><button class="rating-cell" data-action="cycle-rating" data-type="energy" data-idx="${idx}" data-v="${v}" title="Click to cycle 1–5">${v}</button></td>`
    ).join("");

    const habitRows = state.habits.map((h) => `
      <tr>
        <td>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <span>${esc(h.name)}</span>
            <button class="row-delete" style="opacity:0.4" data-action="delete-habit" data-id="${h.id}" title="Remove habit">×</button>
          </div>
        </td>
        ${h.days.map((done, idx) => `
          <td>
            <button class="habit-toggle-cell ${done ? "done" : ""}" data-action="toggle-habit" data-id="${h.id}" data-idx="${idx}" aria-label="${esc(h.name)} ${state.daysLabels[idx]}">
              ${done ? "✓" : ""}
            </button>
          </td>
        `).join("")}
      </tr>
    `).join("");

    return `
      <div class="page-header">
        <div>
          <div class="page-eyebrow">Dark-Mode Telemetry</div>
          <h2 class="page-title">Habits &amp; <em>Wellbeing</em></h2>
          <p class="page-subtitle">Tap any sleep bar to log hours, click mood/energy tiles (1–5), and keep weekly consistency visible.</p>
        </div>
        <div class="header-actions">
          <button class="btn btn-primary" data-action="add-habit">+ Add Habit</button>
        </div>
      </div>

      <div class="grid-4" style="margin-bottom:20px;">
        <div class="kpi-card">
          <div class="kpi-label">AVG SLEEP</div>
          <div class="kpi-value">${avgSleep}<span>h</span></div>
          <div class="kpi-sub">Target 7.5–8.0h / night</div>
        </div>
        <div class="kpi-card" style="cursor:pointer" data-action="goto-tab" data-tab="fitness">
          <div class="kpi-label">GYM SESSIONS</div>
          <div class="kpi-value"><span>${gymCount}</span>/4</div>
          <div class="kpi-sub">Synced with Fitness HQ</div>
        </div>
        <div class="kpi-card" style="cursor:pointer" data-action="goto-tab" data-tab="fitness">
          <div class="kpi-label">HIIT</div>
          <div class="kpi-value"><span>${hiitCount}</span>/3</div>
          <div class="kpi-sub">5 rounds × 10 min</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">HABITS DONE</div>
          <div class="kpi-value">${habitsPct}<span>%</span></div>
          <div class="kpi-sub">Rolling 7-day average</div>
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:20px;">
        <section class="card">
          <div class="card-header">
            <div>
              <div class="card-kicker">Interactive Chart</div>
              <h3 class="card-title card-title-sm">Sleep Duration (7 Days)</h3>
            </div>
            <span class="pill pill-mono">${state.daysLabels[selDay]}: ${Number(state.sleepHours[selDay]).toFixed(1)}h</span>
          </div>
          <div class="sleep-chart-wrap">
            <div class="sleep-target-line" style="bottom:${34 + (targetPct * 1.4)}px;">
              <span>7.5h target</span>
            </div>
            <div class="sleep-bars">${barsHtml}</div>
          </div>
          <div class="sleep-editor">
            <span style="font-family:var(--font-mono);font-size:12px;color:var(--accent);">${state.daysLabels[selDay]}</span>
            <input type="range" min="3" max="10" step="0.1" value="${state.sleepHours[selDay]}" data-action="slide-sleep" data-idx="${selDay}" />
            <span style="font-family:var(--font-mono);font-size:12.5px;min-width:42px;text-align:right;">${Number(state.sleepHours[selDay]).toFixed(1)}h</span>
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <div>
              <div class="card-kicker">Daily Pulse (Click to Cycle)</div>
              <h3 class="card-title card-title-sm">Mood &amp; Energy (1–5)</h3>
            </div>
            <span class="pill pill-outline">1 low → 5 peak</span>
          </div>
          <div style="overflow-x:auto;">
            <table class="rating-grid">
              <thead><tr><th>Metric</th>${dayHeaders}</tr></thead>
              <tbody>
                <tr><td>Mood</td>${moodRow}</tr>
                <tr><td>Energy</td>${energyRow}</tr>
              </tbody>
            </table>
          </div>
          <div style="margin-top:18px;padding:12px 14px;border-radius:12px;background:var(--surface-2);border:1px solid var(--border);font-size:12.5px;color:var(--ink-muted);">
            Average Mood: <strong style="color:var(--ink);">${(state.moodRatings.reduce((a, b) => a + b, 0) / 7).toFixed(1)}/5</strong>
            &nbsp;·&nbsp;
            Average Energy: <strong style="color:var(--ink);">${(state.energyRatings.reduce((a, b) => a + b, 0) / 7).toFixed(1)}/5</strong>
          </div>
        </section>
      </div>

      <section class="card">
        <div class="card-header">
          <div>
            <div class="card-kicker">Consistency Matrix</div>
            <h3 class="card-title card-title-sm">Weekly Habits Tracker</h3>
          </div>
          <span class="pill pill-mono">${habitsPct}% complete</span>
        </div>
        <div style="overflow-x:auto;">
          <table class="rating-grid">
            <thead><tr><th>Habit</th>${dayHeaders}</tr></thead>
            <tbody>${habitRows}</tbody>
          </table>
        </div>
      </section>
    `;
  }

  /* -------------------- 4. CALENDAR & EXTERNAL ICAL SYNC -------------------- */
  let calImportMode = "gas"; // "gas" | "url" | "file" | "paste"

  const DEFAULT_CAL_CATEGORIES = [
    { id: "Uni HQ", name: "Uni HQ", color: "#6d192f" },
    { id: "Gympulse", name: "Gympulse", color: "#2f5170" },
    { id: "Fitness", name: "Fitness", color: "#3f6212" },
    { id: "Work/Life", name: "Work/Life", color: "#b4532a" }
  ];

  const CATEGORY_COLORS = {
    "Uni HQ": "#6d192f",
    "Gympulse": "#2f5170",
    "Fitness": "#3f6212",
    "Work/Life": "#b4532a"
  };

  function getCalendarCategories() {
    if (!Array.isArray(state.calendarCategories) || !state.calendarCategories.length) {
      state.calendarCategories = DEFAULT_CAL_CATEGORIES.map((c) => Object.assign({}, c));
    }
    return state.calendarCategories;
  }

  function getCategoryMeta(id) {
    const cats = getCalendarCategories();
    return cats.find((c) => c.id === id) || cats.find((c) => c.name === id) || null;
  }

  function getCategoryColor(id) {
    const meta = getCategoryMeta(id);
    if (meta && meta.color) return meta.color;
    return CATEGORY_COLORS[id] || "#2f5170";
  }

  function getCategoryLabel(id) {
    const meta = getCategoryMeta(id);
    return meta ? meta.name : (id || "Other");
  }

  function chipInlineStyle(bgHex) {
    const bg = bgHex || "#2f5170";
    const ink = contrastInk(bg);
    const border = luminance(bg) > 0.72 ? "border:1px solid rgba(24,20,18,0.18);" : "";
    return `background:${esc(bg)};color:${ink};${border}`;
  }

  function buildCategoryOptionsHtml(selectedId) {
    return getCalendarCategories()
      .map((c) => `<option value="${esc(c.id)}" ${c.id === selectedId ? "selected" : ""}>${esc(c.name)}</option>`)
      .join("");
  }

  function unescapeIcs(val) {
    return String(val || "")
      .replace(/\\n/gi, "\n")
      .replace(/\\,/g, ",")
      .replace(/\\;/g, ";")
      .replace(/\\\\/g, "\\");
  }

  function toLocalISO(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function formatTimeLabel(date) {
    return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  }

  function parseIcsDate(rawVal, params) {
    const clean = String(rawVal || "").trim();
    const isAllDay = (params && /VALUE=DATE/i.test(params)) || /^\d{8}$/.test(clean);
    if (isAllDay) {
      const y = Number(clean.slice(0, 4));
      const m = Number(clean.slice(4, 6)) - 1;
      const d = Number(clean.slice(6, 8));
      const dt = new Date(y, m, d);
      return { date: dt, iso: toLocalISO(dt), allDay: true, timeLabel: "" };
    }
    const match = clean.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/i);
    if (!match) return null;
    const [, ys, ms, ds, hs, mins, ss, z] = match;
    const dt = z
      ? new Date(Date.UTC(+ys, +ms - 1, +ds, +hs, +mins, +ss))
      : new Date(+ys, +ms - 1, +ds, +hs, +mins, +ss);
    return { date: dt, iso: toLocalISO(dt), allDay: false, timeLabel: formatTimeLabel(dt) };
  }

  function parseICS(text, feedMeta) {
    // Unfold RFC 5545 continuation lines
    const unfolded = String(text || "").replace(/\r?\n[ \t]/g, "");
    const lines = unfolded.split(/\r?\n/);
    const rawEvents = [];
    let current = null;

    for (const line of lines) {
      if (/^BEGIN:VEVENT$/i.test(line)) {
        current = {};
        continue;
      }
      if (/^END:VEVENT$/i.test(line)) {
        if (current && current.dtstart) rawEvents.push(current);
        current = null;
        continue;
      }
      if (!current) continue;
      const colonIdx = line.indexOf(":");
      if (colonIdx === -1) continue;
      const left = line.slice(0, colonIdx);
      const val = line.slice(colonIdx + 1);
      const semiIdx = left.indexOf(";");
      const key = (semiIdx === -1 ? left : left.slice(0, semiIdx)).toUpperCase();
      const params = semiIdx === -1 ? "" : left.slice(semiIdx + 1);

      if (key === "UID") current.uid = val.trim();
      else if (key === "SUMMARY") current.summary = unescapeIcs(val).trim();
      else if (key === "LOCATION") current.location = unescapeIcs(val).trim();
      else if (key === "DESCRIPTION") current.description = unescapeIcs(val).trim();
      else if (key === "RRULE") current.rrule = val.trim();
      else if (key === "DTSTART") current.dtstart = parseIcsDate(val, params);
      else if (key === "DTEND") current.dtend = parseIcsDate(val, params);
    }

    // Expand basic recurring rules within a practical window (-45 days to +180 days from today)
    const today = parseISO(TODAY_ISO);
    const winStart = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 45);
    const winEnd = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 180);

    const out = [];
    const seen = new Set();

    function pushEv(ev, dateObj, iso, timeLabel, allDay) {
      const dedupeKey = `${ev.uid || ev.summary}_${iso}_${timeLabel}`;
      if (seen.has(dedupeKey)) return;
      seen.add(dedupeKey);
      out.push({
        id: `${feedMeta.id}_${out.length}_${iso}`,
        uid: ev.uid || "",
        title: ev.summary || "(No title)",
        date: iso,
        timeLabel: allDay ? "All day" : timeLabel,
        allDay,
        location: ev.location || "",
        description: ev.description || "",
        category: feedMeta.category || "Work/Life",
        color: feedMeta.color || CATEGORY_COLORS[feedMeta.category] || "#2f5170",
        feedId: feedMeta.id,
        feedName: feedMeta.name,
        external: true
      });
    }

    for (const ev of rawEvents) {
      const start = ev.dtstart;
      if (!ev.rrule) {
        if (start.date >= winStart && start.date <= winEnd) {
          pushEv(ev, start.date, start.iso, start.timeLabel, start.allDay);
        }
        continue;
      }

      const rule = {};
      ev.rrule.split(";").forEach((part) => {
        const [k, v] = part.split("=");
        if (k && v) rule[k.toUpperCase()] = v;
      });
      const freq = rule.FREQ;
      const interval = Math.max(1, parseInt(rule.INTERVAL || "1", 10) || 1);
      const countLimit = rule.COUNT ? parseInt(rule.COUNT, 10) : 120;
      let until = winEnd;
      if (rule.UNTIL) {
        const parsedUntil = parseIcsDate(rule.UNTIL, "");
        if (parsedUntil && parsedUntil.date < until) until = parsedUntil.date;
      }

      if (!["DAILY", "WEEKLY", "MONTHLY"].includes(freq)) {
        if (start.date >= winStart && start.date <= winEnd) {
          pushEv(ev, start.date, start.iso, start.timeLabel, start.allDay);
        }
        continue;
      }

      const cursor = new Date(start.date.getTime());
      let emitted = 0;
      let guard = 0;
      while (cursor <= until && emitted < countLimit && guard < 400) {
        guard++;
        if (cursor >= winStart && cursor <= winEnd) {
          pushEv(ev, cursor, toLocalISO(cursor), start.timeLabel, start.allDay);
        }
        emitted++;
        if (freq === "DAILY") cursor.setDate(cursor.getDate() + interval);
        else if (freq === "WEEKLY") cursor.setDate(cursor.getDate() + 7 * interval);
        else if (freq === "MONTHLY") cursor.setMonth(cursor.getMonth() + interval);
      }
    }

    return out.sort((a, b) => a.date.localeCompare(b.date));
  }

  function normalizeCalendarUrl(rawUrl) {
    let url = String(rawUrl || "").trim();
    if (/^webcal:\/\//i.test(url)) url = url.replace(/^webcal:\/\//i, "https://");
    return url;
  }

  function getProxyCandidates(url) {
    const encoded = encodeURIComponent(url);
    return [
      `https://api.allorigins.win/raw?url=${encoded}`,
      `https://corsproxy.io/?url=${encoded}`,
      `https://api.codetabs.com/v1/proxy?quest=${encoded}`
    ];
  }

  async function fetchTextValidateICS(targetUrl) {
    const res = await fetch(targetUrl, { cache: "no-store" });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} while fetching calendar.`);
    }
    const text = await res.text();
    if (!/BEGIN:VCALENDAR/i.test(text)) {
      throw new Error("URL did not return a valid iCal (.ics) feed.");
    }
    return text;
  }

  async function fetchICSFromUrl(rawUrl, useProxy) {
    const url = normalizeCalendarUrl(rawUrl);
    if (!/^https?:\/\//i.test(url)) {
      throw new Error("Please enter a valid https:// or webcal:// .ics URL.");
    }

    if (!useProxy) {
      try {
        return await fetchTextValidateICS(url);
      } catch (err) {
        const msg = String(err && err.message || "");
        if (/failed to fetch|networkerror|load failed/i.test(msg) || err instanceof TypeError) {
          throw new Error("Blocked by browser CORS (Google Calendar requires Proxy or Upload .ics).");
        }
        throw err;
      }
    }

    const candidates = getProxyCandidates(url);
    let lastErr = null;
    for (const candidate of candidates) {
      try {
        return await fetchTextValidateICS(candidate);
      } catch (err) {
        lastErr = err;
      }
    }
    throw new Error(
      `All proxy attempts failed (${lastErr?.message || "network error"}). Try Upload .ics for a guaranteed private import.`
    );
  }

  const GAS_SNIPPET = [
    'const SECRET_TOKEN = ""; // Optional: e.g. "my-lifeos-key-2026"',
    'const SYNC_FILE_NAME = "life-os-sync.json";',
    "const DAYS_BACK = 30;",
    "const DAYS_AHEAD = 180;",
    'const GOOGLE_EVENT_COLORS = {"1":"#7986cb","2":"#33b679","3":"#8e24aa","4":"#e67c73","5":"#f6bf26","6":"#f4511e","7":"#039be5","8":"#616161","9":"#3f51b5","10":"#0b8043","11":"#d50000"};',
    'function isAuthorized(token) { return !SECRET_TOKEN || String(token || "") === SECRET_TOKEN; }',
    "function getSyncFile(create) {",
    "  const files = DriveApp.getFilesByName(SYNC_FILE_NAME);",
    "  if (files.hasNext()) return files.next();",
    "  return create ? DriveApp.createFile(SYNC_FILE_NAME, JSON.stringify({ state: null, updatedAt: 0 }), MimeType.PLAIN_TEXT) : null;",
    "}",
    "function doGet(e) {",
    "  const params = (e && e.parameter) ? e.parameter : {};",
    '  if (!isAuthorized(params.token)) return jsonResponse({ ok: false, error: "Invalid token." });',
    '  if (String(params.action || "calendar").toLowerCase() === "load") {',
    "    try {",
    "      const f = getSyncFile(false);",
    "      if (!f) return jsonResponse({ ok: true, empty: true, state: null, updatedAt: 0 });",
    "      const p = JSON.parse(f.getBlob().getDataAsString() || '{}');",
    "      return jsonResponse({ ok: true, empty: !p.state, state: p.state || null, updatedAt: Number(p.updatedAt || 0) });",
    '    } catch (err) { return jsonResponse({ ok: false, error: err && err.message ? err.message : "Load failed." }); }',
    "  }",
    "  const now = new Date();",
    "  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - DAYS_BACK);",
    "  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + DAYS_AHEAD);",
    '  const filterName = String(params.calendar || "").trim().toLowerCase();',
    '  const tz = Session.getScriptTimeZone() || "UTC";',
    "  try {",
    "    const allCals = CalendarApp.getAllCalendars();",
    '    const matchedCals = filterName && filterName !== "all"',
    "      ? allCals.filter((c) => c.getName().toLowerCase() === filterName || c.getId().toLowerCase() === filterName)",
    "      : allCals;",
    "    const events = [];",
    "    matchedCals.forEach((cal) => {",
    "      const calName = cal.getName();",
    '      const calColor = cal.getColor() || "#2f5170";',
    "      cal.getEvents(start, end).forEach((ev) => {",
    "        const s = ev.getStartTime();",
    "        const isAllDay = ev.isAllDayEvent();",
    '        const isoDate = Utilities.formatDate(s, tz, "yyyy-MM-dd");',
    '        const timeLabel = isAllDay ? "All day" : Utilities.formatDate(s, tz, "h:mm a");',
    '        const rc = String(ev.getColor() || "");',
    '        const ec = GOOGLE_EVENT_COLORS[rc] || (rc.startsWith("#") ? rc : "");',
    '        events.push({ uid: ev.getId() + "_" + isoDate, title: ev.getTitle() || "(No title)", date: isoDate, timeLabel, allDay: isAllDay, location: ev.getLocation() || "", description: ev.getDescription() || "", calendarName: calName, calendarColor: calColor, eventColor: ec });',
    "      });",
    "    });",
    "    events.sort((a, b) => a.date.localeCompare(b.date));",
    "    return jsonResponse({ ok: true, syncedAt: new Date().toISOString(), events });",
    '  } catch (err) { return jsonResponse({ ok: false, error: err && err.message ? err.message : "Failed to read calendar." }); }',
    "}",
    "function doPost(e) {",
    "  try {",
    '    const body = JSON.parse((e && e.postData && e.postData.contents) ? e.postData.contents : "{}");',
    '    if (!isAuthorized(body.token)) return jsonResponse({ ok: false, error: "Invalid token." });',
    '    if (body.action !== "save" || !body.state) return jsonResponse({ ok: false, error: "Invalid payload." });',
    "    const ts = Number(body.updatedAt || Date.now());",
    "    getSyncFile(true).setContent(JSON.stringify({ state: body.state, updatedAt: ts }));",
    "    return jsonResponse({ ok: true, updatedAt: ts });",
    '  } catch (err) { return jsonResponse({ ok: false, error: err && err.message ? err.message : "Save failed." }); }',
    "}",
    "function jsonResponse(obj) {",
    "  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);",
    "}"
  ].join("\n");

  function getEventSubCalendar(ev, feed) {
    if (ev.subCalendar) return ev.subCalendar;
    if (ev.calendarName) return ev.calendarName;
    if (ev.feedName && feed && ev.feedName.startsWith(feed.name + " · ")) {
      return ev.feedName.slice((feed.name + " · ").length);
    }
    return feed ? feed.name : "Imported";
  }

  function getEventOverrideKey(ev) {
    return ev.uid ? `${ev.feedId || "ext"}::${ev.uid}` : `${ev.feedId || "ext"}::${ev.date}::${ev.title}`;
  }

  function getSubCalendarSummary(feed) {
    const map = {};
    (feed.events || []).forEach((ev) => {
      const name = getEventSubCalendar(ev, feed);
      if (!map[name]) {
        map[name] = {
          name,
          count: 0,
          originalColor: ev.originalColor || ev.calendarColor || feed.color || CATEGORY_COLORS[feed.category] || "#2f5170"
        };
      }
      map[name].count += 1;
    });
    return Object.values(map).sort((a, b) => a.name.localeCompare(b.name));
  }

  async function fetchGoogleScriptFeed(feed) {
    const base = String(feed.url || "").trim();
    if (!/^https:\/\/script\.google\.com\//i.test(base)) {
      throw new Error("URL must start with https://script.google.com/macros/s/...");
    }
    const u = new URL(base);
    if (feed.token) u.searchParams.set("token", feed.token);
    if (feed.calendarFilter) u.searchParams.set("calendar", feed.calendarFilter);

    const res = await fetch(u.toString(), { redirect: "follow", cache: "no-store" });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} from Google Apps Script.`);
    }
    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error("Script did not return JSON — make sure 'Who has access' is set to Anyone.");
    }
    if (!data.ok) {
      throw new Error(data.error || "Script returned an error.");
    }
    return (data.events || []).map((ev, idx) => {
      const subCalendar = ev.calendarName || feed.name;
      const origColor = ev.calendarColor || feed.color || CATEGORY_COLORS[feed.category] || "#2f5170";
      return {
        id: `${feed.id}_${idx}_${ev.date}`,
        uid: ev.uid || "",
        title: ev.title || "(No title)",
        date: ev.date,
        timeLabel: ev.timeLabel || (ev.allDay ? "All day" : ""),
        allDay: !!ev.allDay,
        location: ev.location || "",
        description: ev.description || "",
        subCalendar,
        calendarName: subCalendar,
        originalColor: ev.eventColor || origColor,
        category: feed.category || "Work/Life",
        color: origColor,
        feedId: feed.id,
        feedName: subCalendar,
        external: true
      };
    });
  }

  async function syncCalendarFeed(feedId, opts = {}) {
    const feed = (state.externalCalendars || []).find((f) => f.id === feedId);
    if (!feed || !feed.url) return false;
    try {
      if (feed.sourceType === "gas") {
        feed.events = await fetchGoogleScriptFeed(feed);
      } else {
        const ics = await fetchICSFromUrl(feed.url, feed.useProxy);
        feed.events = parseICS(ics, feed);
      }
      feed.lastSynced = new Date().toISOString();
      feed.lastError = "";
      saveState({ skipCloud: !!opts.silent });
      return true;
    } catch (err) {
      feed.lastError = err.message || "Could not fetch feed (likely blocked by CORS).";
      saveState({ skipCloud: !!opts.silent });
      throw err;
    }
  }

  async function syncAllCalendarFeeds(silent = false) {
    const urlFeeds = (state.externalCalendars || []).filter((f) => f.url);
    if (!urlFeeds.length) {
      if (!silent) showToast("No URL calendars to sync");
      return;
    }
    if (!silent) showToast(`Syncing ${urlFeeds.length} calendar${urlFeeds.length > 1 ? "s" : ""}...`);
    let ok = 0;
    let failed = 0;
    for (const f of urlFeeds) {
      try {
        await syncCalendarFeed(f.id, { silent });
        ok++;
      } catch {
        failed++;
      }
    }
    if (ok > 0 || !silent) render();
    if (!silent) {
      if (failed === 0) showToast(`Synced ${ok} calendar${ok > 1 ? "s" : ""}`);
      else showToast(`Synced ${ok}, ${failed} failed (check Manage Calendars)`);
    }
  }

  function getAllCalendarEvents() {
    const overrides = state.eventOverrides || {};
    const local = (state.events || []).map((ev) => ({
      ...ev,
      external: false,
      color: getCategoryColor(ev.category)
    }));
    const ext = [];
    (state.externalCalendars || []).forEach((feed) => {
      if (feed.enabled === false) return;
      const subMaps = feed.subMappings || {};
      const subs = getSubCalendarSummary(feed);
      const isMulti = subs.length > 1;
      (feed.events || []).forEach((ev) => {
        const subName = getEventSubCalendar(ev, feed);
        const sm = subMaps[subName] || {};
        if (sm.enabled === false) return;

        const baseCategory = sm.category || feed.category || ev.category || "Work/Life";
        const baseColor = sm.color || ev.originalColor || ev.calendarColor || (isMulti ? ev.color : feed.color) || getCategoryColor(baseCategory);
        const ovKey = getEventOverrideKey({ ...ev, feedId: feed.id });
        const ov = overrides[ovKey] || {};
        const displaySubName = sm.displayName || subName;

        ext.push({
          ...ev,
          subCalendar: subName,
          feedId: feed.id,
          category: ov.category || baseCategory,
          color: ov.color || baseColor,
          hasOverride: !!(ov.category || ov.color),
          overrideKey: ovKey,
          feedName: isMulti ? displaySubName : (displaySubName && displaySubName !== feed.name ? `${feed.name} · ${displaySubName}` : feed.name),
          external: true
        });
      });
    });
    return local.concat(ext);
  }

  function openCustomizeCategoriesModal() {
    const cats = getCalendarCategories();
    const rowsHtml = cats.map((c) => `
      <div class="cat-edit-row" data-cat-row="${esc(c.id)}">
        <input type="color" class="color-input" value="${esc(c.color || "#2f5170")}" data-cat-color="${esc(c.id)}" title="Color for ${esc(c.name)}" />
        <input type="text" class="input" value="${esc(c.name)}" data-cat-name="${esc(c.id)}" aria-label="Rename ${esc(c.name)}" />
        <button type="button" class="row-delete" style="opacity:0.65" data-cat-del="${esc(c.id)}" title="Delete category">×</button>
      </div>
    `).join("");

    openModal(
      "Customize Category Tabs",
      `<div>
        <div class="cal-guide">
          Rename, recolor, add, or remove the filter tabs shown above your Calendar (like <strong>Uni HQ</strong>, <strong>Gympulse</strong>, <strong>Fitness</strong>, <strong>Work/Life</strong>). Existing events stay linked automatically when you rename a tab.
        </div>
        <div class="submap-list">${rowsHtml}</div>
        <form id="addCalCategoryForm" class="inline-add" style="margin-top:4px;align-items:center;">
          <input type="color" class="color-input" name="color" value="#3b82f6" style="width:36px;height:36px;flex-shrink:0;" title="New category color" />
          <input class="input" name="name" placeholder="New tab name (e.g., RA Duty, Canvas)..." required />
          <button class="btn btn-primary btn-sm" type="submit" style="white-space:nowrap;">+ Add</button>
        </form>
        <div class="modal-actions" style="justify-content:space-between;">
          <button type="button" class="btn btn-sm" data-cat-action="reset">Reset Defaults</button>
          <button type="button" class="btn btn-sm btn-primary" data-cat-action="done">Done</button>
        </div>
      </div>`,
      (fd, form) => {
        if (form.id === "addCalCategoryForm") {
          const name = String(fd.get("name") || "").trim();
          const color = String(fd.get("color") || "#3b82f6");
          if (!name) return false;
          const id = uid("cat");
          getCalendarCategories().push({ id, name, color });
          saveState();
          render();
          openCustomizeCategoriesModal();
          showToast(`Added "${name}"`);
          return false;
        }
        return false;
      },
      { autoFocus: false }
    );

    modalBody.querySelectorAll("[data-cat-name]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const meta = getCategoryMeta(inp.dataset.catName);
        if (meta && inp.value.trim()) {
          meta.name = inp.value.trim();
          saveState();
          render();
        }
      });
    });
    modalBody.querySelectorAll("[data-cat-color]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const meta = getCategoryMeta(inp.dataset.catColor);
        if (meta) {
          meta.color = inp.value;
          saveState();
          render();
        }
      });
    });
    modalBody.querySelectorAll("[data-cat-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const catsNow = getCalendarCategories();
        if (catsNow.length <= 1) {
          showToast("Keep at least 1 category");
          return;
        }
        const delId = btn.dataset.catDel;
        state.calendarCategories = catsNow.filter((c) => c.id !== delId);
        if (state.calFilter === delId) state.calFilter = "All";
        saveState();
        render();
        openCustomizeCategoriesModal();
        showToast("Category removed");
      });
    });
    modalBody.querySelectorAll("[data-cat-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.dataset.catAction === "reset") {
          state.calendarCategories = DEFAULT_CAL_CATEGORIES.map((c) => Object.assign({}, c));
          state.calFilter = "All";
          saveState();
          render();
          openCustomizeCategoriesModal();
          showToast("Categories reset");
        } else {
          closeModal();
        }
      });
    });
  }

  function openAllSourcesEditorModal() {
    const feeds = state.externalCalendars || [];
    if (!feeds.length) {
      openManageCalendarsModal();
      return;
    }
    const items = [];
    feeds.forEach((feed) => {
      if (!feed.subMappings) feed.subMappings = {};
      const subs = getSubCalendarSummary(feed);
      subs.forEach((s) => items.push({ feed, sub: s }));
    });

    const rowsHtml = items.map(({ feed, sub }) => {
      const sm = feed.subMappings[sub.name] || {};
      const enabled = feed.enabled !== false && sm.enabled !== false;
      const displayName = sm.displayName || sub.name;
      const cat = sm.category || feed.category || getCalendarCategories()[0].id;
      const col = sm.color || sub.originalColor || feed.color || getCategoryColor(cat);
      return `
        <div class="submap-row-rename">
          <input type="checkbox" class="check-box" ${enabled ? "checked" : ""} data-as-toggle="1" data-feed-id="${esc(feed.id)}" data-sub="${esc(sub.name)}" title="Show/hide" />
          <div style="min-width:0;">
            <input class="input" value="${esc(displayName)}" data-as-name="1" data-feed-id="${esc(feed.id)}" data-sub="${esc(sub.name)}" aria-label="Display name for ${esc(sub.name)}" />
            <div class="submap-orig">${esc(sub.name)} · ${sub.count} event${sub.count === 1 ? "" : "s"}</div>
          </div>
          <select class="select" data-as-cat="1" data-feed-id="${esc(feed.id)}" data-sub="${esc(sub.name)}">
            ${buildCategoryOptionsHtml(cat)}
          </select>
          <input type="color" class="color-input" value="${esc(col)}" data-as-color="1" data-feed-id="${esc(feed.id)}" data-sub="${esc(sub.name)}" title="Color" />
        </div>
      `;
    }).join("");

    openModal(
      "Customize Calendar Sources",
      `<div>
        <div class="cal-guide">
          Rename long calendar labels (e.g., <em>Jeffrey Chen Calendar (Canvas)</em> → <em>Canvas</em>), adjust colors, assign each label to a filter category, or hide sources you don't want visible.
        </div>
        <div class="submap-list">${rowsHtml}</div>
        <div class="modal-actions" style="justify-content:space-between;">
          <button type="button" class="btn btn-sm" data-as-action="reset">Reset Names &amp; Colors</button>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-sm" data-as-action="manage">Manage Feeds</button>
            <button type="button" class="btn btn-sm btn-primary" data-as-action="done">Done</button>
          </div>
        </div>
      </div>`,
      null,
      { wide: true, autoFocus: false }
    );

    const ensure = (feedId, subName) => {
      const f = state.externalCalendars.find((x) => x.id === feedId);
      if (!f) return null;
      if (!f.subMappings) f.subMappings = {};
      if (!f.subMappings[subName]) f.subMappings[subName] = {};
      return { f, sm: f.subMappings[subName] };
    };

    modalBody.querySelectorAll("[data-as-toggle]").forEach((chk) => {
      chk.addEventListener("change", () => {
        const res = ensure(chk.dataset.feedId, chk.dataset.sub);
        if (res) {
          res.sm.enabled = chk.checked;
          if (chk.checked && res.f.enabled === false) res.f.enabled = true;
          saveState();
          render();
        }
      });
    });
    modalBody.querySelectorAll("[data-as-name]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const res = ensure(inp.dataset.feedId, inp.dataset.sub);
        if (res) {
          res.sm.displayName = inp.value.trim();
          saveState();
          render();
        }
      });
    });
    modalBody.querySelectorAll("[data-as-cat]").forEach((sel) => {
      sel.addEventListener("change", () => {
        const res = ensure(sel.dataset.feedId, sel.dataset.sub);
        if (res) {
          res.sm.category = sel.value;
          saveState();
          render();
        }
      });
    });
    modalBody.querySelectorAll("[data-as-color]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const res = ensure(inp.dataset.feedId, inp.dataset.sub);
        if (res) {
          res.sm.color = inp.value;
          saveState();
          render();
        }
      });
    });
    modalBody.querySelectorAll("[data-as-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const act = btn.dataset.asAction;
        if (act === "reset") {
          feeds.forEach((f) => {
            if (!f.subMappings) return;
            Object.keys(f.subMappings).forEach((k) => {
              delete f.subMappings[k].displayName;
              delete f.subMappings[k].color;
            });
          });
          saveState();
          render();
          openAllSourcesEditorModal();
          showToast("Restored original names & colors");
        } else if (act === "manage") {
          openManageCalendarsModal();
        } else {
          closeModal();
        }
      });
    });
  }

  function openMapLabelsModal(feedId) {
    const feed = (state.externalCalendars || []).find((f) => f.id === feedId);
    if (!feed) return;
    if (!feed.subMappings) feed.subMappings = {};
    const subs = getSubCalendarSummary(feed);

    const rowsHtml = subs.length
      ? subs.map((s) => {
          const sm = feed.subMappings[s.name] || {};
          const enabled = sm.enabled !== false;
          const displayName = sm.displayName || s.name;
          const cat = sm.category || feed.category || getCalendarCategories()[0].id;
          const col = sm.color || s.originalColor || feed.color || getCategoryColor(cat);
          return `
            <div class="submap-row-rename" data-sub-row="${esc(s.name)}">
              <input type="checkbox" class="check-box" ${enabled ? "checked" : ""} data-sub-toggle="${esc(s.name)}" title="Show/hide label" />
              <div style="min-width:0;">
                <input class="input" value="${esc(displayName)}" data-sub-name="${esc(s.name)}" aria-label="Display name for ${esc(s.name)}" />
                <div class="submap-orig">${esc(s.name)} · ${s.count} event${s.count === 1 ? "" : "s"}</div>
              </div>
              <select class="select" data-sub-cat="${esc(s.name)}" aria-label="Category for ${esc(s.name)}">
                ${buildCategoryOptionsHtml(cat)}
              </select>
              <input type="color" class="color-input" value="${esc(col)}" data-sub-color="${esc(s.name)}" title="Color for ${esc(s.name)}" />
            </div>
          `;
        }).join("")
      : `<p style="font-size:13px;color:var(--ink-muted);margin:0;">Sync this feed first to detect its Google Calendar labels.</p>`;

    openModal(
      `Labels · ${feed.name}`,
      `<div>
        <div class="cal-guide">
          Rename any Google Calendar label, map it to a <strong>Life OS category</strong>, customize its color, or hide it. Changes save automatically and survive future syncs.
        </div>
        <div class="submap-list">${rowsHtml}</div>
        <div class="modal-actions" style="justify-content:space-between;">
          <button type="button" class="btn btn-sm" data-sub-action="reset-colors">Reset Names &amp; Colors</button>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-sm" data-sub-action="back">← Back</button>
            <button type="button" class="btn btn-sm btn-primary" data-sub-action="done">Done</button>
          </div>
        </div>
      </div>`,
      null,
      { wide: true, autoFocus: false }
    );

    const ensure = (name) => {
      if (!feed.subMappings[name]) feed.subMappings[name] = {};
      return feed.subMappings[name];
    };

    modalBody.querySelectorAll("[data-sub-toggle]").forEach((chk) => {
      chk.addEventListener("change", () => {
        ensure(chk.dataset.subToggle).enabled = chk.checked;
        saveState();
        render();
      });
    });
    modalBody.querySelectorAll("[data-sub-name]").forEach((inp) => {
      inp.addEventListener("input", () => {
        ensure(inp.dataset.subName).displayName = inp.value.trim();
        saveState();
        render();
      });
    });
    modalBody.querySelectorAll("[data-sub-cat]").forEach((sel) => {
      sel.addEventListener("change", () => {
        ensure(sel.dataset.subCat).category = sel.value;
        saveState();
        render();
      });
    });
    modalBody.querySelectorAll("[data-sub-color]").forEach((inp) => {
      inp.addEventListener("input", () => {
        ensure(inp.dataset.subColor).color = inp.value;
        saveState();
        render();
      });
    });
    modalBody.querySelectorAll("[data-sub-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const act = btn.dataset.subAction;
        if (act === "reset-colors") {
          Object.keys(feed.subMappings).forEach((k) => {
            delete feed.subMappings[k].color;
            delete feed.subMappings[k].displayName;
          });
          saveState();
          render();
          openMapLabelsModal(feedId);
          showToast("Restored Google names & colors");
        } else if (act === "back") {
          openManageCalendarsModal();
        } else {
          closeModal();
        }
      });
    });
  }

  function buildGoogleCalUrl(ev) {
    const d = ev.date.replace(/-/g, "");
    const next = parseISO(ev.date);
    next.setDate(next.getDate() + 1);
    const dEnd = toLocalISO(next).replace(/-/g, "");
    const params = new URLSearchParams({
      action: "TEMPLATE",
      text: ev.title || "Event",
      dates: `${d}/${dEnd}`,
      details: ev.category ? `Added from Life OS (${ev.category})` : "Added from Life OS"
    });
    return `https://calendar.google.com/calendar/render?${params.toString()}`;
  }

  function openEventDetailModal(ev) {
    if (!ev) return;
    const isExt = !!ev.external;
    openModal(
      ev.title,
      `<div>
        <div class="event-detail-row"><span class="event-detail-key">Date</span><span>${formatShortDate(ev.date)} (${ev.date})${ev.timeLabel ? ` · ${esc(ev.timeLabel)}` : ""}</span></div>
        <div class="event-detail-row"><span class="event-detail-key">Calendar</span><span><span class="feed-chip-dot" style="display:inline-block;margin-right:6px;background:${esc(ev.color || "#2f5170")};"></span>${esc(isExt ? ev.feedName : "My Life OS")}</span></div>
        <div class="event-detail-row" style="align-items:center;">
          <span class="event-detail-key">Category</span>
          <span style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;flex:1;">
            <select class="select" id="evDetailCategory" style="width:auto;padding:5px 10px;font-size:12.5px;">
              ${buildCategoryOptionsHtml(ev.category)}
            </select>
            ${isExt ? `<input type="color" class="color-input" id="evDetailColor" value="${esc(ev.color || "#2f5170")}" title="Override event color" />` : ""}
            ${isExt && ev.hasOverride ? `<button type="button" class="btn btn-sm" data-ev-action="reset-override">Reset</button>` : ""}
          </span>
        </div>
        ${ev.location ? `<div class="event-detail-row"><span class="event-detail-key">Location</span><span>${esc(ev.location)}</span></div>` : ""}
        ${ev.description ? `<div class="event-detail-row"><span class="event-detail-key">Details</span><span style="white-space:pre-wrap;color:var(--ink-muted);max-height:160px;overflow:auto;">${esc(ev.description)}</span></div>` : ""}
        <div class="modal-actions" style="justify-content:space-between;flex-wrap:wrap;">
          ${isExt
            ? `<button type="button" class="btn btn-sm" data-ev-action="copy-local" data-ev-id="${esc(ev.id)}">Copy to My Events</button>`
            : `<button type="button" class="btn btn-sm" style="color:var(--danger);border-color:var(--danger);" data-ev-action="delete-local" data-ev-id="${esc(ev.id)}">Delete</button>`
          }
          <div style="display:flex;gap:8px;">
            <a class="btn btn-sm" href="${buildGoogleCalUrl(ev)}" target="_blank" rel="noopener">Add to Google Cal ↗</a>
            <button type="button" class="btn btn-sm btn-primary" data-ev-action="close">Done</button>
          </div>
        </div>
      </div>`,
      null,
      { autoFocus: false }
    );

    const catSel = document.getElementById("evDetailCategory");
    if (catSel) {
      catSel.addEventListener("change", () => {
        if (isExt) {
          if (!state.eventOverrides) state.eventOverrides = {};
          const key = ev.overrideKey || getEventOverrideKey(ev);
          state.eventOverrides[key] = Object.assign({}, state.eventOverrides[key], { category: catSel.value });
        } else {
          const targetEv = state.events.find((x) => x.id === ev.id);
          if (targetEv) targetEv.category = catSel.value;
        }
        saveState();
        render();
        showToast(`Categorized as ${catSel.value}`);
      });
    }

    const colInp = document.getElementById("evDetailColor");
    if (colInp && isExt) {
      colInp.addEventListener("input", () => {
        if (!state.eventOverrides) state.eventOverrides = {};
        const key = ev.overrideKey || getEventOverrideKey(ev);
        state.eventOverrides[key] = Object.assign({}, state.eventOverrides[key], { color: colInp.value });
        saveState();
        render();
      });
    }

    modalBody.querySelectorAll("[data-ev-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const act = btn.dataset.evAction;
        if (act === "delete-local") {
          state.events = state.events.filter((x) => x.id !== ev.id);
          saveState();
          render();
          showToast("Event deleted");
        } else if (act === "copy-local") {
          const chosenCat = catSel ? catSel.value : ev.category;
          state.events.push({ id: uid("ev"), title: ev.title, date: ev.date, category: chosenCat });
          saveState();
          render();
          showToast("Copied to My Events");
        } else if (act === "reset-override") {
          if (state.eventOverrides && ev.overrideKey) {
            delete state.eventOverrides[ev.overrideKey];
            saveState();
            render();
            showToast("Reset to calendar label default");
          }
        }
        closeModal();
      });
    });
  }

  function openManageCalendarsModal() {
    const feeds = state.externalCalendars || [];
    const listHtml = feeds.length
      ? `<div class="cal-source-list">
          ${feeds.map((f) => {
            const syncText = f.lastError
              ? `<span style="color:var(--danger);">${esc(f.lastError)}</span>`
              : `${(f.events || []).length} events${f.lastSynced ? ` · synced ${new Date(f.lastSynced).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : ""}`;
            return `
              <div class="cal-source-item" style="flex-wrap:wrap;">
                <input type="checkbox" class="check-box" ${f.enabled !== false ? "checked" : ""} data-feed-toggle="${esc(f.id)}" title="Show/hide calendar" />
                <span class="feed-chip-dot" style="background:${esc(f.color || "#2f5170")};"></span>
                <div class="cal-source-info">
                  <div class="cal-source-name">${esc(f.name)}</div>
                  <div class="cal-source-meta">${esc(f.category)} · ${f.sourceType === "gas" ? "Google Script (Live)" : f.url ? (f.useProxy ? "URL (Proxy)" : "URL (Direct)") : "Imported .ics"} · ${syncText}</div>
                </div>
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  ${(f.events || []).length ? `<button type="button" class="btn btn-sm" data-feed-labels="${esc(f.id)}">Labels (${getSubCalendarSummary(f).length})</button>` : ""}
                  ${f.url && f.sourceType !== "gas" && !f.useProxy && f.lastError ? `<button type="button" class="btn btn-sm btn-primary" data-feed-proxy-sync="${esc(f.id)}">Retry w/ Proxy</button>` : ""}
                  ${f.url ? `<button type="button" class="btn btn-sm" data-feed-sync="${esc(f.id)}">Sync</button>` : ""}
                  <button type="button" class="row-delete" style="opacity:0.65" data-feed-delete="${esc(f.id)}" title="Remove calendar">×</button>
                </div>
              </div>
            `;
          }).join("")}
        </div>`
      : `<p style="font-size:13px;color:var(--ink-muted);margin:0 0 12px;">No external calendars connected yet. Add a Google Calendar, Apple iCloud, Outlook, or Canvas feed below.</p>`;

    const formSection = calImportMode === "gas"
      ? `<form id="addCalGasForm">
          <div class="cal-guide">
            <strong>Private Live Sync (No Proxy):</strong> Deploy <code>google-calendar-sync.gs</code> at <a href="https://script.google.com" target="_blank" rel="noopener">script.google.com</a> as a Web App (<em>Execute as: Me</em> · <em>Who has access: Anyone</em>), then paste the <code>/exec</code> URL below.
            <div style="margin-top:8px;">
              <button type="button" class="btn btn-sm" id="btnCopyGasScript">Copy Apps Script Code</button>
            </div>
          </div>
          <div class="form-row-2">
            <div class="form-field"><label class="form-label">Calendar Label</label><input class="input" name="name" placeholder="e.g., Google Calendar" required /></div>
            <div class="form-field"><label class="form-label">Tag Category</label>
              <select class="select" name="category"><option>Uni HQ</option><option>Work/Life</option><option>Fitness</option><option>Gympulse</option></select>
            </div>
          </div>
          <div class="form-field"><label class="form-label">Apps Script Web App URL</label><input class="input" name="url" placeholder="https://script.google.com/macros/s/.../exec" required /></div>
          <div class="form-row-2">
            <div class="form-field"><label class="form-label">Filter Calendar Name (optional)</label><input class="input" name="calendarFilter" placeholder="Blank = all calendars (e.g. Classes)" /></div>
            <div class="form-field"><label class="form-label">Secret Token (optional)</label><input class="input" name="token" placeholder="Must match SECRET_TOKEN" /></div>
          </div>
          <div class="form-field"><label class="form-label">Badge Color</label><input class="color-input" type="color" name="color" value="#2f5170" style="width:72px;height:34px;" /></div>
          <div class="modal-actions">
            <button type="submit" class="btn btn-primary" id="calGasSubmitBtn">Connect Live Sync</button>
          </div>
        </form>`
      : calImportMode === "url"
      ? `<form id="addCalUrlForm">
          <div class="cal-guide">
            <strong>Google Calendar URL:</strong> Open Google Calendar → Settings (⚙) → select your calendar on the left → <em>Integrate calendar</em> → copy <strong>Secret address in iCal format</strong> (or public <code>.ics</code> URL). Also works with iCloud (<code>webcal://</code>), Outlook, &amp; Canvas LMS feeds.
          </div>
          <div class="form-row-2">
            <div class="form-field"><label class="form-label">Calendar Name</label><input class="input" name="name" placeholder="e.g., Google Calendar" required /></div>
            <div class="form-field"><label class="form-label">Tag Category</label>
              <select class="select" name="category"><option>Work/Life</option><option>Uni HQ</option><option>Fitness</option><option>Gympulse</option></select>
            </div>
          </div>
          <div class="form-field"><label class="form-label">iCal / .ics Feed URL</label><input class="input" name="url" placeholder="https://calendar.google.com/calendar/ical/.../basic.ics" required /></div>
          <label class="cal-check-inline">
            <input type="checkbox" class="check-box" name="useProxy" style="width:16px;height:16px;" />
            <span>Use CORS proxy fallback for <strong>Google Calendar</strong> (tries AllOrigins / corsproxy / CodeTabs). <em>Privacy note:</em> routes the feed URL through a public relay — use <strong>Upload .ics</strong> to keep private calendars 100% local.</span>
          </label>
          <div class="form-row-2" style="align-items:center;">
            <div class="form-field" style="margin-bottom:0;"><label class="form-label">Badge Color</label><input class="color-input" type="color" name="color" value="#2f5170" style="width:100%;height:36px;" /></div>
            <div class="form-field" style="margin-bottom:0;"></div>
          </div>
          <div class="modal-actions" style="margin-top:12px;">
            <button type="submit" class="btn btn-primary" id="calUrlSubmitBtn">Connect &amp; Sync</button>
          </div>
        </form>`
      : calImportMode === "file"
      ? `<form id="addCalFileForm">
          <div class="cal-guide">
            <strong>100% Private (No Proxy):</strong> In Google Calendar → Settings → <em>Import &amp; export</em> → <strong>Export</strong> to download your <code>.ics</code> file, then select it here. Works offline in your browser!
          </div>
          <div class="form-row-2">
            <div class="form-field"><label class="form-label">Calendar Name</label><input class="input" name="name" placeholder="e.g., Personal Google Cal" required /></div>
            <div class="form-field"><label class="form-label">Tag Category</label>
              <select class="select" name="category"><option>Work/Life</option><option>Uni HQ</option><option>Fitness</option><option>Gympulse</option></select>
            </div>
          </div>
          <div class="form-field"><label class="form-label">Select .ics File</label><input class="input" type="file" name="icsFile" accept=".ics,text/calendar" required /></div>
          <div class="form-field"><label class="form-label">Badge Color</label><input class="color-input" type="color" name="color" value="#6d192f" style="width:72px;height:34px;" /></div>
          <div class="modal-actions">
            <button type="submit" class="btn btn-primary">Import .ics File</button>
          </div>
        </form>`
      : `<form id="addCalPasteForm">
          <div class="cal-guide">
            Paste raw <code>BEGIN:VCALENDAR ... END:VCALENDAR</code> text directly to import events instantly.
          </div>
          <div class="form-row-2">
            <div class="form-field"><label class="form-label">Calendar Name</label><input class="input" name="name" placeholder="e.g., Imported Schedule" required /></div>
            <div class="form-field"><label class="form-label">Tag Category</label>
              <select class="select" name="category"><option>Uni HQ</option><option>Work/Life</option><option>Fitness</option><option>Gympulse</option></select>
            </div>
          </div>
          <div class="form-field"><label class="form-label">.ics Content</label><textarea class="textarea" name="icsText" rows="5" placeholder="BEGIN:VCALENDAR&#10;..." required></textarea></div>
          <div class="form-field"><label class="form-label">Badge Color</label><input class="color-input" type="color" name="color" value="#3f6212" style="width:72px;height:34px;" /></div>
          <div class="modal-actions">
            <button type="submit" class="btn btn-primary">Parse &amp; Add</button>
          </div>
        </form>`;

    openModal(
      "Manage Calendars",
      `<div>
        <div class="drawer-section-label" style="margin-top:0;">Connected Feeds (${feeds.length})</div>
        ${listHtml}
        <label class="cal-check-inline" style="margin:0 0 14px;">
          <input type="checkbox" class="check-box" id="calAutoSyncToggle" ${state.calAutoSync !== false ? "checked" : ""} style="width:16px;height:16px;" />
          <span>Auto-sync live calendars in the background when opening Life OS (every 5+ min)</span>
        </label>
        <div class="drawer-section-label">Add New Calendar</div>
        <div class="cal-tabs">
          <button type="button" class="${calImportMode === "gas" ? "active" : ""}" data-cal-mode="gas">Google Script</button>
          <button type="button" class="${calImportMode === "url" ? "active" : ""}" data-cal-mode="url">By URL</button>
          <button type="button" class="${calImportMode === "file" ? "active" : ""}" data-cal-mode="file">Upload .ics</button>
          <button type="button" class="${calImportMode === "paste" ? "active" : ""}" data-cal-mode="paste">Paste iCal</button>
        </div>
        ${formSection}
      </div>`,
      (fd, form) => {
        if (!state.externalCalendars) state.externalCalendars = [];
        const name = String(fd.get("name") || "").trim();
        const category = String(fd.get("category") || "Work/Life");
        const color = String(fd.get("color") || CATEGORY_COLORS[category] || "#2f5170");

        if (form.id === "addCalGasForm") {
          const url = String(fd.get("url") || "").trim();
          const token = String(fd.get("token") || "").trim();
          const calendarFilter = String(fd.get("calendarFilter") || "").trim();
          const feed = { id: uid("feed"), sourceType: "gas", name, url, token, calendarFilter, category, color, enabled: true, lastSynced: "", lastError: "", events: [] };
          const btn = document.getElementById("calGasSubmitBtn");
          if (btn) { btn.textContent = "Connecting..."; btn.disabled = true; }
          fetchGoogleScriptFeed(feed)
            .then((events) => {
              feed.events = events;
              feed.lastSynced = new Date().toISOString();
              state.externalCalendars.push(feed);
              saveState();
              render();
              openManageCalendarsModal();
              showToast(`Connected ${name} (${events.length} events)`);
            })
            .catch((err) => {
              feed.lastError = err.message || "Could not connect to Apps Script.";
              state.externalCalendars.push(feed);
              saveState();
              render();
              openManageCalendarsModal();
              showToast("Saved — check script URL / access");
            });
          return false;
        }

        if (form.id === "addCalUrlForm") {
          const url = normalizeCalendarUrl(fd.get("url"));
          const useProxy = !!fd.get("useProxy");
          const feed = { id: uid("feed"), name, url, category, color, useProxy, enabled: true, lastSynced: "", lastError: "", events: [] };
          const btn = document.getElementById("calUrlSubmitBtn");
          if (btn) { btn.textContent = "Syncing..."; btn.disabled = true; }
          fetchICSFromUrl(url, useProxy)
            .then((ics) => {
              feed.events = parseICS(ics, feed);
              feed.lastSynced = new Date().toISOString();
              state.externalCalendars.push(feed);
              saveState();
              render();
              openManageCalendarsModal();
              showToast(`Added ${name} (${feed.events.length} events)`);
            })
            .catch((err) => {
              feed.lastError = err.message || "Blocked by CORS — try enabling proxy or Upload .ics";
              state.externalCalendars.push(feed);
              saveState();
              render();
              openManageCalendarsModal();
              showToast("Feed saved — see CORS note");
            });
          return false;
        }

        if (form.id === "addCalFileForm") {
          const fileInput = form.querySelector('input[name="icsFile"]');
          const file = fileInput?.files?.[0];
          if (!file) return false;
          const reader = new FileReader();
          reader.onload = () => {
            const feed = { id: uid("feed"), name, url: "", category, color, enabled: true, lastSynced: new Date().toISOString(), lastError: "", events: [] };
            feed.events = parseICS(String(reader.result || ""), feed);
            state.externalCalendars.push(feed);
            saveState();
            render();
            openManageCalendarsModal();
            showToast(`Imported ${feed.events.length} events`);
          };
          reader.readAsText(file);
          return false;
        }

        if (form.id === "addCalPasteForm") {
          const icsText = String(fd.get("icsText") || "");
          const feed = { id: uid("feed"), name, url: "", category, color, enabled: true, lastSynced: new Date().toISOString(), lastError: "", events: [] };
          feed.events = parseICS(icsText, feed);
          state.externalCalendars.push(feed);
          saveState();
          render();
          openManageCalendarsModal();
          showToast(`Imported ${feed.events.length} events`);
          return false;
        }
        return false;
      },
      { wide: true, autoFocus: false }
    );

    // Wire feed controls inside the modal
    document.getElementById("calAutoSyncToggle")?.addEventListener("change", (e) => {
      state.calAutoSync = e.target.checked;
      saveState();
      showToast(state.calAutoSync ? "Auto-sync enabled" : "Auto-sync paused");
    });
    document.getElementById("btnCopyGasScript")?.addEventListener("click", () => {
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(GAS_SNIPPET).then(() => showToast("Apps Script copied!")).catch(() => showToast("Copy google-calendar-sync.gs manually"));
      } else {
        showToast("Open google-calendar-sync.gs to copy");
      }
    });
    modalBody.querySelectorAll("[data-cal-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        calImportMode = btn.dataset.calMode;
        openManageCalendarsModal();
      });
    });
    modalBody.querySelectorAll("[data-feed-toggle]").forEach((chk) => {
      chk.addEventListener("change", () => {
        const f = state.externalCalendars.find((x) => x.id === chk.dataset.feedToggle);
        if (f) { f.enabled = chk.checked; saveState(); render(); }
      });
    });
    modalBody.querySelectorAll("[data-feed-labels]").forEach((btn) => {
      btn.addEventListener("click", () => openMapLabelsModal(btn.dataset.feedLabels));
    });
    modalBody.querySelectorAll("[data-feed-delete]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.externalCalendars = state.externalCalendars.filter((x) => x.id !== btn.dataset.feedDelete);
        saveState();
        render();
        openManageCalendarsModal();
        showToast("Calendar removed");
      });
    });
    modalBody.querySelectorAll("[data-feed-proxy-sync]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const f = state.externalCalendars.find((x) => x.id === btn.dataset.feedProxySync);
        if (!f) return;
        f.useProxy = true;
        saveState();
        btn.textContent = "Syncing…";
        btn.disabled = true;
        try {
          await syncCalendarFeed(f.id);
          showToast(`Synced ${f.name} (${f.events.length} events)`);
        } catch {
          showToast("Proxy sync failed — try Upload .ics");
        }
        render();
        openManageCalendarsModal();
      });
    });
    modalBody.querySelectorAll("[data-feed-sync]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        btn.textContent = "…";
        btn.disabled = true;
        try {
          await syncCalendarFeed(btn.dataset.feedSync);
          showToast("Calendar synced");
        } catch {
          showToast("Sync failed — try Retry w/ Proxy or Upload .ics");
        }
        render();
        openManageCalendarsModal();
      });
    });
  }

  function renderCalendar() {
    const year = state.calYear;
    const month = state.calMonth;
    const filter = state.calFilter || "All";
    const monthDate = new Date(year, month, 1);
    const monthLabel = monthDate.toLocaleDateString("en-US", { month: "long", year: "numeric" });

    const firstWeekday = monthDate.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthDays = new Date(year, month, 0).getDate();

    const allEvents = getAllCalendarEvents();
    const filteredEvents = filter === "All"
      ? allEvents
      : allEvents.filter((e) => e.category === filter);

    const feeds = state.externalCalendars || [];
    const hasUrlFeeds = feeds.some((f) => !!f.url);

    const sourceChips = [];
    feeds.forEach((f) => {
      const subs = getSubCalendarSummary(f);
      if (subs.length > 1) {
        const subMaps = f.subMappings || {};
        subs.forEach((s) => {
          const sm = subMaps[s.name] || {};
          const off = f.enabled === false || sm.enabled === false;
          const col = sm.color || s.originalColor || f.color || "#2f5170";
          const displayName = sm.displayName || s.name;
          sourceChips.push(`
            <button type="button" class="feed-chip ${off ? "off" : ""}" data-action="toggle-sub-chip" data-feed-id="${esc(f.id)}" data-sub="${esc(s.name)}" title="Toggle ${esc(displayName)}">
              <span class="feed-chip-dot" style="background:${esc(col)};${luminance(col) > 0.72 ? "border:1px solid rgba(24,20,18,0.22);" : ""}"></span>
              ${esc(displayName)} (${s.count})
            </button>
          `);
        });
      } else {
        const col = f.color || "#2f5170";
        sourceChips.push(`
          <button type="button" class="feed-chip ${f.enabled === false ? "off" : ""}" data-action="toggle-feed-chip" data-id="${esc(f.id)}" title="Toggle ${esc(f.name)}">
            <span class="feed-chip-dot" style="background:${esc(col)};${luminance(col) > 0.72 ? "border:1px solid rgba(24,20,18,0.22);" : ""}"></span>
            ${esc(f.name)} (${(f.events || []).length})
          </button>
        `);
      }
    });

    const feedsBarHtml = feeds.length
      ? `<div class="cal-feeds-bar">
          <span style="font-family:var(--font-mono);font-size:10px;text-transform:uppercase;letter-spacing:0.1em;color:var(--ink-muted);">Sources:</span>
          <span class="feed-chip"><span class="feed-chip-dot" style="background:var(--accent);"></span>Life OS</span>
          ${sourceChips.join("")}
          <button type="button" class="mini-edit-pill" data-action="edit-sources" title="Rename, recolor, or categorize sources">✎ Edit</button>
        </div>`
      : "";

    const cells = [];
    // Leading previous month days
    for (let i = firstWeekday - 1; i >= 0; i--) {
      const d = prevMonthDays - i;
      cells.push(`<div class="cal-day other-month"><div class="cal-day-num"><span>${d}</span></div></div>`);
    }
    // Current month days
    const maxVisible = state.sidebarCollapsed ? 5 : 3;
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const isToday = iso === TODAY_ISO;
      const dayEvents = filteredEvents.filter((e) => e.date === iso);
      cells.push(`
        <div class="cal-day ${isToday ? "is-today" : ""}" data-action="add-event-date" data-date="${iso}" title="Click empty space to add event">
          <div class="cal-day-num"><span>${d}</span></div>
          ${dayEvents.slice(0, maxVisible).map((ev) => {
            const chipBg = ev.color || getCategoryColor(ev.category);
            const chipStyle = chipInlineStyle(chipBg);
            const label = ev.external && ev.timeLabel && ev.timeLabel !== "All day"
              ? `${ev.timeLabel.replace(":00 ", " ")} ${ev.title}`
              : ev.title;
            return `<button type="button" class="cal-event-chip ${ev.external ? "is-external" : ""}" style="${chipStyle}" data-action="open-event" data-id="${esc(ev.id)}" data-external="${ev.external ? "1" : "0"}">${esc(label)}</button>`;
          }).join("")}
          ${dayEvents.length > maxVisible ? `<div style="font-size:10px;color:var(--ink-muted);">+${dayEvents.length - maxVisible} more</div>` : ""}
        </div>
      `);
    }
    // Trailing days
    const rem = (7 - (cells.length % 7)) % 7;
    for (let i = 1; i <= rem; i++) {
      cells.push(`<div class="cal-day other-month"><div class="cal-day-num"><span>${i}</span></div></div>`);
    }

    // Coming Up Next 14 Days
    const upcoming = filteredEvents
      .filter((e) => {
        const diff = daysUntil(e.date);
        return diff >= 0 && diff <= 14;
      })
      .sort((a, b) => a.date.localeCompare(b.date));

    const upcomingHtml = upcoming.map((ev) => {
      const dt = parseISO(ev.date);
      const diff = daysUntil(ev.date);
      const pillBg = ev.color || getCategoryColor(ev.category);
      const pillStyle = chipInlineStyle(pillBg);
      return `
        <div class="upcoming-item" style="cursor:pointer;" data-action="open-event" data-id="${esc(ev.id)}" data-external="${ev.external ? "1" : "0"}">
          <div class="upcoming-date-box">
            <div class="upcoming-month">${dt.toLocaleDateString("en-US", { month: "short" })}</div>
            <div class="upcoming-day">${dt.getDate()}</div>
          </div>
          <div style="flex:1;min-width:0;">
            <div style="font-weight:500;font-size:13.5px;">${esc(ev.title)}</div>
            <div style="display:flex;align-items:center;gap:6px;margin-top:4px;flex-wrap:wrap;">
              <span class="pill" style="font-size:10px;padding:2px 8px;${pillStyle}">${esc(ev.external ? ev.feedName : getCategoryLabel(ev.category))}</span>
              <span style="font-family:var(--font-mono);font-size:10.5px;color:var(--ink-muted);">${ev.timeLabel ? `${esc(ev.timeLabel)} · ` : ""}${diff === 0 ? "Today" : `in ${diff}d`}</span>
            </div>
          </div>
          ${ev.external ? "" : `<button class="row-delete" style="opacity:0.45" data-action="delete-event" data-id="${ev.id}" title="Delete event">×</button>`}
        </div>
      `;
    }).join("") || `<p style="color:var(--ink-muted);margin:0;">No events scheduled in the next 14 days.</p>`;

    const catTabs = getCalendarCategories();

    return `
      <div class="page-header">
        <div>
          <div class="page-eyebrow">Unified Schedule</div>
          <h2 class="page-title"><em>Calendar</em></h2>
          <p class="page-subtitle">Connect Google Calendar, Apple iCloud, Outlook, or any .ics URL alongside your local Life OS events.</p>
        </div>
        <div class="header-actions">
          ${hasUrlFeeds ? `<button class="btn" data-action="sync-all-cals">↻ Sync</button>` : ""}
          <button class="btn" data-action="manage-calendars">Manage Calendars${feeds.length ? ` (${feeds.length})` : ""}</button>
          <button class="btn btn-primary" data-action="add-event-date" data-date="${TODAY_ISO}">+ New Event</button>
        </div>
      </div>

      <div class="split-main-rail cal-split">
        <section class="card">
          ${feedsBarHtml}
          <div class="cal-toolbar">
            <div style="display:flex;align-items:center;gap:10px;">
              <button class="icon-btn" data-action="cal-prev" aria-label="Previous month">‹</button>
              <span class="cal-month-label">${monthLabel}</span>
              <button class="icon-btn" data-action="cal-next" aria-label="Next month">›</button>
              <button class="btn btn-sm" data-action="cal-today">Today</button>
            </div>
            <div class="filter-pills">
              <button class="filter-pill ${filter === "All" ? "active" : ""}" data-action="cal-filter" data-filter="All">All</button>
              ${catTabs.map((c) => {
                const isAct = filter === c.id;
                const dotBorder = luminance(c.color || "#2f5170") > 0.72 ? "border:1px solid rgba(24,20,18,0.22);" : "";
                return `<button class="filter-pill ${isAct ? "active" : ""}" data-action="cal-filter" data-filter="${esc(c.id)}" style="${isAct ? `background:${esc(c.color)};border-color:${esc(c.color)};color:${contrastInk(c.color)};` : ""}">
                  ${isAct ? "" : `<span class="filter-pill-dot" style="background:${esc(c.color)};${dotBorder}"></span>`}${esc(c.name)}
                </button>`;
              }).join("")}
              <button type="button" class="mini-edit-pill" data-action="edit-categories" title="Customize category tabs">✎ Edit</button>
            </div>
          </div>

          <div class="cal-weekdays">
            <span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span>
          </div>
          <div class="cal-grid">${cells.join("")}</div>
        </section>

        <aside class="card">
          <div class="card-header">
            <div>
              <div class="card-kicker">Horizon</div>
              <h3 class="card-title card-title-sm">Coming Up Next 14 Days</h3>
            </div>
            <span class="pill pill-mono">${upcoming.length}</span>
          </div>
          <div>${upcomingHtml}</div>
        </aside>
      </div>
    `;
  }

  /* -------------------- 5. UNI HQ (BUTTER YELLOW / BURGUNDY) -------------------- */
  function renderUni() {
    const r = 46;
    const circ = 2 * Math.PI * r;

    const ringsHtml = state.uniAssignments.map((a) => {
      const offset = circ - (Math.max(0, Math.min(100, a.progress)) / 100) * circ;
      return `
        <div class="ring-card">
          <div class="ring-svg-wrap">
            <svg class="ring-svg" viewBox="0 0 112 112">
              <circle class="ring-bg" cx="56" cy="56" r="${r}" />
              <circle class="ring-fg" cx="56" cy="56" r="${r}" stroke-dasharray="${circ}" stroke-dashoffset="${offset}" />
            </svg>
            <div class="ring-center">${a.progress}%</div>
          </div>
          <div class="ring-course">${esc(a.course)}</div>
          <h3 class="ring-title">${esc(a.title)}</h3>
          <div class="ring-due">${esc(a.due)}</div>
          <div class="ring-steppers">
            <button class="btn btn-sm" data-action="step-ring" data-id="${a.id}" data-delta="-10">−10%</button>
            <button class="btn btn-sm btn-primary" data-action="step-ring" data-id="${a.id}" data-delta="10">+10%</button>
            <button class="row-delete" style="opacity:0.55" data-action="delete-assignment" data-id="${a.id}" title="Delete">×</button>
          </div>
        </div>
      `;
    }).join("");

    const advisorDone = state.advisorChecklist.filter((x) => x.done).length;

    return `
      <div class="page-header">
        <div>
          <div class="page-eyebrow">Finance &amp; Management Degree</div>
          <h2 class="page-title">Uni <em>HQ</em></h2>
          <p class="page-subtitle">Coursework progress rings, summer course planning, internships, and advisor check-in notes.</p>
        </div>
        <div class="header-actions">
          <button class="btn btn-primary" data-action="add-assignment">+ Add Assignment</button>
        </div>
      </div>

      <div class="grid-4" style="margin-bottom:24px;">
        ${ringsHtml}
      </div>

      <div class="split-main-rail">
        <section class="card">
          <div class="card-header">
            <div>
              <div class="card-kicker">Graduation &amp; Planning</div>
              <h3 class="card-title">Advisor Checklist</h3>
            </div>
            <span class="pill pill-mono">${advisorDone}/${state.advisorChecklist.length} done</span>
          </div>
          ${state.advisorChecklist.map((item) => `
            <div class="check-row ${item.done ? "done" : ""}">
              <input type="checkbox" class="check-box" ${item.done ? "checked" : ""} data-action="toggle-advisor" data-id="${item.id}" />
              <div class="check-content"><div class="check-text">${esc(item.text)}</div></div>
              <button class="row-delete" data-action="delete-advisor" data-id="${item.id}">×</button>
            </div>
          `).join("")}
          <form class="inline-add" data-action="quick-add-advisor">
            <input class="input" name="text" placeholder="Add advisor topic or graduation check..." required />
            <button class="btn btn-primary" type="submit">Add</button>
          </form>
        </section>

        <section class="card">
          <div class="card-header">
            <div>
              <div class="card-kicker">Scratchpad</div>
              <h3 class="card-title card-title-sm">Advisor &amp; Semester Notes</h3>
            </div>
          </div>
          <textarea class="textarea" rows="8" data-action="edit-uni-notes" placeholder="Jot down questions about summer courses, internships, or prerequisites...">${esc(state.uniNotes)}</textarea>
          <p style="font-size:12px;color:var(--ink-muted);margin:8px 0 0;">Auto-saves to localStorage as you type.</p>
        </section>
      </div>
    `;
  }

  /* -------------------- 6. PROJECTS HQ -------------------- */
  function renderProjects() {
    const filter = state.projectFilter || "All";
    const items = filter === "All"
      ? state.projectTasks
      : state.projectTasks.filter((t) => t.group === filter);

    const doneCount = state.projectTasks.filter((t) => t.status === "Done").length;
    const pct = state.projectTasks.length ? Math.round((doneCount / state.projectTasks.length) * 100) : 0;

    return `
      <div class="page-header">
        <div>
          <div class="page-eyebrow">Ship &amp; Portfolio</div>
          <h2 class="page-title">Projects <em>HQ</em></h2>
          <p class="page-subtitle">Gympulse deployment polish alongside your LinkedIn portfolio artifacts (.ipynb, memo, slides, Agent Skills).</p>
        </div>
        <div class="header-actions">
          <a class="btn" href="../index.html" target="_blank" rel="noopener">Open Gympulse App ↗</a>
          <button class="btn btn-primary" data-action="add-project-task">+ Add Task</button>
        </div>
      </div>

      <div class="card card-compact" style="margin-bottom:20px;display:flex;align-items:center;justify-content:space-between;gap:18px;flex-wrap:wrap;">
        <div style="flex:1;min-width:220px;">
          <div class="card-kicker">Overall Completion</div>
          <div style="display:flex;align-items:center;gap:12px;margin-top:4px;">
            <div class="progress-track thin" style="flex:1;"><div class="progress-fill" style="width:${pct}%"></div></div>
            <span class="pill pill-mono">${doneCount}/${state.projectTasks.length} (${pct}%)</span>
          </div>
        </div>
        <div class="filter-pills">
          ${["All", "Gympulse", "Portfolio"].map((f) => `
            <button class="filter-pill ${filter === f ? "active" : ""}" data-action="project-filter" data-filter="${f}">${f}</button>
          `).join("")}
        </div>
      </div>

      <section class="card">
        <div class="card-header">
          <div>
            <div class="card-kicker">Click status pill to cycle: Next → In Progress → Done</div>
            <h3 class="card-title">Active Backlog</h3>
          </div>
        </div>
        ${items.map((t) => `
          <div class="list-item">
            <div style="flex:1;min-width:0;">
              <div style="font-weight:500;${t.status === "Done" ? "text-decoration:line-through;opacity:0.58;" : ""}">${esc(t.title)}</div>
              <div style="font-size:12px;color:var(--ink-muted);margin-top:2px;">
                <span class="pill ${t.group === "Gympulse" ? "tag-gympulse" : "pill-outline"}" style="font-size:10.5px;padding:1px 8px;">${esc(t.group)}</span>
                &nbsp;${esc(t.meta || "")}
              </div>
            </div>
            <button class="status-btn" data-action="cycle-project-status" data-id="${t.id}" data-status="${esc(t.status)}">${esc(t.status)}</button>
            <button class="row-delete" data-action="delete-project-task" data-id="${t.id}">×</button>
          </div>
        `).join("")}
      </section>
    `;
  }

  /* -------------------- 7. FITNESS HQ -------------------- */
  function renderFitness() {
    const mode = state.fitnessMode || "gym";
    const workouts = window.LIFE_OS_WORKOUTS[mode] || [];
    const map = mode === "gym" ? state.gymCompleted : state.travelCompleted;
    const completedCount = workouts.filter((w) => !!map[w.id]).length;
    const pct = workouts.length ? Math.round((completedCount / workouts.length) * 100) : 0;
    const hiitDone = getHiitCount();

    const cardsHtml = workouts.map((w) => {
      const done = !!map[w.id];
      return `
        <div class="workout-card ${done ? "completed" : ""}">
          <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;">
            <div>
              <div class="card-kicker">${esc(w.day)} ${w.hasHIIT ? "· + HIIT" : ""}</div>
              <h3 class="card-title card-title-sm">${esc(w.shortName)}</h3>
              <div style="font-size:12.5px;color:var(--ink-muted);margin-top:2px;">${esc(w.focus)}</div>
            </div>
            <button class="btn btn-sm ${done ? "btn-primary" : ""}" data-action="toggle-workout" data-mode="${mode}" data-id="${w.id}">
              ${done ? "Done ✓" : "Mark Done"}
            </button>
          </div>
          <ul class="exercise-list">
            ${w.exercises.map((ex) => `
              <li><span>${esc(ex.name)}</span><span class="exercise-meta">${esc(ex.meta)}</span></li>
            `).join("")}
          </ul>
        </div>
      `;
    }).join("");

    return `
      <div class="page-header">
        <div>
          <div class="page-eyebrow">${mode === "gym" ? "4-Day Upper / Lower Split" : "Travel Mode · 170 lb BW + 30 lb Band"}</div>
          <h2 class="page-title">Fitness <em>HQ</em></h2>
          <p class="page-subtitle">Toggle seamlessly between your gym hypertrophy split and your travel resistance-band flow. Syncs with Habits KPIs.</p>
        </div>
        <div class="header-actions">
          <div class="mode-toggle" role="group" aria-label="Training mode">
            <button class="${mode === "gym" ? "active" : ""}" data-action="set-fitness-mode" data-mode="gym">Gym Split</button>
            <button class="${mode === "travel" ? "active" : ""}" data-action="set-fitness-mode" data-mode="travel">Travel Mode</button>
          </div>
          <a class="btn" href="../index.html" target="_blank" rel="noopener">Launch Gympulse ↗</a>
        </div>
      </div>

      <section class="card card-compact" style="margin-bottom:20px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:8px;">
          <span class="card-kicker" style="margin:0;">Weekly Split Consistency (${mode === "gym" ? "Gym" : "Travel"})</span>
          <span class="pill pill-mono">${completedCount}/${workouts.length} sessions · ${pct}%</span>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
      </section>

      <div class="grid-2" style="margin-bottom:22px;">
        ${cardsHtml}
      </div>

      <section class="card">
        <div class="card-header">
          <div>
            <div class="card-kicker">Conditioning · 3× / Week</div>
            <h3 class="card-title card-title-sm">HIIT Walk / Sprint Log</h3>
          </div>
          <span class="pill pill-accent">${hiitDone}/3 completed</span>
        </div>
        <div class="hiit-slots">
          ${state.hiitSessions.map((s) => `
            <button class="hiit-slot ${s.done ? "done" : ""}" data-action="toggle-hiit" data-id="${s.id}">
              <div style="display:flex;align-items:center;justify-content:space-between;width:100%;">
                <strong style="font-size:14px;">${esc(s.label)}</strong>
                <span style="font-family:var(--font-mono);font-size:12px;color:var(--accent);">${s.done ? "✓" : "○"}</span>
              </div>
              <span style="font-size:12px;color:var(--ink-muted);">${esc(s.detail)}</span>
            </button>
          `).join("")}
        </div>
      </section>
    `;
  }

  /* -------------------- 8. TRAVEL & LIFE HQ -------------------- */
  function renderTravel() {
    const trip = state.trip;
    const packed = state.packingList.filter((p) => p.done).length;
    const packPct = state.packingList.length ? Math.round((packed / state.packingList.length) * 100) : 0;

    const groupedPack = {};
    state.packingList.forEach((p) => {
      if (!groupedPack[p.category]) groupedPack[p.category] = [];
      groupedPack[p.category].push(p);
    });

    const packHtml = Object.entries(groupedPack).map(([cat, list]) => `
      <div class="capsule-group-title">${esc(cat)}</div>
      ${list.map((p) => `
        <div class="check-row ${p.done ? "done" : ""}">
          <input type="checkbox" class="check-box" ${p.done ? "checked" : ""} data-action="toggle-pack" data-id="${p.id}" />
          <div class="check-content"><div class="check-text">${esc(p.text)}</div></div>
          <button class="row-delete" data-action="delete-pack" data-id="${p.id}">×</button>
        </div>
      `).join("")}
    `).join("");

    return `
      <div class="page-header">
        <div>
          <div class="page-eyebrow">Logistics &amp; Balance</div>
          <h2 class="page-title">Travel &amp; <em>Life HQ</em></h2>
          <p class="page-subtitle">Flights, capsule wardrobe packing checklist, ChargerRec shifts, and care reminders for Panther &amp; Junior.</p>
        </div>
        <div class="header-actions">
          <button class="btn" data-action="add-shift">+ Add Shift</button>
          <button class="btn btn-primary" data-action="add-pack">+ Packing Item</button>
        </div>
      </div>

      <div class="split-main-rail">
        <div class="stack">
          <section class="card">
            <div class="card-header">
              <div>
                <div class="card-kicker">Upcoming Trip</div>
                <h3 class="card-title">${esc(trip.name)}</h3>
                <div style="font-size:12.5px;color:var(--ink-muted);margin-top:2px;">${esc(trip.dates)}</div>
              </div>
              <button class="btn btn-sm" data-action="edit-trip">Edit Trip</button>
            </div>
            <div class="stack-sm">
              <div class="flight-route">
                <div>
                  <div class="flight-code">${esc(trip.outbound.from)}</div>
                  <div class="flight-city">${esc(trip.outbound.fromCity)}</div>
                </div>
                <div class="flight-line">OUTBOUND</div>
                <div style="text-align:right;">
                  <div class="flight-code">${esc(trip.outbound.to)}</div>
                  <div class="flight-city">${esc(trip.outbound.toCity)}</div>
                </div>
              </div>
              <div style="font-size:12.5px;color:var(--ink-muted);padding:0 4px 8px;">${esc(trip.outbound.info)}</div>

              <div class="flight-route">
                <div>
                  <div class="flight-code">${esc(trip.inbound.from)}</div>
                  <div class="flight-city">${esc(trip.inbound.fromCity)}</div>
                </div>
                <div class="flight-line">RETURN</div>
                <div style="text-align:right;">
                  <div class="flight-code">${esc(trip.inbound.to)}</div>
                  <div class="flight-city">${esc(trip.inbound.toCity)}</div>
                </div>
              </div>
              <div style="font-size:12.5px;color:var(--ink-muted);padding:0 4px;">${esc(trip.inbound.info)}</div>
            </div>
            <div style="margin-top:14px;padding:12px 14px;border-radius:12px;background:var(--surface-2);font-size:13px;color:var(--ink-muted);border:1px solid var(--border);">
              ${esc(trip.notes)}
            </div>
          </section>

          <section class="card">
            <div class="card-header">
              <div>
                <div class="card-kicker">Work Schedule</div>
                <h3 class="card-title card-title-sm">ChargerRec Event Support</h3>
              </div>
              <span class="pill pill-mono">${state.shifts.length} shifts</span>
            </div>
            ${state.shifts.map((s) => `
              <div class="shift-row">
                <div>
                  <div style="font-weight:600;font-size:13.5px;">${esc(s.date)} · ${esc(s.time)}</div>
                  <div style="font-size:12px;color:var(--ink-muted);">${esc(s.role)} — ${esc(s.location)}</div>
                </div>
                <div style="display:flex;align-items:center;gap:8px;">
                  <button class="status-btn" data-action="cycle-shift-status" data-id="${s.id}"
                    style="${s.status === "Confirmed" ? "background:rgba(62,107,72,0.16);color:var(--success);border-color:transparent;" : s.status === "Swap Needed" ? "background:rgba(166,52,42,0.16);color:var(--danger);border-color:transparent;" : ""}">
                    ${esc(s.status)}
                  </button>
                  <button class="row-delete" style="opacity:0.45" data-action="delete-shift" data-id="${s.id}">×</button>
                </div>
              </div>
            `).join("")}
          </section>
        </div>

        <aside class="stack">
          <section class="card">
            <div class="card-header">
              <div>
                <div class="card-kicker">Carry-On Checklist</div>
                <h3 class="card-title card-title-sm">Capsule Wardrobe</h3>
              </div>
              <span class="pill pill-mono">${packed}/${state.packingList.length}</span>
            </div>
            <div class="progress-track thin" style="margin-bottom:14px;">
              <div class="progress-fill" style="width:${packPct}%"></div>
            </div>
            ${packHtml}
          </section>

          <section class="card">
            <div class="card-header">
              <div>
                <div class="card-kicker">Home Care</div>
                <h3 class="card-title card-title-sm">Panther &amp; Junior</h3>
              </div>
            </div>
            ${state.petCare.map((pt) => `
              <div class="check-row ${pt.done ? "done" : ""}">
                <input type="checkbox" class="check-box" ${pt.done ? "checked" : ""} data-action="toggle-pet" data-id="${pt.id}" />
                <div class="check-content"><div class="check-text">${esc(pt.text)}</div></div>
              </div>
            `).join("")}
          </section>
        </aside>
      </div>
    `;
  }

  /* ==========================================================================
     EVENT DELEGATION
     ========================================================================== */
  const viewContainer = document.getElementById("viewContainer");

  viewContainer.addEventListener("input", (e) => {
    const el = e.target;
    const action = el.dataset.action;

    if (action === "quest-slide") {
      const q = state.quests.find((x) => x.id === el.dataset.id);
      if (q) {
        q.progress = Number(el.value);
        saveState();
        const card = el.closest(".quest-card");
        card.querySelector(".quest-pct").textContent = `${q.progress}%`;
        card.querySelector(".progress-fill").style.width = `${q.progress}%`;
      }
    } else if (action === "slide-sleep") {
      const idx = Number(el.dataset.idx);
      const val = Number(el.value);
      state.sleepHours[idx] = val;
      saveState();
      // Surgical DOM update so dragging the range slider stays smooth
      const col = viewContainer.querySelector(`.sleep-bar-col[data-idx="${idx}"]`);
      if (col) {
        const pct = Math.max(4, Math.min(100, (val / 10) * 100));
        const fill = col.querySelector(".sleep-bar-fill");
        fill.style.height = `${pct}%`;
        fill.classList.toggle("low", val < 7);
        col.querySelector(".sleep-bar-val").textContent = `${val.toFixed(1)}h`;
      }
      const editorVal = el.nextElementSibling;
      if (editorVal) editorVal.textContent = `${val.toFixed(1)}h`;
      const avgEl = viewContainer.querySelector(".kpi-card .kpi-value");
      if (avgEl) avgEl.innerHTML = `${getAvgSleep()}<span>h</span>`;
      const pill = el.closest("section")?.querySelector(".card-header .pill");
      if (pill) pill.textContent = `${state.daysLabels[idx]}: ${val.toFixed(1)}h`;
    } else if (action === "edit-uni-notes") {
      state.uniNotes = el.value;
      saveState();
    }
  });

  viewContainer.addEventListener("submit", (e) => {
    const form = e.target;
    if (form.dataset.action === "quick-add-advisor") {
      e.preventDefault();
      const text = form.text.value.trim();
      if (!text) return;
      state.advisorChecklist.push({ id: uid("ad"), text, done: false });
      saveState();
      render();
      showToast("Added to advisor checklist");
    }
  });

  viewContainer.addEventListener("click", (e) => {
    const target = e.target.closest("[data-action]");
    if (!target) return;
    const action = target.dataset.action;

    switch (action) {
      case "goto-tab":
        setTab(target.dataset.tab);
        break;

      /* Overview */
      case "toggle-first-move":
        state.firstMove.done = !state.firstMove.done;
        saveState();
        render();
        break;

      case "edit-first-move":
        openModal(
          "Edit First Move",
          `<form>
            <div class="form-field"><label class="form-label">Highest-leverage task</label><input class="input" name="text" value="${esc(state.firstMove.text)}" required /></div>
            <div class="form-field"><label class="form-label">Context / Time</label><input class="input" name="context" value="${esc(state.firstMove.context)}" /></div>
            <div class="modal-actions"><button class="btn btn-primary" type="submit">Save</button></div>
          </form>`,
          (fd) => {
            state.firstMove.text = fd.get("text").trim();
            state.firstMove.context = fd.get("context").trim();
            state.firstMove.done = false;
            saveState();
            render();
          }
        );
        break;

      case "add-due":
        openModal(
          "Add Countdown",
          `<form>
            <div class="form-field"><label class="form-label">Title</label><input class="input" name="title" placeholder="e.g., Internship application deadline" required /></div>
            <div class="form-field"><label class="form-label">Date</label><input class="input" type="date" name="date" value="${TODAY_ISO}" required /></div>
            <div class="form-field"><label class="form-label">Tag</label>
              <select class="select" name="tag"><option>Uni HQ</option><option>Gympulse</option><option>Fitness</option><option>Work/Life</option></select>
            </div>
            <div class="modal-actions"><button class="btn btn-primary" type="submit">Add</button></div>
          </form>`,
          (fd) => {
            state.dueSoon.push({ id: uid("d"), title: fd.get("title").trim(), date: fd.get("date"), tag: fd.get("tag") });
            saveState();
            render();
          }
        );
        break;

      case "delete-due":
        state.dueSoon = state.dueSoon.filter((d) => d.id !== target.dataset.id);
        saveState();
        render();
        break;

      /* Today */
      case "toggle-top3": {
        const item = state.todayTop3.find((x) => x.id === target.dataset.id);
        if (item) { item.done = !item.done; saveState(); render(); }
        break;
      }

      case "edit-top3":
        openModal(
          "Edit Today's 3",
          `<form>
            ${state.todayTop3.map((item, i) => `
              <div class="form-field">
                <label class="form-label">${i === 0 ? "★ Frog (Most Important)" : `Priority 0${i + 1}`}</label>
                <input class="input" name="t${i}" value="${esc(item.text)}" required />
              </div>
            `).join("")}
            <div class="modal-actions"><button class="btn btn-primary" type="submit">Save Top 3</button></div>
          </form>`,
          (fd) => {
            state.todayTop3.forEach((item, i) => {
              item.text = fd.get(`t${i}`).trim();
            });
            saveState();
            render();
          }
        );
        break;

      case "toggle-step": {
        const s = state.questSteps.find((x) => x.id === target.dataset.id);
        if (s) { s.done = !s.done; saveState(); render(); }
        break;
      }
      case "delete-step":
        state.questSteps = state.questSteps.filter((x) => x.id !== target.dataset.id);
        saveState();
        render();
        break;
      case "add-quest-step":
        openModal(
          "Add Quest Step",
          `<form>
            <div class="form-field"><label class="form-label">Quest</label>
              <select class="select" name="quest">
                ${state.quests.map((q) => `<option>${esc(q.title)}</option>`).join("")}
              </select>
            </div>
            <div class="form-field"><label class="form-label">Small Step (5–25 min)</label><input class="input" name="text" required /></div>
            <div class="form-field"><label class="form-label">Duration</label><input class="input" name="duration" value="15 min" /></div>
            <div class="modal-actions"><button class="btn btn-primary" type="submit">Add Step</button></div>
          </form>`,
          (fd) => {
            state.questSteps.push({ id: uid("qs"), quest: fd.get("quest"), text: fd.get("text").trim(), duration: fd.get("duration").trim() || "15 min", done: false });
            saveState();
            render();
          }
        );
        break;

      case "toggle-needs": {
        const n = state.needsYou.find((x) => x.id === target.dataset.id);
        if (n) { n.done = !n.done; saveState(); render(); }
        break;
      }
      case "delete-needs":
        state.needsYou = state.needsYou.filter((x) => x.id !== target.dataset.id);
        saveState();
        render();
        break;
      case "add-needs":
        openModal(
          "Add Urgent Item",
          `<form>
            <div class="form-field"><label class="form-label">What needs you?</label><input class="input" name="text" required /></div>
            <div class="form-field"><label class="form-label">Tag</label><input class="input" name="tag" value="Reminder" /></div>
            <div class="modal-actions"><button class="btn btn-primary" type="submit">Add</button></div>
          </form>`,
          (fd) => {
            state.needsYou.push({ id: uid("n"), text: fd.get("text").trim(), tag: fd.get("tag").trim() || "Urgent", done: false });
            saveState();
            render();
          }
        );
        break;

      case "toggle-admin": {
        const arr = target.dataset.period === "morning" ? state.adminMorning : state.adminNight;
        const item = arr.find((x) => x.id === target.dataset.id);
        if (item) { item.done = !item.done; saveState(); render(); }
        break;
      }
      case "reset-admin":
        state.adminMorning.forEach((x) => (x.done = false));
        state.adminNight.forEach((x) => (x.done = false));
        saveState();
        render();
        showToast("Daily checklists reset");
        break;

      /* Habits & Wellbeing */
      case "select-sleep-day":
        state.selectedSleepDay = Number(target.dataset.idx);
        saveState();
        render();
        break;

      case "cycle-rating": {
        const idx = Number(target.dataset.idx);
        const arr = target.dataset.type === "mood" ? state.moodRatings : state.energyRatings;
        arr[idx] = arr[idx] >= 5 ? 1 : arr[idx] + 1;
        saveState();
        render();
        break;
      }

      case "toggle-habit": {
        const h = state.habits.find((x) => x.id === target.dataset.id);
        if (h) {
          const idx = Number(target.dataset.idx);
          h.days[idx] = !h.days[idx];
          saveState();
          render();
        }
        break;
      }
      case "delete-habit":
        state.habits = state.habits.filter((x) => x.id !== target.dataset.id);
        saveState();
        render();
        break;
      case "add-habit":
        openModal(
          "Add Daily Habit",
          `<form>
            <div class="form-field"><label class="form-label">Habit Name</label><input class="input" name="name" placeholder="e.g., Read 15 pages" required /></div>
            <div class="modal-actions"><button class="btn btn-primary" type="submit">Add Habit</button></div>
          </form>`,
          (fd) => {
            state.habits.push({ id: uid("h"), name: fd.get("name").trim(), days: [false, false, false, false, false, false, false] });
            saveState();
            render();
          }
        );
        break;

      /* Calendar */
      case "cal-prev":
        state.calMonth -= 1;
        if (state.calMonth < 0) { state.calMonth = 11; state.calYear -= 1; }
        saveState({ skipCloud: true });
        render();
        break;
      case "cal-next":
        state.calMonth += 1;
        if (state.calMonth > 11) { state.calMonth = 0; state.calYear += 1; }
        saveState({ skipCloud: true });
        render();
        break;
      case "cal-today": {
        const td = parseISO(TODAY_ISO);
        state.calYear = td.getFullYear();
        state.calMonth = td.getMonth();
        saveState({ skipCloud: true });
        render();
        break;
      }
      case "cal-filter":
        state.calFilter = target.dataset.filter;
        saveState({ skipCloud: true });
        render();
        break;
      case "edit-sources":
        openAllSourcesEditorModal();
        break;
      case "edit-categories":
        openCustomizeCategoriesModal();
        break;
      case "manage-calendars":
        openManageCalendarsModal();
        break;
      case "sync-all-cals":
        syncAllCalendarFeeds();
        break;
      case "toggle-sub-chip": {
        const f = (state.externalCalendars || []).find((x) => x.id === target.dataset.feedId);
        const subName = target.dataset.sub;
        if (f && subName) {
          if (!f.subMappings) f.subMappings = {};
          if (!f.subMappings[subName]) f.subMappings[subName] = {};
          const cur = f.subMappings[subName].enabled !== false;
          f.subMappings[subName].enabled = !cur;
          if (!cur && f.enabled === false) f.enabled = true;
          saveState();
          render();
        }
        break;
      }
      case "toggle-feed-chip": {
        const f = (state.externalCalendars || []).find((x) => x.id === target.dataset.id);
        if (f) {
          f.enabled = f.enabled === false ? true : false;
          saveState();
          render();
        }
        break;
      }
      case "open-event": {
        if (e.target.closest(".row-delete")) break;
        const found = getAllCalendarEvents().find((ev) => ev.id === target.dataset.id);
        if (found) openEventDetailModal(found);
        break;
      }
      case "add-event-date":
        if (e.target.closest(".row-delete") || e.target.closest(".cal-event-chip")) break;
        openModal(
          "Add Calendar Event",
          `<form>
            <div class="form-field"><label class="form-label">Event Title</label><input class="input" name="title" placeholder="e.g., Upper A Session" required /></div>
            <div class="form-field"><label class="form-label">Date</label><input class="input" type="date" name="date" value="${target.dataset.date || TODAY_ISO}" required /></div>
            <div class="form-field"><label class="form-label">Category</label>
              <select class="select" name="category">${buildCategoryOptionsHtml(getCalendarCategories()[0].id)}</select>
            </div>
            <div class="modal-actions"><button class="btn btn-primary" type="submit">Add Event</button></div>
          </form>`,
          (fd) => {
            state.events.push({ id: uid("ev"), title: fd.get("title").trim(), date: fd.get("date"), category: fd.get("category") });
            saveState();
            render();
            showToast("Event added");
          }
        );
        break;
      case "delete-event":
        state.events = state.events.filter((ev) => ev.id !== target.dataset.id);
        saveState();
        render();
        break;

      /* Uni HQ */
      case "step-ring": {
        const a = state.uniAssignments.find((x) => x.id === target.dataset.id);
        if (a) {
          a.progress = Math.max(0, Math.min(100, a.progress + Number(target.dataset.delta)));
          saveState();
          render();
        }
        break;
      }
      case "delete-assignment":
        state.uniAssignments = state.uniAssignments.filter((x) => x.id !== target.dataset.id);
        saveState();
        render();
        break;
      case "add-assignment":
        openModal(
          "Add Coursework Card",
          `<form>
            <div class="form-field"><label class="form-label">Course</label><input class="input" name="course" placeholder="e.g., Corporate Finance" required /></div>
            <div class="form-field"><label class="form-label">Assignment Title</label><input class="input" name="title" placeholder="e.g., Literature Review" required /></div>
            <div class="form-field"><label class="form-label">Due Label</label><input class="input" name="due" placeholder="e.g., Due Feb 10" /></div>
            <div class="form-field"><label class="form-label">Initial Progress (%)</label><input class="input" type="number" name="progress" min="0" max="100" value="10" /></div>
            <div class="modal-actions"><button class="btn btn-primary" type="submit">Add Card</button></div>
          </form>`,
          (fd) => {
            state.uniAssignments.push({
              id: uid("u"),
              course: fd.get("course").trim(),
              title: fd.get("title").trim(),
              due: fd.get("due").trim() || "Upcoming",
              progress: Math.max(0, Math.min(100, Number(fd.get("progress") || 0)))
            });
            saveState();
            render();
          }
        );
        break;
      case "toggle-advisor": {
        const item = state.advisorChecklist.find((x) => x.id === target.dataset.id);
        if (item) { item.done = !item.done; saveState(); render(); }
        break;
      }
      case "delete-advisor":
        state.advisorChecklist = state.advisorChecklist.filter((x) => x.id !== target.dataset.id);
        saveState();
        render();
        break;

      /* Projects HQ */
      case "project-filter":
        state.projectFilter = target.dataset.filter;
        saveState();
        render();
        break;
      case "cycle-project-status": {
        const order = ["Next", "In Progress", "Done"];
        const task = state.projectTasks.find((x) => x.id === target.dataset.id);
        if (task) {
          task.status = order[(order.indexOf(task.status) + 1) % order.length];
          saveState();
          render();
        }
        break;
      }
      case "delete-project-task":
        state.projectTasks = state.projectTasks.filter((x) => x.id !== target.dataset.id);
        saveState();
        render();
        break;
      case "add-project-task":
        openModal(
          "Add Project Task",
          `<form>
            <div class="form-field"><label class="form-label">Track</label>
              <select class="select" name="group"><option>Gympulse</option><option>Portfolio</option></select>
            </div>
            <div class="form-field"><label class="form-label">Task</label><input class="input" name="title" required /></div>
            <div class="form-field"><label class="form-label">Label</label><input class="input" name="meta" placeholder="e.g., LinkedIn Portfolio" /></div>
            <div class="modal-actions"><button class="btn btn-primary" type="submit">Add</button></div>
          </form>`,
          (fd) => {
            state.projectTasks.push({ id: uid("p"), group: fd.get("group"), title: fd.get("title").trim(), meta: fd.get("meta").trim(), status: "Next" });
            saveState();
            render();
          }
        );
        break;

      /* Fitness HQ */
      case "set-fitness-mode":
        state.fitnessMode = target.dataset.mode;
        saveState();
        render();
        break;
      case "toggle-workout": {
        const map = target.dataset.mode === "gym" ? state.gymCompleted : state.travelCompleted;
        map[target.dataset.id] = !map[target.dataset.id];
        saveState();
        render();
        break;
      }
      case "toggle-hiit": {
        const s = state.hiitSessions.find((x) => x.id === target.dataset.id);
        if (s) { s.done = !s.done; saveState(); render(); }
        break;
      }

      /* Travel & Life HQ */
      case "edit-trip":
        openModal(
          "Edit Trip Details",
          `<form>
            <div class="form-field"><label class="form-label">Trip Name</label><input class="input" name="name" value="${esc(state.trip.name)}" required /></div>
            <div class="form-field"><label class="form-label">Dates</label><input class="input" name="dates" value="${esc(state.trip.dates)}" required /></div>
            <div class="form-field"><label class="form-label">Outbound Flight & Layover</label><input class="input" name="outInfo" value="${esc(state.trip.outbound.info)}" /></div>
            <div class="form-field"><label class="form-label">Return Flight</label><input class="input" name="inInfo" value="${esc(state.trip.inbound.info)}" /></div>
            <div class="form-field"><label class="form-label">Notes</label><textarea class="textarea" name="notes" rows="3">${esc(state.trip.notes)}</textarea></div>
            <div class="modal-actions"><button class="btn btn-primary" type="submit">Save Trip</button></div>
          </form>`,
          (fd) => {
            state.trip.name = fd.get("name").trim();
            state.trip.dates = fd.get("dates").trim();
            state.trip.outbound.info = fd.get("outInfo").trim();
            state.trip.inbound.info = fd.get("inInfo").trim();
            state.trip.notes = fd.get("notes").trim();
            saveState();
            render();
          }
        );
        break;
      case "toggle-pack": {
        const p = state.packingList.find((x) => x.id === target.dataset.id);
        if (p) { p.done = !p.done; saveState(); render(); }
        break;
      }
      case "delete-pack":
        state.packingList = state.packingList.filter((x) => x.id !== target.dataset.id);
        saveState();
        render();
        break;
      case "add-pack":
        openModal(
          "Add Packing Item",
          `<form>
            <div class="form-field"><label class="form-label">Category</label>
              <select class="select" name="category"><option>Tops</option><option>Bottoms</option><option>Outerwear & Shoes</option><option>Workout Gear</option><option>Tech & Essentials</option></select>
            </div>
            <div class="form-field"><label class="form-label">Item</label><input class="input" name="text" required /></div>
            <div class="modal-actions"><button class="btn btn-primary" type="submit">Add Item</button></div>
          </form>`,
          (fd) => {
            state.packingList.push({ id: uid("pk"), category: fd.get("category"), text: fd.get("text").trim(), done: false });
            saveState();
            render();
          }
        );
        break;
      case "cycle-shift-status": {
        const order = ["Confirmed", "Swap Needed", "Pending"];
        const sh = state.shifts.find((x) => x.id === target.dataset.id);
        if (sh) {
          sh.status = order[(order.indexOf(sh.status) + 1) % order.length];
          saveState();
          render();
        }
        break;
      }
      case "delete-shift":
        state.shifts = state.shifts.filter((x) => x.id !== target.dataset.id);
        saveState();
        render();
        break;
      case "add-shift":
        openModal(
          "Add ChargerRec Shift",
          `<form>
            <div class="form-field"><label class="form-label">Date</label><input class="input" name="date" placeholder="e.g., Jan 12" required /></div>
            <div class="form-field"><label class="form-label">Time</label><input class="input" name="time" placeholder="e.g., 5:00 PM – 9:00 PM" required /></div>
            <div class="form-field"><label class="form-label">Location</label><input class="input" name="location" value="Recreation Center" /></div>
            <div class="modal-actions"><button class="btn btn-primary" type="submit">Add Shift</button></div>
          </form>`,
          (fd) => {
            state.shifts.push({ id: uid("sh"), date: fd.get("date").trim(), time: fd.get("time").trim(), role: "ChargerRec Event Support", location: fd.get("location").trim(), status: "Pending" });
            saveState();
            render();
          }
        );
        break;
      case "toggle-pet": {
        const pt = state.petCare.find((x) => x.id === target.dataset.id);
        if (pt) { pt.done = !pt.done; saveState(); render(); }
        break;
      }
    }
  });

  // Boot
  applySidebarState();
  setTab(state.activeTab || "overview", { skipSave: true });
  updateSyncIndicator(cloudCfg.enabled && cloudCfg.url ? (cloudCfg.lastError ? "error" : "synced") : "off");

  function tryBackgroundPull() {
    if (!cloudCfg.enabled || !cloudCfg.url || cloudPushPending || cloudSyncInFlight) return Promise.resolve({ ok: false });
    if (document.visibilityState === "visible") {
      return pullFromCloud({ silent: true, autoPushIfNewer: true });
    }
    return Promise.resolve({ ok: false });
  }

  // Pull cloud FIRST, then check stale live calendars (prevents race overwriting PC!)
  setTimeout(async () => {
    await tryBackgroundPull();
    if (state.calAutoSync !== false) {
      const fiveMin = 5 * 60 * 1000;
      const now = Date.now();
      const stale = (state.externalCalendars || []).filter((f) => {
        if (!f.url || f.enabled === false) return false;
        if (f.sourceType !== "gas" && !f.useProxy) return false;
        const last = f.lastSynced ? new Date(f.lastSynced).getTime() : 0;
        return now - last > fiveMin;
      });
      if (stale.length) {
        syncAllCalendarFeeds(true);
      }
    }
  }, 350);

  // Pull fresh cloud changes on focus / tab return / pageshow + every 15s while open
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && Date.now() - lastCloudPullAttempt > 2000) {
      tryBackgroundPull();
    }
  });
  window.addEventListener("focus", () => {
    if (Date.now() - lastCloudPullAttempt > 4000) tryBackgroundPull();
  });
  window.addEventListener("pageshow", () => {
    if (Date.now() - lastCloudPullAttempt > 2000) tryBackgroundPull();
  });
  setInterval(() => {
    tryBackgroundPull();
  }, 15000);
})();
