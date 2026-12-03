// One metrics row per enrichment run (kept in its own n8n data table so the dashboard's Run_Log is not mixed with discovery runs).
const cfg = $('Enrichment Config').first().json;
const items = $input.all().map(function (i) { return i.json; });
const ev = $('Build Roster Evidence').first().json;
const c = { Verified: 0, 'Partially verified': 0, Estimated: 0, Missing: 0 };
items.forEach(function (r) { c[r.status] = (c[r.status] || 0) + 1; });
const aiCalls = items.length, aiErrors = items.filter(function (r) { return !r.ai_ok; }).length;
const pages = ev.run_pages_fetched || 0;
const searchesRun = Number($('Add Search Evidence').first().json.run_searches) || 0;
const cost = aiCalls * (Number(cfg.ai_cost_per_call_usd) || 0) + pages * (Number(cfg.fetch_cost_per_page_usd) || 0) + searchesRun * (Number(cfg.search_cost_usd) || 0);
const placeholders = items.filter(function (r) { return r.used_default; }).length;
const enriched = c.Verified + c['Partially verified'] + c.Estimated;
return [{ json: { run_id: items.length ? items[0].run_id : 'enrich-empty', started_at: new Date().toISOString(), mode: cfg.only_company_ids ? 'targeted' : 'batch (limit ' + cfg.firm_limit + ')',
  firms_processed: items.length, verified: c.Verified, partially_verified: c['Partially verified'], estimated: c.Estimated, missing: c.Missing,
  revenue_modeled: items.filter(function (r) { return r.rev.basis === 'Modeled estimate'; }).length, revenue_reported: items.filter(function (r) { return r.rev.basis === 'Reported'; }).length,
  queued_for_review: items.filter(function (r) { return r.queue_it; }).length, pages_fetched: pages, fetch_errors: ev.run_fetch_errors || 0, ai_calls: aiCalls, ai_errors: aiErrors,
  est_cost_usd: Math.round(cost * 10000) / 10000, cost_per_enriched_firm_usd: enriched ? Math.round(cost / enriched * 10000) / 10000 : 0,
  notes: 'Placeholder counts: ' + placeholders + '; SerpApi searches: ' + searchesRun + '. Cost = AI calls x $' + cfg.ai_cost_per_call_usd + ' (assumed, gpt-5.6-luna) + searches x $' + cfg.search_cost_usd + ' + pages x $' + cfg.fetch_cost_per_page_usd + ' (direct fetch = $0; Firecrawl would be ~$0.0008-0.001/page)' } }];
