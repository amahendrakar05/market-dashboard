#!/usr/bin/env python3
"""
Refresh market-dashboard data.json (and embedded fallback JSON in index.html)
using Yahoo Finance public daily chart JSON bars.

Zero external dependencies (Python 3.10+ stdlib only).
Does NOT fabricate live option quotes, Greeks, or IV Rank — those stay
explicitly marked "Unavailable" unless an options feed is added.
"""

from __future__ import annotations

import csv
import datetime as dt
import io
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_PATH = ROOT / "data.json"
INDEX_PATH = ROOT / "index.html"

UNIVERSE = [
    ("AVGO", "Broadcom Inc.", "Equity"),
    ("NVDA", "NVIDIA Corp.", "Equity"),
    ("SNDK", "SanDisk Corp.", "Equity"),
    ("SMCI", "Super Micro Computer, Inc.", "Equity"),
    ("TSLA", "Tesla, Inc.", "Equity"),
    ("SPCX", "SpaceX (Post-IPO)", "Equity"),
    ("MU", "Micron Technology, Inc.", "Equity"),
    ("QQQ", "Invesco QQQ Trust", "ETF"),
    ("SPY", "SPDR S&P 500 ETF Trust", "ETF"),
    ("MSFT", "Microsoft Corp.", "Equity"),
    ("UNH", "UnitedHealth Group Inc.", "Equity"),
    ("TQQQ", "ProShares UltraPro QQQ (3x Daily)", "ETF"),
    ("SQQQ", "ProShares UltraPro Short QQQ (-3x)", "ETF"),
    ("GLD", "SPDR Gold Shares", "ETF"),
]

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
    ),
    "Accept": "application/json",
}


def fetch_tiingo_chart(symbol: str, api_key: str) -> dict | None:
    """Fetch 400 days of daily adjusted OHLC bars from Tiingo (free tier, CI-friendly)."""
    end = dt.date.today()
    start = end - dt.timedelta(days=400)
    url = (
        f"https://api.tiingo.com/tiingo/daily/{symbol.lower()}/prices"
        f"?startDate={start:%Y-%m-%d}&endDate={end:%Y-%m-%d}&token={api_key}"
    )
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": HEADERS["User-Agent"],
            "Accept": "application/json",
            "Content-Type": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            rows = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        print(f"[warn] {symbol} (tiingo): HTTP {exc.code}", file=sys.stderr)
        return None
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        print(f"[warn] {symbol} (tiingo): fetch failed ({exc})", file=sys.stderr)
        return None

    if not isinstance(rows, list) or len(rows) < 5:
        print(f"[warn] {symbol} (tiingo): insufficient bars returned", file=sys.stderr)
        return None

    dates, opens, highs, lows, closes = [], [], [], [], []
    last_date = ""
    for row in rows:
        try:
            date_s = str(row.get("date", ""))[:10]
            o = float(row.get("adjOpen") if row.get("adjOpen") is not None else row["open"])
            h = float(row.get("adjHigh") if row.get("adjHigh") is not None else row["high"])
            l = float(row.get("adjLow") if row.get("adjLow") is not None else row["low"])
            c = float(row.get("adjClose") if row.get("adjClose") is not None else row["close"])
            dates.append(date_s)
            opens.append(o)
            highs.append(h)
            lows.append(l)
            closes.append(c)
            last_date = date_s
        except (KeyError, TypeError, ValueError):
            continue

    if len(closes) < 5:
        return None

    return {
        "source": f"Tiingo ({last_date})",
        "dates": dates,
        "meta": {
            "regularMarketPrice": closes[-1],
            "chartPreviousClose": closes[-2] if len(closes) >= 2 else closes[-1],
        },
        "indicators": {"quote": [{"open": opens, "high": highs, "low": lows, "close": closes}]},
    }


def fetch_twelvedata_chart(symbol: str, api_key: str) -> dict | None:
    """Fetch up to 260 daily OHLC bars from Twelve Data (free tier, 8 req/min)."""
    url = (
        f"https://api.twelvedata.com/time_series?symbol={symbol.upper()}"
        f"&interval=1day&outputsize=260&order=ASC&apikey={api_key}"
    )
    req = urllib.request.Request(url, headers=HEADERS)
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        print(f"[warn] {symbol} (twelvedata): HTTP {exc.code}", file=sys.stderr)
        return None
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        print(f"[warn] {symbol} (twelvedata): fetch failed ({exc})", file=sys.stderr)
        return None

    values = payload.get("values")
    if not isinstance(values, list) or len(values) < 5:
        msg = payload.get("message") or "no bars returned"
        print(f"[warn] {symbol} (twelvedata): {msg}", file=sys.stderr)
        return None

    dates, opens, highs, lows, closes = [], [], [], [], []
    last_date = ""
    for row in values:
        try:
            date_s = str(row.get("datetime", ""))[:10]
            dates.append(date_s)
            opens.append(float(row["open"]))
            highs.append(float(row["high"]))
            lows.append(float(row["low"]))
            closes.append(float(row["close"]))
            last_date = date_s
        except (KeyError, TypeError, ValueError):
            continue

    if len(closes) < 5:
        return None

    return {
        "source": f"Twelve Data ({last_date})",
        "dates": dates,
        "meta": {
            "regularMarketPrice": closes[-1],
            "chartPreviousClose": closes[-2] if len(closes) >= 2 else closes[-1],
        },
        "indicators": {"quote": [{"open": opens, "high": highs, "low": lows, "close": closes}]},
    }


def fetch_stooq_chart(symbol: str) -> dict | None:
    """Fetch 1y+ daily OHLC bars from Stooq CSV (free, no API key, GH-friendly)."""
    end = dt.date.today()
    start = end - dt.timedelta(days=400)
    url = (
        f"https://stooq.com/q/d/l/?s={symbol.lower()}.us"
        f"&d1={start:%Y%m%d}&d2={end:%Y%m%d}&i=d"
    )
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": HEADERS["User-Agent"],
            "Accept": "text/csv,text/plain,*/*",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            text = resp.read().decode("utf-8", errors="replace").strip()
    except (urllib.error.URLError, TimeoutError) as exc:
        print(f"[warn] {symbol} (stooq): fetch failed ({exc})", file=sys.stderr)
        return None

    if not text or text.lower().startswith("no data") or "Date,Open,High,Low,Close" not in text.splitlines()[0]:
        preview = " ".join(text.splitlines()[:2])[:100]
        print(f"[warn] {symbol} (stooq): no CSV bars ({preview!r})", file=sys.stderr)
        return None

    rows = []
    reader = csv.DictReader(io.StringIO(text))
    for row in reader:
        try:
            date_s = (row.get("Date") or "").strip()
            o = float(row["Open"])
            h = float(row["High"])
            l = float(row["Low"])
            c = float(row["Close"])
            if date_s:
                rows.append((date_s, o, h, l, c))
        except (KeyError, TypeError, ValueError):
            continue

    if len(rows) < 5:
        return None

    rows.sort(key=lambda r: r[0])
    last_date, _, _, _, last_close = rows[-1]
    prev_close = rows[-2][4] if len(rows) >= 2 else last_close
    return {
        "source": f"Stooq ({last_date})",
        "dates": [r[0] for r in rows],
        "meta": {
            "regularMarketPrice": last_close,
            "chartPreviousClose": prev_close,
        },
        "indicators": {
            "quote": [
                {
                    "open": [r[1] for r in rows],
                    "high": [r[2] for r in rows],
                    "low": [r[3] for r in rows],
                    "close": [r[4] for r in rows],
                }
            ]
        },
    }


def fetch_yahoo_chart(symbol: str) -> dict | None:
    """Fallback to Yahoo Finance chart JSON (query2 then query1) with backoff."""
    hosts = ("query2.finance.yahoo.com", "query1.finance.yahoo.com")
    for host in hosts:
        url = f"https://{host}/v8/finance/chart/{symbol}?range=1y&interval=1d"
        req = urllib.request.Request(url, headers=HEADERS)
        for attempt in range(2):
            try:
                with urllib.request.urlopen(req, timeout=20) as resp:
                    payload = json.loads(resp.read().decode("utf-8"))
                results = payload.get("chart", {}).get("result") or []
                if results:
                    results[0]["source"] = "Yahoo Finance"
                    return results[0]
                break
            except urllib.error.HTTPError as exc:
                if exc.code == 429 and attempt == 0:
                    time.sleep(2.0)
                    continue
                print(f"[warn] {symbol} ({host}): HTTP {exc.code}", file=sys.stderr)
                break
            except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, KeyError) as exc:
                print(f"[warn] {symbol} ({host}): fetch failed ({exc})", file=sys.stderr)
                break
    return None


def fetch_chart(symbol: str) -> dict | None:
    tiingo_key = os.environ.get("TIINGO_API_KEY", "").strip()
    if tiingo_key:
        chart = fetch_tiingo_chart(symbol, tiingo_key)
        if chart is not None:
            return chart

    td_key = os.environ.get("TWELVEDATA_API_KEY", "").strip()
    if td_key:
        chart = fetch_twelvedata_chart(symbol, td_key)
        if chart is not None:
            return chart

    chart = fetch_stooq_chart(symbol)
    if chart is not None:
        return chart
    return fetch_yahoo_chart(symbol)


def sma(values: list[float], period: int) -> float | None:
    if len(values) < period:
        return None
    return sum(values[-period:]) / period


def ema_series(values: list[float], period: int) -> list[float]:
    if not values:
        return []
    k = 2.0 / (period + 1)
    out = [values[0]]
    for v in values[1:]:
        out.append(v * k + out[-1] * (1.0 - k))
    return out


def rsi_wilder(values: list[float], period: int = 14) -> float | None:
    if len(values) <= period:
        return None
    gains = []
    losses = []
    for i in range(1, len(values)):
        diff = values[i] - values[i - 1]
        gains.append(max(diff, 0.0))
        losses.append(max(-diff, 0.0))
    avg_gain = sum(gains[:period]) / period
    avg_loss = sum(losses[:period]) / period
    for i in range(period, len(gains)):
        avg_gain = (avg_gain * (period - 1) + gains[i]) / period
        avg_loss = (avg_loss * (period - 1) + losses[i]) / period
    if avg_loss == 0:
        return 100.0
    rs = avg_gain / avg_loss
    return 100.0 - (100.0 / (1.0 + rs))


def macd_values(values: list[float]) -> tuple[float, float, float] | None:
    if len(values) < 35:
        return None
    e12 = ema_series(values, 12)
    e26 = ema_series(values, 26)
    line = [a - b for a, b in zip(e12, e26)]
    sig = ema_series(line, 9)
    return line[-1], sig[-1], line[-1] - sig[-1]


def fmt_price(val: float | None) -> str:
    return "Unavailable" if val is None else f"${val:,.2f}"


def round_strike(val: float) -> float:
    if val >= 200:
        return round(val / 5.0) * 5.0
    if val >= 50:
        return round(val / 2.5) * 2.5
    return round(val, 0)


def compute_bias(
    price: float,
    sma50: float | None,
    sma200: float | None,
    rsi: float | None,
    symbol: str,
) -> tuple[str, str, str]:
    if symbol == "TQQQ":
        return "Neutral (3x QQQ)", "Neutral", "badge-purple"
    if symbol == "SQQQ":
        return "Inverse Hedge (-3x)", "Neutral", "badge-purple"

    score = 0
    if sma50 is not None:
        score += 1 if price >= sma50 else -1
    if sma200 is not None:
        score += 1 if price >= sma200 else -1
    if rsi is not None:
        if rsi >= 55:
            score += 1
        elif rsi <= 45:
            score -= 1

    if score >= 2:
        return "Bullish", "Bullish", "badge-green"
    if score == 1:
        return "Neutral-Bullish", "Bullish", "badge-green"
    if score <= -2:
        return "Bearish", "Bearish", "badge-red"
    if score == -1:
        return "Neutral-Bearish", "Bearish", "badge-red"
    return "Neutral", "Neutral", "badge-blue"


def build_ticker_entry(
    symbol: str,
    name: str,
    category: str,
    chart: dict,
    dte_window: str,
    prev_entry: dict | None,
) -> dict | None:
    meta = chart.get("meta") or {}
    quote = ((chart.get("indicators") or {}).get("quote") or [{}])[0]
    raw_closes = quote.get("close") or []
    raw_highs = quote.get("high") or []
    raw_lows = quote.get("low") or []
    raw_opens = quote.get("open") or [None] * len(raw_closes)
    raw_dates = chart.get("dates") or [
        dt.datetime.fromtimestamp(ts, tz=dt.timezone.utc).strftime("%Y-%m-%d")
        for ts in (chart.get("timestamp") or [])
    ]
    if len(raw_dates) < len(raw_closes):
        raw_dates = [""] * len(raw_closes)

    bars = [
        (d, o if o is not None else c, h, l, c)
        for d, o, h, l, c in zip(raw_dates, raw_opens, raw_highs, raw_lows, raw_closes)
        if h is not None and l is not None and c is not None
    ]
    if len(bars) < 5:
        return None

    dates = [b[0] for b in bars]
    opens = [b[1] for b in bars]
    highs = [b[2] for b in bars]
    lows = [b[3] for b in bars]
    closes = [b[4] for b in bars]

    spot = float(meta.get("regularMarketPrice") or closes[-1])
    prev_close = closes[-2] if len(closes) >= 2 else float(meta.get("chartPreviousClose") or spot)
    chg_pct = ((spot - prev_close) / prev_close * 100.0) if prev_close else 0.0

    pre_price = meta.get("preMarketPrice")
    if pre_price is not None:
        pre_str = f"Pre-market: ${float(pre_price):,.2f} · 1D: {chg_pct:+.2f}%"
    else:
        pre_str = f"1D close chg: {chg_pct:+.2f}% · Pre-market: Unavail."

    s20 = sma(closes, 20)
    s50 = sma(closes, 50)
    s200 = sma(closes, 200)
    rsi = rsi_wilder(closes, 14)
    macd = macd_values(closes)

    # Classic floor pivots from prior completed session
    ph, pl, pc = highs[-2], lows[-2], closes[-2]
    pivot = (ph + pl + pc) / 3.0
    r1_piv = 2.0 * pivot - pl
    s1_piv = 2.0 * pivot - ph
    r2_piv = pivot + (ph - pl)
    s2_piv = pivot - (ph - pl)

    # Combine with recent 20-day swing levels when pivots sit too tight
    swing_low_20 = min(lows[-20:]) if len(lows) >= 20 else min(lows)
    swing_high_20 = max(highs[-20:]) if len(highs) >= 20 else max(highs)
    s1 = round(min(s1_piv, spot * 0.995), 2)
    s2 = round(min(s2_piv, swing_low_20, s1 * 0.98), 2)
    r1 = round(max(r1_piv, spot * 1.005), 2)
    r2 = round(max(r2_piv, swing_high_20, r1 * 1.02), 2)

    span = max(r2 - s2, 1e-6)
    marker_pct = int(round(max(4.0, min(96.0, ((spot - s2) / span) * 100.0))))

    bias_label, bias_group, badge_class = compute_bias(spot, s50, s200, rsi, symbol)

    rsi_str = "Unavailable"
    if rsi is not None:
        tag = " (OB)" if rsi >= 70 else (" (OS)" if rsi <= 30 else "")
        rsi_str = f"{rsi:.1f}{tag}"

    macd_str = "Unavailable"
    if macd is not None:
        m_line, m_sig, m_hist = macd
        macd_str = f"{m_line:+.2f} / sig {m_sig:+.2f} (hist {m_hist:+.2f})"

    # Options setup framework anchored to real spot/S/R; IV stays Unavailable
    lo_strike = round_strike(s1 if bias_group == "Bullish" else spot * 0.95)
    hi_strike = round_strike(r1 if bias_group == "Bullish" else spot * 1.05)
    if lo_strike == hi_strike:
        hi_strike = round_strike(spot * 1.05)

    if symbol == "TQQQ":
        setup_short = f"Prefer QQQ verticals (avoid 3x decay)"
        setup_detail = (
            f"3x daily-rebalanced ETF; avoid unhedged 60–90 DTE ({dte_window}) calls due to "
            "compounding decay. Express directional views via QQQ spreads instead. Live option quotes and IV unavailable."
        )
    elif symbol == "SQQQ":
        setup_short = "Prefer QQQ bear put spreads (avoid -3x decay)"
        setup_detail = (
            f"-3x daily-rebalanced ETF; avoid long 60–90 DTE ({dte_window}) SQQQ options due to "
            "compounding decay. Prefer QQQ bear put debit spreads instead. Live option quotes and IV unavailable."
        )
    elif bias_group == "Bullish":
        setup_short = f"Bull Call Spread (${lo_strike:g}/${hi_strike:g})"
        setup_detail = (
            f"Trend leans bullish; prefer a defined-risk bull call debit spread (~${lo_strike:g}/${hi_strike:g}) "
            f"for {dte_window} on pullback near {fmt_price(s1)} or breakout above {fmt_price(r1)}. "
            "Live option quotes and IV Rank unavailable."
        )
    elif bias_group == "Bearish":
        put_hi = round_strike(spot)
        put_lo = round_strike(max(s2, spot * 0.90))
        setup_short = f"Bear Put Spread (${put_hi:g}/${put_lo:g})"
        setup_detail = (
            f"Trend leans bearish; prefer a defined-risk bear put debit spread (~${put_hi:g}/${put_lo:g}) "
            f"for {dte_window} on rejection near {fmt_price(r1)} or break below {fmt_price(s1)}. "
            "Live option quotes and IV Rank unavailable."
        )
    else:
        setup_short = f"Defined-Risk Vertical (${lo_strike:g}/${hi_strike:g})"
        setup_detail = (
            f"Neutral/mixed trend; wait for a confirmed break above {fmt_price(r1)} (bull call spread) "
            f"or below {fmt_price(s1)} (bear put spread) for {dte_window}. Live option quotes and IV Rank unavailable."
        )

    pullback = f"~{fmt_price(s1)} (invalidated <{fmt_price(s2)})"
    breakout = f">{fmt_price(r1)} (invalidated <{fmt_price(spot * 0.985)})"

    if symbol in ("TQQQ", "SQQQ"):
        sma_note = " (daily reset decay)"
    else:
        sma_note = ""

    # Build compact 90-day OHLC + rolling SMA history for interactive charts
    def rolling_sma(vals: list[float], period: int) -> list[float | None]:
        out: list[float | None] = []
        running = 0.0
        for i, v in enumerate(vals):
            running += v
            if i >= period:
                running -= vals[i - period]
            out.append(round(running / period, 2) if i >= period - 1 else None)
        return out

    rs20 = rolling_sma(closes, 20)
    rs50 = rolling_sma(closes, 50)
    rs200 = rolling_sma(closes, 200)
    start_idx = max(0, len(closes) - 90)
    history = [
        {
            "d": dates[i],
            "o": round(opens[i], 2),
            "h": round(highs[i], 2),
            "l": round(lows[i], 2),
            "c": round(closes[i], 2),
            "s20": rs20[i],
            "s50": rs50[i],
            "s200": rs200[i],
        }
        for i in range(start_idx, len(closes))
    ]

    return {
        "symbol": symbol,
        "name": name,
        "category": category,
        "price": fmt_price(spot),
        "spotMid": round(spot, 2),
        "preMarket": pre_str,
        "biasLabel": bias_label,
        "biasGroup": bias_group,
        "badgeClass": badge_class,
        "sma20": fmt_price(s20) + sma_note if s20 is not None else "Unavailable",
        "sma50": fmt_price(s50) + sma_note if s50 is not None else "Unavailable",
        "sma200": fmt_price(s200) + sma_note if s200 is not None else "Unavailable",
        "rsi": rsi_str,
        "macd": macd_str,
        "s1": fmt_price(s1),
        "s2": fmt_price(s2),
        "r1": fmt_price(r1),
        "r2": fmt_price(r2),
        "markerPct": None if symbol in ("TQQQ", "SQQQ") else marker_pct,
        "iv30": "Unavailable",
        "ivRank": "Unavailable",
        "ivRankSort": -1,
        "pullback": pullback,
        "breakout": breakout,
        "setupShort": setup_short,
        "setupDetail": setup_detail,
        "levels": {
            "spot": round(spot, 2),
            "prevClose": round(prev_close, 2),
            "chgPct": round(chg_pct, 2),
            "sma20": round(s20, 2) if s20 is not None else None,
            "sma50": round(s50, 2) if s50 is not None else None,
            "sma200": round(s200, 2) if s200 is not None else None,
            "rsi": round(rsi, 1) if rsi is not None else None,
            "s1": s1,
            "s2": s2,
            "r1": r1,
            "r2": r2,
            "macdLine": round(macd[0], 2) if macd is not None else None,
            "macdSignal": round(macd[1], 2) if macd is not None else None,
            "macdHist": round(macd[2], 2) if macd is not None else None,
        },
        "history": history,
        "_score": (1 if bias_group == "Bullish" else (-1 if bias_group == "Bearish" else 0)),
        "_rsiVal": rsi if rsi is not None else 50.0,
        "_chgPct": chg_pct,
    }


def main() -> int:
    existing = json.loads(DATA_PATH.read_text(encoding="utf-8")) if DATA_PATH.exists() else {}
    prev_by_symbol = {t["symbol"]: t for t in existing.get("tickers", [])}

    now_utc = dt.datetime.now(dt.timezone.utc)
    try:
        from zoneinfo import ZoneInfo
        cst_tz = ZoneInfo("America/Chicago")
    except Exception:
        cst_tz = dt.timezone(dt.timedelta(hours=-6), name="CST")
    now_cst = now_utc.astimezone(cst_tz)
    dte60 = now_utc + dt.timedelta(days=60)
    dte90 = now_utc + dt.timedelta(days=90)
    dte_window = f"{dte60.strftime('%b %d')} – {dte90.strftime('%b %d, %Y')}"
    date_label = now_cst.strftime("%b %d, %Y")
    hr12 = now_cst.strftime("%I").lstrip("0") or "12"
    time_label = f"{hr12}:{now_cst.strftime('%M %p %Z')}"

    updated_tickers: list[dict] = []
    live_count = 0

    tiingo_key = os.environ.get("TIINGO_API_KEY", "").strip()
    td_key = os.environ.get("TWELVEDATA_API_KEY", "").strip()
    pace_secs = 8.0 if (td_key and not tiingo_key) else 0.35

    for symbol, name, category in UNIVERSE:
        prev = prev_by_symbol.get(symbol)
        chart = fetch_chart(symbol)
        if chart is not None:
            print(f"[ok] {symbol}: fetched via {chart.get('source', 'unknown')}")
        entry = build_ticker_entry(symbol, name, category, chart, dte_window, prev) if chart else None
        if entry is not None:
            updated_tickers.append(entry)
            live_count += 1
        elif prev is not None:
            fallback = dict(prev)
            fallback["preMarket"] = f"Stale (fetch failed {date_label})"
            updated_tickers.append(fallback)
        else:
            print(f"[warn] {symbol}: skipped (no live or previous data)", file=sys.stderr)
        time.sleep(pace_secs)

    if live_count == 0:
        print("[error] All ticker fetches failed; leaving existing data untouched.", file=sys.stderr)
        return 1

    by_sym = {t["symbol"]: t for t in updated_tickers}

    # Build Macro cards
    def macro_card(sym: str, fallback_ticker_label: str) -> dict:
        t = by_sym.get(sym)
        if not t:
            return {"ticker": fallback_ticker_label, "price": "Unavailable", "badge": "Unavailable", "badgeClass": "badge-muted", "body": "Data unavailable on this run."}
        return {
            "ticker": fallback_ticker_label,
            "price": t["price"],
            "badge": t["biasLabel"],
            "badgeClass": t["badgeClass"],
            "body": (
                f"50d SMA: {t['sma50']} · 200d SMA: {t['sma200']} · RSI(14): {t['rsi']}. "
                f"Support: {t['s1']} / {t['s2']} · Resistance: {t['r1']} / {t['r2']}."
            ),
        }

    tqqq = by_sym.get("TQQQ")
    sqqq = by_sym.get("SQQQ")
    macro_cards = [
        macro_card("SPY", "SPY"),
        macro_card("QQQ", "QQQ"),
        {
            "ticker": "TQQQ / SQQQ",
            "price": f"TQQQ {tqqq['price'] if tqqq else 'Unavail.'} · SQQQ {sqqq['price'] if sqqq else 'Unavail.'}",
            "badge": "±3x Daily Reset",
            "badgeClass": "badge-purple",
            "body": (
                "Daily rebalancing introduces compounding decay on multi-week holds. "
                "Use QQQ options for 60–90 DTE positioning or limit TQQQ/SQQQ to short-term defined-risk spreads."
            ),
        },
        macro_card("GLD", "GLD"),
    ]

    # Pick Top 3 non-leveraged setups by trend strength without extreme overbought RSI
    candidates = [
        t for t in updated_tickers
        if t["symbol"] not in ("TQQQ", "SQQQ", "SPY", "QQQ") and "_rsiVal" in t
    ]
    candidates.sort(
        key=lambda t: (
            t["biasGroup"] == "Bullish",
            1 if 42 <= t["_rsiVal"] <= 66 else 0,
            t.get("_chgPct", 0.0),
        ),
        reverse=True,
    )
    top3 = []
    for idx, t in enumerate(candidates[:3], start=1):
        top3.append({
            "rank": f"#{idx} · {t['biasLabel']} Technical Setup",
            "symbol": t["symbol"],
            "price": t["price"],
            "thesis": f"50d SMA: {t['sma50']} · 200d SMA: {t['sma200']} · RSI(14): {t['rsi']}. MACD: {t['macd']}.",
            "action": f"{t['setupShort']} ({dte_window}) — pullback {t['pullback']} or breakout {t['breakout']}.",
        })

    # Strip internal helper fields before serializing
    clean_tickers = []
    for t in updated_tickers:
        clean_tickers.append({k: v for k, v in t.items() if not k.startswith("_")})

    prev_meta = existing.get("meta") or {}
    new_meta = {
        "title": "14-Ticker Market & Options Snapshot",
        "subtitle": "Technical indicators, key support/resistance, entries, and 60–90 DTE options setups",
        "statusLabel": f"Auto-Updated · {date_label} {time_label}",
        "statusBadgeClass": "badge-green",
        "snapshotDate": f"{date_label} ({time_label})",
        "dteWindow": dte_window,
        "sourceNote": (
            f"Automated refresh ({live_count}/{len(UNIVERSE)} tickers fetched on {date_label} at {time_label}). "
            "Daily OHLCV bars power 20/50/200-day SMAs, RSI(14), MACD, and pivot S/R levels. "
            "Live option quotes, Greeks, and IV Rank require a dedicated options feed and are explicitly marked Unavailable."
        ),
        "updatedAtUtc": now_utc.strftime("%Y-%m-%dT%H:%M:%SZ"),
    }
    for mkey in ("briefingUpdated", "newsUpdatedAtUtc", "newsSources", "analysisUpdatedAtUtc"):
        if mkey in prev_meta:
            new_meta[mkey] = prev_meta[mkey]

    new_data = {
        "meta": new_meta,
        "macro": macro_cards,
        "top3": top3,
        "tickers": clean_tickers,
    }

    # Preserve curated macro/earnings/movers/targets/options/news/playbook sections across OHLC refreshes
    for key in (
        "macroIntel",
        "earnings",
        "movers",
        "targets",
        "optionsIntel",
        "highProbTrades",
        "traderFramework",
        "news",
        "playbook",
        "valuations",
        "hourlyAnalysis",
        "marketPulseDec26",
        "valuationLandscape",
        "sp500Screener",
        "stockOfTheDay",
        "factCheckAudit",
    ):
        if key in existing:
            new_data[key] = existing[key]

    DATA_PATH.write_text(json.dumps(new_data, indent=2) + "\n", encoding="utf-8")
    print(f"[ok] Wrote {DATA_PATH} ({live_count}/{len(UNIVERSE)} tickers updated)")

    # Keep inline fallback JSON inside index.html in sync
    if INDEX_PATH.exists():
        html = INDEX_PATH.read_text(encoding="utf-8")
        pattern = re.compile(
            r'(<script id="embedded-data" type="application/json">)(.*?)(</script>)',
            re.DOTALL,
        )
        if pattern.search(html):
            embedded = json.dumps(new_data, indent=2).replace("</", "<\\/")
            new_html = pattern.sub(
                lambda m: f"{m.group(1)}\n{embedded}\n  {m.group(3)}",
                html,
                count=1,
            )
            INDEX_PATH.write_text(new_html, encoding="utf-8")
            print(f"[ok] Synced embedded fallback JSON in {INDEX_PATH}")
        else:
            print("[warn] embedded-data script tag not found in index.html", file=sys.stderr)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
