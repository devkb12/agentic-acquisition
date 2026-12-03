// Combine the normalized discovery records into candidate firms:
// keep in-scope law firms with a website, merge the same firm found by SerpApi and Apify, cross-reference
// Sunbiz Daily / USAspending records by name, rank defense-leaning listings first, cap per state,
// and prepare the Apify website-scraper input.
const cfg = $('Run Configuration').first().json;
const limit = cfg.demo_mode ? cfg.demo_limit_per_state : cfg.limit_per_state;
const maxPages = cfg.scrape_max_pages || 8;
const states = cfg.states || ['FL', 'GA'];
const now = new Date().toISOString();
const LAWY = /(attorney|lawyer|law firm|legal)/i;
const DEFENSE = /(insurance defense|defense|insurance attorney|insurance)/i;
const OFF = /(personal injury|criminal|family law|immigration|divorce|bankruptcy|estate planning|wrongful death|accident)/i;
const KW = ['practice', 'attorney', 'lawyer', 'people', 'professional', 'team', 'about', 'service', 'industr', 'location', 'office', 'firm', 'history', 'client'];
const SUFFIX = /\b(llp|llc|pllc|pa|pc|pl|chartered|inc|corp|corporation|law firm|law group|law offices?|attorneys at law|the|of)\b/g;
function host(u) { return String(u || '').toLowerCase().trim().replace(/^[a-z]+:[/][/]/, '').replace(/^www[.]/, '').split('/')[0].split('?')[0].split('#')[0].split(':')[0]; }
function core(n) { return String(n || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9 ]/g, ' ').replace(SUFFIX, ' ').replace(/ +/g, ' ').trim(); }
function cleanUrl(u) { const m = String(u || '').trim().match(/^(https?):[/][/]([^/?#]+)/i); return m ? m[1].toLowerCase() + '://' + m[2].toLowerCase() + '/' : ''; }
function mapsUrl(pid) { return pid ? 'https://www.google.com/maps/place/?q=place_id:' + pid : ''; }

const all = $('Normalize – Company Discovery Results').all().map(function (i) { return i.json; });
// Firms already in Company_Leads are skipped so each run researches new firms (set skip_researched = false to re-research).
const skipOld = cfg.skip_researched !== false;
const seenBefore = {};
// ...except firms that ended 'Insufficient Information' because their website could not be read or the AI
// classification failed (no practice areas saved) - those are retried and updated in place (same company_id).
if (skipOld) $input.all().forEach(function (i) {
  const j = i.json || {};
  const retry = j.final_fit === 'Insufficient Information' && (!(Number(j.pages_scraped) > 0) || !String(j.practice_areas || '').trim());
  if (retry) return;
  if (j.domain) seenBefore[String(j.domain).toLowerCase()] = true;
  if (j.company_id) seenBefore[String(j.company_id).toLowerCase()] = true;
});
const places = all.filter(function (r) { return r.kind === 'place'; });
const registry = all.filter(function (r) { return r.kind === 'registry'; });
const stats = Object.assign({ place_results: places.length, registry_records: registry.length, out_of_scope_state: 0, not_law: 0, no_website: 0, closed: 0, merged_duplicates: 0, over_limit: 0, registry_matched: 0, already_researched: 0 }, (all[0] && all[0]._source_counts) || {});

const byKey = {}, firms = [];
places.forEach(function (r) {
  if (states.indexOf(r.state) === -1) { stats.out_of_scope_state++; return; }
  const types = (r.types || []).join(' | ');
  if (!LAWY.test(types) && !LAWY.test(r.company_name)) { stats.not_law++; return; }
  if (/permanently closed/i.test(r.open_state || '')) { stats.closed++; return; }
  const site = cleanUrl(r.website);
  if (!site) { stats.no_website++; return; }
  const dom = host(site), nk = core(r.company_name) + '|' + r.state;
  if (seenBefore[dom]) { stats.already_researched++; return; }
  const existing = byKey[dom] || byKey[nk];
  if (existing) {
    stats.merged_duplicates++;
    if (existing.found_by.indexOf(r.source) === -1) existing.found_by.push(r.source);
    ['phone', 'address', 'city', 'place_id'].forEach(function (f) { if (!existing[f] && r[f]) existing[f] = r[f]; });
    existing.types = Array.from(new Set(existing.types.concat(r.types || [])));
    existing.dir_attorneys = Array.from(new Set(existing.dir_attorneys.concat(r.directory_attorneys || [])));
    existing.dir_urls = Array.from(new Set(existing.dir_urls.concat(r.directory_profile_urls || [])));
    if (/[(]/.test(existing.company_name) && r.source !== 'Justia Directory') existing.company_name = r.company_name;
    return;
  }
  const f = { company_name: r.company_name, website: site, domain: dom, phone: r.phone, address: r.address, city: r.city, state: r.state, place_id: r.place_id,
    types: (r.types || []).slice(), rating: r.rating, reviews: r.reviews, query: r.query, found_by: [r.source],
    dir_attorneys: (r.directory_attorneys || []).slice(), dir_urls: (r.directory_profile_urls || []).slice() };
  byKey[dom] = byKey[nk] = f; firms.push(f);
});
// Research backlog: firms an earlier run discovered (Firm Universe table) but never researched, so a run
// can keep working through them without paying for the same map searches again. Scheduled runs only;
// a dashboard search for one city or one firm stays focused on that search.
let onDemand = null;
try { onDemand = $('Apply Search Request').first().json.on_demand || null; } catch (e) { onDemand = null; }
const useBacklog = !onDemand || onDemand.mode === 'rotation';
let backlogAdded = 0;
if (useBacklog) {
  let uni = [];
  try { uni = $('Read Firm Universe Backlog').all().map(function (i) { return i.json; }); } catch (e) { uni = []; }
  uni.forEach(function (u) {
    if (states.indexOf(u.state) === -1 || !u.has_website || /off-target/.test(String(u.practice_signal || ''))) return;
    const site = cleanUrl(u.website); if (!site) return;
    const dom = host(site), nk = core(u.company_name) + '|' + u.state;
    if (seenBefore[dom] || byKey[dom] || byKey[nk]) return;
    const f = { company_name: u.company_name, website: site, domain: dom, phone: u.phone || '', address: u.address || '', city: u.city || '', state: u.state, place_id: '',
      types: ['Law firm'], rating: null, reviews: null, query: 'Firm Universe backlog', found_by: [String(u.found_by || 'Firm Universe') + ' (backlog)'],
      dir_attorneys: String(u.directory_attorneys || '').split(';').map(function (s) { return s.trim(); }).filter(Boolean), dir_urls: String(u.directory_profile_urls || '').split(' ').filter(Boolean),
      backlog: true, signal: u.practice_signal };
    byKey[dom] = byKey[nk] = f; firms.push(f); backlogAdded++;
  });
}
stats.backlog_candidates = backlogAdded;
// Hard filter (Dec 2): drop clearly consumer-side practices before they use a research slot (and OpenAI calls).
// Before this they were only sorted last, so they still filled the 40-firm limit on most runs.
const HARD_OFF_NAME = /\b(injury|injuries|accident|accidents|dui|dwi|criminal|divorce|custody|family law|immigration|bankruptcy|traffic|tickets?|wreck|disability|social security|expungement|military)\b/i;
const HARD_OFF_TYPE = /^(personal injury attorney|criminal justice attorney|dui lawyer|dui attorney|divorce lawyer|divorce attorney|family law attorney|immigration attorney|bankruptcy attorney|traffic attorney|social security attorney|disability lawyer)$/i;
const KEEP_NAME = /(insurance|civil defense|defense litigation|liability defense|litigation defense)/i;
let offTargetDropped = 0;
for (let i = firms.length - 1; i >= 0; i--) {
  const f = firms[i];
  if (KEEP_NAME.test(f.company_name)) continue;
  if (HARD_OFF_NAME.test(f.company_name) || HARD_OFF_TYPE.test(String(f.types[0] || '').trim())) { firms.splice(i, 1); offTargetDropped++; }
}
stats.off_target_dropped = offTargetDropped;
firms.forEach(function (f) {
  const hay = f.company_name + ' ' + f.types.join(' ');
  f.prio = (OFF.test(f.types[0] || '') || OFF.test(f.company_name)) ? 2 : DEFENSE.test(hay) ? 0 : 1;
  if (f.backlog && /defense/.test(String(f.signal || ''))) f.prio = 0;
  if (f.found_by.length > 1) f.prio -= 0.5;   // found by both map sources
});
firms.sort(function (a, b) { return a.prio - b.prio; });

const perState = {}, out = [];
firms.forEach(function (f) {
  perState[f.state] = (perState[f.state] || 0) + 1;
  if (perState[f.state] > limit) { stats.over_limit++; return; }
  const target = core(f.company_name);
  const regHits = registry.filter(function (g) { const c = core(g.company_name); return target.length > 4 && (c === target || (target.length > 8 && (c.indexOf(target) === 0 || target.indexOf(c) === 0))); });
  if (regHits.length) stats.registry_matched++;
  const m = mapsUrl(f.place_id);
  const sources = [
    { field: 'company_name', value: f.company_name, source: f.found_by.join(' + '), url: m, status: 'verified', extracted_at: now },
    { field: 'address', value: f.address || null, source: f.found_by[0], url: m, status: f.address ? 'verified' : 'unknown', extracted_at: now },
    { field: 'phone', value: f.phone || null, source: f.found_by[0], url: m, status: f.phone ? 'verified' : 'unknown', extracted_at: now },
    { field: 'website', value: f.website, source: f.found_by[0], url: m, status: 'verified', extracted_at: now },
  ];
  regHits.forEach(function (g) {
    if (g.source === 'Sunbiz Daily') sources.push({ field: 'entity_status', value: g.entity_status + ' - ' + g.company_name + ' (' + g.entity_number + ', filed ' + g.file_date + ')', source: 'Sunbiz Daily (discovery feed)', url: 'https://search.sunbiz.org/Inquiry/CorporationSearch/SearchResults?inquiryType=DocumentNumber&searchTerm=' + encodeURIComponent(g.entity_number), status: 'verified', extracted_at: now });
    else sources.push({ field: 'federal_awards', value: g.company_name + ': $' + Math.round(g.award_amount).toLocaleString('en-US') + ' (' + g.agency + ')', source: 'USAspending (discovery feed)', url: g.recipient_id ? 'https://www.usaspending.gov/recipient/' + g.recipient_id + '/latest' : 'https://www.usaspending.gov/search', status: 'verified', extracted_at: now });
  });
  if (f.dir_attorneys.length) sources.push({ field: 'directory_attorney_count', value: f.dir_attorneys.length + ' attorney(s) listed under insurance defense: ' + f.dir_attorneys.slice(0, 12).join(', '), source: 'Justia Lawyer Directory', url: f.dir_urls[0] || 'https://www.justia.com/lawyers/insurance-defense', status: 'verified', extracted_at: now });
  const globs = [];
  [f.domain, 'www.' + f.domain].forEach(function (h) { KW.forEach(function (k) { globs.push({ glob: 'https://' + h + '/*' + k + '*' }, { glob: 'https://' + h + '/*' + k + '*/**' }, { glob: 'https://' + h + '/**/*' + k + '*' }); }); });
  out.push({ json: {
    company_name: f.company_name, website: f.website, domain: f.domain, phone: f.phone || '', address: f.address || '', city: f.city || '', state: f.state,
    place_id: f.place_id || '', maps_uri: m, business_status: 'OPERATIONAL', google_category: f.types.join(' | '), google_rating: f.rating, google_reviews: f.reviews,
    found_by: f.found_by.join(' + '), directory_attorney_count: f.dir_attorneys.length || null, directory_attorneys: f.dir_attorneys, directory_profile_urls: f.dir_urls, registry_matches: regHits.map(function (g) { return g.source + ': ' + g.company_name; }),
    source_urls: [m || 'https://serpapi.com/search.json'], data_mode: 'LIVE', collected_at: now, discovery_query: f.query, sources: sources, _discovery_stats: stats,
    scrape_input: { startUrls: [{ url: f.website }], crawlerType: 'cheerio', maxCrawlDepth: 1, maxCrawlPages: maxPages, maxResults: maxPages,
      includeUrlGlobs: globs, proxyConfiguration: { useApifyProxy: true }, removeCookieWarnings: true, saveMarkdown: false },
  } });
});
return out;
