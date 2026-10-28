# Research Viewbook — Claude Context

## What this app is
A research desk tracker for a trading team. Analysts file "views" (trade ideas) on instruments (stocks, indices, commodities). The app tracks the lifecycle: PENDING → ACTIVE → TARGET_HIT / STOP_HIT automatically.

**Owner:** Sumit Jain (not a developer — fix everything via deployed production endpoints)  
**Production URL:** https://research-viewbook-sooty.vercel.app  
**GitHub:** https://github.com/sumitjain-01/Research-Viewbook  
**Working directory:** `/Users/sumitjain/RESEARCH VIEWBOOK`

---

## Tech Stack
- Next.js 14 App Router, TypeScript
- PostgreSQL on Neon via Prisma ORM
- NextAuth.js for auth
- Vercel hosting (auto-deploys on push to `main`)
- Yahoo Finance v8 API for live prices and OHLC history (direct `fetch`, no library)
- Local dev uses SQLite (`file:./dev.db`) — production uses Neon

---

## How to push code
Sumit provides GitHub tokens from the `sumitjain-01` account. Push like this:
```bash
git remote set-url origin "https://sumitjain-01:<TOKEN>@github.com/sumitjain-01/Research-Viewbook.git"
git push origin main
git remote set-url origin "https://github.com/sumitjain-01/Research-Viewbook.git"
```

---

## Critical rules

### Yahoo Finance tickers
- Always use `.NS` (NSE) for Indian stocks — never `.BO` (BSE has data gaps)
- The `YAHOO_FALLBACK` map exists in **3 places** — keep in sync:
  - `lib/market-data/yahoo-provider.ts`
  - `components/instruments-table.tsx`
  - `components/view-editor.tsx`
- The instrument's `yahooTicker` DB field overrides the fallback map

### Middleware (auth bypass)
Any new public API endpoint must be added to the exclusion regex in `middleware.ts`:
```
'/((?!login|api/auth|api/prices|api/yahoo-search|api/run-detection|api/debug-detection|...|_next/static|...).*)'
```

### Lifecycle detection
- Runs automatically via Vercel cron (see `vercel.json`): 10:30 UTC (4 PM IST) and 21:30 UTC (after US close), Mon–Fri
- Core logic: `lib/domain.ts` → `detectLifecycle()`
- Runner: `lib/actions/detect-outcomes.ts` → `detectOutcomesForAllViews()`
- API: `app/api/run-detection/route.ts`
- Debug: `app/api/debug-detection/route.ts`
- NEUTRAL views with entry/SL/target ARE detected — direction inferred from geometry

### View filing rules (enforced in UI)
- Chart upload is mandatory
- Entry, Stop Loss, Target, Conviction are all mandatory
- CMP button auto-fills entry with live price and sets `isMarketEntry=true` → view starts ACTIVE
- `stopLossType`: TOUCH (intraday breach) or CLOSING (close beyond level) — affects detection

---

## Diagnosis when a trade shows wrong status
1. Call `https://research-viewbook-sooty.vercel.app/api/debug-detection`
2. Check `candleCount`, `fetchError`, `detectedStatus` vs `currentStatus`
3. Low `candleCount` or fetch error → wrong Yahoo ticker (switch `.BO` → `.NS`)
4. `needsUpdate: true` → call `/api/run-detection` to apply
5. If NEUTRAL view not detected → check `detectLifecycle` in `lib/domain.ts`

---

## Key files reference
| File | Purpose |
|------|---------|
| `lib/domain.ts` | `detectLifecycle`, `computeRiskReward`, outcome statuses |
| `lib/actions/detect-outcomes.ts` | Batch detection runner |
| `lib/actions/views.ts` | Save/edit views, `isMarketEntry` logic |
| `lib/market-data/yahoo-provider.ts` | Yahoo OHLC history, YAHOO_FALLBACK map |
| `components/view-editor.tsx` | Add/edit view form (CMP button, SL type toggle) |
| `components/open-trades-table.tsx` | Dashboard table with live P&L %, Live R, progress bar |
| `components/admin-settings.tsx` | Settings UI — includes "Run Detection Now" button |
| `components/instruments-table.tsx` | Instruments page with live prices |
| `app/api/prices/route.ts` | Live price endpoint (public, no auth needed) |
| `app/api/run-detection/route.ts` | Trigger lifecycle detection |
| `app/api/debug-detection/route.ts` | Diagnose detection issues |
| `vercel.json` | Cron job config |
| `middleware.ts` | Auth — add public routes here |
| `prisma/schema.prisma` | DB schema |
