// Adds Google search snippets (SerpApi) to the evidence for firms whose website could not be read.
// Firms that already had website text were skipped by the search node (no API call), so order is unchanged.
const ev = $('Build Roster Evidence').all().map(function (i) { return i.json; });
const res = $input.all().map(function (i) { return i.json; });
let searches = 0;
return ev.map(function (f, i) {
  const r = res[i] || {};
  const organic = Array.isArray(r.organic_results) ? r.organic_results : [];
  if (!f.has_evidence) searches += 1;
  if (f.has_evidence || !organic.length) return { json: Object.assign({}, f, { search_used: false, run_searches: 0 }) };
  const lines = organic.slice(0, 10).map(function (o) {
    return '- ' + String(o.title || '') + ' | ' + String(o.link || '') + ' | ' + String(o.snippet || '').replace(/\s+/g, ' ');
  });
  const block = '=== SEARCH RESULTS (Google via SerpApi - third-party snippets, NOT the firm\'s own site) ===\n' + lines.join('\n');
  return { json: Object.assign({}, f, {
    evidence_text: (f.evidence_text ? f.evidence_text + '\n\n' : '') + block,
    search_used: true, search_urls: organic.slice(0, 10).map(function (o) { return o.link; }).filter(Boolean),
  }) };
}).map(function (it, i) { if (i === 0) it.json.run_searches = searches; return it; });
