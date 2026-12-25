#!/usr/bin/env python3
"""
Refresh breaking market news & headlines in data.json (and embedded fallback
JSON inside index.html) from public financial RSS feeds.

Zero external dependencies (Python 3.10+ stdlib only).
Designed to run hourly via GitHub Actions (.github/workflows/update-news.yml)
and optionally after OHLC refreshes in update-market-data.yml.
"""

from __future__ import annotations

import datetime as dt
import email.utils
import html
import json
import re
import sys
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent
DATA_PATH = ROOT / "data.json"
INDEX_PATH = ROOT / "index.html"

MAX_ITEMS = 8
MAX_AGE_HOURS = 48

USER_AGENT = (
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
)

FEEDS: list[tuple[str, str]] = [
    (
        "Yahoo Finance",
        "https://feeds.finance.yahoo.com/rss/2.0/headline"
        "?s=%5EGSPC,SPY,QQQ,NVDA,AVGO,TSLA,MSFT,MU,SMCI,UNH,GLD&region=US&lang=en-US",
    ),
    ("CNBC", "https://www.cnbc.com/id/100003114/device/rss/rss.html"),
    ("CNBC Markets", "https://www.cnbc.com/id/20910258/device/rss/rss.html"),
    ("MarketWatch", "https://feeds.content.dowjones.io/public/rss/mw_topstories"),
    (
        "Google News · Markets",
        "https://news.google.com/rss/search"
        "?q=(%22S%26P+500%22+OR+Nasdaq+OR+%22Federal+Reserve%22+OR+%22Treasury+yield%22+OR+%22Dow+Jones%22)+when:1d"
        "&hl=en-US&gl=US&ceid=US:en",
    ),
    (
        "Google News · Watchlist",
        "https://news.google.com/rss/search"
        "?q=(NVDA+OR+AVGO+OR+TSLA+OR+MSFT+OR+MU+OR+SMCI+OR+SNDK+OR+SPCX+OR+UNH+OR+GLD)+stock+when:1d"
        "&hl=en-US&gl=US&ceid=US:en",
    ),
]

WATCHLIST_TOKENS = (
    "NVDA", "NVIDIA", "AVGO", "BROADCOM", "SNDK", "SANDISK", "SMCI", "SUPER MICRO",
    "TSLA", "TESLA", "SPCX", "SPACEX", "MU", "MICRON", "QQQ", "SPY", "MSFT",
    "MICROSOFT", "UNH", "UNITEDHEALTH", "TQQQ", "SQQQ", "GLD",
)

STOP_WORDS = {
    "the", "a", "an", "and", "or", "to", "of", "in", "on", "at", "for", "by",
    "with", "from", "as", "is", "are", "was", "were", "be", "that", "this",
    "it", "its", "after", "over", "into", "amid", "near", "how", "why", "what",
}

TAG_RE = re.compile(r"<[^>]+>")
WS_RE = re.compile(r"\s+")
NON_ALNUM_RE = re.compile(r"[^a-z0-9\s]")


def clean_text(raw: str | None) -> str:
    if not raw:
        return ""
    text = html.unescape(raw)
    text = TAG_RE.sub(" ", text)
    text = html.unescape(text)
    return WS_RE.sub(" ", text).strip()


def parse_pubdate(raw: str | None) -> dt.datetime | None:
    if not raw:
        return None
    raw = raw.strip()
    try:
        parsed = email.utils.parsedate_to_datetime(raw)
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=dt.timezone.utc)
        return parsed.astimezone(dt.timezone.utc)
    except (TypeError, ValueError):
        pass
    try:
        iso = raw.replace("Z", "+00:00")
        parsed = dt.datetime.fromisoformat(iso)
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=dt.timezone.utc)
        return parsed.astimezone(dt.timezone.utc)
    except ValueError:
        return None


def local_name(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def extract_domain_source(url: str, fallback: str) -> str:
    try:
        host = urlparse(url).netloc.lower()
    except Exception:
        return fallback
    host = host.removeprefix("www.").removeprefix("feeds.")
    mapping = {
        "reuters.com": "Reuters",
        "bloomberg.com": "Bloomberg",
        "cnbc.com": "CNBC",
        "marketwatch.com": "MarketWatch",
        "wsj.com": "WSJ",
        "finance.yahoo.com": "Yahoo Finance",
        "yahoo.com": "Yahoo Finance",
        "barrons.com": "Barron's",
        "ft.com": "FT",
        "investing.com": "Investing.com",
        "seekingalpha.com": "Seeking Alpha",
        "fool.com": "Motley Fool",
    }
    for key, label in mapping.items():
        if key in host:
            return label
    return fallback


def split_google_title_and_source(title: str, default_source: str) -> tuple[str, str]:
    # Google News titles typically end with " - Reuters", " - CNBC", etc.
    if " - " in title and default_source.startswith("Google News"):
        head, tail = title.rsplit(" - ", 1)
        if 2 <= len(tail) <= 32 and len(head) >= 18:
            return head.strip(), tail.strip()
    return title, default_source


def title_tokens(title: str) -> set[str]:
    norm = NON_ALNUM_RE.sub(" ", title.lower())
    return {w for w in norm.split() if len(w) > 2 and w not in STOP_WORDS}


def is_duplicate(title: str, seen_token_sets: list[set[str]]) -> bool:
    tokens = title_tokens(title)
    if not tokens:
        return True
    for prev in seen_token_sets:
        if not prev:
            continue
        overlap = len(tokens & prev)
        union = len(tokens | prev)
        if union > 0 and (overlap / union) >= 0.62:
            return True
    return False


def classify_story(title: str, body: str) -> tuple[str, str, int]:
    blob = f"{title} {body}".upper()
    score = 0

    if any(k in blob for k in ("FOMC", "FEDERAL RESERVE", "FED ", "POWELL", "PCE", "CPI", "INFLATION", "TREASURY", "YIELD", "RATE HIKE", "RATE CUT")):
        return "Fed / Macro", "badge-red", 3
    if any(k in blob for k in ("TARIFF", "CHINA", "EXPORT", "COMMERCE DEPT", "IRAN", "HORMUZ", "OIL", "CRUDE", "BRENT", "GEOPOLITIC", "SANCTION", "TRUCE")):
        return "Macro / Geo", "badge-amber", 3
    if any(k in blob for k in ("EARNINGS", "GUIDANCE", "EPS", "QUARTERLY", "REVENUE BEAT", "REVENUE MISS")):
        return "Earnings", "badge-green", 2
    if any(k in blob for k in ("GOLD", "GLD", "BULLION", "DOLLAR", "USD", "FX", "YEN", "BOJ")):
        return "Gold / FX", "badge-amber", 2
    if any(k in blob for k in ("NVDA", "NVIDIA", "AVGO", "BROADCOM", "SEMICONDUCTOR", "CHIP", "AI ", "MU", "MICRON", "SMCI", "SNDK", "SANDISK")):
        return "Chips / AI", "badge-purple", 3
    if any(k in blob for k in ("QQQ", "NASDAQ-100", "TSLA", "TESLA", "MSFT", "MICROSOFT", "SPCX", "SPACEX", "UNH", "UNITEDHEALTH", "SPY", "S&P 500")):
        score = 2 if any(t in blob for t in WATCHLIST_TOKENS) else 1
        return ("Watchlist" if score == 2 else "Markets"), ("badge-blue" if score == 2 else "badge-purple"), score
    return "Markets", "badge-blue", 0


def format_utc_short(ts: dt.datetime | None) -> str:
    if ts is None:
        return ""
    return ts.strftime("%b %d · %H:%M UTC")


def fetch_feed(source_label: str, url: str) -> list[dict]:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=18) as resp:
            raw = resp.read()
    except (urllib.error.URLError, TimeoutError) as exc:
        print(f"[warn] {source_label}: fetch failed ({exc})", file=sys.stderr)
        return []

    try:
        root = ET.fromstring(raw)
    except ET.ParseError as exc:
        print(f"[warn] {source_label}: XML parse failed ({exc})", file=sys.stderr)
        return []

    items: list[dict] = []
    for elem in root.iter():
        tag = local_name(elem.tag)
        if tag not in ("item", "entry"):
            continue

        title = ""
        link = ""
        desc = ""
        pub_raw = ""
        source_text = ""

        for child in elem:
            ctag = local_name(child.tag)
            if ctag == "title" and not title:
                title = clean_text("".join(child.itertext()))
            elif ctag == "link" and not link:
                href = (child.attrib.get("href") or "").strip()
                link = href or (child.text or "").strip()
            elif ctag in ("description", "summary", "content") and not desc:
                desc = clean_text("".join(child.itertext()))
            elif ctag in ("pubDate", "published", "updated") and not pub_raw:
                pub_raw = (child.text or "").strip()
            elif ctag == "source" and not source_text:
                source_text = clean_text("".join(child.itertext()))

        if not title or len(title) < 15:
            continue

        title, inferred_src = split_google_title_and_source(title, source_label)
        final_src = source_text or extract_domain_source(link, inferred_src)
        if final_src.startswith("Google News"):
            final_src = inferred_src.replace("Google News · ", "")

        # Keep descriptions concise and avoid duplicating the headline verbatim
        if desc and desc.lower().startswith(title.lower()[:40]):
            desc = desc[len(title):].lstrip(" -–—:·")
        if len(desc) > 220:
            desc = desc[:217].rsplit(" ", 1)[0].rstrip(".,;:") + "…"
        if not desc:
            desc = f"Latest coverage via {final_src}."

        pub_dt = parse_pubdate(pub_raw)
        items.append({
            "title": title,
            "body": desc,
            "url": link if link.startswith(("http://", "https://")) else "",
            "source": final_src,
            "publishedAt": pub_dt.strftime("%Y-%m-%dT%H:%M:%SZ") if pub_dt else "",
            "publishedLabel": format_utc_short(pub_dt),
            "_ts": pub_dt.timestamp() if pub_dt else 0.0,
        })

    print(f"[ok] {source_label}: parsed {len(items)} items")
    return items


def sync_embedded_html(data: dict) -> None:
    if not INDEX_PATH.exists():
        return
    html_text = INDEX_PATH.read_text(encoding="utf-8")
    pattern = re.compile(
        r'(<script id="embedded-data" type="application/json">)(.*?)(</script>)',
        re.DOTALL,
    )
    if not pattern.search(html_text):
        print("[warn] embedded-data script tag not found in index.html", file=sys.stderr)
        return
    embedded = json.dumps(data, indent=2).replace("</", "<\\/")
    new_html = pattern.sub(
        lambda m: f"{m.group(1)}\n{embedded}\n  {m.group(3)}",
        html_text,
        count=1,
    )
    INDEX_PATH.write_text(new_html, encoding="utf-8")
    print(f"[ok] Synced embedded fallback JSON in {INDEX_PATH}")


def main() -> int:
    if not DATA_PATH.exists():
        print(f"[error] {DATA_PATH} not found.", file=sys.stderr)
        return 1

    data = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    now_utc = dt.datetime.now(dt.timezone.utc)
    cutoff_ts = (now_utc - dt.timedelta(hours=MAX_AGE_HOURS)).timestamp()

    raw_items: list[dict] = []
    active_sources: list[str] = []
    for label, url in FEEDS:
        fetched = fetch_feed(label, url)
        if fetched:
            active_sources.append(label)
            raw_items.extend(fetched)

    if not raw_items:
        print("[warn] No RSS items fetched; keeping existing news unchanged.", file=sys.stderr)
        return 0

    # Prefer recent stories (<48h); fall back to full set if feeds return older holiday items
    recent = [i for i in raw_items if i["_ts"] >= cutoff_ts]
    pool = recent if len(recent) >= 6 else raw_items

    # Deduplicate and rank by (recency bucket + relevance score, exact timestamp)
    scored: list[dict] = []
    for item in pool:
        tag, badge_class, rel = classify_story(item["title"], item["body"])
        item["tag"] = tag
        item["badgeClass"] = badge_class
        item["_rel"] = rel
        scored.append(item)

    scored.sort(key=lambda x: (x["_ts"] >= (now_utc - dt.timedelta(hours=12)).timestamp(), x["_ts"], x["_rel"]), reverse=True)

    deduped: list[dict] = []
    seen_tokens: list[set[str]] = []
    for item in scored:
        if is_duplicate(item["title"], seen_tokens):
            continue
        seen_tokens.append(title_tokens(item["title"]))
        deduped.append({
            "tag": item["tag"],
            "badgeClass": item["badgeClass"],
            "title": item["title"],
            "body": item["body"],
            "source": item["source"],
            "url": item["url"],
            "publishedAt": item["publishedAt"],
            "publishedLabel": item["publishedLabel"],
        })
        if len(deduped) >= MAX_ITEMS:
            break

    if not deduped:
        print("[warn] All fetched items were filtered; keeping existing news unchanged.", file=sys.stderr)
        return 0

    data["news"] = deduped
    meta = data.setdefault("meta", {})
    stamp = now_utc.strftime("%b %d, %Y %H:%M UTC")
    meta["briefingUpdated"] = stamp
    meta["newsUpdatedAtUtc"] = now_utc.strftime("%Y-%m-%dT%H:%M:%SZ")
    meta["newsSources"] = ", ".join(active_sources)

    DATA_PATH.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    print(f"[ok] Updated {DATA_PATH} with {len(deduped)} fresh headlines ({stamp})")
    sync_embedded_html(data)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
