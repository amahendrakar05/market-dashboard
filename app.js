/* MarketLens — Shared app helpers, theme switcher, nav & interactive SVG stock charts */
(function () {
  const THEME_KEY = "marketlens_theme";
  const CACHE_KEY = "marketlens_data_cache_v2";

  /* ── Theme ────────────────────────────────────────────────────────────── */
  function getTheme() {
    return localStorage.getItem(THEME_KEY) || "light";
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

  function sunIcon() {
    return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
  }

  function moonIcon() {
    return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
  }

  function brandIcon() {
    return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/></svg>';
  }

  function printIcon() {
    return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>';
  }

  /* ── Shared Sticky Navbar (frozen, menu-only) ─────────────────────────── */
  function mountTopbar(activePage, meta) {
    const host = document.getElementById("topbar");
    if (!host) return;
    const statusText = (meta && meta.statusLabel) || "Snapshot";
    const statusCls = (meta && meta.statusBadgeClass) || "badge-amber";

    host.className = "topbar";
    host.innerHTML = `
      <div class="topbar-inner">
        <a href="index.html" class="brand" aria-label="MarketLens Home">
          <span class="brand-mark">${brandIcon()}</span>
          <span>MarketLens</span>
        </a>
        <nav class="nav-links" aria-label="Primary">
          <a href="index.html" class="nav-link ${activePage === "overview" ? "active" : ""}">Overview</a>
          <a href="index.html#macro-calendar" class="nav-link ${activePage === "macro" ? "active" : ""}">Calendar</a>
          <a href="ticker.html" class="nav-link ${activePage === "ticker" ? "active" : ""}">Charts</a>
          <a href="options.html" class="nav-link ${activePage === "options" ? "active" : ""}">Options</a>
        </nav>
        <div class="nav-right">
          <span class="badge ${statusCls}" id="navStatusBadge"><span class="badge-dot"></span><span>${escapeHtml(statusText)}</span></span>
          <button type="button" class="icon-btn" onclick="window.print()" title="Print / Save PDF" aria-label="Print or save PDF">${printIcon()}</button>
          <button type="button" class="icon-btn" data-theme-toggle></button>
        </div>
      </div>
    `;
    applyTheme(getTheme());
    host.querySelector("[data-theme-toggle]").addEventListener("click", () => {
      applyTheme(getTheme() === "dark" ? "light" : "dark");
    });
  }

  /* ── Data Loading ─────────────────────────────────────────────────────── */
  async function loadDashboardData() {
    let fallback = null;
    const embeddedEl = document.getElementById("embedded-data");
    if (embeddedEl) {
      try {
        fallback = JSON.parse(embeddedEl.textContent);
      } catch (err) {
        console.warn("Invalid embedded data:", err);
      }
    }

    if (location.protocol.startsWith("http")) {
      try {
        const resp = await fetch(`./data.json?v=${Date.now()}`, { cache: "no-store" });
        if (resp.ok) {
          const json = await resp.json();
          try { localStorage.setItem(CACHE_KEY, JSON.stringify(json)); } catch (_) {}
          return json;
        }
      } catch (err) {
        console.warn("Fetch data.json failed:", err);
      }
    }

    if (fallback) return fallback;
    try {
      const cached = localStorage.getItem(CACHE_KEY);
      if (cached) return JSON.parse(cached);
    } catch (_) {}
    return null;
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

    // Fallback mini S2..R2 position track
    if (ticker.markerPct === null || ticker.markerPct === undefined) {
      return `<span class="badge badge-purple" style="font-size:10px;">Tracks QQQ</span>`;
    }
    const p = Math.max(4, Math.min(96, ticker.markerPct));
    return `
      <div style="width:${width}px;" title="Spot relative to S2–R2 range (next Actions run loads 90d candles)">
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
      mode = "candle",      // "candle" | "line"
      range = 90,           // 22 | 65 | 90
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
    const W = 980;
    const H = 390;
    const padL = 16;
    const padR = 92; // room for right price axis & pill tags
    const padT = 22;
    const padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    // Collect Y values to determine tight readable domain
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
    const padVal = Math.max((rawMax - rawMin) * 0.08, rawMax * 0.01);
    const yMin = rawMin - padVal;
    const yMax = rawMax + padVal;
    const ySpan = Math.max(yMax - yMin, 1e-6);

    const toY = v => padT + (1 - (v - yMin) / ySpan) * plotH;
    const stepX = bars.length > 1 ? plotW / (bars.length - 1) : plotW;
    const toX = i => padL + (bars.length > 1 ? i * stepX : plotW / 2);

    // Horizontal gridlines & axis labels
    const ticks = 6;
    let gridSvg = "";
    for (let i = 0; i <= ticks; i++) {
      const val = yMin + (i / ticks) * ySpan;
      const y = toY(val);
      gridSvg += `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--chart-grid)" stroke-width="1"/>
        <text x="${W - padR + 8}" y="${(y + 4).toFixed(1)}" fill="var(--text-faint)" font-size="11" font-family="var(--mono)">${fmtUsd(val)}</text>
      `;
    }

    // X-axis date labels (5 evenly spaced)
    let xAxisSvg = "";
    const labelIdx = [0, 0.25, 0.5, 0.75, 1].map(f => Math.round(f * (bars.length - 1)));
    [...new Set(labelIdx)].forEach(i => {
      const d = bars[i].d || "";
      const label = d.length >= 10 ? d.slice(5) : d;
      const x = toX(i);
      const anchor = i === 0 ? "start" : (i === bars.length - 1 ? "end" : "middle");
      xAxisSvg += `<text x="${x.toFixed(1)}" y="${H - 10}" text-anchor="${anchor}" fill="var(--text-faint)" font-size="11" font-family="var(--mono)">${escapeHtml(label)}</text>`;
    });

    // Support / Resistance zone shading & dashed horizontal lines
    let srSvg = "";
    const srLevels = [
      { key: "R2", val: lv.r2, color: "var(--red)", dash: "6 4", bg: "rgba(220,38,38,0.12)" },
      { key: "R1", val: lv.r1, color: "var(--red)", dash: "4 3", bg: "rgba(220,38,38,0.10)" },
      { key: "S1", val: lv.s1, color: "var(--green)", dash: "4 3", bg: "rgba(5,150,105,0.10)" },
      { key: "S2", val: lv.s2, color: "var(--green)", dash: "6 4", bg: "rgba(5,150,105,0.12)" },
    ].filter(x => Number.isFinite(x.val));

    if (showSR) {
      if (Number.isFinite(lv.r1) && Number.isFinite(lv.r2)) {
        const yTop = toY(Math.max(lv.r1, lv.r2));
        const yBot = toY(Math.min(lv.r1, lv.r2));
        srSvg += `<rect x="${padL}" y="${yTop.toFixed(1)}" width="${plotW}" height="${Math.max(2, yBot - yTop).toFixed(1)}" fill="rgba(220,38,38,0.06)"/>`;
      }
      if (Number.isFinite(lv.s1) && Number.isFinite(lv.s2)) {
        const yTop = toY(Math.max(lv.s1, lv.s2));
        const yBot = toY(Math.min(lv.s1, lv.s2));
        srSvg += `<rect x="${padL}" y="${yTop.toFixed(1)}" width="${plotW}" height="${Math.max(2, yBot - yTop).toFixed(1)}" fill="rgba(5,150,105,0.06)"/>`;
      }
      srLevels.forEach(item => {
        const y = toY(item.val);
        srSvg += `
          <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="${item.color}" stroke-width="1.3" stroke-dasharray="${item.dash}" opacity="0.88"/>
          <g transform="translate(${W - padR + 4}, ${(y - 9).toFixed(1)})">
            <rect width="82" height="18" rx="4" fill="${item.color}"/>
            <text x="5" y="12.5" fill="#fff" font-size="10" font-weight="700" font-family="var(--mono)">${item.key} ${item.val.toFixed(2)}</text>
          </g>
        `;
      });
    }

    // SMA lines helper
    function smaPath(prop, color) {
      let d = "";
      let open = false;
      bars.forEach((b, i) => {
        if (!Number.isFinite(b[prop])) { open = false; return; }
        d += `${open ? "L" : "M"}${toX(i).toFixed(1)},${toY(b[prop]).toFixed(1)} `;
        open = true;
      });
      return d ? `<path d="${d}" fill="none" stroke="${color}" stroke-width="1.7" stroke-linejoin="round" opacity="0.92"/>` : "";
    }

    let smaSvg = "";
    if (showSMA20) smaSvg += smaPath("s20", "var(--sma20)");
    if (showSMA50) smaSvg += smaPath("s50", "var(--sma50)");
    if (showSMA200) smaSvg += smaPath("s200", "var(--sma200)");

    // Candles or Area Line
    let seriesSvg = "";
    if (mode === "candle") {
      const candleW = Math.max(3, Math.min(11, stepX * 0.62));
      bars.forEach((b, i) => {
        const x = toX(i);
        const up = b.c >= b.o;
        const color = up ? "var(--green)" : "var(--red)";
        const yHigh = toY(b.h);
        const yLow = toY(b.l);
        const yOpen = toY(b.o);
        const yClose = toY(b.c);
        const bodyTop = Math.min(yOpen, yClose);
        const bodyH = Math.max(1.5, Math.abs(yClose - yOpen));
        seriesSvg += `
          <line x1="${x.toFixed(1)}" y1="${yHigh.toFixed(1)}" x2="${x.toFixed(1)}" y2="${yLow.toFixed(1)}" stroke="${color}" stroke-width="1.3"/>
          <rect x="${(x - candleW / 2).toFixed(1)}" y="${bodyTop.toFixed(1)}" width="${candleW.toFixed(1)}" height="${bodyH.toFixed(1)}" rx="1" fill="${color}"/>
        `;
      });
    } else {
      const pts = bars.map((b, i) => `${toX(i).toFixed(1)},${toY(b.c).toFixed(1)}`).join(" ");
      const lastUp = bars[bars.length - 1].c >= bars[0].c;
      const stroke = lastUp ? "var(--green)" : "var(--red)";
      const gradId = `area-${ticker.symbol}`;
      seriesSvg = `
        <defs>
          <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${stroke}" stop-opacity="0.22"/>
            <stop offset="100%" stop-color="${stroke}" stop-opacity="0.01"/>
          </linearGradient>
        </defs>
        <polygon points="${padL},${padT + plotH} ${pts} ${toX(bars.length - 1).toFixed(1)},${padT + plotH}" fill="url(#${gradId})"/>
        <polyline points="${pts}" fill="none" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>
      `;
    }

    // Current spot marker dot
    const lastBar = bars[bars.length - 1];
    const lastX = toX(bars.length - 1);
    const lastY = toY(lastBar.c);

    stageEl.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeHtml(ticker.symbol)} stock chart with support and resistance lines">
        ${gridSvg}
        ${srSvg}
        ${seriesSvg}
        ${smaSvg}
        <circle cx="${lastX.toFixed(1)}" cy="${lastY.toFixed(1)}" r="4" fill="var(--primary)" stroke="var(--surface)" stroke-width="2"/>
        <line id="xhairV" x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" stroke="var(--text-muted)" stroke-width="1" stroke-dasharray="3 3" opacity="0"/>
        <line id="xhairH" x1="${padL}" y1="0" x2="${W - padR}" y2="0" stroke="var(--text-muted)" stroke-width="1" stroke-dasharray="3 3" opacity="0"/>
        <circle id="xhairDot" cx="0" cy="0" r="4.5" fill="var(--text)" stroke="var(--surface)" stroke-width="2" opacity="0"/>
        ${xAxisSvg}
        <rect id="chartHit" x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="transparent" style="cursor:crosshair;"/>
      </svg>
    `;

    // Interactive crosshair tooltip
    const svg = stageEl.querySelector("svg");
    const hit = stageEl.querySelector("#chartHit");
    const xv = stageEl.querySelector("#xhairV");
    const xh = stageEl.querySelector("#xhairH");
    const xd = stageEl.querySelector("#xhairDot");

    function updateCrosshair(clientX) {
      const rect = svg.getBoundingClientRect();
      const svgX = ((clientX - rect.left) / rect.width) * W;
      const clamped = Math.max(padL, Math.min(W - padR, svgX));
      const idx = bars.length > 1
        ? Math.max(0, Math.min(bars.length - 1, Math.round((clamped - padL) / stepX)))
        : 0;
      const b = bars[idx];
      const cx = toX(idx);
      const cy = toY(b.c);
      xv.setAttribute("x1", cx); xv.setAttribute("x2", cx); xv.setAttribute("opacity", "0.75");
      xh.setAttribute("y1", cy); xh.setAttribute("y2", cy); xh.setAttribute("opacity", "0.55");
      xd.setAttribute("cx", cx); xd.setAttribute("cy", cy); xd.setAttribute("opacity", "1");

      const dayChg = b.o ? ((b.c - b.o) / b.o * 100) : 0;
      const chgColor = dayChg >= 0 ? "#34d399" : "#fb7185";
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
      const left = relX + 16 + tipW > stageRect.width ? Math.max(8, relX - tipW - 14) : relX + 14;
      tooltipEl.style.left = `${left}px`;
      tooltipEl.style.top = "14px";
    }

    function hideCrosshair() {
      xv.setAttribute("opacity", "0");
      xh.setAttribute("opacity", "0");
      xd.setAttribute("opacity", "0");
      tooltipEl.style.opacity = "0";
    }

    hit.addEventListener("mousemove", e => updateCrosshair(e.clientX));
    hit.addEventListener("mouseleave", hideCrosshair);
    hit.addEventListener("touchmove", e => {
      if (e.touches && e.touches[0]) updateCrosshair(e.touches[0].clientX);
    }, { passive: true });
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
      stageEl.innerHTML = `
        <div class="empty-state" style="margin:24px 0;">
          <strong>No direct numeric price ladder for ${escapeHtml(ticker.symbol)}.</strong><br/>
          ${ticker.symbol === "TQQQ" || ticker.symbol === "SQQQ"
            ? 'This leveraged ETF resets daily — view <a href="ticker.html?s=QQQ" style="color:var(--primary);font-weight:600;text-decoration:underline;">QQQ Chart &amp; Levels →</a> for underlying support &amp; resistance.'
            : 'Run the GitHub Actions workflow to populate 90-day daily price candles.'}
        </div>
      `;
      return;
    }

    const W = 980;
    const H = 340;
    const padL = 138;
    const padR = 110;
    const padT = 26;
    const padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const vals = items.map(i => i.val);
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals);
    const padVal = Math.max((maxV - minV) * 0.14, maxV * 0.02);
    const yMin = minV - padVal;
    const yMax = maxV + padVal;
    const toY = v => padT + (1 - (v - yMin) / Math.max(yMax - yMin, 1e-6)) * plotH;

    // Zone shading
    let zones = "";
    if (Number.isFinite(lv.r1) && Number.isFinite(lv.r2)) {
      const y1 = toY(Math.max(lv.r1, lv.r2));
      const y2 = toY(Math.min(lv.r1, lv.r2));
      zones += `<rect x="${padL}" y="${y1}" width="${plotW}" height="${Math.max(3, y2 - y1)}" rx="4" fill="rgba(220,38,38,0.08)"/>`;
    }
    if (Number.isFinite(lv.s1) && Number.isFinite(lv.s2)) {
      const y1 = toY(Math.max(lv.s1, lv.s2));
      const y2 = toY(Math.min(lv.s1, lv.s2));
      zones += `<rect x="${padL}" y="${y1}" width="${plotW}" height="${Math.max(3, y2 - y1)}" rx="4" fill="rgba(5,150,105,0.08)"/>`;
    }

    // Spread close labels slightly vertically to prevent overlap
    items.sort((a, b) => b.val - a.val);
    let lastLabelY = -999;
    const lines = items.map(item => {
      const y = toY(item.val);
      const labelY = Math.max(lastLabelY + 18, y);
      lastLabelY = labelY;
      const pct = Number.isFinite(lv.spot) && lv.spot > 0 && !item.solid
        ? `${((item.val - lv.spot) / lv.spot * 100 >= 0 ? "+" : "")}${((item.val - lv.spot) / lv.spot * 100).toFixed(1)}%`
        : "SPOT";
      return `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="${item.color}" stroke-width="${item.solid ? 2.6 : 1.5}" ${item.dash ? `stroke-dasharray="${item.dash}"` : ""}/>
        <text x="${padL - 10}" y="${(labelY + 4).toFixed(1)}" text-anchor="end" fill="${item.color}" font-size="11.5" font-weight="${item.solid ? 700 : 600}">${escapeHtml(item.label)}</text>
        <g transform="translate(${W - padR + 8}, ${(labelY - 10).toFixed(1)})">
          <rect width="94" height="20" rx="5" fill="${item.solid ? "var(--primary)" : "var(--bg-subtle)"}" stroke="${item.color}" stroke-width="1"/>
          <text x="8" y="13.5" fill="${item.solid ? "#fff" : "var(--text)"}" font-size="10.5" font-weight="600" font-family="var(--mono)">${fmtUsd(item.val)} · ${pct}</text>
        </g>
      `;
    }).join("");

    stageEl.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeHtml(ticker.symbol)} support and resistance price ladder">
        <rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" rx="8" fill="var(--bg-subtle)" opacity="0.45"/>
        ${zones}
        ${lines}
      </svg>
    `;
  }

  window.MarketLens = {
    mountTopbar,
    loadDashboardData,
    escapeHtml,
    parsePriceNum,
    fmtUsd,
    getLevels,
    renderRsiGauge,
    renderSparkline,
    renderInteractiveChart,
    applyTheme,
    getTheme,
  };
})();
