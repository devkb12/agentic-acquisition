// Send uncertain counts into the EXISTING Review_Queue (matched on company_id). For firms already queued we only add
// attorney_* columns so the existing reviewer decision and queue reason are never overwritten. Low-fit firms are flagged
// on Company_Leads only (attorney_review_flag) to keep the queue focused.
return $input.all().filter(function (it) { return it.json.queue_it; }).map(function (it) {
  const r = it.json, f = r.f;
  const row = { company_id: f.company_id, attorney_review_needed: 'Yes', attorney_review_reason: r.review_reason + (r.notes.length ? ' - ' + r.notes.join(' | ') : ''),
    attorney_count_status: r.status, attorney_count_validated: r.count === null ? 'Missing' : r.count, attorney_review_queued_at: r.checked_at };
  if (!f.already_queued) {
    Object.assign(row, { company_name: f.company_name, state: f.state, website: f.website, final_fit: f.final_fit,
      why_queued: 'Data check: ' + r.review_reason, verification_needed: r.notes.join('; '),
      recommended_next_action: f.state === 'GA' ? 'Check attorney names at gabar.org member directory, then record the confirmed count in corrections' : 'Check names against the Florida Bar lawyer directory, then record the confirmed count in corrections',
      queue_note: 'Attorney-count / revenue evidence check only. NOT approved for outreach. Not indicated as for sale.', data_mode: 'LIVE', queued_at: r.checked_at, run_id: r.run_id });
  }
  return { json: row };
});
