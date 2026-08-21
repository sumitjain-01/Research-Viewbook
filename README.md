# RESEARCH VIEWBOOK

**Internal Analyst View & Research Journal**

A versioned research knowledge database for an equity research desk, with a
research/trading view layer on top. It records what an analyst thought, when
they thought it, why, what levels they gave, what chart they used, how the view
changed, and what happened afterwards — and it never destroys any of it.

The question the system exists to answer:

> *"What did our team think about RELIANCE on 13 August?"*

…answered correctly even after everyone's views have changed six months later.

---

## Product overview

### The core loop

```
SEARCH INSTRUMENT  →  TEAM CONSENSUS  →  EVERY ANALYST'S CURRENT VIEW
      →  WHAT CHANGED  →  LATEST DISCUSSION  →  HISTORICAL DISCUSSIONS
      →  HISTORICAL THESES / LEVELS / CHARTS  →  ADD OR UPDATE MY VIEW
```

Press <kbd>⌘K</kbd> (or <kbd>Ctrl+K</kbd>) anywhere, type `RELIANCE`, `CRUDE`,
`NIFTY` or an alias, and you are on the instrument page in about a second.

### The one rule everything else follows

**A `ViewVersion` is written once and never updated.** "Editing a view" always
means appending a new version and re-pointing `View.currentVersionId` at it. The
old version keeps its own direction, levels, thesis, tags and charts forever.

This has consequences you can see in the UI:

- A historical discussion renders each view **as it stood on that day**, not as
  it stands now, and labels a view that has since been superseded.
- Team consensus on an old discussion is recomputed from the versions that
  existed at that cutoff — today's opinions are never painted onto an old date.
- The "What changed recently" feed is *derived* from the version chain and the
  outcome log. Nothing is written specially for it, so it cannot drift out of
  sync with the research record.
- Outcomes are append-only. Marking a new outcome keeps the earlier one.
- Analysts, instruments and reference values are **deactivated, never deleted**,
  so every historical record keeps a live relationship to what produced it.

### Nothing is hard-coded that a desk might change

The seed ships one organisation, four teams, five analysts and sixteen
instruments. None of that is a limit. Analysts, teams, instruments, asset types,
timeframes and setup tags all live in the database and are editable in Settings
— the UI derives every count, percentage and layout from what it finds, so the
application works identically with 1, 5, 20 or 100 analysts.

### Research views vs tradeable views

Entry, stop and target are **optional**. A research-only view (direction +
timeframe + thesis) is a first-class record; R:R is simply not calculated for
it, and the UI says so rather than inventing a number.

---

## Technology stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 14 (App Router, server components, server actions) |
| Language | TypeScript (strict) |
| Styling | Tailwind CSS + shadcn/ui-style components on Radix primitives |
| Database | SQLite via Prisma ORM |
| Forms | React Hook Form + Zod (the same Zod schemas re-validate on the server) |
| Charts | Recharts |
| Icons | Lucide |
| Uploads | Local filesystem (`public/uploads/charts`) behind a storage interface |

One Next.js application. No Docker, no microservices, no external services, no
paid APIs.

---

## Setup

Requirements: **Node 18.18+** (built and tested on Node 24) and npm.

```bash
npm install
```

`postinstall` runs `prisma generate` automatically.

### Database setup, migration and seed

```bash
npm run db:migrate   # apply migrations (creates prisma/dev.db)
npm run db:seed      # load the demo research record
```

Or do both from scratch in one step:

```bash
npm run db:reset     # drop, re-migrate and re-seed
```

The database URL lives in `.env`:

```
DATABASE_URL="file:./dev.db"
```

### Start

```bash
npm run dev
```

Then open **http://localhost:1409**.

---

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server on port 1409 |
| `npm run build` | Production build |
| `npm run start` | Serve the production build on port 1409 |
| `npm run db:migrate` | Apply Prisma migrations |
| `npm run db:seed` | Seed the demo research record |
| `npm run db:reset` | Drop, re-migrate and re-seed from scratch |
| `npm run db:studio` | Open Prisma Studio to inspect the data |
| `npm run db:generate` | Regenerate the Prisma client |
| `npm run db:fresh` | Drop and re-migrate with **no** demo data (for real use) |
| `npm run detect:outcomes` | Replay price data and update view outcomes now |

---

## Current analyst

Authentication is deliberately out of scope for the MVP. The top bar has a
**Current Analyst** selector, populated from the active analysts in the
database and persisted to `localStorage`. The app behaves as though the selected
analyst is signed in — new views are filed under them, and *My Views* is scoped
to them.

All of that reads from one hook (`useCurrentAnalyst` in
`components/providers.tsx`), so replacing it with real SSO means changing that
provider and nothing else.

---

## Demo data included

Seeded by `prisma/seed.ts` (deterministic — the same data every time):

- 1 organisation, 4 teams, 5 analysts, 16 instruments
- 34 discussions, 114 views, 137 view versions, 176 outcome records
- 109 chart attachments, 22 comments, 233 activity entries
- Setup tags across Technical and Fundamental categories, 5 timeframes,
  8 asset types, 7 market regimes

**RELIANCE** carries the flagship narrative — three discussions in which Sumit
Jain's single view moves through three versions (bullish 1460/1410/1600 →
bullish 1490/1440/1650 → bearish 1520/1560/1380), while other analysts hold
different views, some with multiple versions of their own. Team consensus moves
from 4-0-1 bullish to 2-1-2 split across the three meetings, and every old chart
stays attached to the version it was filed with.

**CRUDE OIL**, **NIFTY** and **TCS** carry further narratives covering bullish,
bearish, neutral, research-only and tradeable views, plus target-hit, stop-hit,
invalidated and expired outcomes — enough for the analytics pages to be
meaningful on first launch.

---

## Project structure

```
app/
  page.tsx                    Dashboard
  instruments/                Instrument list and the instrument page
  discussions/                Discussion list, creation, historical snapshot
  views/[id]/                 View detail — versions, outcome, activity
  analysts/[id]/              Analyst profile and performance
  analytics/                  Team analytics
  my-views/                   Analyst-scoped, fully filtered list
  search/                     Full-page search
  settings/                   Admin: analysts, teams, instruments, reference data
  api/                        search · upload · discussions · market
components/                   UI and research components (see below)
lib/
  domain.ts                   Pure business logic — R:R, consensus, formatting
  queries.ts                  Read layer (server-only)
  actions/                    Server actions — the only place that writes
  validation.ts               Zod schemas shared by client and server
  market-data/                Market data behind a provider interface
  storage.ts                  Chart storage behind a storage interface
prisma/
  schema.prisma               The data model
  seed.ts                     Demo research record
public/uploads/charts/        Uploaded and seeded chart images
```

Notable components: `GlobalSearch`, `InstrumentHeader`, `ConsensusCard`,
`AnalystViewCard`, `DiscussionCard`, `ChangeLog`, `VersionHistory`,
`ViewEditor`, `ChartViewer`, `ChartUploader`, `PriceChart`, `ActivityFeed`,
`FilterBar`, `PerformanceTable`, `AdminSettings`, `CommentThread`.

---

## Charts

Analysts can **paste from the clipboard** (⌘V), **drag and drop**, or browse for
a file. Uploads are restricted to PNG, JPEG, WebP and GIF up to 8 MB; the server
sniffs magic bytes rather than trusting the declared MIME type, and the storage
layer generates the filename so a hostile name cannot escape the upload
directory.

Multiple charts per version are supported, one marked primary.

Files are written to `public/uploads/charts` through the `ChartStorage`
interface in `lib/storage.ts`. Moving to S3 or Cloudinary means implementing the
same two methods (`save`, `remove`) and swapping the export — callers only ever
see `{ fileName, filePath, mimeType, fileSize }`.

---

## Market data integration

Prices come from **local parquet OHLCV files** on disk:

- Indian stocks: `/Users/sumitjain/Documents/Positional Strategy/data/ohlcv`
  (`TICKER.NS_1d.parquet`)
- US stocks: `/Users/sumitjain/Documents/Positional Strategy/data/ohlcv_us`
  (`TICKER_1d.parquet`)

`lib/market-data/local-provider.ts` reads them via a tiny Python helper
(`scripts/read-parquet.py`, uses pandas/pyarrow). For any ticker with **no**
local file, the deterministic mock engine fills in so charts are never empty —
the chart footer says which source is in use. Paths are configured at the top of
`local-provider.ts`.

Everything talks to one interface (`lib/market-data/types.ts`):

```ts
interface MarketDataProvider {
  readonly name: string;
  getQuote(ticker: string): Promise<Quote | null>;
  getQuotes(tickers: string[]): Promise<Record<string, Quote>>;
  getHistory(ticker: string, range: Range): Promise<Candle[]>;
}
```

To go live, implement that interface against your vendor and select it in
`lib/market-data/index.ts`:

```ts
const provider: MarketDataProvider =
  process.env.MARKET_DATA_PROVIDER === 'vendor'
    ? new VendorProvider(process.env.VENDOR_API_KEY!)
    : new MockMarketDataProvider();
```

No page, component or query imports a provider directly, so nothing else
changes. The dashboard's "approaching a level" panel, the instrument header
quote and the price chart all start showing real numbers immediately.

---

## Automatic outcome detection

Every open view with a **complete tradeable setup** (entry, stop and target) is
replayed against real price history from the day it was filed, and moved through
its lifecycle automatically:

```
PENDING  →  ACTIVE (entry triggered)  →  TARGET_HIT / STOP_HIT
```

- A view starts **PENDING** — the position is not live until price reaches the
  entry. A research-only view (no levels) is **ACTIVE** the moment it is filed.
- **Bullish** triggers when a daily high ≥ entry; **bearish** when a low ≤ entry.
  After the trigger, a low ≤ stop is a **stop hit** and a high ≥ target is a
  **target hit**. When both fall inside one day the day is resolved to the stop,
  conservatively — a desk is never credited a win it might not have taken.
- Every transition is appended to the same append-only `ViewOutcome` log the
  manual UI writes to, with the real date it happened and a derived R result.
  The detector only ever moves a view *forward*, so re-running is idempotent.

It runs in three places:

1. **On filing** — inline, so a view that is already triggered shows the truth
   immediately.
2. **On demand** — `npm run detect:outcomes`.
3. **Daily** — a macOS `launchd` agent
   (`scripts/com.researchviewbook.detect-outcomes.plist`) runs the job at 17:00.
   Install/replace it with:

   ```bash
   cp scripts/com.researchviewbook.detect-outcomes.plist ~/Library/LaunchAgents/
   launchctl unload ~/Library/LaunchAgents/com.researchviewbook.detect-outcomes.plist 2>/dev/null
   launchctl load  ~/Library/LaunchAgents/com.researchviewbook.detect-outcomes.plist
   ```

   Output is logged to `logs/detect-outcomes.log`. The job depends on your
   parquet files being refreshed first, so schedule it after your data update.

## Deliberately future-ready, not built yet

The schema and data flow are shaped so these can be added without reshaping the
research record:
- **Alerts.** `ActivityLog` already captures direction changes, new versions,
  outcomes and new discussions, with a JSON `metadata` column.
- **Trades.** A `Trade` model exists and links to `View`, keeping research
  opinion separate from execution (`View → Trade → Position → Portfolio`).
- **Market regimes.** `MarketRegime` is a table and `ViewVersion` may reference
  it; entry is optional in the MVP.
- **Reporting and export.** Every analytic is derived at read time from
  normalised data, so daily/weekly/analyst/instrument/setup reports are queries,
  not new storage.
- **AI and natural-language search.** Theses, levels, tags, timeframes,
  conviction, outcomes and timestamps are all structured and related, which is
  what a summarisation or question-answering layer would need.

---

## Notes on correctness

- **Sample sizes are always shown** next to win rates and average R, and rows
  below the threshold are dimmed. A 100% win rate on two views is not a result,
  and the tables say so.
- **R:R is never invented.** It is calculated only from a complete, valid setup
  (bullish: stop below entry, target above; bearish: inverted), and omitted
  otherwise.
- **Consensus is always computed**, never stored, and is based on the latest
  view *per analyst* — an analyst who has spoken in five discussions is counted
  once.
- Validation runs client-side for fast feedback and again in the server action,
  which is the authority.
