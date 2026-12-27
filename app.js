/* MarketLens v2 — Unified App Shell, Command Palette, Ticker Tape, Watchlist & Interactive Charts */
(function () {
  const THEME_KEY = "marketlens_theme";
  const ACCENT_KEY = "marketlens_accent";
  const CACHE_KEY = "marketlens_data_cache_v3";
  const FAV_KEY = "marketlens_favorites_v1";

  let _cachedData = null;
  let _cmdOpen = false;
  let _cmdSelected = 0;

  /* ── Signature Ticker Avatar Gradients ────────────────────────────────── */
  const AVATAR_COLORS = {
    AVGO: "linear-gradient(135deg,#e11d48,#f97316)",
    NVDA: "linear-gradient(135deg,#16a34a,#65a30d)",
    SNDK: "linear-gradient(135deg,#ef4444,#b91c1c)",
    SMCI: "linear-gradient(135deg,#0284c7,#2563eb)",
    TSLA: "linear-gradient(135deg,#dc2626,#7f1d1d)",
    SPCX: "linear-gradient(135deg,#0f172a,#475569)",
    MU:   "linear-gradient(135deg,#2563eb,#7c3aed)",
    QQQ:  "linear-gradient(135deg,#4f46e5,#06b6d4)",
    SPY:  "linear-gradient(135deg,#059669,#0284c7)",
    MSFT: "linear-gradient(135deg,#0ea5e9,#10b981)",
    UNH:  "linear-gradient(135deg,#1d4ed8,#0e7490)",
    TQQQ: "linear-gradient(135deg,#7c3aed,#ec4899)",
    SQQQ: "linear-gradient(135deg,#be123c,#9333ea)",
    GLD:  "linear-gradient(135deg,#f59e0b,#b45309)",
    NKE:  "linear-gradient(135deg,#111827,#4b5563)",
    FDX:  "linear-gradient(135deg,#6d28d9,#ea580c)",
  };

  function tickerAvatar(symbol, size = 30) {
    const sym = String(symbol || "?").toUpperCase();
    const bg = AVATAR_COLORS[sym] || "linear-gradient(135deg,#4f46e5,#2563eb)";
    const label = sym.length <= 2 ? sym : sym.slice(0, 2);
    const fs = Math.round(size * 0.36);
    return `<span class="t-avatar" style="width:${size}px;height:${size}px;font-size:${fs}px;background:${bg};" aria-hidden="true">${escapeHtml(label)}</span>`;
  }

  function pctPill(str, isPosOverride) {
    const pct = parsePct(str);
    const pos = isPosOverride !== undefined ? isPosOverride : (pct !== null ? pct >= 0 : true);
    const arrow = pos ? "▲" : "▼";
    return `<span class="pct-pill ${pos ? "pos" : "neg"}">${arrow} ${escapeHtml(str)}</span>`;
  }

  /* ── Theme & Accent Switcher ──────────────────────────────────────────── */
  function getTheme() {
    return localStorage.getItem(THEME_KEY) || "light";
  }

  function getAccent() {
    return localStorage.getItem(ACCENT_KEY) || "indigo";
  }

  function applyAccent(accent) {
    document.documentElement.setAttribute("data-accent", accent);
    localStorage.setItem(ACCENT_KEY, accent);
    document.querySelectorAll("[data-accent-pick]").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.accentPick === accent);
    });
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(THEME_KEY, theme);
    document.querySelectorAll("[data-theme-toggle]").forEach(btn => {
      btn.innerHTML = theme === "dark" ? sunIcon() : moonIcon();
      btn.title = theme === "dark" ? "Switch to light theme" : "Switch to dark theme";
      btn.setAttribute("aria-label", btn.title);
    });
  }

  /* ── Icons ────────────────────────────────────────────────────────────── */
  function sunIcon() {
    return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
  }
  function moonIcon() {
    return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
  }
  function brandIcon() {
    return '<svg width="20" height="20" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="19" cy="19" r="12" stroke="currentColor" stroke-width="3.2"/><path d="M12.5 22.5L16.5 18L20 20.5L25 14" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M27.8 27.8L34.5 34.5" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/><circle cx="25" cy="14" r="2.3" fill="#e8e2c0"/></svg>';
  }
  function searchIcon(sz = 14) {
    return `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`;
  }
  function printIcon() {
    return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>';
  }

  /* ── Watchlist Favorites (localStorage) ───────────────────────────────── */
  function getFavorites() {
    try {
      const arr = JSON.parse(localStorage.getItem(FAV_KEY) || "[]");
      return new Set(Array.isArray(arr) ? arr : []);
    } catch (_) {
      return new Set();
    }
  }

  function isFavorite(symbol) {
    return getFavorites().has(String(symbol).toUpperCase());
  }

  function toggleFavorite(symbol) {
    const sym = String(symbol).toUpperCase();
    const favs = getFavorites();
    let added = false;
    if (favs.has(sym)) {
      favs.delete(sym);
    } else {
      favs.add(sym);
      added = true;
    }
    try { localStorage.setItem(FAV_KEY, JSON.stringify([...favs])); } catch (_) {}
    showToast(added ? `Added ${sym} to Watchlist` : `Removed ${sym} from Watchlist`);
    document.querySelectorAll(`[data-fav-sym="${sym}"]`).forEach(btn => {
      btn.classList.toggle("active", added);
      btn.textContent = added ? "★" : "☆";
    });
    window.dispatchEvent(new CustomEvent("marketlens:favchange", { detail: { symbol: sym, added } }));
    return added;
  }

  /* ── Toast ────────────────────────────────────────────────────────────── */
  function showToast(msg) {
    let el = document.getElementById("mlToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "mlToast";
      el.className = "ml-toast";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove("show"), 2000);
  }

  /* ── Copy to Clipboard ────────────────────────────────────────────────── */
  async function copyText(text, label) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(label ? `Copied ${label}` : "Copied to clipboard");
    } catch (_) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); showToast(label ? `Copied ${label}` : "Copied"); } catch (__) {}
      document.body.removeChild(ta);
    }
  }

  /* ── Global Command Palette (Ctrl/⌘ + K) ──────────────────────────────── */
  function ensureCommandPalette() {
    if (document.getElementById("cmdBackdrop")) return;
    const wrap = document.createElement("div");
    wrap.id = "cmdBackdrop";
    wrap.className = "cmd-backdrop";
    wrap.innerHTML = `
      <div class="cmd-dialog" role="dialog" aria-modal="true" aria-label="Quick navigation">
        <div class="cmd-input-row">
          ${searchIcon(16)}
          <input type="text" id="cmdInput" placeholder="Jump to ticker (NVDA, SPY, MU…), page, or action…" autocomplete="off" />
          <span class="cmd-kbd">ESC</span>
        </div>
        <div class="cmd-list" id="cmdList"></div>
      </div>
    `;
    document.body.appendChild(wrap);

    wrap.addEventListener("click", e => {
      if (e.target === wrap) closeCommandPalette();
    });
    const input = document.getElementById("cmdInput");
    input.addEventListener("input", () => {
      _cmdSelected = 0;
      renderCmdItems(input.value);
    });
    input.addEventListener("keydown", e => {
      const items = [...wrap.querySelectorAll(".cmd-item")];
      if (!items.length) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        _cmdSelected = (_cmdSelected + 1) % items.length;
        updateCmdSelection(items);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        _cmdSelected = (_cmdSelected - 1 + items.length) % items.length;
        updateCmdSelection(items);
      } else if (e.key === "Enter") {
        e.preventDefault();
        items[_cmdSelected]?.click();
      }
    });

    document.addEventListener("keydown", e => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        _cmdOpen ? closeCommandPalette() : openCommandPalette();
      } else if (e.key === "Escape" && _cmdOpen) {
        closeCommandPalette();
      }
    });
  }

  function updateCmdSelection(items) {
    items.forEach((el, i) => el.classList.toggle("selected", i === _cmdSelected));
    items[_cmdSelected]?.scrollIntoView({ block: "nearest" });
  }

  function renderCmdItems(query) {
    const q = String(query || "").trim().toLowerCase();
    const listEl = document.getElementById("cmdList");
    if (!listEl) return;

    const pages = [
      { group: "Pages", label: "News & Macro Calendar", meta: "index.html", action: () => location.href = "index.html" },
      { group: "Pages", label: "Hourly Market Analysis", meta: "analysis.html", action: () => location.href = "analysis.html" },
      { group: "Pages", label: "Image Studio (Dynamic Card Generator)", meta: "studio.html", action: () => location.href = "studio.html" },
      { group: "Pages", label: "Stock Analysis & 14-Ticker Screener", meta: "stocks.html", action: () => location.href = "stocks.html" },
      { group: "Pages", label: "Interactive Charts & S/R Levels", meta: "ticker.html", action: () => location.href = "ticker.html" },
      { group: "Pages", label: "Options Playbook & Volatility", meta: "options.html", action: () => location.href = "options.html" },
      { group: "Sections", label: "Interactive 2027 Macro Calendar", meta: "Calendar", action: () => location.href = "index.html#macro-calendar" },
      { group: "Sections", label: "Earnings Calendar", meta: "Earnings", action: () => location.href = "index.html#earnings-calendar" },
      { group: "Sections", label: "Top Movers & Losers", meta: "Movers", action: () => location.href = "index.html#movers" },
      { group: "Sections", label: "6-Month Targets & Wall St Chart", meta: "Targets", action: () => location.href = "stocks.html#targets" },
      { group: "Sections", label: "High-Probability Stock Trades", meta: "Setups", action: () => location.href = "stocks.html#high-prob-trades" },
      { group: "Sections", label: "SPY & QQQ OI Walls & Copy Orders", meta: "Options", action: () => location.href = "options.html#oiWallsWrap" },
      { group: "Actions", label: getTheme() === "dark" ? "Switch to Light Theme" : "Switch to Dark Theme", meta: "Theme", action: () => { applyTheme(getTheme() === "dark" ? "light" : "dark"); closeCommandPalette(); } },
      { group: "Actions", label: "Print / Save Current Page as PDF", meta: "Print", action: () => { closeCommandPalette(); setTimeout(() => window.print(), 80); } },
    ];

    const tickers = ((_cachedData && _cachedData.tickers) || []).map(t => {
      const fav = isFavorite(t.symbol) ? "★ " : "";
      const lv = getLevels(t);
      const chg = Number.isFinite(lv.chgPct) ? ` (${lv.chgPct >= 0 ? "+" : ""}${lv.chgPct.toFixed(2)}%)` : "";
      return {
        group: "Tickers",
        label: `${fav}${t.symbol} — ${t.name}`,
        meta: `${t.price}${chg}`,
        action: () => location.href = `ticker.html?s=${encodeURIComponent(t.symbol)}`,
      };
    });

    const all = [...tickers, ...pages].filter(x =>
      !q || x.label.toLowerCase().includes(q) || x.meta.toLowerCase().includes(q) || x.group.toLowerCase().includes(q)
    );

    if (!all.length) {
      listEl.innerHTML = '<div style="padding:20px;text-align:center;color:var(--text-muted);font-size:13px;">No matching tickers, pages, or commands.</div>';
      return;
    }

    const groups = ["Tickers", "Pages", "Sections", "Actions"];
    let html = "";
    const handlers = [];
    groups.forEach(g => {
      const items = all.filter(x => x.group === g);
      if (!items.length) return;
      html += `<div class="cmd-group-label">${g}</div>`;
      items.forEach(item => {
        const idx = handlers.push(item.action) - 1;
        html += `<button type="button" class="cmd-item ${idx === 0 ? "selected" : ""}" data-cmd-idx="${idx}">
          <span class="cmd-item-left">${escapeHtml(item.label)}</span>
          <span class="cmd-item-meta">${escapeHtml(item.meta)}</span>
        </button>`;
      });
    });
    listEl.innerHTML = html;
    listEl.querySelectorAll("[data-cmd-idx]").forEach(btn => {
      btn.addEventListener("click", () => handlers[parseInt(btn.dataset.cmdIdx, 10)]());
    });
  }

  function openCommandPalette() {
    ensureCommandPalette();
    _cmdOpen = true;
    const wrap = document.getElementById("cmdBackdrop");
    wrap.classList.add("open");
    const input = document.getElementById("cmdInput");
    input.value = "";
    _cmdSelected = 0;
    renderCmdItems("");
    setTimeout(() => input.focus(), 20);
  }

  function closeCommandPalette() {
    _cmdOpen = false;
    document.getElementById("cmdBackdrop")?.classList.remove("open");
  }

  /* ── Ticker Tape Strip (flows cleanly below header; no overlap) ──────── */
  function mountTickerTape(data) {
    if (!data || !Array.isArray(data.tickers) || !data.tickers.length) return;
    if (document.getElementById("tickerTape")) return;
    const subnav = document.querySelector(".subnav");
    const anchor = subnav || document.getElementById("topbar");
    if (!anchor) return;

    const items = data.tickers.map(t => {
      const lv = getLevels(t);
      const hasChg = Number.isFinite(lv.chgPct);
      const chgCls = hasChg ? (lv.chgPct >= 0 ? "up" : "dn") : "";
      const chgTxt = hasChg ? `${lv.chgPct >= 0 ? "+" : ""}${lv.chgPct.toFixed(2)}%` : "";
      return `<a href="ticker.html?s=${encodeURIComponent(t.symbol)}" class="tape-item">
        <span class="tape-sym">${escapeHtml(t.symbol)}</span>
        <span class="tape-px">${escapeHtml(t.price)}</span>
        ${chgTxt ? `<span class="tape-chg ${chgCls}">${chgTxt}</span>` : ""}
      </a>`;
    }).join("");

    const tape = document.createElement("div");
    tape.id = "tickerTape";
    tape.className = "ticker-tape";
    tape.setAttribute("aria-label", "Watchlist ticker tape");
    tape.innerHTML = `<div class="tape-track">${items}${items}</div>`;
    anchor.insertAdjacentElement("afterend", tape);
  }

  /* ── Mobile Bottom Navigation ─────────────────────────────────────────── */
  function mountMobileNav(activePage) {
    if (document.getElementById("mobileNav")) return;
    const nav = document.createElement("nav");
    nav.id = "mobileNav";
    nav.className = "mobile-nav";
    nav.setAttribute("aria-label", "Mobile navigation");
    nav.innerHTML = `
      <div class="mobile-nav-inner">
        <a href="index.html" class="mobile-nav-btn ${activePage === "news" || activePage === "overview" ? "active" : ""}">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8M15 18h-5M10 6h8v4h-8V6Z"/></svg>
          <span>Markets</span>
        </a>
        <a href="stocks.html" class="mobile-nav-btn ${activePage === "stocks" ? "active" : ""}">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>
          <span>Equities</span>
        </a>
        <a href="ticker.html" class="mobile-nav-btn ${activePage === "ticker" ? "active" : ""}">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 5v4M9 15v4M7 9h4v6H7zM17 3v6M17 17v4M15 9h4v8h-4z"/></svg>
          <span>Charts</span>
        </a>
        <a href="options.html" class="mobile-nav-btn ${activePage === "options" ? "active" : ""}">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 8h10M7 12h6M7 16h4"/></svg>
          <span>Options</span>
        </a>
        <a href="analysis.html" class="mobile-nav-btn ${activePage === "analysis" ? "active" : ""}">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20V10M18 20V4M6 20v-4"/></svg>
          <span>Analysis</span>
        </a>
        <button type="button" class="mobile-nav-btn" id="mobileSearchBtn">
          ${searchIcon(17)}
          <span>Search</span>
        </button>
      </div>
    `;
    document.body.appendChild(nav);
    document.getElementById("mobileSearchBtn").addEventListener("click", openCommandPalette);
  }

  /* ── Desktop Left Icon Rail (Investly / Investment style) ─────────────── */
  function mountSideRail(activePage) {
    if (document.getElementById("sideRail")) return;
    document.body.classList.add("has-rail");
    const rail = document.createElement("aside");
    rail.id = "sideRail";
    rail.className = "side-rail";
    rail.setAttribute("aria-label", "Side navigation");
    rail.innerHTML = `
      <div class="rail-group">
        <a href="index.html" class="rail-logo" title="MarketLens Home" aria-label="MarketLens Home">${brandIcon()}</a>
        <a href="index.html" class="rail-btn ${activePage === "news" || activePage === "overview" ? "active" : ""}" title="1. News & Macro Calendar" aria-label="News & Macro Calendar">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8M15 18h-5M10 6h8v4h-8V6Z"/></svg>
        </a>
        <a href="stocks.html" class="rail-btn ${activePage === "stocks" ? "active" : ""}" title="2. Stock Analysis & Screener" aria-label="Stock Analysis">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>
        </a>
        <a href="ticker.html" class="rail-btn ${activePage === "ticker" ? "active" : ""}" title="Interactive Charts & Levels" aria-label="Interactive Charts">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 5v4M9 15v4M7 9h4v6H7zM17 3v6M17 17v4M15 9h4v8h-4z"/></svg>
        </a>
        <a href="options.html" class="rail-btn ${activePage === "options" ? "active" : ""}" title="3. Options Playbook & Calculators" aria-label="Options Playbook">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 8h10M7 12h6M7 16h4"/></svg>
        </a>
        <button type="button" class="rail-btn" id="railSearchBtn" title="Quick Search (Ctrl+K)" aria-label="Quick Search">
          ${searchIcon(17)}
        </button>
      </div>
      <div class="rail-group">
        <button type="button" class="rail-btn" onclick="window.print()" title="Print / Save PDF" aria-label="Print">
          ${printIcon()}
        </button>
        <button type="button" class="rail-btn" data-theme-toggle></button>
      </div>
    `;
    document.body.prepend(rail);
    document.getElementById("railSearchBtn").addEventListener("click", openCommandPalette);
    rail.querySelector("[data-theme-toggle]").addEventListener("click", () => {
      applyTheme(getTheme() === "dark" ? "light" : "dark");
    });
  }

  /* ── Central Time (CST/CDT) Timestamp Helpers ─────────────────────────── */
  const CST_TZ = "America/Chicago";

  function formatUtcLabel(isoOrVal) {
    if (!isoOrVal) return "";
    const ms = typeof isoOrVal === "number" ? isoOrVal : Date.parse(isoOrVal);
    if (!Number.isFinite(ms)) return String(isoOrVal);
    const d = new Date(ms);
    const datePart = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: CST_TZ });
    const timePart = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: CST_TZ, timeZoneName: "short" });
    return `${datePart} · ${timePart}`;
  }

  function formatCstShort(isoOrVal) {
    if (!isoOrVal) return "";
    const ms = typeof isoOrVal === "number" ? isoOrVal : Date.parse(isoOrVal);
    if (!Number.isFinite(ms)) return String(isoOrVal);
    const d = new Date(ms);
    const datePart = d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: CST_TZ });
    const timePart = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: CST_TZ, timeZoneName: "short" });
    return `${datePart} · ${timePart}`;
  }

  function formatUtcDateOnly(isoOrVal) {
    if (!isoOrVal) return "";
    const ms = typeof isoOrVal === "number" ? isoOrVal : Date.parse(isoOrVal);
    if (!Number.isFinite(ms)) return String(isoOrVal).replace(/\s*[·•-]?\s*\d{1,2}:\d{2}(\s*(AM|PM))?(\s*(UTC|CST|CDT))?/i, "").replace(/\s*(UTC|CST|CDT)$/i, "").trim();
    const d = new Date(ms);
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: CST_TZ });
  }

  function getLatestUpdatedMs(meta) {
    if (!meta) return NaN;
    const candidates = [meta.analysisUpdatedAtUtc, meta.newsUpdatedAtUtc, meta.updatedAtUtc]
      .map(v => Date.parse(v || ""))
      .filter(Number.isFinite);
    return candidates.length ? Math.max(...candidates) : NaN;
  }

  /* ── Shared Sticky Navbar (single executive header — NO duplicate rail) ─ */
  function mountTopbar(activePage, meta) {
    const host = document.getElementById("topbar");
    if (!host) return;

    // Show explicit latest CST/CDT update timestamp (newest of market data, news, analysis)
    let statusText = (meta && meta.statusLabel) || "Snapshot (CST)";
    let statusCls = "badge-muted";
    const latestMs = getLatestUpdatedMs(meta);
    if (Number.isFinite(latestMs)) {
      const ageHours = (Date.now() - latestMs) / 3600000;
      const cstText = formatUtcLabel(latestMs);
      if (ageHours > 36) {
        statusText = `Updated ${cstText} (${Math.floor(ageHours / 24)}d ago)`;
        statusCls = "badge-amber";
      } else {
        statusText = `Updated ${cstText}`;
        statusCls = "badge-green";
      }
    }
    const tipParts = [];
    if (meta && meta.updatedAtUtc) tipParts.push(`Market Data: ${formatUtcLabel(meta.updatedAtUtc)}`);
    if (meta && meta.newsUpdatedAtUtc) tipParts.push(`News RSS: ${formatUtcLabel(meta.newsUpdatedAtUtc)}`);
    if (meta && meta.analysisUpdatedAtUtc) tipParts.push(`Hourly Analysis: ${formatUtcLabel(meta.analysisUpdatedAtUtc)}`);
    const statusTip = tipParts.join(" | ") || (meta && meta.snapshotDate) || "";

    host.className = "topbar";
    host.innerHTML = `
      <div class="topbar-inner">
        <a href="index.html" class="brand" aria-label="MarketLens Research Home">
          <span class="brand-mark">${brandIcon()}</span>
          <span>MarketLens</span>
          <span class="brand-sub">Research</span>
        </a>
        <nav class="nav-links" aria-label="Primary">
          <a href="index.html" class="nav-link ${activePage === "news" || activePage === "overview" ? "active" : ""}">Markets</a>
          <a href="stocks.html" class="nav-link ${activePage === "stocks" ? "active" : ""}">Equities</a>
          <a href="ticker.html" class="nav-link ${activePage === "ticker" ? "active" : ""}">Charts</a>
          <a href="options.html" class="nav-link ${activePage === "options" ? "active" : ""}">Options</a>
          <a href="analysis.html" class="nav-link ${activePage === "analysis" ? "active" : ""}">Analysis</a>
          <a href="studio.html" class="nav-link ${activePage === "studio" ? "active" : ""}">Studio</a>
        </nav>
        <div class="nav-right">
          <button type="button" class="cmd-trigger" id="cmdOpenBtn" aria-label="Quick search">
            ${searchIcon(15)}
            <span class="cmd-label">Search…</span>
            <span class="cmd-kbd">⌘K</span>
          </button>
          <span class="badge ${statusCls}" id="navStatusBadge" title="${escapeHtml(statusTip)}"><span class="badge-dot"></span><span>${escapeHtml(statusText)}</span></span>
          <button type="button" class="icon-btn" onclick="window.print()" title="Print / Save PDF" aria-label="Print or save PDF">${printIcon()}</button>
          <button type="button" class="icon-btn" data-theme-toggle></button>
        </div>
      </div>
    `;
    document.body.classList.remove("has-rail");
    document.getElementById("sideRail")?.remove();

    applyTheme(getTheme());
    host.querySelector("[data-theme-toggle]").addEventListener("click", () => {
      applyTheme(getTheme() === "dark" ? "light" : "dark");
    });
    host.querySelector("#cmdOpenBtn").addEventListener("click", openCommandPalette);
    ensureCommandPalette();
    mountMobileNav(activePage);
    mountFirmFooter(meta);
    if (_cachedData) mountTickerTape(_cachedData);
  }

  /* ── Institutional Firm Footer ────────────────────────────────────────── */
  function mountFirmFooter(meta) {
    const existingFooter = document.querySelector("footer");
    if (existingFooter) existingFooter.style.display = "none";
    if (document.getElementById("firmFooter")) return;
    const latestMs = getLatestUpdatedMs(meta);
    const snap = Number.isFinite(latestMs) ? formatUtcLabel(latestMs) : ((meta && meta.snapshotDate) || "—");
    const dataUtc = (meta && meta.updatedAtUtc) ? formatUtcLabel(meta.updatedAtUtc) : "—";
    const newsUtc = (meta && meta.newsUpdatedAtUtc) ? formatUtcLabel(meta.newsUpdatedAtUtc) : "—";
    const f = document.createElement("footer");
    f.id = "firmFooter";
    f.className = "firm-footer";
    f.innerHTML = `
      <div class="firm-footer-inner">
        <div>
          <div class="brand" style="margin-bottom:10px;"><span class="brand-mark">${brandIcon()}</span><span>MarketLens</span><span class="brand-sub">Research</span></div>
          <p>Independent 14-ticker equity, macro catalyst, technical level, and defined-risk options research portal.</p>
        </div>
        <div>
          <h4>Platform</h4>
          <a href="index.html">Markets &amp; Macro</a>
          <a href="analysis.html">Hourly Analysis</a>
          <a href="studio.html">Image Studio</a>
          <a href="stocks.html">Equities &amp; Screener</a>
          <a href="ticker.html">Interactive Charts</a>
          <a href="options.html">Options Playbook</a>
        </div>
        <div>
          <h4>Quick Links</h4>
          <a href="index.html#macro-calendar">Economic Calendar</a>
          <a href="index.html#earnings-calendar">Earnings Watch</a>
          <a href="stocks.html#valuation-breakdowns">Valuation (14)</a>
          <a href="stocks.html#high-prob-trades">Trade Setups</a>
          <a href="options.html#oiWallsWrap">OI Walls &amp; Max Pain</a>
        </div>
        <div>
          <h4>Disclosure &amp; CST Timestamps</h4>
          <p>Latest update: <strong>${escapeHtml(snap)}</strong><br/>Market data: <strong>${escapeHtml(dataUtc)}</strong><br/>News RSS: <strong>${escapeHtml(newsUtc)}</strong><br/>Auto-refreshed via GitHub Actions &amp; Vercel.</p>
        </div>
      </div>
      <div class="firm-footer-bottom">
        <span>© 2026 MarketLens Research · Informational market analysis only — not financial advice.</span>
        <span>Verify live quotes, Greeks, and earnings dates with your broker before trading.</span>
      </div>
    `;
    document.body.appendChild(f);
    initAutoPngObserver();
  }

  /* ── Data Loading ─────────────────────────────────────────────────────── */
  async function loadDashboardData() {
    let fallback = null;
    const embeddedEl = document.getElementById("embedded-data");
    if (embeddedEl) {
      try { fallback = JSON.parse(embeddedEl.textContent); } catch (err) { console.warn("Invalid embedded data:", err); }
    }

    if (location.protocol.startsWith("http")) {
      try {
        const resp = await fetch(`./data.json?v=${Date.now()}`, { cache: "no-store" });
        if (resp.ok) {
          const json = await resp.json();
          _cachedData = json;
          try { localStorage.setItem(CACHE_KEY, JSON.stringify(json)); } catch (_) {}
          return json;
        }
      } catch (err) { console.warn("Fetch data.json failed:", err); }
    }

    if (fallback) {
      _cachedData = fallback;
      try { localStorage.setItem(CACHE_KEY, JSON.stringify(fallback)); } catch (_) {}
      return fallback;
    }
    try {
      const cached = localStorage.getItem(CACHE_KEY);
      if (cached) { _cachedData = JSON.parse(cached); return _cachedData; }
    } catch (_) {}
    return null;
  }

  /* ── Scroll-Spy Helper for Frozen Subnav ──────────────────────────────── */
  function attachScrollSpy() {
    const subLinks = [...document.querySelectorAll(".subnav-link")].filter(a => {
      const href = a.getAttribute("href") || "";
      return href.startsWith("#") && href.length > 1;
    });
    if (!subLinks.length) return;
    const sections = subLinks.map(a => document.querySelector(a.getAttribute("href"))).filter(Boolean);
    if (!sections.length) return;
    const observer = new IntersectionObserver(entries => {
      const vis = entries.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (!vis.length) return;
      const id = "#" + vis[0].target.id;
      subLinks.forEach(a => a.classList.toggle("active", a.getAttribute("href") === id));
    }, { rootMargin: "-120px 0px -60% 0px", threshold: 0 });
    sections.forEach(sec => observer.observe(sec));
  }

  /* ── Formatting & Numeric Parsing Helpers ─────────────────────────────── */
  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function parsePriceNum(str) {
    if (str === null || str === undefined) return null;
    if (typeof str === "number" && Number.isFinite(str)) return str;
    const s = String(str);
    if (/unavail|mirror/i.test(s)) return null;
    const matches = s.match(/\d[\d,]*(?:\.\d+)?/g);
    if (!matches || !matches.length) return null;
    const nums = matches.map(m => parseFloat(m.replace(/,/g, ""))).filter(Number.isFinite);
    if (!nums.length) return null;
    if (nums.length >= 2 && /[–-]/.test(s)) return (nums[0] + nums[1]) / 2;
    return nums[0];
  }

  function parsePct(str) {
    const m = String(str || "").match(/([+−-]?\d+(?:\.\d+)?)\s*%/);
    return m ? parseFloat(m[1].replace("−", "-")) : null;
  }

  function pctBarCell(str, isPosOverride) {
    const pct = parsePct(str);
    const isPos = isPosOverride !== undefined ? isPosOverride : (pct !== null ? pct >= 0 : true);
    const width = pct !== null ? Math.max(8, Math.min(100, Math.abs(pct) * 7)) : 0;
    return `
      <div class="hbar-cell">
        <span class="mono ${isPos ? "chg-pos" : "chg-neg"}" style="min-width:62px;white-space:nowrap;">${escapeHtml(str)}</span>
        ${pct !== null ? `<div class="hbar-track"><div class="hbar-fill ${isPos ? "pos" : "neg"}" style="width:${width}%;"></div></div>` : ""}
      </div>
    `;
  }

  function fmtUsd(v) {
    if (v === null || v === undefined || !Number.isFinite(v)) return "—";
    return "$" + v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function getLevels(ticker) {
    if (ticker.levels && Number.isFinite(ticker.levels.spot)) {
      return {
        spot: ticker.levels.spot,
        prevClose: ticker.levels.prevClose,
        chgPct: ticker.levels.chgPct,
        sma20: ticker.levels.sma20,
        sma50: ticker.levels.sma50,
        sma200: ticker.levels.sma200,
        rsi: ticker.levels.rsi,
        s1: ticker.levels.s1,
        s2: ticker.levels.s2,
        r1: ticker.levels.r1,
        r2: ticker.levels.r2,
        macdLine: ticker.levels.macdLine,
        macdSignal: ticker.levels.macdSignal,
        macdHist: ticker.levels.macdHist,
      };
    }
    return {
      spot: ticker.spotMid > 0 ? ticker.spotMid : parsePriceNum(ticker.price),
      prevClose: null,
      chgPct: null,
      sma20: parsePriceNum(ticker.sma20),
      sma50: parsePriceNum(ticker.sma50),
      sma200: parsePriceNum(ticker.sma200),
      rsi: parsePriceNum(ticker.rsi),
      s1: parsePriceNum(ticker.s1),
      s2: parsePriceNum(ticker.s2),
      r1: parsePriceNum(ticker.r1),
      r2: parsePriceNum(ticker.r2),
      macdLine: null,
      macdSignal: null,
      macdHist: null,
    };
  }

  /* ── Mini RSI Gauge ───────────────────────────────────────────────────── */
  function renderRsiGauge(rsiText, rsiNum) {
    const val = Number.isFinite(rsiNum) ? rsiNum : parsePriceNum(rsiText);
    if (!Number.isFinite(val)) {
      return `<div class="cell-sub">RSI: ${escapeHtml(rsiText || "Unavailable")}</div>`;
    }
    const pct = Math.max(2, Math.min(98, val));
    const color = val >= 70 ? "var(--red)" : (val <= 30 ? "var(--green)" : "var(--text)");
    return `
      <div class="rsi-gauge" title="RSI(14): ${val.toFixed(1)} (30 OS · 70 OB)">
        <div class="rsi-gauge-top num">
          <span style="color:${color};">${val.toFixed(1)}</span>
          <span style="color:var(--text-faint);font-weight:500;">${val >= 70 ? "OB" : val <= 30 ? "OS" : "RSI"}</span>
        </div>
        <div class="rsi-track"><span class="rsi-pin" style="left:${pct}%;"></span></div>
      </div>
    `;
  }

  /* ── Mini Sparkline / S/R Bar ─────────────────────────────────────────── */
  function renderSparkline(ticker, width = 112, height = 34) {
    const hist = Array.isArray(ticker.history) ? ticker.history.slice(-30) : [];
    const lv = getLevels(ticker);

    if (hist.length >= 5) {
      const vals = hist.map(b => b.c);
      const minV = Math.min(...vals, lv.s1 ?? Infinity);
      const maxV = Math.max(...vals, lv.r1 ?? -Infinity);
      const lo = Number.isFinite(minV) ? minV : Math.min(...vals);
      const hi = Number.isFinite(maxV) ? maxV : Math.max(...vals);
      const span = Math.max(hi - lo, 1e-6);
      const padY = 4;
      const toX = i => (i / (vals.length - 1)) * width;
      const toY = v => padY + (1 - (v - lo) / span) * (height - padY * 2);

      const linePts = vals.map((v, i) => `${toX(i).toFixed(1)},${toY(v).toFixed(1)}`).join(" ");
      const up = vals[vals.length - 1] >= vals[0];
      const stroke = up ? "var(--green)" : "var(--red)";
      const fill = up ? "rgba(5,150,105,0.14)" : "rgba(220,38,38,0.12)";
      const areaPts = `0,${height} ${linePts} ${width},${height}`;

      const s1Line = Number.isFinite(lv.s1)
        ? `<line x1="0" y1="${toY(lv.s1).toFixed(1)}" x2="${width}" y2="${toY(lv.s1).toFixed(1)}" stroke="var(--green)" stroke-width="1" stroke-dasharray="2 2" opacity="0.55"/>`
        : "";
      const r1Line = Number.isFinite(lv.r1)
        ? `<line x1="0" y1="${toY(lv.r1).toFixed(1)}" x2="${width}" y2="${toY(lv.r1).toFixed(1)}" stroke="var(--red)" stroke-width="1" stroke-dasharray="2 2" opacity="0.55"/>`
        : "";

      return `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true">
        ${s1Line}${r1Line}
        <polygon points="${areaPts}" fill="${fill}"/>
        <polyline points="${linePts}" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>
      </svg>`;
    }

    if (ticker.markerPct === null || ticker.markerPct === undefined) {
      return `<span class="badge badge-purple" style="font-size:10px;">Tracks QQQ</span>`;
    }
    const p = Math.max(4, Math.min(96, ticker.markerPct));
    return `
      <div style="width:${width}px;" title="Spot relative to S2–R2 range">
        <div style="position:relative;height:6px;border-radius:999px;background:linear-gradient(90deg,var(--green-border),var(--border-strong),var(--red-border));">
          <span style="position:absolute;top:50%;left:${p}%;width:9px;height:9px;border-radius:50%;background:var(--text);border:2px solid var(--surface);transform:translate(-50%,-50%);"></span>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:9.5px;color:var(--text-faint);margin-top:3px;">
          <span>S2</span><span>Spot</span><span>R2</span>
        </div>
      </div>
    `;
  }

  /* ── Full Interactive SVG Stock Chart (with S/R lines + SMA overlays) ── */
  function renderInteractiveChart(stageEl, tooltipEl, ticker, opts) {
    const {
      mode = "candle",
      range = 90,
      showSR = true,
      showSMA20 = true,
      showSMA50 = true,
      showSMA200 = false,
    } = opts || {};

    const allHist = Array.isArray(ticker.history) ? ticker.history : [];
    const lv = getLevels(ticker);

    if (allHist.length < 5) {
      renderPriceLadder(stageEl, tooltipEl, ticker, lv, showSMA20, showSMA50, showSMA200);
      return { hasHistory: false, barCount: 0 };
    }

    const bars = allHist.slice(-range);
    const W = 1040, H = 430, padL = 18, padR = 122, padT = 30, padB = 42;
    const rightSpace = 72; // generous empty breathing room after the latest candle
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const dataW = Math.max(120, plotW - rightSpace);

    const yVals = [];
    bars.forEach(b => {
      yVals.push(b.h, b.l);
      if (showSMA20 && Number.isFinite(b.s20)) yVals.push(b.s20);
      if (showSMA50 && Number.isFinite(b.s50)) yVals.push(b.s50);
      if (showSMA200 && Number.isFinite(b.s200)) yVals.push(b.s200);
    });
    if (showSR) {
      [lv.s2, lv.s1, lv.r1, lv.r2].forEach(v => { if (Number.isFinite(v)) yVals.push(v); });
    }
    const rawMin = Math.min(...yVals);
    const rawMax = Math.max(...yVals);
    const padVal = Math.max((rawMax - rawMin) * 0.10, rawMax * 0.014);
    const yMin = rawMin - padVal, yMax = rawMax + padVal;
    const ySpan = Math.max(yMax - yMin, 1e-6);

    const toY = v => padT + (1 - (v - yMin) / ySpan) * plotH;
    const stepX = bars.length > 1 ? dataW / (bars.length - 1) : dataW;
    const toX = i => padL + (bars.length > 1 ? i * stepX : dataW / 2);
    const axisX = W - padR;

    const lastBar = bars[bars.length - 1];
    const srLevels = [
      { key: "R2", val: lv.r2, color: "#c21f48", textCol: "#ffffff", dash: "6 4" },
      { key: "R1", val: lv.r1, color: "#c21f48", textCol: "#ffffff", dash: "4 3" },
      { key: "S1", val: lv.s1, color: "#0a7a60", textCol: "#ffffff", dash: "4 3" },
      { key: "S2", val: lv.s2, color: "#0a7a60", textCol: "#ffffff", dash: "6 4" },
    ].filter(x => Number.isFinite(x.val));

    // Build de-overlapped right-axis badges (R2/R1/S1/S2 + LAST price pill)
    const badgeDefs = [];
    if (showSR) {
      srLevels.forEach(item => badgeDefs.push({ ...item, trueY: toY(item.val), label: `${item.key} ${item.val.toFixed(2)}` }));
    }
    badgeDefs.push({
      key: "LAST",
      val: lastBar.c,
      color: "#12211f",
      textCol: "#25e9bf",
      trueY: toY(lastBar.c),
      label: `$${lastBar.c.toFixed(2)}`,
      isLast: true,
    });
    badgeDefs.sort((a, b) => a.trueY - b.trueY);
    const minBadgeGap = 24;
    const minY = padT + 11;
    const maxY = padT + plotH - 11;
    badgeDefs.forEach((b, i) => {
      b.drawY = Math.max(minY, Math.min(maxY, b.trueY));
      if (i > 0 && b.drawY - badgeDefs[i - 1].drawY < minBadgeGap) {
        b.drawY = badgeDefs[i - 1].drawY + minBadgeGap;
      }
    });
    for (let i = badgeDefs.length - 1; i >= 0; i--) {
      if (badgeDefs[i].drawY > maxY) badgeDefs[i].drawY = maxY;
      if (i < badgeDefs.length - 1 && badgeDefs[i + 1].drawY - badgeDefs[i].drawY < minBadgeGap) {
        badgeDefs[i].drawY = Math.max(minY, badgeDefs[i + 1].drawY - minBadgeGap);
      }
    }

    let gridSvg = "";
    for (let i = 0; i <= 5; i++) {
      const val = yMin + (i / 5) * ySpan;
      const y = toY(val);
      const collides = badgeDefs.some(b => Math.abs(b.drawY - y) < 17);
      gridSvg += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${axisX}" y2="${y.toFixed(1)}" stroke="var(--chart-grid)" stroke-width="1"/>`;
      if (!collides) {
        gridSvg += `<text x="${axisX + 12}" y="${(y + 4).toFixed(1)}" fill="var(--text-muted)" font-size="11.5" font-weight="500" font-family="var(--mono)">${fmtUsd(val)}</text>`;
      }
    }
    // Right-axis separator line
    gridSvg += `<line x1="${axisX}" y1="${padT}" x2="${axisX}" y2="${padT + plotH}" stroke="var(--border-strong)" stroke-width="1" opacity="0.65"/>`;

    let xAxisSvg = "";
    const labelIdx = [0, 0.25, 0.5, 0.75, 1].map(f => Math.round(f * (bars.length - 1)));
    [...new Set(labelIdx)].forEach(i => {
      const d = bars[i].d || "";
      const label = d.length >= 10 ? d.slice(5) : d;
      const x = toX(i);
      const anchor = i === 0 ? "start" : "middle";
      gridSvg += `<line x1="${x.toFixed(1)}" y1="${padT}" x2="${x.toFixed(1)}" y2="${padT + plotH}" stroke="var(--chart-grid)" stroke-width="1" stroke-dasharray="2 4" opacity="0.6"/>`;
      xAxisSvg += `<text x="${x.toFixed(1)}" y="${H - 14}" text-anchor="${anchor}" fill="var(--text-muted)" font-size="12" font-weight="600" font-family="var(--mono)">${escapeHtml(label)}</text>`;
    });

    let srSvg = "";
    if (showSR) {
      if (Number.isFinite(lv.r1) && Number.isFinite(lv.r2)) {
        const yTop = toY(Math.max(lv.r1, lv.r2)), yBot = toY(Math.min(lv.r1, lv.r2));
        srSvg += `<rect x="${padL}" y="${yTop.toFixed(1)}" width="${plotW}" height="${Math.max(2, yBot - yTop).toFixed(1)}" fill="rgba(194,31,72,0.06)"/>`;
      }
      if (Number.isFinite(lv.s1) && Number.isFinite(lv.s2)) {
        const yTop = toY(Math.max(lv.s1, lv.s2)), yBot = toY(Math.min(lv.s1, lv.s2));
        srSvg += `<rect x="${padL}" y="${yTop.toFixed(1)}" width="${plotW}" height="${Math.max(2, yBot - yTop).toFixed(1)}" fill="rgba(10,122,96,0.06)"/>`;
      }
      srLevels.forEach(item => {
        const y = toY(item.val);
        srSvg += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${axisX}" y2="${y.toFixed(1)}" stroke="${item.color}" stroke-width="1.35" stroke-dasharray="${item.dash}" opacity="0.85"/>`;
      });
    }

    // Spot price reference line extending cleanly through the future margin
    srSvg += `<line x1="${toX(bars.length - 1).toFixed(1)}" y1="${toY(lastBar.c).toFixed(1)}" x2="${axisX}" y2="${toY(lastBar.c).toFixed(1)}" stroke="#12211f" stroke-width="1.2" stroke-dasharray="3 3" opacity="0.55"/>`;

    // Right-axis pills with subtle leader ticks when nudged
    let badgesSvg = "";
    badgeDefs.forEach(b => {
      if (Math.abs(b.drawY - b.trueY) > 1.5) {
        badgesSvg += `<line x1="${axisX}" y1="${b.trueY.toFixed(1)}" x2="${axisX + 8}" y2="${b.drawY.toFixed(1)}" stroke="${b.color}" stroke-width="1.2" opacity="0.7"/>`;
      }
      badgesSvg += `
        <g transform="translate(${axisX + 8}, ${(b.drawY - 10.5).toFixed(1)})">
          <rect width="106" height="21" rx="5" fill="${b.color}"/>
          <text x="8" y="14.2" fill="${b.textCol}" font-size="11" font-weight="700" font-family="var(--mono)">${escapeHtml(b.label)}</text>
        </g>
      `;
    });

    function smaPath(prop, color) {
      let d = "", open = false;
      bars.forEach((b, i) => {
        if (!Number.isFinite(b[prop])) { open = false; return; }
        d += `${open ? "L" : "M"}${toX(i).toFixed(1)},${toY(b[prop]).toFixed(1)} `;
        open = true;
      });
      return d ? `<path d="${d}" fill="none" stroke="${color}" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round" opacity="0.94"/>` : "";
    }

    let smaSvg = "";
    if (showSMA20) smaSvg += smaPath("s20", "var(--sma20)");
    if (showSMA50) smaSvg += smaPath("s50", "var(--sma50)");
    if (showSMA200) smaSvg += smaPath("s200", "var(--sma200)");

    let seriesSvg = "";
    if (mode === "candle") {
      const candleW = Math.max(3.5, Math.min(10.5, stepX * 0.60));
      bars.forEach((b, i) => {
        const x = toX(i);
        const color = b.c >= b.o ? "var(--green)" : "var(--red)";
        const yHigh = toY(b.h), yLow = toY(b.l), yOpen = toY(b.o), yClose = toY(b.c);
        const bodyTop = Math.min(yOpen, yClose);
        const bodyH = Math.max(1.8, Math.abs(yClose - yOpen));
        seriesSvg += `
          <line x1="${x.toFixed(1)}" y1="${yHigh.toFixed(1)}" x2="${x.toFixed(1)}" y2="${yLow.toFixed(1)}" stroke="${color}" stroke-width="1.4"/>
          <rect x="${(x - candleW / 2).toFixed(1)}" y="${bodyTop.toFixed(1)}" width="${candleW.toFixed(1)}" height="${bodyH.toFixed(1)}" rx="1.2" fill="${color}"/>
        `;
      });
    } else {
      const pts = bars.map((b, i) => `${toX(i).toFixed(1)},${toY(b.c).toFixed(1)}`).join(" ");
      const stroke = bars[bars.length - 1].c >= bars[0].c ? "var(--green)" : "var(--red)";
      const gradId = `area-${ticker.symbol}`;
      seriesSvg = `
        <defs><linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${stroke}" stop-opacity="0.22"/><stop offset="100%" stop-color="${stroke}" stop-opacity="0.01"/></linearGradient></defs>
        <polygon points="${padL},${padT + plotH} ${pts} ${toX(bars.length - 1).toFixed(1)},${padT + plotH}" fill="url(#${gradId})"/>
        <polyline points="${pts}" fill="none" stroke="${stroke}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>
      `;
    }

    stageEl.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeHtml(ticker.symbol)} stock chart with support and resistance lines">
        ${gridSvg}${srSvg}${seriesSvg}${smaSvg}
        <circle cx="${toX(bars.length - 1).toFixed(1)}" cy="${toY(lastBar.c).toFixed(1)}" r="4.8" fill="#25e9bf" stroke="#12211f" stroke-width="2.2"/>
        ${badgesSvg}
        <line id="xhairV" x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" stroke="var(--text-muted)" stroke-width="1" stroke-dasharray="3 3" opacity="0"/>
        <line id="xhairH" x1="${padL}" y1="0" x2="${axisX}" y2="0" stroke="var(--text-muted)" stroke-width="1" stroke-dasharray="3 3" opacity="0"/>
        <circle id="xhairDot" cx="0" cy="0" r="4.5" fill="var(--text)" stroke="var(--surface)" stroke-width="2" opacity="0"/>
        ${xAxisSvg}
        <rect id="chartHit" x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="transparent" style="cursor:crosshair;"/>
      </svg>
    `;

    const svg = stageEl.querySelector("svg");
    const hit = stageEl.querySelector("#chartHit");
    const xv = stageEl.querySelector("#xhairV");
    const xh = stageEl.querySelector("#xhairH");
    const xd = stageEl.querySelector("#xhairDot");

    function updateCrosshair(clientX) {
      const rect = svg.getBoundingClientRect();
      const svgX = Math.max(padL, Math.min(padL + dataW, ((clientX - rect.left) / rect.width) * W));
      const idx = bars.length > 1 ? Math.max(0, Math.min(bars.length - 1, Math.round((svgX - padL) / stepX))) : 0;
      const b = bars[idx], cx = toX(idx), cy = toY(b.c);
      xv.setAttribute("x1", cx); xv.setAttribute("x2", cx); xv.setAttribute("opacity", "0.75");
      xh.setAttribute("y1", cy); xh.setAttribute("y2", cy); xh.setAttribute("opacity", "0.55");
      xd.setAttribute("cx", cx); xd.setAttribute("cy", cy); xd.setAttribute("opacity", "1");

      const dayChg = b.o ? ((b.c - b.o) / b.o * 100) : 0;
      const chgColor = dayChg >= 0 ? "#25e9bf" : "#fb7185";
      tooltipEl.innerHTML = `
        <div style="font-weight:700;margin-bottom:3px;">${escapeHtml(b.d)} · ${escapeHtml(ticker.symbol)}</div>
        <div class="mono">O ${fmtUsd(b.o)} · H ${fmtUsd(b.h)}</div>
        <div class="mono">L ${fmtUsd(b.l)} · C <strong>${fmtUsd(b.c)}</strong> <span style="color:${chgColor};">(${dayChg >= 0 ? "+" : ""}${dayChg.toFixed(2)}%)</span></div>
        ${Number.isFinite(b.s20) ? `<div class="mono" style="opacity:0.85;">SMA20 ${fmtUsd(b.s20)}${Number.isFinite(b.s50) ? ` · SMA50 ${fmtUsd(b.s50)}` : ""}</div>` : ""}
      `;
      tooltipEl.style.opacity = "1";
      const stageRect = stageEl.getBoundingClientRect();
      const tipW = tooltipEl.offsetWidth || 180;
      const relX = (cx / W) * stageRect.width;
      tooltipEl.style.left = `${relX + 16 + tipW > stageRect.width ? Math.max(8, relX - tipW - 14) : relX + 14}px`;
      tooltipEl.style.top = "14px";
    }

    function hideCrosshair() {
      xv.setAttribute("opacity", "0"); xh.setAttribute("opacity", "0"); xd.setAttribute("opacity", "0");
      tooltipEl.style.opacity = "0";
    }

    hit.addEventListener("mousemove", e => updateCrosshair(e.clientX));
    hit.addEventListener("mouseleave", hideCrosshair);
    hit.addEventListener("touchmove", e => { if (e.touches && e.touches[0]) updateCrosshair(e.touches[0].clientX); }, { passive: true });
    hit.addEventListener("touchend", hideCrosshair);

    return { hasHistory: true, barCount: bars.length };
  }

  /* ── Exact-Scale Support & Resistance Ladder Fallback ─────────────────── */
  function renderPriceLadder(stageEl, tooltipEl, ticker, lv, showSMA20, showSMA50, showSMA200) {
    const items = [];
    if (Number.isFinite(lv.r2)) items.push({ label: "Resistance R2", val: lv.r2, color: "var(--red)", dash: "6 4" });
    if (Number.isFinite(lv.r1)) items.push({ label: "Resistance R1", val: lv.r1, color: "var(--red)", dash: "4 3" });
    if (Number.isFinite(lv.spot)) items.push({ label: "Spot Price", val: lv.spot, color: "var(--primary)", solid: true });
    if (Number.isFinite(lv.s1)) items.push({ label: "Support S1", val: lv.s1, color: "var(--green)", dash: "4 3" });
    if (Number.isFinite(lv.s2)) items.push({ label: "Support S2", val: lv.s2, color: "var(--green)", dash: "6 4" });
    if (showSMA20 && Number.isFinite(lv.sma20)) items.push({ label: "20-day SMA", val: lv.sma20, color: "var(--sma20)", dash: "2 3" });
    if (showSMA50 && Number.isFinite(lv.sma50)) items.push({ label: "50-day SMA", val: lv.sma50, color: "var(--sma50)", dash: "2 3" });
    if (showSMA200 && Number.isFinite(lv.sma200)) items.push({ label: "200-day SMA", val: lv.sma200, color: "var(--sma200)", dash: "2 3" });

    tooltipEl.style.opacity = "0";
    if (!items.length) {
      stageEl.innerHTML = `<div class="empty-state" style="margin:24px 0;"><strong>No direct numeric price ladder for ${escapeHtml(ticker.symbol)}.</strong><br/>View <a href="ticker.html?s=QQQ" style="color:var(--primary-text);font-weight:600;text-decoration:underline;">QQQ Chart &amp; Levels →</a> for underlying support &amp; resistance.</div>`;
      return;
    }

    const W = 980, H = 340, padL = 138, padR = 110, padT = 26, padB = 26;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const vals = items.map(i => i.val);
    const minV = Math.min(...vals), maxV = Math.max(...vals);
    const padVal = Math.max((maxV - minV) * 0.14, maxV * 0.02);
    const yMin = minV - padVal, yMax = maxV + padVal;
    const toY = v => padT + (1 - (v - yMin) / Math.max(yMax - yMin, 1e-6)) * plotH;

    let zones = "";
    if (Number.isFinite(lv.r1) && Number.isFinite(lv.r2)) {
      zones += `<rect x="${padL}" y="${toY(Math.max(lv.r1, lv.r2))}" width="${plotW}" height="${Math.max(3, toY(Math.min(lv.r1, lv.r2)) - toY(Math.max(lv.r1, lv.r2)))}" rx="4" fill="rgba(220,38,38,0.08)"/>`;
    }
    if (Number.isFinite(lv.s1) && Number.isFinite(lv.s2)) {
      zones += `<rect x="${padL}" y="${toY(Math.max(lv.s1, lv.s2))}" width="${plotW}" height="${Math.max(3, toY(Math.min(lv.s1, lv.s2)) - toY(Math.max(lv.s1, lv.s2)))}" rx="4" fill="rgba(5,150,105,0.08)"/>`;
    }

    items.sort((a, b) => b.val - a.val);
    let lastLabelY = -999;
    const lines = items.map(item => {
      const y = toY(item.val), labelY = Math.max(lastLabelY + 18, y); lastLabelY = labelY;
      const pct = Number.isFinite(lv.spot) && lv.spot > 0 && !item.solid
        ? `${((item.val - lv.spot) / lv.spot * 100 >= 0 ? "+" : "")}${((item.val - lv.spot) / lv.spot * 100).toFixed(1)}%` : "SPOT";
      return `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="${item.color}" stroke-width="${item.solid ? 2.6 : 1.5}" ${item.dash ? `stroke-dasharray="${item.dash}"` : ""}/>
        <text x="${padL - 10}" y="${(labelY + 4).toFixed(1)}" text-anchor="end" fill="${item.color}" font-size="11.5" font-weight="${item.solid ? 700 : 600}">${escapeHtml(item.label)}</text>
        <g transform="translate(${W - padR + 8}, ${(labelY - 10).toFixed(1)})">
          <rect width="94" height="20" rx="5" fill="${item.solid ? "var(--primary)" : "var(--bg-subtle)"}" stroke="${item.color}" stroke-width="1"/>
          <text x="8" y="13.5" fill="${item.solid ? "#fff" : "var(--text)"}" font-size="10.5" font-weight="600" font-family="var(--mono)">${fmtUsd(item.val)} · ${pct}</text>
        </g>`;
    }).join("");

    stageEl.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeHtml(ticker.symbol)} price ladder"><rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" rx="8" fill="var(--bg-subtle)" opacity="0.45"/>${zones}${lines}</svg>`;
  }

  /* ── Investly-Style Gradient Risk / Momentum Meter ────────────────────── */
  function renderRiskMeter(title, badgeText, badgeBg, badgeColor, pct) {
    const clamped = Math.max(4, Math.min(96, Number.isFinite(pct) ? pct : 50));
    return `
      <div class="risk-meter-card">
        <div class="risk-meter-top">
          <span class="risk-meter-label">${escapeHtml(title)}</span>
          <span class="risk-meter-pill" style="background:${badgeBg};color:${badgeColor};">${escapeHtml(badgeText)}</span>
        </div>
        <div class="risk-meter-bar"><span class="risk-meter-pin" style="left:${clamped}%;"></span></div>
        <div class="risk-meter-scale"><span>Oversold / Low</span><span>Neutral</span><span>Overbought / High</span></div>
      </div>
    `;
  }

  /* ── Aethel / Investment SVG Bias Donut Chart ─────────────────────────── */
  function renderBiasDonut(tickers) {
    const total = Math.max(1, tickers.length);
    const bull = tickers.filter(t => t.biasGroup === "Bullish").length;
    const neut = tickers.filter(t => t.biasGroup === "Neutral").length;
    const bear = tickers.filter(t => t.biasGroup === "Bearish").length;
    const segs = [
      { label: "Bullish", count: bull, color: "#25e9bf" },
      { label: "Neutral / ±3x", count: neut, color: "#3c94e7" },
      { label: "Bearish", count: bear, color: "#c21f48" },
    ];
    const r = 52, c = 2 * Math.PI * r;
    let offset = 0;
    const circles = segs.map(s => {
      const len = (s.count / total) * c;
      const svg = `<circle cx="70" cy="70" r="${r}" fill="none" stroke="${s.color}" stroke-width="16" stroke-dasharray="${len.toFixed(1)} ${(c - len).toFixed(1)}" stroke-dashoffset="${(-offset).toFixed(1)}" stroke-linecap="butt"/>`;
      offset += len;
      return svg;
    }).join("");
    const legend = segs.map(s => `
      <div class="donut-legend-row">
        <span class="donut-legend-left"><span class="donut-swatch" style="background:${s.color};"></span>${s.label}</span>
        <span class="mono" style="font-weight:700;">${s.count} <span style="color:var(--text-faint);font-weight:500;">(${Math.round(s.count / total * 100)}%)</span></span>
      </div>
    `).join("");
    return `
      <div class="donut-wrap">
        <svg width="140" height="140" viewBox="0 0 140 140" role="img" aria-label="Watchlist bias allocation donut chart" style="flex-shrink:0;">
          <g transform="rotate(-90 70 70)">
            <circle cx="70" cy="70" r="${r}" fill="none" stroke="var(--bg-subtle)" stroke-width="16"/>
            ${circles}
          </g>
          <text x="70" y="66" text-anchor="middle" fill="var(--text)" font-size="24" font-weight="800" font-family="var(--font)">${tickers.length}</text>
          <text x="70" y="83" text-anchor="middle" fill="var(--text-muted)" font-size="10.5" font-weight="600" letter-spacing="0.06em">TICKERS</text>
        </svg>
        <div class="donut-legend">${legend}</div>
      </div>
    `;
  }

  /* ── Social Media PNG Card Exporter (Pure Canvas, 2x Retina, Offline) ── */
  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function wrapCanvasLines(ctx, text, maxW) {
    const words = String(text || "").split(/\s+/).filter(Boolean);
    const lines = [];
    let line = "";
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width <= maxW) {
        line = test;
      } else {
        if (line) lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
    return lines.length ? lines : [""];
  }

  function drawPill(ctx, text, x, y, bg, fg, border, font) {
    ctx.font = font || "700 13px Inter, -apple-system, Segoe UI, sans-serif";
    const padX = 12;
    const h = 28;
    const w = ctx.measureText(text).width + padX * 2;
    roundRectPath(ctx, x, y, w, h, 14);
    ctx.fillStyle = bg;
    ctx.fill();
    if (border) {
      ctx.strokeStyle = border;
      ctx.lineWidth = 1.25;
      ctx.stroke();
    }
    ctx.fillStyle = fg;
    ctx.textBaseline = "middle";
    ctx.fillText(text, x + padX, y + h / 2 + 0.5);
    return w;
  }

  function drawFitText(ctx, text, x, y, maxW, fontFamily, startPx, minPx, weight) {
    let s = String(text || "—");
    let fs = startPx;
    ctx.font = `${weight || 800} ${fs}px ${fontFamily}`;
    while (fs > minPx && ctx.measureText(s).width > maxW) {
      fs -= 0.5;
      ctx.font = `${weight || 800} ${fs}px ${fontFamily}`;
    }
    if (ctx.measureText(s).width > maxW) {
      while (s.length > 1 && ctx.measureText(s + "…").width > maxW) s = s.slice(0, -1);
      s += "…";
    }
    ctx.fillText(s, x, y);
  }

  function triggerCanvasPng(canvas, filename) {
    canvas.toBlob((blob) => {
      if (!blob) {
        showToast("Could not export image.");
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast(`Saved ${filename}`);
    }, "image/png");
  }

  function downloadValuationCardPng(item, asOf) {
    if (!item) return;
    const isUnder = item.status === "Undervalued";
    const W = 1200;
    const pad = 40;
    const innerW = W - pad * 2;
    const labelColW = 200;
    const textColW = innerW - labelColW - 44;
    const bodyFont = "500 18px Inter, -apple-system, Segoe UI, sans-serif";
    const monoFont = "600 16.5px 'JetBrains Mono', ui-monospace, Menlo, monospace";

    const crMatch = String(item.catalystRisk || "").match(/Catalyst:\s*([\s\S]*?)\s*Risk:\s*([\s\S]*)$/i);
    const rows = [
      { label: "PRICE, CAP & CATALYST", text: item.priceCapCatalyst, font: bodyFont },
      { label: "FUNDAMENTALS", text: item.fundamentals, font: bodyFont },
      { label: "MULTIPLES", text: item.multiples, font: monoFont },
      { label: "FAIR VALUE", text: item.fairValue, font: bodyFont },
    ];
    if (crMatch) {
      rows.push({ label: "CATALYST", text: crMatch[1].trim(), pillBg: "rgba(37,233,191,0.22)", pillFg: "#0a7a60", pillBd: "rgba(10,122,96,0.34)", font: bodyFont });
      rows.push({ label: "RISK", text: crMatch[2].trim(), pillBg: "rgba(194,31,72,0.10)", pillFg: "#c21f48", pillBd: "rgba(194,31,72,0.30)", font: bodyFont });
    } else {
      rows.push({ label: "CATALYST / RISK", text: item.catalystRisk, font: bodyFont });
    }

    // Measure height on scratch context
    const mCanvas = document.createElement("canvas");
    const mCtx = mCanvas.getContext("2d");
    const rowLayouts = rows.map(r => {
      mCtx.font = r.font;
      const lines = wrapCanvasLines(mCtx, r.text, textColW);
      const lineH = r.font === monoFont ? 25 : 27;
      const h = Math.max(58, lines.length * lineH + 28);
      return { ...r, lines, lineH, h };
    });

    const topBarH = 68;
    const headStripH = 114;
    const tableH = rowLayouts.reduce((s, r) => s + r.h, 0);
    const footerH = 62;
    const H = topBarH + 24 + headStripH + tableH + 24 + footerH;

    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = W * scale;
    canvas.height = H * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);

    // Background (#f4fafa)
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);

    // Branded Header & Footer
    const dateOnly = formatUtcDateOnly(asOf || (_cachedData && _cachedData.meta && _cachedData.meta.updatedAtUtc) || Date.now()) || "Dec 24, 2026";
    drawBrandHeaderFooter(ctx, W, H, pad, "MarketLens · Valuation & Fundamentals", dateOnly);

    // Main Card Container
    const cardY = topBarH + 24;
    const cardH = headStripH + tableH;
    roundRectPath(ctx, pad, cardY, innerW, cardH, 16);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.strokeStyle = "#d2e2e0";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Clip card corners cleanly
    ctx.save();
    roundRectPath(ctx, pad, cardY, innerW, cardH, 16);
    ctx.clip();

    // Warm #e8e2c0 tint header strip
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(pad, cardY, innerW, headStripH);
    ctx.fillStyle = "#d2e2e0";
    ctx.fillRect(pad, cardY + headStripH - 1, innerW, 1);

    // Left accent bar
    ctx.fillStyle = isUnder ? "#0a7a60" : "#c21f48";
    ctx.fillRect(pad, cardY, 6, cardH);

    // Rank + Company Name + Pills (row 1 left, KPIs row 1 right; guard against long text overlap)
    const titleX = pad + 26;
    ctx.fillStyle = "#556e6b";
    ctx.font = "700 15px 'JetBrains Mono', ui-monospace, Menlo, monospace";
    ctx.fillText(`#${item.rank}`, titleX, cardY + 36);

    const kpis = [
      { lbl: "IMPLIED MOVE", val: item.upsideShort || "—", col: isUnder ? "#0a7a60" : "#c21f48" },
      { lbl: "MARKET CAP", val: item.capShort || "—", col: "#12211f" },
      { lbl: "PRICE", val: item.priceShort || "—", col: "#12211f" },
    ];
    let rx = W - pad - 24;
    const kpiPositions = [];
    for (const k of kpis) {
      ctx.font = "800 15.5px 'JetBrains Mono', ui-monospace, Menlo, monospace";
      const vw = ctx.measureText(k.val).width;
      ctx.font = "700 10.5px Inter, -apple-system, Segoe UI, sans-serif";
      const lw = ctx.measureText(k.lbl).width;
      const colW = Math.max(vw, lw);
      kpiPositions.push({ ...k, rx, vw, lw });
      rx -= colW + 24;
    }
    const maxTitleW = Math.max(240, rx - (titleX + 34) - 16);
    ctx.fillStyle = "#12211f";
    let titleSize = 27;
    ctx.font = `800 ${titleSize}px Inter, -apple-system, Segoe UI, sans-serif`;
    while (titleSize > 19 && ctx.measureText(item.name).width > maxTitleW) {
      titleSize -= 1;
      ctx.font = `800 ${titleSize}px Inter, -apple-system, Segoe UI, sans-serif`;
    }
    ctx.fillText(item.name, titleX + 34, cardY + 37);

    let px = titleX;
    const pillY = cardY + 66;
    px += drawPill(ctx, item.symbol, px, pillY, "#e7f0ef", "#12211f", "#b6cbc8", "700 13.5px 'JetBrains Mono', ui-monospace, Menlo, monospace") + 10;
    px += drawPill(ctx, item.moat || "Wide Moat", px, pillY, "rgba(60,148,231,0.14)", "#1c6ec0", "rgba(60,148,231,0.38)", "700 13px Inter, -apple-system, Segoe UI, sans-serif") + 10;
    drawPill(
      ctx,
      item.status,
      px,
      pillY,
      isUnder ? "rgba(37,233,191,0.22)" : "rgba(194,31,72,0.10)",
      isUnder ? "#0a7a60" : "#c21f48",
      isUnder ? "rgba(10,122,96,0.34)" : "rgba(194,31,72,0.30)",
      "700 13px Inter, -apple-system, Segoe UI, sans-serif"
    );

    // Right-aligned KPI Trio cleanly (with auto-fit guard)
    for (const k of kpiPositions) {
      ctx.fillStyle = "#556e6b";
      ctx.font = "700 10.5px Inter, -apple-system, Segoe UI, sans-serif";
      ctx.fillText(k.lbl, k.rx - k.lw, cardY + 34);
      ctx.fillStyle = k.col;
      drawFitText(ctx, k.val, k.rx - k.vw, cardY + 60, Math.min(k.vw + 2, 340), "'JetBrains Mono', ui-monospace, Menlo, monospace", 15.5, 11, 800);
    }

    // 2-Column Striped Detail Rows
    let curY = cardY + headStripH;
    rowLayouts.forEach((r, idx) => {
      if (idx % 2 === 1) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(pad + 6, curY, innerW - 6, r.h);
      }
      if (idx > 0) {
        ctx.fillStyle = "#d2e2e0";
        ctx.fillRect(pad + 6, curY, innerW - 6, 1);
      }
      if (r.pillBg) {
        drawPill(ctx, r.label, pad + 26, curY + 15, r.pillBg, r.pillFg, r.pillBd, "700 12.5px Inter, -apple-system, Segoe UI, sans-serif");
      } else {
        ctx.fillStyle = "#556e6b";
        ctx.font = "700 12.5px Inter, -apple-system, Segoe UI, sans-serif";
        ctx.textBaseline = "top";
        const lblLines = wrapCanvasLines(ctx, r.label, labelColW - 24);
        lblLines.forEach((ll, li) => ctx.fillText(ll, pad + 26, curY + 18 + li * 17));
      }

      ctx.fillStyle = "#2e4542";
      ctx.font = r.font;
      ctx.textBaseline = "top";
      r.lines.forEach((ln, li) => {
        ctx.fillText(ln, pad + labelColW + 24, curY + 15 + li * r.lineH);
      });
      curY += r.h;
    });

    ctx.restore();

    triggerCanvasPng(canvas, `MarketLens-${item.symbol}-${item.status}.png`);
  }

  function downloadAnalysisCardPng(ha, meta, ic) {
    if (!ha) return;
    const W = 1200;
    const pad = 44;
    const innerW = W - pad * 2;

    const mCanvas = document.createElement("canvas");
    const mCtx = mCanvas.getContext("2d");

    mCtx.font = "800 32px Inter, -apple-system, Segoe UI, sans-serif";
    const headLines = wrapCanvasLines(mCtx, ha.headline || "Hourly Market Analysis", innerW - 56);

    mCtx.font = "500 19px Inter, -apple-system, Segoe UI, sans-serif";
    const sumLines = wrapCanvasLines(mCtx, ha.summary || "", innerW - 56);

    const bullets = (ha.takeaways || []).slice(0, 5);
    mCtx.font = "500 17.5px Inter, -apple-system, Segoe UI, sans-serif";
    const bulletLayouts = bullets.map(b => wrapCanvasLines(mCtx, b, innerW - 84));

    const dateLabel = formatUtcDateOnly(ha.updatedAtUtc || (meta && meta.analysisUpdatedAtUtc) || Date.now());
    const topBarH = 68;
    const kpiRowH = 92;
    const footerH = 62;
    const heroInnerH = 56 + headLines.length * 40 + 18 + sumLines.length * 29 + 26 + bulletLayouts.reduce((s, bl) => s + bl.length * 25 + 12, 0) + 22;
    const H = topBarH + 28 + heroInnerH + 20 + kpiRowH + 28 + footerH;

    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = W * scale;
    canvas.height = H * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);

    // Branded Header & Footer
    drawBrandHeaderFooter(ctx, W, H, pad, "MarketLens · Market Analysis", dateLabel);

    // Hero card
    const cardY = topBarH + 28;
    roundRectPath(ctx, pad, cardY, innerW, heroInnerH, 16);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.strokeStyle = "#d2e2e0";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.save();
    roundRectPath(ctx, pad, cardY, innerW, heroInnerH, 16);
    ctx.clip();
    ctx.fillStyle = "#25e9bf";
    ctx.fillRect(pad, cardY, 7, heroInnerH);
    ctx.restore();

    let px = pad + 28;
    px += drawPill(ctx, "MARKET BRIEF", px, cardY + 20, "rgba(60,148,231,0.14)", "#1c6ec0", "rgba(60,148,231,0.36)", "700 12.5px Inter, -apple-system, Segoe UI, sans-serif") + 10;
    px += drawPill(ctx, ha.sentiment || "Mixed", px, cardY + 20, "#e8e2c0", "#12211f", "rgba(182,169,108,0.5)", "700 12.5px Inter, -apple-system, Segoe UI, sans-serif") + 10;
    drawPill(ctx, ha.sessionStatus || "Live", px, cardY + 20, "#e7f0ef", "#2e4542", "#d2e2e0", "700 12.5px Inter, -apple-system, Segoe UI, sans-serif");

    let cy = cardY + 64;
    ctx.fillStyle = "#12211f";
    ctx.font = "800 32px Inter, -apple-system, Segoe UI, sans-serif";
    ctx.textBaseline = "top";
    headLines.forEach(ln => { ctx.fillText(ln, pad + 28, cy); cy += 40; });
    cy += 12;

    ctx.fillStyle = "#2e4542";
    ctx.font = "500 19px Inter, -apple-system, Segoe UI, sans-serif";
    sumLines.forEach(ln => { ctx.fillText(ln, pad + 28, cy); cy += 29; });
    cy += 20;

    ctx.fillStyle = "#556e6b";
    ctx.font = "500 17.5px Inter, -apple-system, Segoe UI, sans-serif";
    bulletLayouts.forEach(bl => {
      ctx.fillStyle = "#0a7a60";
      ctx.beginPath();
      ctx.arc(pad + 36, cy + 10, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#12211f";
      bl.forEach(ln => { ctx.fillText(ln, pad + 52, cy); cy += 25; });
      cy += 12;
    });

    // Bottom 5 crisp KPI cards (prevents VIX + Brent combining & overflowing)
    const kpis = [
      { lbl: "S&P 500", val: (ic && ic.sp500) || "—" },
      { lbl: "NASDAQ", val: (ic && ic.nasdaq) || "—" },
      { lbl: "10Y YIELD", val: ha.yield10y || (ic && ic.yield10y) || "—" },
      { lbl: "VIX", val: (ic && ic.vix) || "—" },
      { lbl: "BRENT CRUDE", val: ha.brent || (ic && ic.brent) || "—" },
    ];
    const gap = 12;
    const kw = (innerW - gap * (kpis.length - 1)) / kpis.length;
    const ky = cardY + heroInnerH + 20;
    kpis.forEach((k, i) => {
      const kx = pad + i * (kw + gap);
      roundRectPath(ctx, kx, ky, kw, kpiRowH, 12);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = "#d2e2e0";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = "#556e6b";
      ctx.font = "700 11.5px Inter, -apple-system, Segoe UI, sans-serif";
      ctx.textBaseline = "top";
      ctx.fillText(k.lbl, kx + 15, ky + 20);
      ctx.fillStyle = "#12211f";
      drawFitText(ctx, k.val, kx + 15, ky + 46, kw - 30, "'JetBrains Mono', ui-monospace, Menlo, monospace", 17.5, 11.5, 800);
    });

    const dateTag = (ha.updatedAtUtc || new Date().toISOString()).slice(0, 10);
    triggerCanvasPng(canvas, `MarketLens-Analysis-${dateTag}.png`);
  }

  function badgeColorsForClass(cls) {
    if (cls === "badge-red") return { bg: "rgba(194,31,72,0.10)", fg: "#c21f48", bd: "rgba(194,31,72,0.30)" };
    if (cls === "badge-green") return { bg: "rgba(37,233,191,0.22)", fg: "#0a7a60", bd: "rgba(10,122,96,0.34)" };
    if (cls === "badge-purple" || cls === "badge-blue") return { bg: "rgba(60,148,231,0.14)", fg: "#1c6ec0", bd: "rgba(60,148,231,0.36)" };
    if (cls === "badge-amber") return { bg: "#e8e2c0", fg: "#12211f", bd: "rgba(182,169,108,0.50)" };
    return { bg: "#e7f0ef", fg: "#556e6b", bd: "#c5d6d4" };
  }

  function downloadWeekSchedulePng(weekCalendar, asOfLabel, meta) {
    const rows = Array.isArray(weekCalendar) ? weekCalendar : [];
    if (!rows.length) { showToast("No schedule rows available."); return; }
    const W = 1200;
    const pad = 40;
    const innerW = W - pad * 2;
    const dayColW = 225;
    const impactColW = 140;
    const eventColW = innerW - dayColW - impactColW - 44;

    const mCtx = document.createElement("canvas").getContext("2d");
    const layouts = rows.map(r => {
      mCtx.font = "700 17.5px Inter, -apple-system, Segoe UI, sans-serif";
      const evLines = wrapCanvasLines(mCtx, r.event || "", eventColW);
      mCtx.font = "500 15.5px Inter, -apple-system, Segoe UI, sans-serif";
      const noteLines = r.note ? wrapCanvasLines(mCtx, r.note, eventColW) : [];
      const h = Math.max(66, evLines.length * 24 + (noteLines.length ? 6 + noteLines.length * 22 : 0) + 28);
      return { ...r, evLines, noteLines, h };
    });

    const topBarH = 68;
    const cardHeadH = 62;
    const tblHeadH = 44;
    const bodyH = layouts.reduce((s, r) => s + r.h, 0);
    const footerH = 62;
    const H = topBarH + 24 + cardHeadH + tblHeadH + bodyH + 24 + footerH;

    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = W * scale;
    canvas.height = H * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);

    const dateTxt = formatUtcDateOnly((meta && (meta.analysisUpdatedAtUtc || meta.newsUpdatedAtUtc || meta.updatedAtUtc)) || Date.now());
    drawBrandHeaderFooter(ctx, W, H, pad, "MarketLens · Weekly Market Schedule", dateTxt);

    // Card container
    const cardY = topBarH + 24;
    const cardH = cardHeadH + tblHeadH + bodyH;
    roundRectPath(ctx, pad, cardY, innerW, cardH, 16);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.strokeStyle = "#d2e2e0";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.save();
    roundRectPath(ctx, pad, cardY, innerW, cardH, 16);
    ctx.clip();

    // Card title row
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(pad, cardY, innerW, cardHeadH);
    ctx.fillStyle = "#12211f";
    ctx.font = "800 20px Inter, -apple-system, Segoe UI, sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillText(asOfLabel || "CURRENT WEEK SCHEDULE (SUN–SAT)", pad + 24, cardY + cardHeadH / 2);
    const etTxt = "CST = ET − 1 HR";
    ctx.font = "700 12.5px 'JetBrains Mono', ui-monospace, Menlo, monospace";
    ctx.fillStyle = "#556e6b";
    ctx.fillText(etTxt, W - pad - 24 - ctx.measureText(etTxt).width, cardY + cardHeadH / 2);

    // Table header
    const thY = cardY + cardHeadH;
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(pad, thY, innerW, tblHeadH);
    ctx.fillStyle = "#d2e2e0";
    ctx.fillRect(pad, thY, innerW, 1);
    ctx.fillRect(pad, thY + tblHeadH - 1, innerW, 1);
    ctx.fillStyle = "#12211f";
    ctx.font = "700 12.5px Inter, -apple-system, Segoe UI, sans-serif";
    ctx.fillText("DAY", pad + 24, thY + tblHeadH / 2);
    ctx.fillText("IMPACT", pad + dayColW + 12, thY + tblHeadH / 2);
    ctx.fillText("EVENT & TRADING NOTE", pad + dayColW + impactColW + 22, thY + tblHeadH / 2);

    // Rows
    let curY = thY + tblHeadH;
    layouts.forEach((r, idx) => {
      if (idx % 2 === 1) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(pad, curY, innerW, r.h);
      }
      if (idx > 0) {
        ctx.fillStyle = "#d2e2e0";
        ctx.fillRect(pad, curY, innerW, 1);
      }
      ctx.fillStyle = "#12211f";
      ctx.font = "700 16px Inter, -apple-system, Segoe UI, sans-serif";
      ctx.textBaseline = "top";
      ctx.fillText(r.day || "", pad + 24, curY + 18);

      const bc = badgeColorsForClass(r.impactClass);
      drawPill(ctx, r.impact || "Macro", pad + dayColW + 12, curY + 14, bc.bg, bc.fg, bc.bd, "700 12.5px Inter, -apple-system, Segoe UI, sans-serif");

      let ty = curY + 15;
      ctx.fillStyle = "#12211f";
      ctx.font = "700 17.5px Inter, -apple-system, Segoe UI, sans-serif";
      r.evLines.forEach(ln => { ctx.fillText(ln, pad + dayColW + impactColW + 22, ty); ty += 24; });
      if (r.noteLines.length) {
        ty += 4;
        ctx.fillStyle = "#556e6b";
        ctx.font = "500 15.5px Inter, -apple-system, Segoe UI, sans-serif";
        r.noteLines.forEach(ln => { ctx.fillText(ln, pad + dayColW + impactColW + 22, ty); ty += 22; });
      }
      curY += r.h;
    });
    ctx.restore();

    triggerCanvasPng(canvas, "MarketLens-Week-Schedule.png");
  }

  function layoutChipRows(ctx, items, maxW, font, gapX, gapY) {
    ctx.font = font;
    const rows = [];
    let cur = [];
    let x = 0;
    for (const label of (items || [])) {
      const w = ctx.measureText(label).width + 26;
      if (cur.length && x + w > maxW) {
        rows.push(cur);
        cur = [];
        x = 0;
      }
      cur.push({ label, w });
      x += w + gapX;
    }
    if (cur.length) rows.push(cur);
    return { rows, height: Math.max(30, rows.length * 30 + Math.max(0, rows.length - 1) * gapY) };
  }

  function downloadRebalancingPng(rb, meta) {
    if (!rb) { showToast("No rebalancing data available."); return; }
    const W = 1200;
    const pad = 40;
    const innerW = W - pad * 2;
    const idxColW = 190;
    const chipColW = (innerW - idxColW - 60) / 2;
    const chipFont = "700 13.5px Inter, -apple-system, Segoe UI, sans-serif";
    const mCtx = document.createElement("canvas").getContext("2d");

    const rows = [
      { index: "S&P 500", adds: rb.sp500Adds || [], dels: rb.sp500Deletes || [] },
      { index: "Nasdaq-100", adds: rb.ndxAdds || [], dels: rb.ndxDeletes || [] },
    ].map(r => {
      const addLay = layoutChipRows(mCtx, r.adds, chipColW, chipFont, 10, 10);
      const delLay = layoutChipRows(mCtx, r.dels, chipColW, chipFont, 10, 10);
      const h = Math.max(addLay.height, delLay.height) + 44;
      return { ...r, addLay, delLay, h };
    });

    const topBarH = 68;
    const cardHeadH = 68;
    const tblHeadH = 46;
    const bodyH = rows.reduce((s, r) => s + r.h, 0);
    const footerH = 62;
    const H = topBarH + 24 + cardHeadH + tblHeadH + bodyH + 24 + footerH;

    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = W * scale;
    canvas.height = H * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);

    const dateTxt = formatUtcDateOnly((meta && (meta.analysisUpdatedAtUtc || meta.newsUpdatedAtUtc || meta.updatedAtUtc)) || Date.now());
    drawBrandHeaderFooter(ctx, W, H, pad, "MarketLens · Index Rebalancing", dateTxt);

    // Card
    const cardY = topBarH + 24;
    const cardH = cardHeadH + tblHeadH + bodyH;
    roundRectPath(ctx, pad, cardY, innerW, cardH, 16);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.strokeStyle = "#d2e2e0";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.save();
    roundRectPath(ctx, pad, cardY, innerW, cardH, 16);
    ctx.clip();

    ctx.fillStyle = "#12211f";
    ctx.font = "800 22px Inter, -apple-system, Segoe UI, sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillText("INDEX REBALANCING", pad + 26, cardY + cardHeadH / 2);
    const effTxt = (rb.effective || "").toUpperCase();
    ctx.font = "700 13px 'JetBrains Mono', ui-monospace, Menlo, monospace";
    ctx.fillStyle = "#556e6b";
    ctx.fillText(effTxt, W - pad - 26 - ctx.measureText(effTxt).width, cardY + cardHeadH / 2);

    const thY = cardY + cardHeadH;
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(pad, thY, innerW, tblHeadH);
    ctx.fillStyle = "#d2e2e0";
    ctx.fillRect(pad, thY, innerW, 1);
    ctx.fillRect(pad, thY + tblHeadH - 1, innerW, 1);

    const addX = pad + idxColW + 16;
    const delX = addX + chipColW + 24;
    ctx.fillStyle = "#12211f";
    ctx.font = "700 12.5px Inter, -apple-system, Segoe UI, sans-serif";
    ctx.fillText("INDEX", pad + 26, thY + tblHeadH / 2);
    ctx.fillText("ADDED", addX, thY + tblHeadH / 2);
    ctx.fillText("DELETED", delX, thY + tblHeadH / 2);

    let curY = thY + tblHeadH;
    rows.forEach((r, idx) => {
      if (idx % 2 === 1) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(pad, curY, innerW, r.h);
      }
      if (idx > 0) {
        ctx.fillStyle = "#d2e2e0";
        ctx.fillRect(pad, curY, innerW, 1);
      }
      ctx.fillStyle = "#12211f";
      ctx.font = "800 19px Inter, -apple-system, Segoe UI, sans-serif";
      ctx.textBaseline = "top";
      ctx.fillText(r.index, pad + 26, curY + 24);

      const drawChipGrid = (lay, startX, bg, fg, bd) => {
        let cy = curY + 22;
        for (const crow of lay.rows) {
          let cx = startX;
          for (const chip of crow) {
            drawPill(ctx, chip.label, cx, cy, bg, fg, bd, chipFont);
            cx += chip.w + 10;
          }
          cy += 40;
        }
      };
      drawChipGrid(r.addLay, addX, "rgba(37,233,191,0.22)", "#0a7a60", "rgba(10,122,96,0.34)");
      drawChipGrid(r.delLay, delX, "rgba(194,31,72,0.10)", "#c21f48", "rgba(194,31,72,0.30)");
      curY += r.h;
    });
    ctx.restore();

    triggerCanvasPng(canvas, "MarketLens-Index-Rebalancing.png");
  }

  function drawBrandHeaderFooter(ctx, W, H, pad, titleText, rightText) {
    const topBarH = 68;
    const footerH = 62;

    // ── Header with subtle mint→aqua gradient, geometric ribbons & dot matrix ──
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, topBarH);
    ctx.clip();

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, topBarH);
    ctx.restore();
    ctx.fillStyle = "#e5e7eb";
    ctx.fillRect(0, topBarH - 1, W, 1);

    // Minimal MarketLens emblem badge
    roundRectPath(ctx, pad, 14, 38, 38, 10);
    ctx.fillStyle = "#0f172a";
    ctx.fill();
    ctx.save();
    ctx.translate(pad + 6, 20);
    ctx.scale(0.65, 0.65);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.arc(19, 19, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(12.5, 22.5);
    ctx.lineTo(16.5, 18);
    ctx.lineTo(20, 20.5);
    ctx.lineTo(25, 14);
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(27.8, 27.8);
    ctx.lineTo(34.5, 34.5);
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = "#2563eb";
    ctx.beginPath();
    ctx.arc(25, 14, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = "#0f172a";
    ctx.font = "800 21px Inter, Roboto, -apple-system, Segoe UI, sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillText(titleText, pad + 52, 34);

    // Sleek dark date-only pill badge on the right (no clock time)
    if (rightText) {
      const dateStr = formatUtcDateOnly(rightText);
      if (dateStr) {
        ctx.font = "700 13.5px 'JetBrains Mono', ui-monospace, Menlo, monospace";
        const dw = ctx.measureText(dateStr).width;
        const bw = dw + 28;
        const bx = W - pad - bw;
        roundRectPath(ctx, bx, 18, bw, 30, 15);
        ctx.fillStyle = "#f8fafc";
        ctx.fill();
        ctx.strokeStyle = "#e5e7eb";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = "#0f172a";
        ctx.fillText(dateStr, bx + 14, 33.5);
      }
    }

    // ── Matching Designed Footer ──
    const footY = H - footerH;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, footY, W, footerH);
    ctx.clip();

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, footY, W, footerH);
    ctx.restore();
    ctx.fillStyle = "#e5e7eb";
    ctx.fillRect(0, footY, W, 1);

    ctx.fillStyle = "#475569";
    ctx.textBaseline = "middle";
    ctx.font = "600 14px Inter, Roboto, -apple-system, Segoe UI, sans-serif";
    ctx.fillText("Informational market analysis only — not financial advice.", pad, footY + footerH / 2 + 1);

    const sigTxt = "MarketLens Research";
    ctx.font = "700 12px Inter, Roboto, -apple-system, Segoe UI, sans-serif";
    const sw = ctx.measureText(sigTxt).width + 24;
    roundRectPath(ctx, W - pad - sw, footY + 18, sw, 26, 13);
    ctx.fillStyle = "#f8fafc";
    ctx.fill();
    ctx.strokeStyle = "#e5e7eb";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#0f172a";
    ctx.fillText(sigTxt, W - pad - sw + 12, footY + 31.5);
  }

  function downloadMacroFedPng(mi, meta, bySym) {
    if (!mi) { showToast("No macro backdrop data available."); return; }
    const ic = mi.indexClose || {};
    const spy = bySym && bySym.SPY, qqq = bySym && bySym.QQQ;
    const W = 1200, pad = 42, innerW = W - pad * 2;
    const mCtx = document.createElement("canvas").getContext("2d");

    mCtx.font = "500 19.5px Inter, -apple-system, Segoe UI, sans-serif";
    const bodyLines = wrapCanvasLines(mCtx, mi.fedContext || "", innerW - 56);
    const topBarH = 68, footerH = 62, kpiH = 92;
    const cardH = 74 + bodyLines.length * 30 + 30;
    const H = topBarH + 26 + kpiH + 20 + cardH + 26 + footerH;

    const scale = 2, canvas = document.createElement("canvas");
    canvas.width = W * scale; canvas.height = H * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
    const utcTxt = formatUtcLabel((meta && (meta.analysisUpdatedAtUtc || meta.newsUpdatedAtUtc || meta.updatedAtUtc)) || Date.now());
    drawBrandHeaderFooter(ctx, W, H, pad, "MarketLens · Macro & Fed Backdrop", utcTxt);

    // KPI Row
    const kpis = [
      { lbl: "S&P 500", val: ic.sp500 || (spy ? spy.price : "—") },
      { lbl: "NASDAQ", val: ic.nasdaq || (qqq ? qqq.price : "—") },
      { lbl: "VIX", val: ic.vix || "—" },
      { lbl: "10Y YIELD", val: ic.yield10y || "—" },
      { lbl: "GOLD / GLD", val: ic.goldSpot || "—" },
    ];
    const gap = 12, kw = (innerW - gap * (kpis.length - 1)) / kpis.length;
    const ky = topBarH + 26;
    kpis.forEach((k, i) => {
      const kx = pad + i * (kw + gap);
      roundRectPath(ctx, kx, ky, kw, kpiH, 12);
      ctx.fillStyle = "#ffffff"; ctx.fill();
      ctx.strokeStyle = "#d2e2e0"; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = "#556e6b";
      ctx.font = "700 11.5px Inter, -apple-system, Segoe UI, sans-serif";
      ctx.textBaseline = "top";
      ctx.fillText(k.lbl, kx + 14, ky + 18);
      ctx.fillStyle = "#12211f";
      let fs = 16.5;
      ctx.font = `800 ${fs}px 'JetBrains Mono', ui-monospace, Menlo, monospace`;
      while (fs > 12.5 && ctx.measureText(k.val).width > kw - 28) {
        fs -= 0.5;
        ctx.font = `800 ${fs}px 'JetBrains Mono', ui-monospace, Menlo, monospace`;
      }
      ctx.fillText(k.val, kx + 14, ky + 44);
    });

    // Backdrop Card
    const cy = ky + kpiH + 20;
    roundRectPath(ctx, pad, cy, innerW, cardH, 16);
    ctx.fillStyle = "#ffffff"; ctx.fill();
    ctx.strokeStyle = "#d2e2e0"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.save();
    roundRectPath(ctx, pad, cy, innerW, cardH, 16);
    ctx.clip();
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(pad, cy, innerW, 56);
    ctx.fillStyle = "#d2e2e0";
    ctx.fillRect(pad, cy + 55, innerW, 1);
    ctx.fillStyle = "#25e9bf";
    ctx.fillRect(pad, cy, 6, cardH);
    ctx.restore();

    ctx.fillStyle = "#12211f";
    ctx.font = "800 17px Inter, -apple-system, Segoe UI, sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillText("FED POLICY & INFLATION BACKDROP", pad + 26, cy + 28);
    if (ic.date) {
      ctx.font = "700 12.5px 'JetBrains Mono', ui-monospace, Menlo, monospace";
      ctx.fillStyle = "#556e6b";
      ctx.fillText(ic.date, W - pad - 24 - ctx.measureText(ic.date).width, cy + 28);
    }

    ctx.fillStyle = "#2e4542";
    ctx.font = "500 19.5px Inter, -apple-system, Segoe UI, sans-serif";
    ctx.textBaseline = "top";
    let ty = cy + 78;
    bodyLines.forEach(ln => { ctx.fillText(ln, pad + 26, ty); ty += 30; });

    triggerCanvasPng(canvas, "MarketLens-Macro-Fed-Backdrop.png");
  }

  function downloadEarningsPng(er, meta) {
    if (!er) { showToast("No earnings data available."); return; }
    const W = 1200, pad = 40, innerW = W - pad * 2;
    const mCtx = document.createElement("canvas").getContext("2d");

    const cur = er.currentWeek || [];
    const rec = er.recent || [];
    const up = er.upcoming || [];

    const curLay = cur.map(c => {
      mCtx.font = "500 15.5px Inter, -apple-system, Segoe UI, sans-serif";
      const noteL = wrapCanvasLines(mCtx, c.note || "", innerW - 440);
      return { ...c, noteL, h: Math.max(54, noteL.length * 22 + 24) };
    });
    const recLay = rec.map(r => {
      mCtx.font = "500 15.5px Inter, -apple-system, Segoe UI, sans-serif";
      const noteL = wrapCanvasLines(mCtx, r.note || "", innerW - 350);
      return { ...r, noteL, h: Math.max(54, noteL.length * 22 + 24) };
    });
    const upRowH = 48;

    const sectionHeadH = 44;
    const curBlockH = curLay.length ? sectionHeadH + curLay.reduce((s, r) => s + r.h, 0) + 18 : 0;
    const recBlockH = recLay.length ? sectionHeadH + recLay.reduce((s, r) => s + r.h, 0) + 18 : 0;
    const upBlockH = up.length ? sectionHeadH + up.length * upRowH + 10 : 0;

    const topBarH = 68, footerH = 62, cardPadTop = 58;
    const cardH = cardPadTop + curBlockH + recBlockH + upBlockH + 16;
    const H = topBarH + 24 + cardH + 24 + footerH;

    const scale = 2, canvas = document.createElement("canvas");
    canvas.width = W * scale; canvas.height = H * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
    const utcTxt = formatUtcLabel((meta && (meta.analysisUpdatedAtUtc || meta.newsUpdatedAtUtc || meta.updatedAtUtc)) || Date.now());
    drawBrandHeaderFooter(ctx, W, H, pad, "MarketLens · Earnings Calendar", utcTxt);

    const cardY = topBarH + 24;
    roundRectPath(ctx, pad, cardY, innerW, cardH, 16);
    ctx.fillStyle = "#ffffff"; ctx.fill();
    ctx.strokeStyle = "#d2e2e0"; ctx.lineWidth = 1.5; ctx.stroke();

    ctx.save();
    roundRectPath(ctx, pad, cardY, innerW, cardH, 16);
    ctx.clip();

    ctx.fillStyle = "#12211f";
    ctx.font = "800 22px Inter, -apple-system, Segoe UI, sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillText("EARNINGS CALENDAR", pad + 24, cardY + cardPadTop / 2 + 2);
    const noteRight = "Verify dates before trading";
    ctx.font = "600 12.5px 'JetBrains Mono', ui-monospace, Menlo, monospace";
    ctx.fillStyle = "#556e6b";
    ctx.fillText(noteRight, W - pad - 24 - ctx.measureText(noteRight).width, cardY + cardPadTop / 2 + 2);

    let y = cardY + cardPadTop;
    const drawSectionHeader = (title) => {
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(pad, y, innerW, sectionHeadH);
      ctx.fillStyle = "#d2e2e0";
      ctx.fillRect(pad, y, innerW, 1);
      ctx.fillRect(pad, y + sectionHeadH - 1, innerW, 1);
      ctx.fillStyle = "#12211f";
      ctx.font = "700 12.5px Inter, -apple-system, Segoe UI, sans-serif";
      ctx.textBaseline = "middle";
      ctx.fillText(title, pad + 24, y + sectionHeadH / 2);
      y += sectionHeadH;
    };

    if (curLay.length) {
      drawSectionHeader("THIS WEEK'S REPORTS");
      curLay.forEach((c, idx) => {
        if (idx % 2 === 1) { ctx.fillStyle = "#ffffff"; ctx.fillRect(pad, y, innerW, c.h); }
        if (idx > 0) { ctx.fillStyle = "#d2e2e0"; ctx.fillRect(pad, y, innerW, 1); }
        ctx.fillStyle = "#12211f"; ctx.textBaseline = "top";
        ctx.font = "700 15.5px Inter, -apple-system, Segoe UI, sans-serif";
        ctx.fillText(c.day || "", pad + 24, y + 16);
        ctx.font = "800 15.5px 'JetBrains Mono', ui-monospace, Menlo, monospace";
        ctx.fillText(`${c.symbol} · ${c.company}`, pad + 185, y + 16);
        ctx.fillStyle = "#2e4542";
        ctx.font = "500 15.5px Inter, -apple-system, Segoe UI, sans-serif";
        let ty = y + 16;
        c.noteL.forEach(ln => { ctx.fillText(ln, pad + 420, ty); ty += 22; });
        y += c.h;
      });
      y += 18;
    }

    if (recLay.length) {
      drawSectionHeader("JUST REPORTED · REACTIONS");
      recLay.forEach((r, idx) => {
        if (idx % 2 === 1) { ctx.fillStyle = "#ffffff"; ctx.fillRect(pad, y, innerW, r.h); }
        if (idx > 0) { ctx.fillStyle = "#d2e2e0"; ctx.fillRect(pad, y, innerW, 1); }
        ctx.fillStyle = "#12211f"; ctx.textBaseline = "top";
        ctx.font = "800 16px 'JetBrains Mono', ui-monospace, Menlo, monospace";
        ctx.fillText(r.symbol || "", pad + 24, y + 16);
        const pos = r.reactionClass === "chg-pos";
        drawPill(ctx, r.reaction || "—", pad + 130, y + 12, pos ? "rgba(37,233,191,0.22)" : "rgba(194,31,72,0.10)", pos ? "#0a7a60" : "#c21f48", pos ? "rgba(10,122,96,0.32)" : "rgba(194,31,72,0.30)", "700 13px 'JetBrains Mono', ui-monospace, Menlo, monospace");
        ctx.fillStyle = "#2e4542";
        ctx.font = "500 15.5px Inter, -apple-system, Segoe UI, sans-serif";
        let ty = y + 16;
        r.noteL.forEach(ln => { ctx.fillText(ln, pad + 320, ty); ty += 22; });
        y += r.h;
      });
      y += 18;
    }

    if (up.length) {
      drawSectionHeader("UPCOMING WATCHLIST EARNINGS");
      up.forEach((u, idx) => {
        if (idx % 2 === 1) { ctx.fillStyle = "#ffffff"; ctx.fillRect(pad, y, innerW, upRowH); }
        if (idx > 0) { ctx.fillStyle = "#d2e2e0"; ctx.fillRect(pad, y, innerW, 1); }
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#12211f";
        ctx.font = "800 15.5px 'JetBrains Mono', ui-monospace, Menlo, monospace";
        ctx.fillText(u.symbol || "", pad + 24, y + upRowH / 2);
        ctx.font = "600 15.5px Inter, -apple-system, Segoe UI, sans-serif";
        ctx.fillStyle = "#2e4542";
        ctx.fillText(u.company || "", pad + 125, y + upRowH / 2);
        ctx.font = "600 14.5px 'JetBrains Mono', ui-monospace, Menlo, monospace";
        ctx.fillStyle = "#12211f";
        ctx.fillText(u.window || "", pad + 560, y + upRowH / 2);
        const bc = badgeColorsForClass(u.statusClass);
        drawPill(ctx, u.status || "Est.", W - pad - 24 - (mCtx.measureText(u.status || "Est.").width + 24), y + 10, bc.bg, bc.fg, bc.bd, "700 12.5px Inter, -apple-system, Segoe UI, sans-serif");
        y += upRowH;
      });
    }

    ctx.restore();
    triggerCanvasPng(canvas, "MarketLens-Earnings-Calendar.png");
  }

  function downloadMoversPng(mv, meta) {
    if (!mv) { showToast("No movers data available."); return; }
    const W = 1200, pad = 40, innerW = W - pad * 2;
    const mCtx = document.createElement("canvas").getContext("2d");

    const mapList = (list) => (list || []).map(x => {
      mCtx.font = "500 15.5px Inter, -apple-system, Segoe UI, sans-serif";
      const noteL = wrapCanvasLines(mCtx, x.note || "", innerW - 390);
      return { ...x, noteL, h: Math.max(54, noteL.length * 22 + 24) };
    });
    const gainers = mapList(mv.gainers);
    const losers = mapList(mv.losers);
    const sectionHeadH = 44;
    const topBarH = 68, footerH = 62, cardHeadH = 60;
    const cardH = cardHeadH + (gainers.length ? sectionHeadH + gainers.reduce((s, r) => s + r.h, 0) + 14 : 0) + (losers.length ? sectionHeadH + losers.reduce((s, r) => s + r.h, 0) + 10 : 0);
    const H = topBarH + 24 + cardH + 24 + footerH;

    const scale = 2, canvas = document.createElement("canvas");
    canvas.width = W * scale; canvas.height = H * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
    const utcTxt = formatUtcLabel((meta && (meta.analysisUpdatedAtUtc || meta.newsUpdatedAtUtc || meta.updatedAtUtc)) || Date.now());
    drawBrandHeaderFooter(ctx, W, H, pad, "MarketLens · Top Movers & Losers", utcTxt);

    const cardY = topBarH + 24;
    roundRectPath(ctx, pad, cardY, innerW, cardH, 16);
    ctx.fillStyle = "#ffffff"; ctx.fill();
    ctx.strokeStyle = "#d2e2e0"; ctx.lineWidth = 1.5; ctx.stroke();

    ctx.save();
    roundRectPath(ctx, pad, cardY, innerW, cardH, 16);
    ctx.clip();

    ctx.fillStyle = "#12211f";
    ctx.font = "800 21px Inter, -apple-system, Segoe UI, sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillText("S&P 500 & NASDAQ TOP MOVERS & LOSERS", pad + 24, cardY + cardHeadH / 2);
    if (mv.sessionDate) {
      ctx.font = "700 12.5px 'JetBrains Mono', ui-monospace, Menlo, monospace";
      ctx.fillStyle = "#556e6b";
      ctx.fillText(mv.sessionDate, W - pad - 24 - ctx.measureText(mv.sessionDate).width, cardY + cardHeadH / 2);
    }

    let y = cardY + cardHeadH;
    const drawBlock = (label, list, isGain) => {
      ctx.fillStyle = isGain ? "rgba(37,233,191,0.16)" : "rgba(194,31,72,0.08)";
      ctx.fillRect(pad, y, innerW, sectionHeadH);
      ctx.fillStyle = "#d2e2e0";
      ctx.fillRect(pad, y, innerW, 1);
      ctx.fillRect(pad, y + sectionHeadH - 1, innerW, 1);
      ctx.fillStyle = isGain ? "#0a7a60" : "#c21f48";
      ctx.font = "800 13px Inter, -apple-system, Segoe UI, sans-serif";
      ctx.textBaseline = "middle";
      ctx.fillText(label, pad + 24, y + sectionHeadH / 2);
      y += sectionHeadH;

      list.forEach((x, idx) => {
        if (idx % 2 === 1) { ctx.fillStyle = "#ffffff"; ctx.fillRect(pad, y, innerW, x.h); }
        if (idx > 0) { ctx.fillStyle = "#d2e2e0"; ctx.fillRect(pad, y, innerW, 1); }
        ctx.textBaseline = "top";
        ctx.fillStyle = "#12211f";
        ctx.font = "800 16px 'JetBrains Mono', ui-monospace, Menlo, monospace";
        ctx.fillText(x.symbol || "", pad + 24, y + 16);
        drawPill(ctx, x.group || "Index", pad + 115, y + 13, "#e7f0ef", "#556e6b", "#c5d6d4", "700 12px Inter, -apple-system, Segoe UI, sans-serif");
        drawPill(ctx, x.chg || "—", pad + 235, y + 13, isGain ? "rgba(37,233,191,0.22)" : "rgba(194,31,72,0.10)", isGain ? "#0a7a60" : "#c21f48", isGain ? "rgba(10,122,96,0.34)" : "rgba(194,31,72,0.30)", "700 13px 'JetBrains Mono', ui-monospace, Menlo, monospace");
        ctx.fillStyle = "#2e4542";
        ctx.font = "500 15.5px Inter, -apple-system, Segoe UI, sans-serif";
        let ty = y + 16;
        x.noteL.forEach(ln => { ctx.fillText(ln, pad + 355, ty); ty += 22; });
        y += x.h;
      });
    };

    if (gainers.length) { drawBlock("TOP GAINERS", gainers, true); y += 14; }
    if (losers.length) { drawBlock("TOP LOSERS", losers, false); }

    ctx.restore();
    triggerCanvasPng(canvas, "MarketLens-Top-Movers.png");
  }

  function downloadChartCardPng(ticker, meta, stageEl) {
    if (!ticker || !stageEl) { showToast("Chart not ready yet."); return; }
    const svg = stageEl.querySelector("svg");
    if (!svg) { showToast("No chart SVG found."); return; }

    // Clone SVG, strip hover crosshair, and resolve CSS variables directly on DOM attributes
    // so XMLSerializer always emits valid XML (avoids breaking quotes in font-family="var(--mono)").
    const cs = getComputedStyle(document.documentElement);
    const resolveVars = (str) => String(str).replace(/var\(\s*(--[a-zA-Z0-9-]+)\s*\)/g, (_, v) => {
      const val = cs.getPropertyValue(v).trim().replace(/"/g, "'");
      if (val) return val;
      if (v === "--mono") return "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace";
      if (v === "--font") return "Inter, Roboto, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      return "#12211f";
    });
    const clone = svg.cloneNode(true);
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
    ["#xhairV", "#xhairH", "#xhairDot", "#chartHit"].forEach(sel => clone.querySelector(sel)?.remove());
    clone.querySelectorAll("*").forEach(el => {
      for (const attr of Array.from(el.attributes)) {
        if (attr.value && attr.value.includes("var(")) {
          el.setAttribute(attr.name, resolveVars(attr.value));
        }
      }
    });
    const vb = (svg.getAttribute("viewBox") || "0 0 1040 430").split(/[\s,]+/).map(Number);
    const svgW = vb[2] || 1040, svgH = vb[3] || 430;
    clone.setAttribute("width", String(svgW));
    clone.setAttribute("height", String(svgH));
    // Add crisp white canvas backdrop inside the SVG itself
    const bgRect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    bgRect.setAttribute("width", String(svgW));
    bgRect.setAttribute("height", String(svgH));
    bgRect.setAttribute("fill", cs.getPropertyValue("--surface").trim() || "#ffffff");
    clone.insertBefore(bgRect, clone.firstChild);

    const serialized = new XMLSerializer().serializeToString(clone);
    const svgDataUrl = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(serialized);

    const img = new Image();
    img.onload = () => {
      const W = 1200, pad = 40, innerW = W - pad * 2;
      const topBarH = 68, headH = 104, stripH = 78, footerH = 62;
      const chartDrawW = innerW - 40;
      const chartDrawH = Math.round(chartDrawW * (svgH / svgW));
      const cardH = headH + chartDrawH + 24 + stripH;
      const H = topBarH + 24 + cardH + 24 + footerH;

      const scale = 2, canvas = document.createElement("canvas");
      canvas.width = W * scale; canvas.height = H * scale;
      const ctx = canvas.getContext("2d");
      ctx.scale(scale, scale);

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, W, H);
      const utcTxt = formatUtcLabel((meta && (meta.analysisUpdatedAtUtc || meta.newsUpdatedAtUtc || meta.updatedAtUtc)) || Date.now());
      drawBrandHeaderFooter(ctx, W, H, pad, `MarketLens · ${ticker.symbol} Chart`, utcTxt);

      const cardY = topBarH + 24;
      roundRectPath(ctx, pad, cardY, innerW, cardH, 16);
      ctx.fillStyle = "#ffffff"; ctx.fill();
      ctx.strokeStyle = "#d2e2e0"; ctx.lineWidth = 1.5; ctx.stroke();

      ctx.save();
      roundRectPath(ctx, pad, cardY, innerW, cardH, 16);
      ctx.clip();
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(pad, cardY, innerW, headH);
      ctx.fillStyle = "#d2e2e0";
      ctx.fillRect(pad, cardY + headH - 1, innerW, 1);
      ctx.restore();

      const lv = getLevels(ticker);
      ctx.fillStyle = "#12211f";
      ctx.textBaseline = "top";
      ctx.font = "800 32px Inter, -apple-system, Segoe UI, sans-serif";
      ctx.fillText(`${ticker.symbol} · ${ticker.name}`, pad + 24, cardY + 22);
      const bc = badgeColorsForClass(ticker.badgeClass);
      drawPill(ctx, ticker.biasLabel || "—", pad + 24, cardY + 62, bc.bg, bc.fg, bc.bd, "700 13px Inter, -apple-system, Segoe UI, sans-serif");

      // Right-aligned price & 1D change
      ctx.font = "800 30px 'JetBrains Mono', ui-monospace, Menlo, monospace";
      const pw = ctx.measureText(ticker.price || "—").width;
      ctx.fillStyle = "#12211f";
      ctx.fillText(ticker.price || "—", W - pad - 24 - pw, cardY + 22);
      if (Number.isFinite(lv.chgPct)) {
        const chgTxt = `${lv.chgPct >= 0 ? "+" : ""}${lv.chgPct.toFixed(2)}% (1D)`;
        ctx.font = "700 15px 'JetBrains Mono', ui-monospace, Menlo, monospace";
        ctx.fillStyle = lv.chgPct >= 0 ? "#0a7a60" : "#c21f48";
        ctx.fillText(chgTxt, W - pad - 24 - ctx.measureText(chgTxt).width, cardY + 62);
      }

      // Draw live chart SVG
      ctx.drawImage(img, pad + 20, cardY + headH + 12, chartDrawW, chartDrawH);

      // Bottom technical strip
      const sy = cardY + headH + chartDrawH + 24;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(pad + 1, sy, innerW - 2, stripH - 1);
      ctx.fillStyle = "#d2e2e0";
      ctx.fillRect(pad, sy, innerW, 1);

      const items = [
        { lbl: "S1 / S2", val: `${ticker.s1 || "—"} / ${ticker.s2 || "—"}`, col: "#0a7a60" },
        { lbl: "R1 / R2", val: `${ticker.r1 || "—"} / ${ticker.r2 || "—"}`, col: "#c21f48" },
        { lbl: "20 / 50 / 200 SMA", val: `${ticker.sma20 || "—"} · ${ticker.sma50 || "—"} · ${ticker.sma200 || "—"}`, col: "#12211f" },
        { lbl: "RSI (14)", val: ticker.rsi || "—", col: "#1c6ec0" },
      ];
      const sw = (innerW - 48) / items.length;
      items.forEach((it, i) => {
        const ix = pad + 24 + i * sw;
        ctx.fillStyle = "#556e6b";
        ctx.font = "700 11px Inter, -apple-system, Segoe UI, sans-serif";
        ctx.fillText(it.lbl, ix, sy + 18);
        ctx.fillStyle = it.col;
        let fs = 14.5;
        ctx.font = `700 ${fs}px 'JetBrains Mono', ui-monospace, Menlo, monospace`;
        while (fs > 10.5 && ctx.measureText(it.val).width > sw - 16) {
          fs -= 0.5;
          ctx.font = `700 ${fs}px 'JetBrains Mono', ui-monospace, Menlo, monospace`;
        }
        ctx.fillText(it.val, ix, sy + 42);
      });

      triggerCanvasPng(canvas, `MarketLens-Chart-${ticker.symbol}.png`);
    };
    img.onerror = () => {
      showToast("Could not render chart image.");
    };
    img.src = svgDataUrl;
  }

  function downloadValuationSummaryPng(items, filterLabel, asOf, meta) {
    const rows = Array.isArray(items) ? items : [];
    if (!rows.length) { showToast("No valuation rows to export."); return; }
    const W = 1400, pad = 40, innerW = W - pad * 2;
    const mCtx = document.createElement("canvas").getContext("2d");

    // Generous column widths summing cleanly to innerW (1320px)
    const cols = [
      { key: "rank", title: "#", x: pad + 18, w: 38 },
      { key: "ticker", title: "TICKER", x: pad + 56, w: 184 },
      { key: "status", title: "STATUS", x: pad + 244, w: 132 },
      { key: "price", title: "PRICE / CAP", x: pad + 382, w: 158 },
      { key: "moat", title: "MOAT", x: pad + 544, w: 120 },
      { key: "pe", title: "MULTIPLES", x: pad + 668, w: 230 },
      { key: "fve", title: "FAIR VALUE", x: pad + 908, w: 204 },
      { key: "up", title: "IMPLIED UPSIDE", x: pad + 1120, w: 184 },
    ];

    const splitLines = (raw, sep) => String(raw || "—").split(sep).map(s => s.trim()).filter(Boolean);
    const uiFont = "Inter, Roboto, -apple-system, Segoe UI, sans-serif";

    const layouts = rows.map(r => {
      mCtx.font = `500 13px ${uiFont}`;
      const nameL = wrapCanvasLines(mCtx, r.name || "", cols[1].w - 10);
      const peL = splitLines(r.peShort, "·");
      const fveL = splitLines(r.fveShort, "·");
      const upL = splitLines(r.upsideShort, "/");
      const maxLines = Math.max(1 + nameL.length, 2, peL.length, fveL.length, upL.length);
      const h = Math.max(66, maxLines * 22 + 24);
      return { ...r, nameL, peL, fveL, upL, h };
    });

    const topBarH = 68, cardHeadH = 62, tblHeadH = 44, footerH = 62;
    const bodyH = layouts.reduce((s, r) => s + r.h, 0);
    const cardH = cardHeadH + tblHeadH + bodyH;
    const H = topBarH + 24 + cardH + 24 + footerH;

    const scale = 2, canvas = document.createElement("canvas");
    canvas.width = W * scale; canvas.height = H * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
    const tag = filterLabel && filterLabel !== "all" ? filterLabel : `All ${rows.length}`;
    const utcTxt = formatUtcDateOnly(asOf || (meta && meta.updatedAtUtc) || Date.now());
    drawBrandHeaderFooter(ctx, W, H, pad, `MarketLens · Valuation Comparison (${tag})`, utcTxt);

    const cardY = topBarH + 24;
    roundRectPath(ctx, pad, cardY, innerW, cardH, 16);
    ctx.fillStyle = "#ffffff"; ctx.fill();
    ctx.strokeStyle = "#d2e2e0"; ctx.lineWidth = 1.5; ctx.stroke();

    ctx.save();
    roundRectPath(ctx, pad, cardY, innerW, cardH, 16);
    ctx.clip();

    ctx.fillStyle = "#12211f";
    ctx.font = `800 20px ${uiFont}`;
    ctx.textBaseline = "middle";
    ctx.fillText("VALUATION COMPARISON SUMMARY", pad + 20, cardY + cardHeadH / 2);
    const rightNote = "MORNINGSTAR FVE VS. STREET TARGET";
    ctx.font = `700 12px ${uiFont}`;
    ctx.fillStyle = "#556e6b";
    ctx.fillText(rightNote, W - pad - 20 - ctx.measureText(rightNote).width, cardY + cardHeadH / 2);

    const thY = cardY + cardHeadH;
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(pad, thY, innerW, tblHeadH);
    ctx.fillStyle = "#d2e2e0";
    ctx.fillRect(pad, thY, innerW, 1);
    ctx.fillRect(pad, thY + tblHeadH - 1, innerW, 1);

    ctx.fillStyle = "#12211f";
    ctx.font = `700 12px ${uiFont}`;
    ctx.textBaseline = "middle";
    cols.forEach(c => ctx.fillText(c.title, c.x, thY + tblHeadH / 2));

    let y = thY + tblHeadH;
    layouts.forEach((r, idx) => {
      const isUnder = r.status === "Undervalued";
      const isGroupStart = idx > 0 && layouts[idx - 1].status !== r.status;
      if (idx % 2 === 1) { ctx.fillStyle = "#ffffff"; ctx.fillRect(pad, y, innerW, r.h); }
      if (idx > 0) {
        ctx.fillStyle = isGroupStart ? "#b6cbc8" : "#d2e2e0";
        ctx.fillRect(pad, y, innerW, isGroupStart ? 2 : 1);
      }

      ctx.textBaseline = "top";
      ctx.fillStyle = "#556e6b";
      ctx.font = `700 14px ${uiFont}`;
      ctx.fillText(String(r.rank || ""), cols[0].x, y + 16);

      ctx.fillStyle = "#1c6ec0";
      ctx.font = `800 15.5px ${uiFont}`;
      ctx.fillText(r.symbol || "", cols[1].x, y + 14);
      ctx.fillStyle = "#556e6b";
      ctx.font = `500 13px ${uiFont}`;
      r.nameL.forEach((ln, li) => ctx.fillText(ln, cols[1].x, y + 35 + li * 17));

      drawPill(
        ctx,
        r.status || "—",
        cols[2].x,
        y + 14,
        isUnder ? "rgba(37,233,191,0.22)" : "rgba(194,31,72,0.10)",
        isUnder ? "#0a7a60" : "#c21f48",
        isUnder ? "rgba(10,122,96,0.34)" : "rgba(194,31,72,0.30)",
        `700 12.5px ${uiFont}`
      );

      ctx.fillStyle = "#12211f";
      drawFitText(ctx, r.priceShort || "—", cols[3].x, y + 14, cols[3].w - 10, uiFont, 15, 11.5, 800);
      ctx.fillStyle = "#556e6b";
      drawFitText(ctx, r.capShort || "—", cols[3].x, y + 36, cols[3].w - 10, uiFont, 13, 11, 500);

      ctx.fillStyle = "#2e4542";
      drawFitText(ctx, r.moat || "—", cols[4].x, y + 16, cols[4].w - 8, uiFont, 13.5, 11, 600);

      ctx.fillStyle = "#2e4542";
      r.peL.forEach((ln, li) => drawFitText(ctx, ln, cols[5].x, y + 14 + li * 22, cols[5].w - 10, uiFont, 13.5, 11, 500));

      ctx.fillStyle = "#2e4542";
      r.fveL.forEach((ln, li) => drawFitText(ctx, ln, cols[6].x, y + 14 + li * 22, cols[6].w - 10, uiFont, 13.5, 11, 500));

      ctx.fillStyle = isUnder ? "#0a7a60" : "#c21f48";
      r.upL.forEach((ln, li) => drawFitText(ctx, ln, cols[7].x, y + 14 + li * 22, cols[7].w - 10, uiFont, 13.5, 11, 700));

      y += r.h;
    });

    ctx.restore();
    const fileTag = filterLabel && filterLabel !== "all" ? filterLabel : "All";
    triggerCanvasPng(canvas, `MarketLens-Valuation-Summary-${fileTag}.png`);
  }

  function renderCustomSocialCard(canvas, cfg) {
    if (!canvas) return;
    const preset = cfg.preset || "auto";
    const W = preset === "auto" ? 1200 : 1080;
    const pad = 44;
    const innerW = W - pad * 2;
    const uiFont = "Inter, Roboto, -apple-system, Segoe UI, sans-serif";
    const topBarH = 68;
    const footerH = 62;

    const mCtx = document.createElement("canvas").getContext("2d");

    const headline = String(cfg.headline || "").trim();
    const bodyRaw = String(cfg.body || "").replace(/\r\n/g, "\n");
    const paragraphs = bodyRaw.split("\n");
    const kpis = (cfg.kpis || []).filter(k => (k.lbl || "").trim() || (k.val || "").trim()).slice(0, 4);

    const headPx = preset === "auto" ? 34 : 36;
    const headLineH = headPx + 9;
    mCtx.font = `800 ${headPx}px ${uiFont}`;
    const headLines = headline ? wrapCanvasLines(mCtx, headline, innerW - 60) : [];

    const bodyPx = preset === "auto" ? 19.5 : 21;
    const bodyLineH = bodyPx + 10;
    mCtx.font = `500 ${bodyPx}px ${uiFont}`;
    const bodyBlocks = [];
    for (const rawLine of paragraphs) {
      const trimmed = rawLine.trim();
      if (!trimmed) {
        bodyBlocks.push({ type: "spacer", h: 12 });
        continue;
      }
      const isBullet = /^([•\-*]\s+|\d+\.\s+)/.test(trimmed);
      const clean = isBullet ? trimmed.replace(/^([•\-*]\s+|\d+\.\s+)/, "") : trimmed;
      const lines = wrapCanvasLines(mCtx, clean, innerW - (isBullet ? 88 : 60));
      bodyBlocks.push({ type: isBullet ? "bullet" : "text", lines, h: lines.length * bodyLineH + (isBullet ? 8 : 6) });
    }

    const tagText = String(cfg.tag || "").trim();
    const pillRowH = tagText ? 46 : 12;
    const headH = headLines.length ? headLines.length * headLineH + 14 : 0;
    const bodyH = bodyBlocks.reduce((s, b) => s + b.h, 0);
    const kpiH = kpis.length ? 96 : 0;
    const cardPadTop = 26, cardPadBot = 28;
    const contentH = cardPadTop + pillRowH + headH + bodyH + cardPadBot;
    const minH = preset === "square" ? 1080 : (preset === "portrait" ? 1350 : 0);
    const autoH = topBarH + 28 + contentH + (kpiH ? 18 + kpiH : 0) + 28 + footerH;
    const H = Math.max(minH, autoH);
    const cardH = kpiH ? Math.max(contentH, H - topBarH - footerH - 56 - kpiH - 18) : Math.max(contentH, H - topBarH - footerH - 56);

    const scale = 2;
    canvas.width = W * scale;
    canvas.height = H * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);

    // Clean Pure White Editorial Theme for Image Studio
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);

    // Subtle outer hairline border
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, W - 2, H - 2);

    const headerTitle = String(cfg.headerTitle || "MarketLens · Market Note").trim();
    const dateTxt = formatUtcDateOnly(cfg.date || Date.now());

    // White Header Bar with crisp Royal Cobalt micro-accent rule
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, topBarH);
    ctx.fillStyle = "#0f2557";
    ctx.fillRect(0, 0, W * 0.72, 4);
    ctx.fillStyle = "#2563eb";
    ctx.fillRect(W * 0.72, 0, W * 0.18, 4);
    ctx.fillStyle = "#e8e2c0";
    ctx.fillRect(W * 0.90, 0, W * 0.10, 4);
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(0, topBarH - 1, W, 1);

    // MarketLens Lens Emblem inside Royal Navy badge
    roundRectPath(ctx, pad, 16, 38, 38, 10);
    ctx.fillStyle = "#0f2557";
    ctx.fill();
    ctx.save();
    ctx.translate(pad + 6, 22);
    ctx.scale(0.65, 0.65);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.arc(19, 19, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(12.5, 22.5);
    ctx.lineTo(16.5, 18);
    ctx.lineTo(20, 20.5);
    ctx.lineTo(25, 14);
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(27.8, 27.8);
    ctx.lineTo(34.5, 34.5);
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = "#e8e2c0";
    ctx.beginPath();
    ctx.arc(25, 14, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = "#0c1629";
    ctx.font = `800 21px ${uiFont}`;
    ctx.textBaseline = "middle";
    ctx.textBaseline = "top"; drawFitText(ctx, headerTitle, pad + 52, 23, W - pad * 2 - 230, uiFont, 21, 15, 800);

    if (dateTxt) {
      ctx.font = `700 13px ${uiFont}`;
      const dw = ctx.measureText(dateTxt).width;
      const bw = dw + 26;
      const bx = W - pad - bw;
      roundRectPath(ctx, bx, 20, bw, 30, 15);
      ctx.fillStyle = "#f1f5f9";
      ctx.fill();
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = "#0f2557";
      ctx.textBaseline = "middle";
      ctx.fillText(dateTxt, bx + 13, 35.5);
    }

    // Clean White Footer Bar
    const footY = H - footerH;
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, footY, W, footerH);
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(0, footY, W, 1);
    const disc = cfg.disclaimer !== undefined ? String(cfg.disclaimer).trim() : "Informational market analysis only — not financial advice.";
    if (disc) {
      ctx.fillStyle = "#475569";
      ctx.textBaseline = "middle";
      ctx.textBaseline = "top"; drawFitText(ctx, disc, pad, footY + 23, W - pad * 2 - 220, uiFont, 14, 11, 600);
    }
    const sigTxt = "MarketLens Research";
    ctx.font = `700 12.5px ${uiFont}`;
    const sw = ctx.measureText(sigTxt).width + 24;
    roundRectPath(ctx, W - pad - sw, footY + 18, sw, 26, 13);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#0f2557";
    ctx.textBaseline = "middle";
    ctx.fillText(sigTxt, W - pad - sw + 12, footY + 31.5);

    // Main Content Card (White with crisp slate border)
    const cardY = topBarH + 28;
    roundRectPath(ctx, pad, cardY, innerW, cardH, 16);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.save();
    roundRectPath(ctx, pad, cardY, innerW, cardH, 16);
    ctx.clip();
    const barColor = cfg.tagTone === "rose" ? "#c21f48" : (cfg.tagTone === "sky" ? "#2563eb" : (cfg.tagTone === "cream" ? "#b6a34a" : (cfg.tagTone === "dark" ? "#0f2557" : "#0a7a60")));
    ctx.fillStyle = barColor;
    ctx.fillRect(pad, cardY, 7, cardH);
    ctx.restore();

    let cy = cardY + cardPadTop;
    if (tagText) {
      const tones = {
        mint: { bg: "rgba(37,233,191,0.22)", fg: "#0a7a60", bd: "rgba(10,122,96,0.34)" },
        sky: { bg: "rgba(60,148,231,0.15)", fg: "#1c6ec0", bd: "rgba(60,148,231,0.38)" },
        cream: { bg: "#e8e2c0", fg: "#12211f", bd: "rgba(182,169,108,0.52)" },
        rose: { bg: "rgba(194,31,72,0.10)", fg: "#c21f48", bd: "rgba(194,31,72,0.30)" },
        dark: { bg: "#12211f", fg: "#25e9bf", bd: "#12211f" },
      };
      const t = tones[cfg.tagTone] || tones.mint;
      drawPill(ctx, tagText.toUpperCase(), pad + 30, cy, t.bg, t.fg, t.bd, `700 12.5px ${uiFont}`);
      cy += 46;
    }

    if (headLines.length) {
      ctx.fillStyle = "#0c1629";
      ctx.font = `800 ${headPx}px ${uiFont}`;
      ctx.textBaseline = "top";
      headLines.forEach(ln => { ctx.fillText(ln, pad + 30, cy); cy += headLineH; });
      cy += 14;
    }

    // Center vertically only for empty short copy on fixed-ratio presets
    for (const blk of bodyBlocks) {
      if (blk.type === "spacer") {
        cy += blk.h;
        continue;
      }
      ctx.textBaseline = "top";
      ctx.font = `500 ${bodyPx}px ${uiFont}`;
      if (blk.type === "bullet") {
        ctx.fillStyle = "#0a7a60";
        ctx.beginPath();
        ctx.arc(pad + 38, cy + bodyPx * 0.56, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#2e4542";
        blk.lines.forEach(ln => { ctx.fillText(ln, pad + 56, cy); cy += bodyLineH; });
        cy += 8;
      } else {
        ctx.fillStyle = "#2e4542";
        blk.lines.forEach(ln => { ctx.fillText(ln, pad + 30, cy); cy += bodyLineH; });
        cy += 6;
      }
    }

    if (kpis.length) {
      const gap = 12;
      const kw = (innerW - gap * (kpis.length - 1)) / kpis.length;
      const ky = cardY + cardH + 18;
      kpis.forEach((k, i) => {
        const kx = pad + i * (kw + gap);
        roundRectPath(ctx, kx, ky, kw, kpiH, 12);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        ctx.strokeStyle = "#d2e2e0";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = "#556e6b";
        ctx.font = `700 11.5px ${uiFont}`;
        ctx.textBaseline = "top";
        drawFitText(ctx, (k.lbl || "").toUpperCase(), kx + 16, ky + 20, kw - 32, uiFont, 11.5, 9.5, 700);
        ctx.fillStyle = "#12211f";
        drawFitText(ctx, k.val || "—", kx + 16, ky + 46, kw - 32, uiFont, 21, 12, 800);
      });
    }
  }

  function downloadStockOfTheDayPng(sotd, meta) {
    if (!sotd) { showToast("No Stock of the Day data."); return; }
    const W = 1240, pad = 40, innerW = W - pad * 2;
    const uiFont = 'Inter, Roboto, -apple-system, "Segoe UI", sans-serif';
    const mCtx = document.createElement("canvas").getContext("2d");

    const fins = sotd.financials || [];
    const techs = sotd.technicals || [];
    const colGap = 22;
    const innerPadX = 28;
    const colW = (innerW - innerPadX * 2 - colGap) / 2;
    const lblColW = 166;
    const valOffsetX = lblColW + 22;
    const valColW = colW - valOffsetX - 18;
    const tblHeaderH = 44;
    const lblFontPx = 13;
    const valFontPx = 13.5;
    const lineH = 20;
    const rowPadY = 12;

    const layoutRows = (rows) => rows.map(r => {
      mCtx.font = `700 ${lblFontPx}px ${uiFont}`;
      const lblL = wrapCanvasLines(mCtx, r.label || "", lblColW - 14);
      mCtx.font = `600 ${valFontPx}px ${uiFont}`;
      const valL = wrapCanvasLines(mCtx, r.value || "—", valColW);
      const textH = Math.max(lblL.length, valL.length) * lineH;
      return { ...r, lblL, valL, h: Math.max(46, textH + rowPadY * 2) };
    });

    const finLay = layoutRows(fins);
    const techLay = layoutRows(techs);
    const finBodyH = finLay.reduce((s, r) => s + r.h, 0);
    const techBodyH = techLay.reduce((s, r) => s + r.h, 0);
    const maxBodyH = Math.max(finBodyH, techBodyH);

    // Distribute extra height evenly across rows so both tables balance seamlessly bottom-to-bottom
    const equalizeHeights = (lay, bodyH) => {
      if (!lay.length || bodyH >= maxBodyH) return lay;
      const extra = (maxBodyH - bodyH) / lay.length;
      return lay.map(r => ({ ...r, h: r.h + extra }));
    };
    const finRows = equalizeHeights(finLay, finBodyH);
    const techRows = equalizeHeights(techLay, techBodyH);
    const tableH = tblHeaderH + maxBodyH;

    mCtx.font = `500 16px ${uiFont}`;
    const whyL = wrapCanvasLines(mCtx, sotd.whyFocus || "", innerW - innerPadX * 2);
    mCtx.font = `500 15.5px ${uiFont}`;
    const bullL = wrapCanvasLines(mCtx, sotd.bullCase || "", colW - 34);
    const bearL = wrapCanvasLines(mCtx, sotd.bearCase || "", colW - 34);
    mCtx.font = `600 15.5px ${uiFont}`;
    const verdL = wrapCanvasLines(mCtx, sotd.verdictDetail || "", innerW - innerPadX * 2 - 36);

    const caseH = Math.max(bullL.length, bearL.length) * 23 + 56;
    const vBoxH = verdL.length * 23 + 32;
    const headBandH = 104;
    const cardH = headBandH + 22 + whyL.length * 24 + 22 + tableH + 20 + caseH + 18 + vBoxH + 28;
    const topBarH = 68, footerH = 62;
    const H = topBarH + 24 + cardH + 24 + footerH;

    const scale = 2, canvas = document.createElement("canvas");
    canvas.width = W * scale; canvas.height = H * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
    drawBrandHeaderFooter(ctx, W, H, pad, `MarketLens · Stock of the Day (${sotd.symbol})`, formatUtcDateOnly((meta && meta.updatedAtUtc) || Date.now()));

    const cardY = topBarH + 24;
    roundRectPath(ctx, pad, cardY, innerW, cardH, 16);
    ctx.fillStyle = "#ffffff"; ctx.fill();
    ctx.strokeStyle = "#d2e2e0"; ctx.lineWidth = 1.5; ctx.stroke();

    ctx.save();
    roundRectPath(ctx, pad, cardY, innerW, cardH, 16);
    ctx.clip();
    const hg = ctx.createLinearGradient(pad, 0, W - pad, 0);
    hg.addColorStop(0, "#f8fafc");
    hg.addColorStop(1, "rgba(30, 58, 138, 0.08)");
    ctx.fillStyle = hg;
    ctx.fillRect(pad, cardY, innerW, headBandH);
    ctx.fillStyle = "#0a7a60";
    ctx.fillRect(pad, cardY, 7, cardH);
    ctx.restore();

    ctx.textBaseline = "top";
    ctx.fillStyle = "#12211f";
    drawFitText(ctx, `${sotd.name} (${sotd.symbol})`, pad + innerPadX, cardY + 20, 620, uiFont, 28, 20, 800);
    drawPill(ctx, "STOCK OF THE DAY", pad + innerPadX, cardY + 60, "#0f2557", "#e8e2c0", "#0f2557", `700 11.5px ${uiFont}`);
    drawPill(ctx, (sotd.moat || "WIDE MOAT").toUpperCase(), pad + innerPadX + 158, cardY + 60, "rgba(60,148,231,0.16)", "#1c6ec0", "rgba(60,148,231,0.36)", `700 11.5px ${uiFont}`);
    drawPill(ctx, (sotd.verdict || "UNDERVALUED").toUpperCase(), pad + innerPadX + 270, cardY + 60, "rgba(10,122,96,0.14)", "#0a7a60", "rgba(10,122,96,0.32)", `700 11.5px ${uiFont}`);

    const kCols = [
      { lbl: "CLOSE", val: sotd.price || "—", col: "#12211f" },
      { lbl: "M* FVE", val: sotd.fve || "—", col: "#0a7a60" },
      { lbl: "STREET", val: sotd.streetTarget || "—", col: "#0a7a60" },
    ];
    let kx = W - pad - innerPadX;
    for (let i = kCols.length - 1; i >= 0; i--) {
      const k = kCols[i];
      ctx.font = `800 18px ${uiFont}`;
      const vw = Math.min(200, Math.max(ctx.measureText(k.val).width, 90));
      ctx.fillStyle = "#556e6b";
      ctx.font = `700 10.5px ${uiFont}`;
      ctx.fillText(k.lbl, kx - vw, cardY + 26);
      ctx.fillStyle = k.col;
      drawFitText(ctx, k.val, kx - vw, cardY + 46, vw, uiFont, 18, 13, 800);
      kx -= vw + 26;
    }

    let y = cardY + headBandH + 22;
    ctx.fillStyle = "#2e4542";
    ctx.font = `500 16px ${uiFont}`;
    whyL.forEach(ln => { ctx.fillText(ln, pad + innerPadX, y); y += 24; });
    y += 18;

    const drawMiniTable = (x, title, badgeTxt, rows) => {
      ctx.save();
      roundRectPath(ctx, x, y, colW, tableH, 12);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.clip();

      // Tinted table header bar
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(x, y, colW, tblHeaderH);
      ctx.fillStyle = "#12211f";
      ctx.font = `800 12.5px ${uiFont}`;
      ctx.textBaseline = "middle";
      ctx.fillText(title, x + 16, y + tblHeaderH / 2);
      if (badgeTxt) {
        ctx.font = `700 11px ${uiFont}`;
        ctx.fillStyle = "#556e6b";
        const bw = ctx.measureText(badgeTxt).width;
        ctx.fillText(badgeTxt, x + colW - 16 - bw, y + tblHeaderH / 2);
      }
      ctx.fillStyle = "#c9dad8";
      ctx.fillRect(x, y + tblHeaderH - 1, colW, 1.5);

      let ry = y + tblHeaderH;
      rows.forEach((r, idx) => {
        if (idx % 2 === 1) {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(x, ry, colW, r.h);
        }
        if (idx > 0) {
          ctx.fillStyle = "#dce8e6";
          ctx.fillRect(x, ry, colW, 1);
        }
        // Subtle vertical column rule separating Label | Value
        ctx.fillStyle = "#e3eded";
        ctx.fillRect(x + lblColW + 8, ry + 8, 1, Math.max(0, r.h - 16));

        ctx.textBaseline = "top";
        const lblBlockH = r.lblL.length * lineH;
        const valBlockH = r.valL.length * lineH;
        let ly = ry + (r.h - lblBlockH) / 2;
        ctx.fillStyle = "#4d6764";
        ctx.font = `700 ${lblFontPx}px ${uiFont}`;
        r.lblL.forEach(ln => { ctx.fillText(ln, x + 16, ly); ly += lineH; });

        let vy = ry + (r.h - valBlockH) / 2;
        ctx.fillStyle = "#12211f";
        ctx.font = `600 ${valFontPx}px ${uiFont}`;
        r.valL.forEach(ln => { ctx.fillText(ln, x + valOffsetX, vy); vy += lineH; });

        ry += r.h;
      });
      ctx.restore();

      // Crisp outer table border
      roundRectPath(ctx, x, y, colW, tableH, 12);
      ctx.strokeStyle = "#cbdcd9";
      ctx.lineWidth = 1.3;
      ctx.stroke();
    };

    drawMiniTable(pad + innerPadX, "FY2026 FINANCIALS & MULTIPLES", "GAAP / NON-GAAP", finRows);
    drawMiniTable(pad + innerPadX + colW + colGap, "TECHNICAL SETUP & KEY LEVELS", "DEC 24 CLOSE", techRows);
    y += tableH + 20;

    const drawCase = (x, title, lines, bg, bd, fg) => {
      roundRectPath(ctx, x, y, colW, caseH, 12);
      ctx.fillStyle = bg; ctx.fill();
      ctx.strokeStyle = bd; ctx.lineWidth = 1.3; ctx.stroke();
      ctx.fillStyle = fg;
      ctx.font = `800 12px ${uiFont}`;
      ctx.textBaseline = "top";
      ctx.fillText(title, x + 16, y + 14);
      ctx.fillStyle = "#12211f";
      ctx.font = `500 15.5px ${uiFont}`;
      let cy = y + 38;
      lines.forEach(ln => { ctx.fillText(ln, x + 16, cy); cy += 23; });
    };
    drawCase(pad + innerPadX, "BULL CASE", bullL, "rgba(10,122,96,0.08)", "rgba(10,122,96,0.28)", "#0a7a60");
    drawCase(pad + innerPadX + colW + colGap, "BEAR CASE", bearL, "rgba(194,31,72,0.07)", "rgba(194,31,72,0.26)", "#c21f48");
    y += caseH + 18;

    roundRectPath(ctx, pad + innerPadX, y, innerW - innerPadX * 2, vBoxH, 12);
    ctx.fillStyle = "rgba(37,233,191,0.14)"; ctx.fill();
    ctx.strokeStyle = "rgba(10,122,96,0.28)"; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.fillStyle = "#12211f";
    ctx.font = `600 15.5px ${uiFont}`;
    ctx.textBaseline = "top";
    let vy = y + 15;
    verdL.forEach(ln => { ctx.fillText(ln, pad + innerPadX + 18, vy); vy += 23; });

    triggerCanvasPng(canvas, `MarketLens-Stock-of-the-Day-${sotd.symbol}.png`);
  }

  /* ── Structured S&P 500 Valuation Tear-Sheet Renderer ─────────────────── */
  function parseMultipleTiles(raw) {
    const s = String(raw || "").replace(/\.$/, "").trim();
    if (!s) return [];
    const parts = s.includes("|")
      ? s.split(/\s*\|\s*/)
      : s.split(/,\s*(?=(?:Trailing|Forward|Fwd|P\/S|EV\/EBITDA|PEG|Dividend|Yield|Forward EV)\b)/i);
    return parts.map(p => {
      const m = p.match(/^(Trailing P\/E|Forward P\/E|Fwd P\/E|Forward EV\/Sales|EV\/EBITDA|Dividend Yield|Yield|P\/S|PEG)\s+(.+)$/i);
      if (!m) return { lbl: "METRIC", val: p.trim(), note: "" };
      let lbl = m[1].toUpperCase().replace("DIVIDEND YIELD", "YIELD").replace("FORWARD P/E", "FWD P/E");
      const rest = m[2].trim();
      const paren = rest.match(/^([^()]+?)\s*\(([^)]+)\)$/);
      return { lbl, val: (paren ? paren[1] : rest).trim(), note: paren ? paren[2].trim() : "" };
    }).filter(x => x.val);
  }

  function parseFairValueTiles(raw) {
    const s = String(raw || "").replace(/\.$/, "").trim();
    const parts = s.split(/\s*;\s*(?=(?:Morningstar|Street|Consensus|InvestingPro|Independent|Broad|Quantitative|GuruFocus|Top-tier|Bullish)\b)/i);
    return parts.map(p => {
      const clean = p.trim();
      if (/^Consensus|^Street|^Top-tier|^Bullish/i.test(clean)) {
        const idx = clean.match(/([~]?\$[\d,.]+(?:[–-]\$?[\d,.]+)?)/);
        const noteM = clean.match(/\(([^)]+)\)/);
        return { lbl: "STREET 12M TARGET", val: idx ? idx[1] : clean, note: noteM ? noteM[1] : "", tone: "neutral" };
      }
      if (/^Morningstar/i.test(clean)) {
        const idx = clean.match(/([~]?\$[\d,.]+(?:[–-]\$?[\d,.]+)?)/);
        const noteM = clean.match(/\(([^)]+)\)/);
        const lbl = /Analyst/i.test(clean) ? "MORNINGSTAR ANALYST FVE" : "MORNINGSTAR FVE";
        return { lbl, val: idx ? idx[1] : clean, note: noteM ? noteM[1] : "", tone: "accent" };
      }
      if (/^InvestingPro/i.test(clean)) {
        return { lbl: "INVESTINGPRO / DCF", val: /N\/A|unavailable/i.test(clean) ? "N/A (unverified)" : clean.replace(/^InvestingPro[^:]*:\s*/i, ""), note: "", tone: "muted" };
      }
      return { lbl: "OTHER MODEL", val: clean, note: "", tone: "muted" };
    });
  }

  function parseFundamentalStats(raw) {
    const s = String(raw || "").trim();
    const stats = [];
    const pick = (lbl, re) => {
      const m = s.match(re);
      if (m) stats.push({ lbl, val: m[1].trim().replace(/[,.;]+$/, "") });
    };
    pick("REVENUE", /(?:FY26|TTM|Q\d(?:\s*FY\d+)?|Annualized)\s+(?:GAAP\s+|subscription\s+)?rev(?:enue)?\s+(?:rose\s+(?:\+?[\d.%]+\s+YoY\s+to\s+)?|grew\s+|surged\s+)?([~$\d.,BMT+–\-]+(?:\s*\([^)]{1,36}\))?)/i);
    pick("EPS", /(?:Diluted|Core|Adjusted|non-GAAP|GAAP|TTM)\s+EPS\s+([~$\d.,+–\-]+(?:\s*\([^)]{1,32}\))?)/i);
    pick("GROSS MARGIN", /gross margin[s]?\s+(?:exceed\s+|expanded\s+\d+\s+bps\s+to\s+)?([~>]?[\d.,]+%?(?:[–\-][\d.,]+%?)?\+?)/i);
    pick("OP MARGIN", /(?:GAAP\s+|Adjusted\s+|Core\s+)?op(?:erating)?\s+margin\s+(?:hit\s+|expanded\s+\d+\s+bps\s+to\s+)?([~>]?[\d.,]+%?(?:[–\-][\d.,]+%?)?\+?)/i);
    pick("ROE", /\bROE\s+([~>]?[\d.,]+%?(?:[–\-][\d.,]+%?)?\+?)/i);
    pick("ROIC", /\bROIC\s+([~>]?[\d.,]+%?(?:[–\-][\d.,]+%?)?\+?)/i);
    pick("D / E", /\b(?:Total\s+)?(?:Debt\/Equity|D\/E)\s+([~>]?[\d.,]+[%x]?(?:[–\-][\d.,]+[%x]?)?)/i);
    const moatM = s.match(/Morningstar Moat:\s*([^(.]+)(?:\(([^)]+)\))?/i);
    const narrative = s
      .replace(/Morningstar Moat:[^.]+\.?/i, "")
      .replace(/\s{2,}/g, " ")
      .trim();
    return { stats: stats.slice(0, 7), moatNote: moatM ? (moatM[2] ? moatM[1].trim() + " — " + moatM[2].trim() : moatM[1].trim()) : "", narrative };
  }

  function parsePriceCapRow(raw) {
    const s = String(raw || "").trim();
    const catSplit = s.split(/\.\s*(?:Recent\s+)?Catalyst:\s*/i);
    const top = catSplit[0] || "";
    const catalyst = catSplit[1] ? catSplit[1].trim() : "";
    const chips = top.split(/\s*[|;]\s*/).map(x => x.trim()).filter(Boolean);
    return { chips, catalyst };
  }

  function renderValuationCardHtml(item, idx, opts = {}) {
    const isUnder = item.status === "Undervalued";
    const statusCls = isUnder ? "badge-green" : "badge-red";
    const upColor = isUnder ? "var(--green)" : "var(--red)";
    const symHtml = opts.symHtml || `<strong>${escapeHtml(item.symbol)}</strong>`;
    const mCR = String(item.catalystRisk || "").match(/Catalyst:\s*([\s\S]*?)\s*Risk:\s*([\s\S]*)$/i);
    const catTxt = mCR ? mCR[1].trim() : String(item.catalystRisk || "");
    const riskTxt = mCR ? mCR[2].trim() : "";
    const upParts = String(item.upsideShort || "").split(/\s*\/\s*/).filter(Boolean);

    const pc = parsePriceCapRow(item.priceCapCatalyst);
    const mults = parseMultipleTiles(item.multiples);
    const fves = parseFairValueTiles(item.fairValue);
    const fund = parseFundamentalStats(item.fundamentals);

    const dlBtn = opts.dlAttr
      ? `<button type="button" class="export-png-btn" ${opts.dlAttr} title="Download card"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg></button>`
      : "";

    return `
      <div class="val-stock-card vc-card ${isUnder ? "is-under" : "is-over"}" id="${escapeHtml(opts.id || ("val-" + item.symbol))}">
        <div class="vc-head">
          <div class="vc-title">
            ${opts.showRank !== false ? `<span class="vc-rank">#${idx + 1}</span>` : ""}
            <strong class="vc-name">${escapeHtml(opts.heading || item.name)}</strong>
            <span class="badge badge-muted">${symHtml}</span>
            <span class="badge badge-blue">${escapeHtml(item.moat || "—")}</span>
            <span class="badge ${statusCls}">${escapeHtml(item.status)}</span>
          </div>
          <div class="vc-kpis">
            <div class="vc-kpi"><div class="lbl">Price</div><div class="val">${escapeHtml(item.priceShort)}</div></div>
            ${item.range52w
              ? `<div class="vc-kpi"><div class="lbl">52W Range</div><div class="val vc-range">${escapeHtml(item.range52w)}</div></div>`
              : `<div class="vc-kpi"><div class="lbl">Market Cap</div><div class="val vc-range">${escapeHtml(item.capShort)}</div></div>`}
            <div class="vc-kpi">
              <div class="lbl">Implied Move</div>
              <div class="vc-moves" style="color:${upColor};">${upParts.map(u => `<span>${formatSignedHtml(u)}</span>`).join("")}</div>
            </div>
            ${dlBtn}
          </div>
        </div>

        <div class="vc-body">
          <!-- Row 1: Price, Cap & Catalyst -->
          <div class="vc-section">
            <div class="vc-sec-lbl">Price, Cap &amp; Catalyst</div>
            <div class="vc-sec-content">
              ${pc.chips.length ? `<div class="vc-chip-row">${pc.chips.map(c => `<span class="vc-meta-chip">${formatSignedHtml(c)}</span>`).join("")}</div>` : ""}
              ${pc.catalyst ? `<p class="vc-prose">${formatSignedHtml(pc.catalyst)}</p>` : ""}
            </div>
          </div>

          <!-- Row 2: Multiples Metric Grid -->
          <div class="vc-section">
            <div class="vc-sec-lbl">Multiples</div>
            <div class="vc-sec-content">
              <div class="vc-tile-grid">
                ${mults.map(t => `
                  <div class="vc-tile">
                    <div class="vc-tile-lbl">${escapeHtml(t.lbl)}</div>
                    <div class="vc-tile-val ${/^N\/A/i.test(t.val) ? "is-na" : ""}">${escapeHtml(t.val)}</div>
                    ${t.note ? `<div class="vc-tile-note">${escapeHtml(t.note)}</div>` : ""}
                  </div>
                `).join("")}
              </div>
            </div>
          </div>

          <!-- Row 3: Fair Value Comparison -->
          <div class="vc-section">
            <div class="vc-sec-lbl">Fair Value</div>
            <div class="vc-sec-content">
              <div class="vc-fv-grid">
                ${fves.map(f => `
                  <div class="vc-fv-box is-${f.tone}">
                    <div class="vc-tile-lbl">${escapeHtml(f.lbl)}</div>
                    <div class="vc-fv-val ${f.tone === "muted" ? "is-na" : ""}">${escapeHtml(f.val)}</div>
                    ${f.note ? `<div class="vc-fv-note">${formatSignedHtml(f.note)}</div>` : ""}
                  </div>
                `).join("")}
              </div>
            </div>
          </div>

          <!-- Row 4: Fundamentals Grid + Moat Note -->
          <div class="vc-section">
            <div class="vc-sec-lbl">Fundamentals</div>
            <div class="vc-sec-content">
              ${fund.stats.length ? `
                <div class="vc-tile-grid">
                  ${fund.stats.map(st => `
                    <div class="vc-tile">
                      <div class="vc-tile-lbl">${escapeHtml(st.lbl)}</div>
                      <div class="vc-tile-val">${formatSignedHtml(st.val)}</div>
                    </div>
                  `).join("")}
                </div>
              ` : ""}
              ${fund.narrative ? `<p class="vc-prose" style="margin-top:8px;">${formatSignedHtml(fund.narrative)}</p>` : ""}
              ${fund.moatNote ? `<div class="vc-moat-line"><strong>Moat:</strong> ${escapeHtml(fund.moatNote)}</div>` : ""}
            </div>
          </div>

          <!-- Row 5: Split Catalyst / Risk -->
          <div class="vc-cr-grid">
            <div class="vc-cr-box is-cat">
              <span class="badge badge-green">Catalyst</span>
              <p>${formatSignedHtml(catTxt)}</p>
            </div>
            ${riskTxt ? `
              <div class="vc-cr-box is-risk">
                <span class="badge badge-red">Risk</span>
                <p>${formatSignedHtml(riskTxt)}</p>
              </div>
            ` : ""}
          </div>

          ${(item.reconciliation || item.sourceAsOf) ? `
            <div class="vc-foot-notes">
              ${item.reconciliation ? `<div><strong>Reconciliation:</strong> ${formatSignedHtml(item.reconciliation)}</div>` : ""}
              ${item.sourceAsOf ? `<div class="vc-source"><strong>Source / As-Of:</strong> ${escapeHtml(item.sourceAsOf)}</div>` : ""}
            </div>
          ` : ""}
        </div>
        ${opts.footerHtml || ""}
      </div>
    `;
  }

  /* ── Universal Branded PNG Exporter (Pure Canvas, Zero CORS) ───────────── */
  const PNG_ICON_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`;

  function badgePaletteFromEl(el) {
    const cls = String(el.className || "");
    if (/badge-green|pullback/.test(cls)) return { bg: "rgba(10,122,96,0.12)", fg: "#0a7a60", bd: "rgba(10,122,96,0.32)" };
    if (/badge-red|breakout/.test(cls)) return { bg: "rgba(194,31,72,0.10)", fg: "#c21f48", bd: "rgba(194,31,72,0.28)" };
    if (/badge-amber/.test(cls)) return { bg: "rgba(232,226,192,0.82)", fg: "#6e5c0e", bd: "rgba(182,169,108,0.52)" };
    if (/badge-purple/.test(cls)) return { bg: "rgba(124,58,237,0.10)", fg: "#6d28d9", bd: "rgba(124,58,237,0.26)" };
    if (/badge-blue/.test(cls)) return { bg: "rgba(60,148,231,0.14)", fg: "#1c6ec0", bd: "rgba(60,148,231,0.34)" };
    return { bg: "#edf3f2", fg: "#4d6764", bd: "#cadad7" };
  }

  function cleanNodeText(el) {
    if (!el) return "";
    const clone = el.cloneNode(true);
    clone.querySelectorAll(".export-png-btn, button, script, style").forEach(n => n.remove());
    return String(clone.textContent || "").replace(/\s+/g, " ").trim();
  }

  function inferTextColor(el) {
    if (!el) return "#12211f";
    const cls = String(el.className || "");
    if (/chg-pos/.test(cls)) return "#0a7a60";
    if (/chg-neg/.test(cls)) return "#c21f48";
    const st = el.style && el.style.color ? el.style.color : "";
    if (/--green|0a7a60|059669|10b981/i.test(st)) return "#0a7a60";
    if (/--red|c21f48|dc2626|f43f5e/i.test(st)) return "#c21f48";
    if (/--amber|b45309|f59e0b/i.test(st)) return "#a0610a";
    if (/--accent-text|--primary|3c94e7|1c6ec0/i.test(st)) return "#1c6ec0";
    return "#12211f";
  }

  function extractExportBlocks(root) {
    const blocks = [];
    const seen = new Set();

    const walk = (node) => {
      if (!node || node.nodeType !== 1 || seen.has(node)) return;
      if (node.hidden || node.classList.contains("export-png-btn") || node.classList.contains("controls-bar") || node.tagName === "BUTTON") return;
      const cs = window.getComputedStyle(node);
      if (cs.display === "none") return;

      // Skip interactive inputs/forms cleanly (e.g. search bar)
      if (node.classList.contains("search-wrap") || node.classList.contains("segmented") || node.classList.contains("pills")) return;

      // 1. KPI strip
      if (node.classList.contains("kpi-strip")) {
        const items = [...node.querySelectorAll(":scope > .kpi")].map(k => ({
          label: cleanNodeText(k.querySelector(".kpi-label")),
          value: cleanNodeText(k.querySelector(".kpi-value")),
          sub: cleanNodeText(k.querySelector(".kpi-sub")),
          color: inferTextColor(k.querySelector(".kpi-value")),
        })).filter(x => x.label || x.value);
        if (items.length) {
          seen.add(node);
          blocks.push({ type: "kpis", items });
        }
        return;
      }

      // 2. Section header (only when exporting a full section)
      if (node.classList.contains("section-head")) {
        const h2 = node.querySelector("h2");
        const sp = [...node.querySelectorAll("span")].find(s => !s.closest(".export-png-btn") && cleanNodeText(s));
        const t = cleanNodeText(h2);
        if (t) {
          seen.add(node);
          blocks.push({ type: "sectionHead", title: t, sub: cleanNodeText(sp) });
        }
        return;
      }

      // 3. Sector forward P/E bars
      if (node.classList.contains("sector-bars")) {
        const rows = [...node.querySelectorAll(".sector-bar-row")].map(r => {
          const badgeEl = r.querySelector(".badge");
          const strongs = r.querySelectorAll("strong");
          const fill = r.querySelector(".sector-bar-fill");
          const pctMatch = (fill && fill.getAttribute("style") || "").match(/width:\s*([\d.]+)%/);
          return {
            sector: cleanNodeText(strongs[0]),
            badge: badgeEl ? cleanNodeText(badgeEl) : "",
            badgePal: badgeEl ? badgePaletteFromEl(badgeEl) : null,
            val: cleanNodeText(strongs[strongs.length - 1]),
            pct: pctMatch ? parseFloat(pctMatch[1]) : 50,
            color: inferTextColor(strongs[strongs.length - 1]),
            note: cleanNodeText(r.querySelector(".cell-sub")),
          };
        });
        if (rows.length) {
          seen.add(node);
          blocks.push({ type: "bars", rows });
        }
        return;
      }

      // 4. Mini table card header (mini-kicker / sotd-mini-head / panel-title)
      if (node.classList.contains("mini-kicker") || node.classList.contains("sotd-mini-head") || node.classList.contains("panel-title")) {
        const kids = [...node.children].filter(c => !c.classList.contains("export-png-btn"));
        let left = "", right = "";
        if (kids.length >= 2) {
          left = cleanNodeText(kids[0]);
          right = cleanNodeText(kids[1]);
        } else {
          left = cleanNodeText(node);
        }
        if (left) {
          seen.add(node);
          blocks.push({ type: "kicker", left, right });
        }
        return;
      }

      // 5. HTML table
      if (node.tagName === "TABLE") {
        const headCells = [...node.querySelectorAll("thead tr th")].map(th => cleanNodeText(th));
        const bodyRows = [...node.querySelectorAll("tbody tr")].map(tr => {
          return [...tr.querySelectorAll("th, td")].map(td => {
            const badge = td.querySelector(".badge");
            const txt = cleanNodeText(td);
            const subEl = td.querySelector(".cell-sub");
            const subTxt = subEl ? cleanNodeText(subEl) : "";
            const mainTxt = badge ? cleanNodeText(badge) : (subTxt && txt.endsWith(subTxt) ? txt.slice(0, txt.length - subTxt.length).trim() : txt);
            return {
              text: mainTxt || txt,
              sub: (!badge && subTxt && subTxt !== mainTxt) ? subTxt : "",
              badge: badge ? cleanNodeText(badge) : "",
              badgePal: badge ? badgePaletteFromEl(badge) : null,
              color: inferTextColor(td.querySelector("strong") || td),
              bold: td.tagName === "TH" || !!td.querySelector("strong"),
            };
          });
        }).filter(r => r.length);
        if (bodyRows.length) {
          seen.add(node);
          blocks.push({ type: "table", headers: headCells, rows: bodyRows });
        }
        return;
      }

      // 6. Bullet list
      if (node.tagName === "UL" || node.tagName === "OL") {
        const items = [...node.querySelectorAll(":scope > li")].map(li => cleanNodeText(li)).filter(Boolean);
        if (items.length) {
          seen.add(node);
          blocks.push({ type: "list", items });
        }
        return;
      }

      // 7. Playbook / Notice / Digest Item
      if (node.classList.contains("play-box")) {
        const lbl = cleanNodeText(node.querySelector(".play-label"));
        const body = cleanNodeText(node).replace(lbl, "").trim();
        const isPull = node.classList.contains("pullback");
        seen.add(node);
        blocks.push({ type: "callout", label: lbl, body, tone: isPull ? "green" : "red" });
        return;
      }
      if (node.classList.contains("notice")) {
        const txt = cleanNodeText(node).replace(/^[ℹ️✓⚠]+\s*/, "");
        if (txt) {
          seen.add(node);
          blocks.push({ type: "callout", label: "", body: txt, tone: "mint" });
        }
        return;
      }
      if (node.classList.contains("analysis-digest-item")) {
        const badge = node.querySelector(".badge");
        const titleEl = node.querySelector("a, strong");
        const pEl = node.querySelector("p");
        const metaEl = node.querySelector(".cell-sub");
        seen.add(node);
        blocks.push({
          type: "noteCard",
          title: cleanNodeText(titleEl),
          badge: badge ? cleanNodeText(badge) : "",
          badgePal: badge ? badgePaletteFromEl(badge) : null,
          body: cleanNodeText(pEl),
          meta: cleanNodeText(metaEl),
        });
        return;
      }

      // 8. Headings / paragraphs inside generic cards
      if ((node.tagName === "H1" || node.tagName === "H2" || node.tagName === "H3") && !node.closest(".section-head")) {
        const t = cleanNodeText(node);
        if (t) {
          seen.add(node);
          blocks.push({ type: "subheading", text: t });
        }
        return;
      }
      if (node.tagName === "P") {
        const t = cleanNodeText(node);
        if (t) {
          seen.add(node);
          blocks.push({ type: "para", text: t });
        }
        return;
      }

      // 9. Simple event/news card with event-item-head or macro-top
      if (node.classList.contains("card") && node.querySelector(".event-item-head, .macro-top") && !node.querySelector("table, .kpi-strip, .sector-bars, ul")) {
        const hd = node.querySelector(".event-item-head, .macro-top");
        const badge = hd.querySelector(".badge");
        const titleText = cleanNodeText(hd.querySelector("strong, .macro-ticker, h3") || hd).replace(badge ? cleanNodeText(badge) : "", "").trim();
        const bodyParts = [...node.querySelectorAll("p, .macro-body, .setup-thesis, .setup-action")].map(x => cleanNodeText(x)).filter(Boolean);
        const metaEl = node.querySelector(".cell-sub");
        if (titleText || bodyParts.length) {
          seen.add(node);
          blocks.push({
            type: "noteCard",
            title: titleText,
            badge: badge ? cleanNodeText(badge) : "",
            badgePal: badge ? badgePaletteFromEl(badge) : null,
            body: bodyParts.join(" "),
            meta: cleanNodeText(metaEl),
          });
          return;
        }
      }

      // Recurse into children
      [...node.children].forEach(walk);
    };

    walk(root);
    return blocks;
  }

  function exportElementToPng(targetEl, rawTitle) {
    if (!targetEl) { showToast("Nothing to export."); return; }
    const titleText = String(rawTitle || "MarketLens Snapshot").replace(/\bHourly\s*/gi, "").replace(/\s+/g, " ").trim();
    const blocks = extractExportBlocks(targetEl);
    if (!blocks.length) {
      // Fallback: grab plain visible text from card
      const txt = cleanNodeText(targetEl);
      if (!txt) { showToast("No content found in this card."); return; }
      blocks.push({ type: "para", text: txt });
    }

    const W = 1240, pad = 40, innerW = W - pad * 2;
    const contentPad = 24;
    const contentW = innerW - contentPad * 2;
    const uiFont = 'Inter, Roboto, -apple-system, "Segoe UI", sans-serif';
    const mCtx = document.createElement("canvas").getContext("2d");

    // Pre-measure every block accurately so canvas height matches pixel-for-pixel
    const measured = blocks.map(b => {
      if (b.type === "sectionHead") {
        mCtx.font = `800 22px ${uiFont}`;
        const lines = wrapCanvasLines(mCtx, b.title, contentW - 260);
        return { ...b, lines, h: Math.max(40, lines.length * 28 + 12) };
      }
      if (b.type === "kicker") {
        return { ...b, h: 40 };
      }
      if (b.type === "subheading") {
        mCtx.font = `800 17px ${uiFont}`;
        const lines = wrapCanvasLines(mCtx, b.text, contentW);
        return { ...b, lines, h: lines.length * 24 + 8 };
      }
      if (b.type === "para") {
        mCtx.font = `500 14.5px ${uiFont}`;
        const lines = wrapCanvasLines(mCtx, b.text, contentW);
        return { ...b, lines, h: lines.length * 22 + 12 };
      }
      if (b.type === "kpis") {
        const cols = Math.min(b.items.length, 5);
        const rows = Math.ceil(b.items.length / cols);
        const kh = 92;
        return { ...b, cols, rows, kh, h: rows * kh + (rows - 1) * 12 + 12 };
      }
      if (b.type === "bars") {
        return { ...b, h: b.rows.length * 64 + 8 };
      }
      if (b.type === "list") {
        mCtx.font = `500 14px ${uiFont}`;
        const lay = b.items.map(it => wrapCanvasLines(mCtx, it, contentW - 32));
        const h = lay.reduce((s, ls) => s + ls.length * 21 + 8, 6);
        return { ...b, lay, h };
      }
      if (b.type === "callout") {
        mCtx.font = `500 14px ${uiFont}`;
        const lines = wrapCanvasLines(mCtx, b.body, contentW - 36);
        const lblH = b.label ? 22 : 0;
        return { ...b, lines, h: lblH + lines.length * 21 + 26 };
      }
      if (b.type === "noteCard") {
        mCtx.font = `700 15px ${uiFont}`;
        const tLines = wrapCanvasLines(mCtx, b.title || "", contentW - 180);
        mCtx.font = `500 13.5px ${uiFont}`;
        const bLines = b.body ? wrapCanvasLines(mCtx, b.body, contentW - 32) : [];
        const mH = b.meta ? 20 : 0;
        return { ...b, tLines, bLines, h: 16 + tLines.length * 21 + (bLines.length ? 6 + bLines.length * 20 : 0) + mH + 14 };
      }
      if (b.type === "table") {
        const colCount = Math.max(b.headers.length, ...b.rows.map(r => r.length), 1);
        // Compute smart proportional column widths
        const weights = new Array(colCount).fill(1);
        for (let c = 0; c < colCount; c++) {
          let maxLen = (b.headers[c] || "").length;
          b.rows.forEach(r => {
            const cell = r[c];
            if (!cell) return;
            const len = Math.max((cell.text || "").length, (cell.badge || "").length + 4);
            maxLen = Math.max(maxLen, Math.min(len, 68));
          });
          weights[c] = Math.max(10, maxLen);
        }
        const sumW = weights.reduce((a, c) => a + c, 0);
        const colWidths = weights.map(w => (w / sumW) * contentW);
        const headH = b.headers.length ? 36 : 0;
        const rowLay = b.rows.map(r => {
          let maxLinesH = 22;
          const cellLay = [];
          for (let c = 0; c < colCount; c++) {
            const cell = r[c] || { text: "" };
            const cw = Math.max(40, colWidths[c] - 20);
            if (cell.badge) {
              cellLay.push({ ...cell, lines: [], subLines: [] });
              maxLinesH = Math.max(maxLinesH, 26);
            } else {
              mCtx.font = `${cell.bold ? 700 : 500} 13px ${uiFont}`;
              const lines = wrapCanvasLines(mCtx, cell.text || "", cw);
              mCtx.font = `500 11.5px ${uiFont}`;
              const subLines = cell.sub ? wrapCanvasLines(mCtx, cell.sub, cw) : [];
              const ch = lines.length * 19 + (subLines.length ? subLines.length * 16 + 2 : 0);
              maxLinesH = Math.max(maxLinesH, ch);
              cellLay.push({ ...cell, lines, subLines });
            }
          }
          return { cells: cellLay, h: Math.max(40, maxLinesH + 18) };
        });
        const totalH = headH + rowLay.reduce((s, r) => s + r.h, 0) + 4;
        return { ...b, colCount, colWidths, headH, rowLay, h: totalH };
      }
      return { ...b, h: 0 };
    });

    const gap = 12;
    const bodyH = measured.reduce((s, b) => s + b.h + gap, 0) + contentPad * 2 - gap;
    const topBarH = 68, footerH = 62;
    const H = topBarH + 24 + bodyH + 24 + footerH;

    const scale = 2, canvas = document.createElement("canvas");
    canvas.width = W * scale; canvas.height = H * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
    const metaRef = (_cachedData && _cachedData.meta) || {};
    drawBrandHeaderFooter(ctx, W, H, pad, `MarketLens · ${titleText}`, metaRef.analysisUpdatedAtUtc || metaRef.newsUpdatedAtUtc || metaRef.updatedAtUtc || Date.now());

    const cardY = topBarH + 24;
    roundRectPath(ctx, pad, cardY, innerW, bodyH, 16);
    ctx.fillStyle = "#ffffff"; ctx.fill();
    ctx.strokeStyle = "#d2e2e0"; ctx.lineWidth = 1.5; ctx.stroke();

    // Accent strip along left border of main frame
    ctx.save();
    roundRectPath(ctx, pad, cardY, innerW, bodyH, 16);
    ctx.clip();
    ctx.fillStyle = "#2563eb";
    ctx.fillRect(pad, cardY, 5, bodyH);
    ctx.restore();

    let y = cardY + contentPad;
    const x0 = pad + contentPad;

    for (const b of measured) {
      if (b.type === "sectionHead") {
        ctx.fillStyle = "#12211f";
        ctx.font = `800 22px ${uiFont}`;
        ctx.textBaseline = "top";
        let sy = y + 4;
        b.lines.forEach(ln => { ctx.fillText(ln, x0, sy); sy += 28; });
        if (b.sub) {
          ctx.fillStyle = "#556e6b";
          drawFitText(ctx, b.sub, x0 + contentW - 280, y + 10, 280, uiFont, 12.5, 10, 600);
        }
        ctx.fillStyle = "#dce8e6";
        ctx.fillRect(x0, y + b.h - 4, contentW, 1.5);
      } else if (b.type === "kicker") {
        roundRectPath(ctx, x0, y, contentW, 34, 8);
        ctx.fillStyle = "#f8fafc";
        ctx.fill();
        ctx.fillStyle = "#12211f";
        ctx.font = `800 12px ${uiFont}`;
        ctx.textBaseline = "middle";
        ctx.fillText(b.left.toUpperCase(), x0 + 14, y + 17);
        if (b.right) {
          ctx.font = `700 11px ${uiFont}`;
          ctx.fillStyle = "#556e6b";
          const rw = ctx.measureText(b.right).width;
          ctx.fillText(b.right.toUpperCase(), x0 + contentW - 14 - rw, y + 17);
        }
      } else if (b.type === "subheading") {
        ctx.fillStyle = "#12211f";
        ctx.font = `800 17px ${uiFont}`;
        ctx.textBaseline = "top";
        let sy = y;
        b.lines.forEach(ln => { ctx.fillText(ln, x0, sy); sy += 24; });
      } else if (b.type === "para") {
        ctx.fillStyle = "#2e4542";
        ctx.font = `500 14.5px ${uiFont}`;
        ctx.textBaseline = "top";
        let sy = y;
        b.lines.forEach(ln => { ctx.fillText(ln, x0, sy); sy += 22; });
      } else if (b.type === "kpis") {
        const kgap = 12;
        const kw = (contentW - kgap * (b.cols - 1)) / b.cols;
        b.items.forEach((it, i) => {
          const col = i % b.cols, row = Math.floor(i / b.cols);
          const kx = x0 + col * (kw + kgap), ky = y + row * (b.kh + kgap);
          roundRectPath(ctx, kx, ky, kw, b.kh, 11);
          ctx.fillStyle = "#ffffff"; ctx.fill();
          ctx.strokeStyle = "#d2e2e0"; ctx.lineWidth = 1.2; ctx.stroke();
          ctx.textBaseline = "top";
          ctx.fillStyle = "#556e6b";
          drawFitText(ctx, (it.label || "").toUpperCase(), kx + 14, ky + 14, kw - 28, uiFont, 11, 9, 700);
          ctx.fillStyle = it.color || "#12211f";
          drawFitText(ctx, it.value || "—", kx + 14, ky + 36, kw - 28, uiFont, 19, 12, 800);
          if (it.sub) {
            ctx.fillStyle = "#556e6b";
            drawFitText(ctx, it.sub, kx + 14, ky + 66, kw - 28, uiFont, 11.5, 9.5, 500);
          }
        });
      } else if (b.type === "bars") {
        let by = y;
        b.rows.forEach(r => {
          ctx.textBaseline = "top";
          ctx.fillStyle = "#12211f";
          ctx.font = `700 14px ${uiFont}`;
          ctx.fillText(r.sector, x0, by);
          if (r.badge && r.badgePal) {
            const tw = ctx.measureText(r.sector).width;
            drawPill(ctx, r.badge.toUpperCase(), x0 + tw + 12, by - 2, r.badgePal.bg, r.badgePal.fg, r.badgePal.bd, `700 10.5px ${uiFont}`);
          }
          ctx.fillStyle = r.color || "#12211f";
          ctx.font = `800 14.5px ${uiFont}`;
          const vw = ctx.measureText(r.val).width;
          ctx.fillText(r.val, x0 + contentW - vw, by);

          roundRectPath(ctx, x0, by + 23, contentW, 11, 5.5);
          ctx.fillStyle = "#ebf3f2"; ctx.fill();
          ctx.strokeStyle = "#d2e2e0"; ctx.lineWidth = 1; ctx.stroke();
          roundRectPath(ctx, x0, by + 23, Math.max(12, contentW * Math.min(1, r.pct / 100)), 11, 5.5);
          ctx.fillStyle = r.color || "#3c94e7"; ctx.fill();

          if (r.note) {
            ctx.fillStyle = "#556e6b";
            drawFitText(ctx, r.note, x0, by + 40, contentW, uiFont, 12, 10, 500);
          }
          by += 64;
        });
      } else if (b.type === "list") {
        let ly = y + 2;
        ctx.textBaseline = "top";
        b.lay.forEach(lines => {
          ctx.fillStyle = "#0a7a60";
          ctx.beginPath();
          ctx.arc(x0 + 8, ly + 8, 3.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#2e4542";
          ctx.font = `500 14px ${uiFont}`;
          lines.forEach(ln => { ctx.fillText(ln, x0 + 24, ly); ly += 21; });
          ly += 8;
        });
      } else if (b.type === "callout") {
        const bg = b.tone === "red" ? "rgba(194,31,72,0.07)" : (b.tone === "mint" ? "rgba(37,233,191,0.14)" : "rgba(10,122,96,0.08)");
        const bd = b.tone === "red" ? "rgba(194,31,72,0.26)" : "rgba(10,122,96,0.28)";
        const fg = b.tone === "red" ? "#c21f48" : "#0a7a60";
        roundRectPath(ctx, x0, y, contentW, b.h, 11);
        ctx.fillStyle = bg; ctx.fill();
        ctx.strokeStyle = bd; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.textBaseline = "top";
        let cy = y + 13;
        if (b.label) {
          ctx.fillStyle = fg;
          ctx.font = `800 11.5px ${uiFont}`;
          ctx.fillText(b.label.toUpperCase(), x0 + 16, cy);
          cy += 22;
        }
        ctx.fillStyle = "#12211f";
        ctx.font = `500 14px ${uiFont}`;
        b.lines.forEach(ln => { ctx.fillText(ln, x0 + 16, cy); cy += 21; });
      } else if (b.type === "noteCard") {
        roundRectPath(ctx, x0, y, contentW, b.h, 11);
        ctx.fillStyle = "#f9fcfc"; ctx.fill();
        ctx.strokeStyle = "#d2e2e0"; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.textBaseline = "top";
        let ny = y + 13;
        ctx.fillStyle = "#12211f";
        ctx.font = `700 15px ${uiFont}`;
        b.tLines.forEach(ln => { ctx.fillText(ln, x0 + 16, ny); ny += 21; });
        if (b.badge && b.badgePal) {
          ctx.font = `700 11px ${uiFont}`;
          const bw = ctx.measureText(b.badge.toUpperCase()).width + 22;
          drawPill(ctx, b.badge.toUpperCase(), x0 + contentW - 16 - bw, y + 12, b.badgePal.bg, b.badgePal.fg, b.badgePal.bd, `700 11px ${uiFont}`);
        }
        if (b.bLines.length) {
          ny += 4;
          ctx.fillStyle = "#2e4542";
          ctx.font = `500 13.5px ${uiFont}`;
          b.bLines.forEach(ln => { ctx.fillText(ln, x0 + 16, ny); ny += 20; });
        }
        if (b.meta) {
          ctx.fillStyle = "#6c8480";
          ctx.font = `600 11px ${uiFont}`;
          ctx.fillText(b.meta, x0 + 16, ny + 4);
        }
      } else if (b.type === "table") {
        ctx.save();
        roundRectPath(ctx, x0, y, contentW, b.h, 11);
        ctx.fillStyle = "#ffffff"; ctx.fill();
        ctx.clip();

        let ty = y;
        if (b.headH) {
          ctx.fillStyle = "#f8fafc";
          ctx.fillRect(x0, ty, contentW, b.headH);
          let cx = x0;
          ctx.textBaseline = "middle";
          ctx.fillStyle = "#12211f";
          for (let c = 0; c < b.colCount; c++) {
            drawFitText(ctx, (b.headers[c] || "").toUpperCase(), cx + 10, ty + b.headH / 2 - 6, b.colWidths[c] - 20, uiFont, 11, 9, 800);
            cx += b.colWidths[c];
          }
          ctx.fillStyle = "#c9dad8";
          ctx.fillRect(x0, ty + b.headH - 1.5, contentW, 1.5);
          ty += b.headH;
        }

        b.rowLay.forEach((r, rIdx) => {
          if (rIdx % 2 === 1) {
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(x0, ty, contentW, r.h);
          }
          if (rIdx > 0) {
            ctx.fillStyle = "#dce8e6";
            ctx.fillRect(x0, ty, contentW, 1);
          }
          let cx = x0;
          r.cells.forEach((cell, cIdx) => {
            const cw = b.colWidths[cIdx];
            if (cell.badge && cell.badgePal) {
              drawPill(ctx, cell.badge, cx + 10, ty + r.h / 2 - 12, cell.badgePal.bg, cell.badgePal.fg, cell.badgePal.bd, `700 11px ${uiFont}`);
            } else {
              const ch = cell.lines.length * 19 + (cell.subLines.length ? cell.subLines.length * 16 + 2 : 0);
              let ly = ty + (r.h - ch) / 2;
              ctx.textBaseline = "top";
              ctx.fillStyle = cell.color || "#12211f";
              ctx.font = `${cell.bold ? 700 : 500} 13px ${uiFont}`;
              cell.lines.forEach(ln => { ctx.fillText(ln, cx + 10, ly); ly += 19; });
              if (cell.subLines.length) {
                ly += 2;
                ctx.fillStyle = "#556e6b";
                ctx.font = `500 11.5px ${uiFont}`;
                cell.subLines.forEach(ln => { ctx.fillText(ln, cx + 10, ly); ly += 16; });
              }
            }
            cx += cw;
          });
          ty += r.h;
        });
        ctx.restore();

        roundRectPath(ctx, x0, y, contentW, b.h, 11);
        ctx.strokeStyle = "#cbdcd9"; ctx.lineWidth = 1.2; ctx.stroke();
      }

      y += b.h + gap;
    }

    const slug = titleText.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "card";
    triggerCanvasPng(canvas, `MarketLens-${slug}.png`);
  }

  function makeMiniPngBtn(onClick, label) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "export-png-btn is-mini";
    btn.dataset.autoPng = "1";
    btn.title = `Download ${label || "card"}`;
    btn.setAttribute("aria-label", `Download ${label || "card"}`);
    btn.innerHTML = PNG_ICON_SVG;
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      onClick();
    });
    return btn;
  }

  function attachAutoPngButtons() {
    // Skip Image Studio (already a live PNG generator)
    if (/(^|\/)studio\.html/i.test(location.pathname)) return;

    // 1. Section headers → export full section (heading + KPI strip + all grids/tables)
    document.querySelectorAll("section > .section-head").forEach(head => {
      if (head.dataset.pngBound) return;
      head.dataset.pngBound = "1";
      if (head.querySelector(".export-png-btn")) return;
      const section = head.closest("section");
      if (!section) return;
      const title = cleanNodeText(head.querySelector("h2")) || "Market Snapshot";
      const btn = makeMiniPngBtn(() => exportElementToPng(section, title), title);
      const rightSpan = [...head.querySelectorAll(":scope > span")].pop();
      if (rightSpan) {
        rightSpan.classList.add("section-head-right");
        rightSpan.appendChild(btn);
      } else {
        head.appendChild(btn);
      }
    });

    // 2. Individual cards & table cards across all pages
    const selectors = [
      ".card",
      ".table-card",
      ".macro-card",
      ".setup-card",
      ".opt-card",
      ".scenario-card",
      ".target-chart-card",
      ".sotd-mini-card",
    ].join(", ");

    document.querySelectorAll(selectors).forEach(card => {
      if (card.dataset.pngBound) return;
      card.dataset.pngBound = "1";
      // Skip cards hidden or containing studio editor or already having a direct bespoke export button
      if (card.hidden || card.closest("#studioControls") || card.closest(".studio-grid")) return;
      if (card.id === "riskCalcCard" || card.classList.contains("val-stock-card")) return;

      const directHeader = card.querySelector(":scope > .mini-kicker, :scope > .sotd-mini-head, :scope > .panel-title, :scope > .macro-top, :scope > .event-item-head");
      // Skip if this card's own header already has a bespoke Save PNG button
      if (directHeader && directHeader.querySelector(".export-png-btn")) return;
      if (!directHeader && [...card.children].some(c => c.classList.contains("export-png-btn"))) return;
      // Avoid double button on wrapper cards that only hold other cards
      const innerCardCount = card.querySelectorAll(".card, .sotd-mini-card").length;
      if (innerCardCount > 0 && !directHeader) return;

      const guessTitle =
        cleanNodeText(directHeader ? (directHeader.querySelector("span, strong") || directHeader) : null) ||
        cleanNodeText(card.querySelector("h2, h3, strong")) ||
        cleanNodeText(card.closest("section")?.querySelector(".section-head h2")) ||
        "Snapshot";

      const btn = makeMiniPngBtn(() => exportElementToPng(card, guessTitle), guessTitle);

      if (directHeader) {
        directHeader.classList.add("has-auto-png");
        directHeader.appendChild(btn);
      } else {
        card.classList.add("has-corner-png");
        btn.classList.add("is-corner");
        card.appendChild(btn);
      }
    });
  }

  let _autoPngTimer = null;
  /* ── Sign-Based Color Coding for % / $ / Point Changes ────────────────── */
  const SIGNED_CHANGE_RE = /(^|[\s(\/])((?:[+\-−]\$?[\d,]+(?:\.\d+)?%)|(?:[+\-−]\$[\d,]+(?:\.\d+)?)|(?:\+[\d,]+(?:\.\d+)?)|(?:[\-−][\d,]+\.\d+))(?=$|[\s)\/,;·])/g;

  function formatSignedHtml(raw) {
    const escaped = escapeHtml(raw == null ? "" : String(raw));
    return escaped.replace(SIGNED_CHANGE_RE, (_, lead, tok) => {
      const isNeg = tok.startsWith("-") || tok.startsWith("−");
      return `${lead}<span class="${isNeg ? "chg-neg" : "chg-pos"}">${tok}</span>`;
    });
  }

  function renderKpiPriceDelta(raw) {
    const s = String(raw == null ? "—" : raw).trim();
    const m = s.match(/^(.+?)\s*\(([^()]*[+\-−][^()]*)\)\s*$/);
    if (!m) return formatSignedHtml(s);
    const main = escapeHtml(m[1].trim());
    const delta = formatSignedHtml(m[2].trim());
    return `<span class="kpi-main-num">${main}</span><span class="kpi-delta-line">${delta}</span>`;
  }

  function colorizeSignedDom() {
    if (/(^|\/)studio\.html/i.test(location.pathname)) return;
    const targets = document.querySelectorAll(".kpi-value, .kpi-sub, .val-kpi .val, .dh-chg");
    targets.forEach(el => {
      if (el.dataset.signedCoded) return;
      el.dataset.signedCoded = "1";
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
      const nodes = [];
      let n;
      while ((n = walker.nextNode())) {
        const p = n.parentElement;
        if (!p || p.closest(".chg-pos, .chg-neg, .badge, button, script, style, .kpi-delta-line")) continue;
        if (!SIGNED_CHANGE_RE.test(n.nodeValue)) {
          SIGNED_CHANGE_RE.lastIndex = 0;
          continue;
        }
        SIGNED_CHANGE_RE.lastIndex = 0;
        nodes.push(n);
      }
      nodes.forEach(tn => {
        const span = document.createElement("span");
        span.innerHTML = formatSignedHtml(tn.nodeValue);
        tn.replaceWith(...span.childNodes);
      });
    });
  }

  function initAutoPngObserver() {
    if (/(^|\/)studio\.html/i.test(location.pathname)) return;
    const schedule = () => {
      clearTimeout(_autoPngTimer);
      _autoPngTimer = setTimeout(() => {
        colorizeSignedDom();
        attachAutoPngButtons();
      }, 180);
    };
    schedule();
    if (typeof MutationObserver !== "undefined" && document.body) {
      const obs = new MutationObserver(schedule);
      obs.observe(document.body, { childList: true, subtree: true });
    }
  }

  window.MarketLens = {
    mountTopbar,
    mountTickerTape,
    attachScrollSpy,
    openCommandPalette,
    loadDashboardData,
    formatUtcLabel,
    formatCstLabel: formatUtcLabel,
    formatCstShort,
    formatUtcDateOnly,
    formatSignedHtml,
    renderKpiPriceDelta,
    colorizeSignedDom,
    getLatestUpdatedMs,
    downloadValuationCardPng,
    downloadValuationSummaryPng,
    downloadStockOfTheDayPng,
    exportElementToPng,
    attachAutoPngButtons,
    renderValuationCardHtml,
    renderCustomSocialCard,
    downloadAnalysisCardPng,
    downloadWeekSchedulePng,
    downloadRebalancingPng,
    downloadMacroFedPng,
    downloadEarningsPng,
    downloadMoversPng,
    downloadChartCardPng,
    getFavorites,
    isFavorite,
    toggleFavorite,
    showToast,
    copyText,
    escapeHtml,
    parsePriceNum,
    parsePct,
    pctBarCell,
    pctPill,
    tickerAvatar,
    renderRiskMeter,
    renderBiasDonut,
    fmtUsd,
    getLevels,
    renderRsiGauge,
    renderSparkline,
    renderInteractiveChart,
    applyTheme,
    getTheme,
    applyAccent,
    getAccent,
  };
})();
