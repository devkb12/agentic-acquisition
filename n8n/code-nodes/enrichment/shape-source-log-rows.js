// One Source_Log row per evidence source, same schema as the main workflow (log_key, field, value, status, source, source_url ...).
const out = [];
$input.all().forEach(function (it) {
  const r = it.json, f = r.f;
  const st = r.status === 'Verified' ? 'verified' : r.status === 'Missing' ? 'unknown' : 'estimated';
  r.sources.forEach(function (s) {
    out.push({ json: { log_key: f.company_id + '|attorney_count|' + s.type + '|' + r.today, company_id: f.company_id, company_name: f.company_name, field: 'attorney_count',
      value: String(s.count), status: s.type.indexOf('Bar') === 0 || s.type === 'Firm website roster' ? st : 'estimated', source: s.type + ' - validation: ' + r.status,
      source_url: s.url || '', evidence_quote: String(s.quote || '').slice(0, 500), extracted_at: r.checked_at, data_mode: 'LIVE', run_id: r.run_id } });
  });
  out.push({ json: { log_key: f.company_id + '|attorney_count_validation|' + r.today, company_id: f.company_id, company_name: f.company_name, field: 'attorney_count_validation',
    value: r.count === null ? 'Missing' : String(r.count) + ' (' + r.status + ', confidence ' + r.conf + ')', status: st, source: r.method,
    source_url: '', evidence_quote: r.notes.join(' | ').slice(0, 500), extracted_at: r.checked_at, data_mode: 'LIVE', run_id: r.run_id } });
  if (r.rev.basis !== 'Missing') {
    out.push({ json: { log_key: f.company_id + '|revenue_estimate|' + r.today, company_id: f.company_id, company_name: f.company_name, field: 'revenue',
      value: r.rev.display, status: r.rev.basis === 'Reported' ? 'verified' : 'estimated', source: r.rev.basis + ' - ' + r.profile_label + ' - ' + r.profile_source,
      source_url: '', evidence_quote: (r.rev.formula + ' | ' + r.rev.sponsor).slice(0, 500), extracted_at: r.checked_at, data_mode: 'LIVE', run_id: r.run_id } });
  }
});
return out;
