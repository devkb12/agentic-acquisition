// JSON feed for the standalone dashboard site (same data the n8n-hosted page embeds, including shared scoring settings).
function rows(n) { try { return $(n).all().map(function (i) { return i.json; }).filter(function (j) { return j && Object.keys(j).length > 0; }); } catch (e) { return []; } }
function settings(list) {
  const out = { active: null, active_updated_by: '', active_updated_at: '', profiles: [] };
  list.forEach(function (r) {
    let v; try { v = JSON.parse(r.value_json); } catch (e) { return; }
    if (r.key === 'active') { out.active = v; out.active_updated_by = r.updated_by || ''; out.active_updated_at = r.updated_at || ''; }
    else if (String(r.key || '').indexOf('profile:') === 0) out.profiles.push({ name: String(r.key).slice(8), scoring: v, updated_by: r.updated_by || '', updated_at: r.updated_at || '' });
  });
  return out;
}
const S = settings(rows('Data: Settings'));
// Firms that are not insurance-defense targets come off the list: criminal-defense-only practices, businesses that
// are not law firms, and any company_id a reviewer has excluded. They stay in the sheet; the dashboard just skips them.
const EXCLUDE = { 'lawyerandassocinsurance.com': 'Insurance agency, not a law firm' };
// Accuracy (Dec 2): fictional sample rows and a second row for the same firm (same name, city and state) are left off too.
function normName(n) { return String(n || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9 ]/g, ' ').replace(/\b(llp|llc|pllc|pa|pc|plc|p a|p c|chartered|inc|the|law firm|law group|law offices?|attorneys at law)\b/g, ' ').replace(/ +/g, ' ').trim(); }
const firstByName = {};
function dupOf(l) {
  const k = normName(l.company_name) + '|' + String(l.city || '').toLowerCase().trim() + '|' + String(l.state || '').toUpperCase();
  if (!normName(l.company_name)) return '';
  if (firstByName[k] && firstByName[k] !== l.company_id) return firstByName[k];
  firstByName[k] = l.company_id; return '';
}
function excludeReason(l) {
  if (String(l.data_mode || '') === 'SAMPLE_DEMO') return 'Sample data (fictional firm)';
  const d = dupOf(l); if (d) return 'Duplicate of ' + d;
  if (EXCLUDE[l.company_id]) return EXCLUDE[l.company_id];
  if (String(l.civil_vs_criminal || '').trim() === 'Criminal') return 'Criminal defense only';
  if (/insurance agency|insurance services|title company|accounting firm/i.test(String(l.company_name || '') + ' ' + String(l.organization_type || ''))) return 'Not a law firm';
  return '';
}
// City cleanup: some map results put the ZIP line in the city field ("NC 27405") or use "Mt" for "Mount".
function cleanCity(l) {
  let city = String(l.city || '').trim();
  if (!city || /^[A-Z]{2} ?\d{5}/.test(city) || /^\?$/.test(city)) {
    const p = String(l.address || '').split(',').map(function (s) { return s.trim(); });
    const i = p.findIndex(function (s) { return /^[A-Z]{2} ?\d{5}/.test(s); });
    city = i > 0 ? p[i - 1] : '';
  }
  city = city.replace(/^Mt\.? /i, 'Mount ').replace(/^St /i, 'St. ');
  return city === String(l.city || '') ? l : Object.assign({}, l, { city: city });
}
const allLeads = rows('Data: Company_Leads').map(cleanCity);
const excluded = allLeads.map(function (l) { return { company_id: l.company_id, company_name: l.company_name, reason: excludeReason(l) }; }).filter(function (x) { return x.reason; });
const drop = {}; excluded.forEach(function (x) { drop[x.company_id] = true; });
function keep(list) { return list.filter(function (r) { return !drop[r.company_id]; }); }
// Pipeline funnel: where every firm stands, from discovery to the dashboard.
// discovered = unique firms in the Firm Universe table plus researched firms found before that table existed;
// researched = live rows in Company_Leads; displayed = researched minus exclusions;
// queued = discovered, not yet researched, has a website and is not tagged plaintiff/criminal/family by name or category.
function host(u) { return String(u || '').toLowerCase().trim().replace(/^[a-z]+:[/][/]/, '').replace(/^www[.]/, '').split('/')[0]; }
const universe = rows('Data: Firm Universe');
const liveLeads = allLeads.filter(function (l) { return String(l.data_mode || '') !== 'SAMPLE_DEMO'; });
const researchedKeys = {};
liveLeads.forEach(function (l) { [host(l.domain), host(l.website), String(l.company_id || '').toLowerCase()].forEach(function (k) { if (k) researchedKeys[k] = true; }); });
const STATES = {};
function st(s) { const k = String(s || '').toUpperCase() || '??'; return STATES[k] = STATES[k] || { discovered: 0, researched: 0, displayed: 0, queued: 0, skipped_no_website: 0, skipped_off_target: 0 }; }
const seen = {};
let discovered = 0, queued = 0, skipNoSite = 0, skipOff = 0;
universe.forEach(function (u) {
  const key = String(u.domain || u.firm_key || '').toLowerCase();
  if (!key || seen[key]) return;
  seen[key] = true; discovered++; st(u.state).discovered++;
  if (researchedKeys[key]) return;
  if (!u.has_website) { skipNoSite++; st(u.state).skipped_no_website++; return; }
  if (/off-target/.test(String(u.practice_signal || ''))) { skipOff++; st(u.state).skipped_off_target++; return; }
  queued++; st(u.state).queued++;
});
liveLeads.forEach(function (l) {
  const key = host(l.domain) || String(l.company_id || '').toLowerCase();
  st(l.state).researched++;
  if (!drop[l.company_id]) st(l.state).displayed++;
  if (key && !seen[key]) { seen[key] = true; discovered++; st(l.state).discovered++; }
});
const exclusionReasons = {};
excluded.forEach(function (x) { exclusionReasons[x.reason] = (exclusionReasons[x.reason] || 0) + 1; });
const pipeline = { discovered: discovered, queued: queued, researched: liveLeads.length, displayed: liveLeads.filter(function (l) { return !drop[l.company_id]; }).length,
  not_queued: { no_website: skipNoSite, off_target: skipOff }, excluded: exclusionReasons, by_state: STATES, universe_rows: universe.length };
return [{ json: { generated_at: new Date().toISOString(), config: (S.active && S.active.run) || {}, settings: S,
  leads: keep(allLeads), analysis: keep(rows('Data: AI_Analysis')), sources: keep(rows('Data: Source_Log')),
  review: keep(rows('Data: Review_Queue')), excluded: excluded, runs: rows('Data: Run_Log'), dashboard: rows('Data: Dashboard_Summary'), pipeline: pipeline } }];
