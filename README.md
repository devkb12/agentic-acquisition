# Agentic Acquisition Intelligence — TrueGrit Capital × VIMANA

ASU MSAIB capstone. An n8n research agent that finds insurance-defense law firms in Florida, Georgia, North Carolina, South Carolina and Virginia, reads their websites, checks public records, scores each firm against the sponsor's acquisition criteria, and writes everything to Google Sheets for a person to review. The output is research for a human reviewer. It does not decide to pursue any firm.

**Live dashboard:** https://truegrit-dashboard.vercel.app (private: sign in with the team passcode)

## How it works

```
Run Configuration ─► Build Discovery Queries (city × search phrase)
   ├─ SerpApi (Google Maps)            ┐
   ├─ Apify Google Maps scraper        │
   ├─ Sunbiz Daily (FL registry)       │─► Merge ─► Normalize ─► Parse/dedupe (skip firms already in Company_Leads)
   ├─ USAspending.gov                  │      └─► Firm Universe data table (every in-scope firm, before the research cap)
   └─ Justia insurance-defense listings┘   (added Nov 11 after sponsor feedback; also gives a lower-bound attorney count)
Read firm websites: Apify website-content-crawler (direct homepage fetch as fallback)
   ─► Clean text ─► OpenAI classification (practice, defense vs plaintiff, civil vs criminal, carriers, size)
Score: insurance keyword scorecard (sponsor criteria v2.3) + revenue estimate (attorneys × $300k–$500k)
   ─► Sunbiz entity lookup ─► USAspending award lookup ─► Acquisition Fit Score
   ─► High/Moderate fits get deeper AI research ─► Google Sheets
Sheets: Company_Leads, AI_Analysis, Source_Log, Review_Queue, Run_Log, Dashboard_Summary
```

Hard gates: firms that are mainly plaintiff-side or criminal are rated Low Fit whatever their score. High Fit also needs strong insurance-defense evidence and must not be a mixed plaintiff/defense practice (otherwise capped at Moderate with a reviewer flag). The size screen is 10–400 attorneys and is enforced: a firm outside it cannot be High Fit (a verified count outside the screen makes it Low Fit; an estimated count caps it at Moderate with a "verify headcount" note). Fit weights are provisional until the sponsors confirm a rubric.

## Testing and evaluation

```bash
node evaluation/tests/run_tests.js       # 49 tests that run the real Code-node JavaScript (normal, boundary, edge, exception, failure, adversarial, size screen, discovery filters, schedule)
cd web && npm test                       # sign-in gate tests (Node 22.6 or later)
python3 evaluation/compute_metrics.py    # metrics, baselines and the before/after replay from the live-data snapshots
```

Results as of Nov 11, 2026: 37/37 tests pass (34/37 before the evaluation-driven scoring fix); 89 live firms researched, 3,345 evidence rows, 25/25 n8n executions succeeded. See [the evaluation report](evaluation/EVALUATION_REPORT.md).

CI (`.github/workflows/ci.yml`) runs on every push to main: web lint, typecheck, UI guard, tests and build, the Code-node tests, a JSON check of the workflow exports and a secret scan.

As of Dec 2, 2026 the research covers five states and about 830 researched firms. The research workflow runs every 30 minutes during the discovery boost (through Dec 5), then once per weekday at 5 AM Phoenix, one state per day.

## Repository layout

| Path | What it is |
|---|---|
| `n8n/research-workflow.json` | The main research workflow (68 nodes): discovery, website reading, AI classification, scoring and the sheet writes. |
| `n8n/enrichment-workflow.json` | Attorney count and revenue enrichment (28 nodes), every 30 minutes. |
| `n8n/scoring-workflow.json` | Automatic Scoring (15 nodes): rescores every firm with the validated attorney count and saved settings every 30 minutes. |
| `n8n/dashboard-workflow.json` | Dashboard back end (38 nodes): the JSON data feed (`/webhook/truegrit-data`), review decisions (`/webhook/truegrit-review`), settings and on-demand searches (`/webhook/truegrit-research`, capped at 25 a day). `/webhook/truegrit` now redirects to the web app. |
| `n8n/error-workflow.json` | Error Alert: when any TrueGrit workflow fails it writes a `failed` row to Run_Log and emails Dev. |
| `n8n/code-nodes/` | Every Code node's JavaScript as a separate file (research, dashboard, enrichment, scoring, error), for reading, diffs and tests. |
| `web/` | Lodestar, the dashboard: a Next.js app with a home page, the review workspace, firm files and a data explorer. See [The web app](#the-web-app). |
| `docs/screenshots/` | Screenshots of the previous dashboard. |
| `evaluation/` | **Assignment 3 test & evaluation**: [report](evaluation/EVALUATION_REPORT.md), [test set](evaluation/TEST_CASES.md), executable tests, metrics script, live-data snapshots and results. |

## Keeping the repo and n8n in sync

The live workflows run in n8n cloud (agenticacquisitions.app.n8n.cloud). The files in `n8n/` are exports of those workflows (last synced Dec 2, 2026). After changing a workflow in n8n, export it again and refresh `n8n/code-nodes/` so the tests run against the live code. Do not re-import an older file over a live workflow: it would undo changes made since.

## Setting it up in another n8n account

1. In n8n choose **Import from File** and import the five JSON files. Import `error-workflow.json` first, publish it, then set it as the error workflow of the other four.
2. Create credentials with these names, or re-link each node to your own: `SerpApi API key (Dev)`, `Apify API token (Dev)`, `Sunbiz-API-Key`, OpenAI, Google Sheets OAuth and Gmail. No API keys are stored in this repository. They live in n8n credentials.
3. Point the Google Sheets nodes at your copy of the TrueGrit sheet, which needs the six tabs listed above.
4. Adjust **Run Configuration** to change states, cities, search phrases, firms per state, and demo or live mode.
5. The dashboard workflow checks the site's access key against SHA-256 fingerprints in its Validate and Check Feed Key nodes (`KEY_HASHES`). To use your own key, put the SHA-256 hex of it there and the key itself in Vercel as `TRUEGRIT_ACCESS_KEY`.
6. Publish the workflows.

## The web app

`web/` is a Next.js 16 app (React 19, TypeScript, plain CSS on design tokens). It follows an editorial design system: serif headings, small sans-serif text, one blue accent, hairline structure, light and dark themes, documented in [`web/docs/ui.md`](web/docs/ui.md) and checked by `npm run check`. The whole site is private: every page and API route needs a session from the sign-in page (team passcode plus the reviewer's name, kept in a signed httpOnly cookie for 12 hours). `proxy.ts` checks the session first and each API route checks it again. Its server routes read the n8n data feed and send review decisions to n8n with the access key in an `x-access-key` header, so the key stays on the server and never appears in a URL or the browser. Reviews and searches must come from the site itself and are rate limited, and the name on a review comes from the session. The joined feed is cached in memory for five minutes, so most visits load in about a second instead of waiting for n8n to read all six tabs.

| Route | What it does |
|---|---|
| `/login` | Sign in with the team passcode |
| `/` | Home page explaining the research system |
| `/app` | Workspace: ranked firm table, saved firms, review pipeline, outcomes and profile, with a first-visit setup and a guided tour |
| `/firms/[id]` | Firm file: score breakdown, evidence, keyword chart, public records and the review form. Export brief prints it. |
| `/app/data` | Data explorer: the Source_Log evidence rows and the Run_Log runs |
| `/about` | Principles, methodology (read live from the workflow settings) and known limits |
| `/api/feed`, `/api/firms/[id]`, `/api/evidence`, `/api/review`, `/api/research` | Server routes backed by the n8n webhooks (sign-in required) |
| `/api/login`, `/api/logout`, `/api/health`, `/robots.txt` | Sign-in, sign-out, a public health check with no data, and a disallow-all robots file |

Profile, saved firms and the tour flag are stored in each reviewer's browser. Review decisions go to the Review_Queue tab through `/webhook/truegrit-review`.

Run it locally (Node.js 22.6 or later):

```bash
cd web
cp .env.example .env.local   # then set TRUEGRIT_ACCESS_KEY, DASHBOARD_PASSCODE and SESSION_SECRET
npm install
npm run dev
```

To deploy on Vercel, set the project's **Root Directory** to `web`, the **Framework Preset** to Next.js, and add these environment variables for Production and Preview:

| Variable | What it is |
|---|---|
| `N8N_BASE_URL` | `https://agenticacquisitions.app.n8n.cloud/webhook` |
| `TRUEGRIT_ACCESS_KEY` | The key the server sends to the n8n webhooks |
| `DASHBOARD_PASSCODE` | The team passcode for the sign-in page |
| `SESSION_SECRET` | 32 or more random characters that sign the session cookie (`openssl rand -base64 48`) |

Without `DASHBOARD_PASSCODE` and `SESSION_SECRET` nobody can sign in (the site fails closed). Every response carries security headers (CSP, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, HSTS) and `noindex`.

## Known limits

- Google Maps search returns mostly small and plaintiff-side firms. Since Dec 2, firms whose name or Google category is clearly consumer-side (injury, accident, DUI, criminal, divorce, immigration, bankruptcy, traffic) are dropped before research, and the search covers the largest legal markets with product, trucking and professional liability defense phrases. Justia's insurance-defense directory was added as a source on Nov 11; defense-bar directories (FDLA, GDLA, DRI, CLM) and the Florida Bar firm search are next. Full failure analysis: [evaluation/EVALUATION_REPORT.md](evaluation/EVALUATION_REPORT.md).
- On Apify's free plan only 5 runs can go at once. Scraper calls are spaced out and retried, and a direct homepage fetch is the fallback.
- Attorney counts, revenue and size are estimates unless a source verifies them. The dashboard labels every field Verified, Estimated or Missing.
- The dashboard access key was rotated on Nov 11, 2026 after the old one was found in this repository's history; that old key is rejected. The current key exists only in the Vercel `TRUEGRIT_ACCESS_KEY` environment variable; n8n stores only its SHA-256 fingerprint. The legacy single-file dashboard (`website/`) and the n8n-hosted page were retired on Dec 2, 2026.
- Registry checks cover Florida (Sunbiz) and federal awards (USAspending) only. Georgia, North Carolina, South Carolina and Virginia have no registry lookup yet, so entity status is empty for firms there.
- Rate limits on the web app are kept in each server instance's memory, so they are best effort; n8n's 25-searches-a-day cap is the hard limit.

## Team

Dev Bhattacharyya, Dareen Alsaeed, Hana Ryu, Madison Schuler, Jorge Cervantes Franco. Sponsors: TrueGrit Capital and VIMANA.
