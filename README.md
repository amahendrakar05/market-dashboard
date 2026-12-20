# 14-Ticker Market & Options Dashboard

Light-theme, zero-build static HTML dashboard deployed on Vercel (**https://mak-ashy.vercel.app**) with automated refreshes via **GitHub Actions + Vercel Git auto-deploy**.

## How it works

1. **`scripts/update_market_data.py`** (pure Python stdlib, zero pip packages) fetches 1-year daily bars for all 14 tickers (`AVGO, NVDA, SNDK, SMCI, TSLA, SPCX, MU, QQQ, SPY, MSFT, UNH, TQQQ, SQQQ, GLD`) — using **Tiingo** (`TIINGO_API_KEY` secret, recommended for GitHub Actions — free 1,000 req/day) or **Twelve Data** (`TWELVEDATA_API_KEY` secret, free 800 req/day / 8 req/min), with Stooq & Yahoo Finance as unauthenticated fallbacks — and computes:
   - Latest spot price & 1-day % change (plus pre-market price when returned)
   - Exact **20 / 50 / 200-day SMAs**
   - Exact **RSI(14)** (Wilder smoothing)
   - Exact **MACD (12, 26, 9)** line, signal, and histogram
   - Classic floor-pivot **S1 / S2 / R1 / R2** levels & pullback/breakout triggers
   - Updated 60–90 DTE target expiration window
   - *(Live option quotes, Greeks, and IV Rank are intentionally kept as `Unavailable` unless you add a dedicated options data API.)*
2. It updates **`data.json`** and syncs the embedded fallback copy inside **`index.html`**.
3. **`.github/workflows/update-market-data.yml`** runs automatically every weekday at `13:30 UTC` (7:30 AM CST / 8:30 AM CDT) **and** exposes a manual **Run workflow** button in GitHub web/mobile.
4. Every commit pushed by GitHub Actions triggers **Vercel auto-deploy** — your live URL updates automatically even when your PC is turned off.

## One-time setup (3 minutes)

1. Create a new **GitHub repository** (e.g., `market-dashboard`).
2. Push this folder to GitHub:
   ```cmd
   cd C:\Users\ashwi\.gemini\antigravity\scratch\market-dashboard
   git init
   git branch -M main
   git add .
   git commit -m "Initial market dashboard with GitHub Actions auto-refresh"
   git remote add origin https://github.com/amahendrakar05/market-dashboard.git
   git push -u origin main
   ```
3. Connect the repo in **Vercel**:
   - Open your `mak` project dashboard → **Settings → Git** → **Connect Git Repository** → select `market-dashboard`.
   - Framework Preset: **Other** (static site, no build command needed).
4. Enable workflow writes in **GitHub**:
   - Repo **Settings → Actions → General → Workflow permissions** → select **Read and write permissions** → **Save**.
5. **Test from your phone or browser:**
   - Open the repo in the GitHub app/website → **Actions** → **Update Market Dashboard Data** → **Run workflow**.
   - ~15 seconds later it commits updated data, and Vercel automatically deploys it to **https://mak-ashy.vercel.app**.

## Manual HTML/design edits

Edit `index.html` directly (even from GitHub's mobile/web editor), commit to `main`, and Vercel redeploys automatically.
