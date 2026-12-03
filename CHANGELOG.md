# Changelog

## 2026-12-02

Security
- The web app is private. Every page and API route needs a session from the new sign-in page (team passcode plus reviewer name, signed httpOnly cookie, 12 hours). Checked in `proxy.ts` and again in each API route. Fails closed without `DASHBOARD_PASSCODE` and `SESSION_SECRET`.
- Reviews and searches must come from the site (Origin check) and are rate limited. The reviewer name comes from the session.
- The n8n access key moved from the URL to an `x-access-key` header. n8n stores only SHA-256 fingerprints of accepted keys. Webhook CORS is limited to the Lodestar domain.
- Dashboard searches are capped at 25 a day in n8n (each one spends SerpApi, Apify and OpenAI credit).
- Security headers on every response (CSP, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, HSTS), no-store on pages and data, robots.txt disallows all.
- The n8n-hosted dashboard page and the legacy `website/` page were retired; `/webhook/truegrit` redirects to the web app.
- The API quota check workflow no longer saves run data (the SerpApi account response includes the API key).

Scoring and data
- Size screen enforced in research and in Automatic Scoring: no High Fit outside 10-400 attorneys. Verified count outside the screen: Low Fit. Estimated count: capped at Moderate with a "verify headcount" note. High Fit went from 13 to 7.
- Discovery drops clearly consumer-side firms (injury, accident, DUI, criminal, divorce, family law, immigration, bankruptcy, traffic, disability, military) before research.
- Discovery expansion: a deep pass on the largest legal markets (Richmond first) with product liability, trucking and professional liability defense phrases, plus 35 large cities not searched before.
- The site feed leaves off the fictional sample firms and duplicate rows (same name, city and state), and cleans city names.
- Unknown firm pages answer 404. Added `/api/health`.

Reliability
- Removed three unconnected placeholder nodes from the research workflow. Retries and timeouts on every HTTP and data-table node that lacked them. A failed read of existing leads now stops the run instead of treating every firm as new.
- New Error Alert workflow: any failed TrueGrit run writes a `failed` row to Run_Log and emails Dev.

Repo
- `n8n/` re-synced with the live workflows, and the enrichment, scoring and error workflows added. Code nodes exported for all five.
- 49 Code-node tests (12 new: size screen, off-target filter, dedupe, schedule) and 6 sign-in tests. CI on every push to main.
