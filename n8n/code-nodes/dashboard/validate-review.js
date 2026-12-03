// Parse the review sent by the page (sent as text/plain to avoid a CORS preflight) and check the access key.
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
const allowed = ['Investigate further', 'Needs more evidence', 'Not a fit', 'Data corrected'];
let error = '';
if (!keyOk(headerKey) && !keyOk(b.key)) error = 'Access key not accepted';
else if (!clip(b.company_id, 200)) error = 'Missing firm id';
else if (allowed.indexOf(b.decision) === -1) error = 'Choose a decision';
else if (!clip(b.reviewer, 80)) error = 'Add your name';
return [{ json: { ok: !error, error: error, row: { company_id: clip(b.company_id, 200), company_name: clip(b.company_name, 200),
  reviewer_decision: b.decision, reviewer_notes: clip(b.notes, 2000), reviewer_corrections: clip(b.corrections, 1000),
  reviewed_by: clip(b.reviewer, 80), reviewed_at: new Date().toISOString() } } }];
