// Pick existing LIVE firms to enrich (pilot-sized by default). Reads the sheet rows already loaded upstream.
const cfg = $('Enrichment Config').first().json;
function rows(n) { try { return $(n).all().map(function (i) { return i.json; }).filter(function (j) { return j && Object.keys(j).length > 0; }); } catch (e) { return []; } }
const leads = rows('Read Company_Leads');
const universe = rows('Read Firm Universe');
const queue = rows('Read Review_Queue');
const only = String(cfg.only_company_ids || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
const rank = { 'High Fit': 0, 'Moderate Fit': 1, 'Insufficient Information': 2, 'Low Fit': 3 };
const nowMs = Date.now();
const staleMs = (Number(cfg.recheck_after_days) || 30) * 86400000;
function domainOf(u) { const m = String(u || '').match(/^https?:\/\/([^\/?#:]+)/i); return m ? m[1].replace(/^www\./i, '').toLowerCase() : ''; }
const uni = {};
universe.forEach(function (u) {
  const d = String(u.domain || domainOf(u.website) || '').replace(/^www\./, '').toLowerCase();
  if (!d) return;
  if (!uni[d] || (Number(u.directory_attorney_count) || 0) > (Number(uni[d].directory_attorney_count) || 0)) uni[d] = u;
});
const queued = {};
queue.forEach(function (q) { if (q.company_id) queued[q.company_id] = true; });
const seen = {};
let list = leads.filter(function (r) { return r.company_id && r.data_mode === 'LIVE' && /^https?:\/\//i.test(String(r.website || '')); });
list = list.filter(function (r) { if (seen[r.company_id]) return false; seen[r.company_id] = true; return true; });
if (only.length) list = list.filter(function (r) { return only.indexOf(r.company_id) >= 0; });
else if (!cfg.force_recheck) list = list.filter(function (r) { const t = Date.parse(r.attorney_count_checked_at || ''); return !(t && nowMs - t < staleMs); });
list.sort(function (a, b) { return ((rank[a.final_fit] !== undefined ? rank[a.final_fit] : 4) - (rank[b.final_fit] !== undefined ? rank[b.final_fit] : 4)) || String(a.company_name).localeCompare(String(b.company_name)); });
list = list.slice(0, Number(cfg.firm_limit) || 8);
const runId = 'enrich-' + new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
return list.map(function (r) {
  const d = String(r.domain || domainOf(r.website)).replace(/^www\./, '').toLowerCase();
  const u = uni[d] || {};
  return { json: {
    run_id: runId, company_id: r.company_id, company_name: r.company_name, state: String(r.state || '').toUpperCase(), city: r.city || '',
    website: r.website, domain: d, final_fit: r.final_fit || '', insurance_band: r.insurance_band || '', insurance_score: r.insurance_score,
    prior_attorney_count: r.attorney_count, prior_revenue: r.revenue, prior_revenue_status: r.revenue_status, employee_count: r.employee_count,
    directory_attorney_count: Number(u.directory_attorney_count) || 0,
    directory_profile_url: String(u.directory_profile_urls || '').split(/[;,\s]+/).filter(Boolean)[0] || '',
    already_queued: !!queued[r.company_id],
  } };
});
