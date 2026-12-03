// Validate an on-demand search from the dashboard. Two kinds:
//   area: { state, city, queries[] }  -> Google Maps search for firms in one city
//   firm: { name, state, city? }      -> research one named firm
const crypto = require('crypto');
// Accepted access keys, stored only as SHA-256 fingerprints. The key itself lives in Vercel (TRUEGRIT_ACCESS_KEY).
// The site sends it in the x-access-key header. Second entry = previous key, removed once the site switched.
const KEY_HASHES = ['b6c003c7b79c37c261a20dd4b47053b5081b5ea3dd40b02abcba1d74df3a5063', '5ebd2ff0494f6ab6b07c7b1375d8b8d82273f66f9ab28eb6f65e57b6783cc66d'];
function keyOk(k) { return !!k && KEY_HASHES.indexOf(crypto.createHash('sha256').update(String(k)).digest('hex')) > -1; }
const headerKey = ($json.headers || {})['x-access-key'];
const STATES = ['FL', 'GA', 'NC', 'SC', 'VA', 'AL', 'TN', 'MS', 'LA', 'TX'];
let b = $json.body;
if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
b = b || {};
function clip(v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').slice(0, n).trim(); }
const mode = b.mode === 'firm' ? 'firm' : 'area';
const state = clip(b.state, 2).toUpperCase();
const city = clip(b.city, 60);
const user = clip(b.user, 80) || 'Dashboard user';
let error = '', request = null;
if (!keyOk(headerKey) && !keyOk(b.key)) error = 'Access key not accepted';
else if (STATES.indexOf(state) === -1) error = 'Pick a supported state';
else if (mode === 'firm') {
  const name = clip(b.name, 120);
  if (name.length < 3) error = 'Enter the firm name';
  else request = { mode: 'firm', state: state, city: city, queries: [name + (city ? '' : ' law firm')], limit: 3, places: 5, label: name, user: user };
} else {
  const q = (Array.isArray(b.queries) ? b.queries : [b.query]).map(function (x) { return clip(x, 100); }).filter(Boolean).slice(0, 3);
  if (!city) error = 'Enter a city';
  else if (!q.length) error = 'Enter a search phrase';
  else request = { mode: 'area', state: state, city: city, queries: q, limit: 15, places: 20, label: q.join(', ') + ' in ' + city + ', ' + state, user: user };
}
// Hard cap on dashboard searches (each one spends SerpApi, Apify and OpenAI credit): 25 per day, Phoenix time.
const store = $getWorkflowStaticData('global');
const day = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Phoenix' });
if (store.searchDay !== day) { store.searchDay = day; store.searchCount = 0; }
if (!error && request) {
  if ((store.searchCount || 0) >= 25) { error = 'The daily search limit (25) is reached. Try again tomorrow.'; request = null; }
  else store.searchCount = (store.searchCount || 0) + 1;
}
const started_at = new Date().toISOString();
return [{ json: { ok: !error, error: error, request: request ? Object.assign(request, { started_at: started_at }) : null } }];
