// New attorney/revenue columns on the existing Company_Leads row (matched on company_id). Existing columns are only
// changed where the new evidence is at least Partially verified (attorney_count) or a modeled range replaces an old one.
return $input.all().map(function (it) {
  const r = it.json, f = r.f;
  const row = {
    company_id: f.company_id,
    attorney_count_validated: r.count === null ? 'Missing' : r.count,
    attorney_count_status: r.status,
    attorney_count_confidence: r.conf,
    attorney_count_range: r.count === null ? '' : (r.lo === r.hi ? String(r.count) : r.lo + ' to ' + r.hi),
    attorney_count_method: r.method,
    attorney_count_source_types: r.sources.map(function (s) { return s.type + ': ' + s.count; }).join('; '),
    attorney_count_sources: r.sources.map(function (s) { return s.url; }).filter(Boolean).join(' ; '),
    attorney_count_checked_at: r.checked_at,
    attorney_names_found: r.names.slice(0, 60).join('; '),
    attorney_names_bar_matched: r.matched.join('; '),
    attorney_count_mismatch_notes: r.notes.concat(r.ai_notes ? ['AI note: ' + r.ai_notes] : []).join(' | '),
    website_roster_count: r.W, bar_roster_count: r.B, directory_listing_count: r.D, website_stated_count: r.stated || '',
    attorney_review_flag: r.needs_review ? 'Yes' : 'No',
    revenue_basis: r.rev.basis,
    revenue_low: r.rev.low === null ? '' : r.rev.low, revenue_base: r.rev.base === null ? '' : r.rev.base, revenue_high: r.rev.high === null ? '' : r.rev.high,
    revenue_range_display: r.rev.display,
    revenue_formula: r.rev.formula,
    revenue_assumptions: r.profile_label + (r.ins_focus ? ' (firm scored as insurance-focused)' : ' (insurance focus not established)'),
    revenue_benchmark_source: r.profile_source,
    revenue_sponsor_comparison: r.rev.sponsor,
    revenue_confidence: r.rev.confidence,
    revenue_modeled_at: r.checked_at,
    enrichment_run_id: r.run_id,
  };
  if (r.count !== null && (r.status === 'Verified' || r.status === 'Partially verified')) {
    row.attorney_count = r.count;
    row.in_size_band = r.count >= 10 && r.count <= 400 ? 'Yes' : 'No';
  }
  if (r.rev.basis === 'Missing' && String(f.prior_revenue_status || '').toLowerCase() !== 'reported') {
    row.revenue_estimate = ''; row.revenue = 'Unknown'; row.revenue_status = 'unknown';
  }
  if (r.rev.basis === 'Modeled estimate') {
    row.revenue_estimate = r.rev.display;
    if (String(f.prior_revenue_status || '').toLowerCase() !== 'reported') { row.revenue = r.rev.display; row.revenue_status = 'estimated'; }
  }
  return { json: row };
});
