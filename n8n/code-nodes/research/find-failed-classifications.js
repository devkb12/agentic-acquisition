// Second chance for firms whose AI classification failed (timeout or invalid structured output).
// Passes only the failed firms on, with the website text trimmed so the retry is faster.
const first = $input.all();
const bases = $('Clean and Deduplicate').all();
const out = [];
first.forEach(function (it, i) {
  const o = it.json && it.json.output;
  if (o && typeof o === 'object') return;
  const b = Object.assign({}, (bases[i] && bases[i].json) || {});
  b.website_text = String(b.website_text || '').slice(0, 9000);
  b._retry_idx = i;
  b._first_error = String((it.json && it.json.error && (it.json.error.message || it.json.error)) || 'no structured output').slice(0, 300);
  out.push({ json: b });
});
return out;
