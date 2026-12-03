// Validate and clean a settings save from the dashboard (sent as text/plain to avoid a CORS preflight).
// Only whitelisted fields with bounded values are stored, so a bad request can't break the research workflow.
const crypto = require('crypto');
// Accepted access keys, stored only as SHA-256 fingerprints. The key itself lives in Vercel (TRUEGRIT_ACCESS_KEY).
// The site sends it in the x-access-key header. Second entry = previous key, removed once the site switched.
const KEY_HASHES = ['b6c003c7b79c37c261a20dd4b47053b5081b5ea3dd40b02abcba1d74df3a5063', '5ebd2ff0494f6ab6b07c7b1375d8b8d82273f66f9ab28eb6f65e57b6783cc66d'];
function keyOk(k) { return !!k && KEY_HASHES.indexOf(crypto.createHash('sha256').update(String(k)).digest('hex')) > -1; }
const headerKey = ($json.headers || {})['x-access-key'];
let b = $json.body;
if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
b = b || {};
function clip(v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').slice(0, n).trim(); }
function n(v, lo, hi, d) { const x = Number(v); return isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d; }
function scoring(s) {
  s = s || {}; const w = s.weights || {}, z = s.size || {}, h = s.history || {}, ib = s.insurance_bands || {}, t = s.thresholds || {};
  const out = { weights: {}, size: {}, history: {}, insurance_bands: {}, thresholds: {} };
  ['insurance_defense','geography','b2b','size','history','strategic','completeness'].forEach(function (k) { out.weights[k] = n(w[k], 0, 100, 0); });
  out.size = { acc_min: n(z.acc_min, 0, 5000, 10), acc_max: n(z.acc_max, 0, 5000, 400), pref_min: n(z.pref_min, 0, 5000, 10), pref_max: n(z.pref_max, 0, 5000, 400), partial: n(z.partial, 0, 1, 0.6), outside: n(z.outside, 0, 1, 0.3), exclude_outside: z.exclude_outside === true };
  if (out.size.acc_max < out.size.acc_min) { const tmp = out.size.acc_max; out.size.acc_max = out.size.acc_min; out.size.acc_min = tmp; }
  if (out.size.pref_max < out.size.pref_min) { const tmp = out.size.pref_max; out.size.pref_max = out.size.pref_min; out.size.pref_min = tmp; }
  out.history = { pref_min: n(h.pref_min, 0, 200, 10), acc_min: n(h.acc_min, 0, 200, 5), partial: n(h.partial, 0, 1, 0.5), outside: n(h.outside, 0, 1, 0.2) };
  out.insurance_bands = { strong: n(ib.strong, -50, 200, 15), moderate: n(ib.moderate, -50, 200, 5) };
  out.thresholds = { high: n(t.high, 0, 100, 70), moderate: n(t.moderate, 0, 100, 45), min_coverage: n(t.min_coverage, 0, 100, 40) };
  if (!Object.keys(out.weights).some(function (k) { return out.weights[k] > 0; })) return null;
  return out;
}
function run(r) {
  r = r || {};
  const states = (Array.isArray(r.states) ? r.states : []).map(function (s) { return clip(s, 2).toUpperCase(); }).filter(function (s) { return /^[A-Z]{2}$/.test(s); }).slice(0, 10);
  const locs = {};
  Object.keys(r.discovery_locations || {}).slice(0, 10).forEach(function (k) {
    const st = clip(k, 2).toUpperCase(); if (!/^[A-Z]{2}$/.test(st)) return;
    const c = (r.discovery_locations[k] || []).map(function (x) { return clip(x, 60); }).filter(Boolean).slice(0, 15); if (c.length) locs[st] = c;
  });
  const q = (Array.isArray(r.search_queries) ? r.search_queries : []).map(function (x) { return clip(x, 100); }).filter(Boolean).slice(0, 8);
  if (!states.length || !q.length) return null;
  return { states: states, discovery_locations: locs, search_queries: q, limit_per_state: Math.round(n(r.limit_per_state, 1, 60, 8)),
    scrape_max_pages: Math.round(n(r.scrape_max_pages, 1, 20, 8)), maps_places_per_search: Math.round(n(r.maps_places_per_search, 5, 50, 20)),
    justia_max_pages: Math.round(n(r.justia_max_pages, 1, 40, 25)), skip_researched: r.skip_researched !== false, demo_mode: r.demo_mode === true };
}
let error = '', row = null;
const user = clip(b.user, 80), now = new Date().toISOString();
if (!keyOk(headerKey) && !keyOk(b.key)) error = 'Access key not accepted';
else if (!user) error = 'Add your name';
else if (b.action === 'save_profile') {
  const name = clip(b.name, 80), sc = scoring(b.scoring);
  if (!name) error = 'Give the profile a name';
  else if (!sc) error = 'At least one weight must be above zero';
  else row = { key: 'profile:' + name, value_json: JSON.stringify(sc), updated_by: user, updated_at: now };
} else if (b.action === 'save_active') {
  const sc = scoring(b.scoring), rn = run(b.run);
  if (!sc) error = 'At least one weight must be above zero';
  else if (!rn) error = 'Search settings need at least one state and one search phrase';
  else row = { key: 'active', value_json: JSON.stringify({ profile_name: clip(b.profile_name, 80) || 'Team default', scoring: sc, run: rn }), updated_by: user, updated_at: now };
} else error = 'Unknown action';
return [{ json: { ok: !error, error: error, row: row } }];
