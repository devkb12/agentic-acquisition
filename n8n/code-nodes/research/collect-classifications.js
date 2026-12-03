// Put retried classifications back in the original order so Merge Classification lines up with Clean and Deduplicate.
const first = $('AI Classify Firm').all().map(function (i) { return i.json; });
let failed = [];
try { failed = $('Find Failed Classifications').all().map(function (i) { return i.json; }).filter(function (j) { return j._retry_idx !== undefined; }); } catch (e) { failed = []; }
const retry = failed.length ? $input.all().map(function (i) { return i.json; }) : [];
const out = first.map(function (j) { return { json: j }; });
let fixed = 0;
failed.forEach(function (f, k) {
  const r = retry[k] || {};
  if (r.output && typeof r.output === 'object') { out[f._retry_idx] = { json: { output: r.output } }; fixed++; }
  else out[f._retry_idx] = { json: { error: 'Failed twice. First: ' + f._first_error + ' | Retry: ' + String((r.error && (r.error.message || r.error)) || 'no structured output').slice(0, 300) } };
});
if (out.length) out[0].json._classification_retry = { failed_first_pass: failed.length, fixed_on_retry: fixed };
return out;
