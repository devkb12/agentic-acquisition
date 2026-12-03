// Normalize + dedupe attorney names, match to Bar records, label the count, and model revenue (low/base/high).
// Validation standard (v1, to be agreed with sponsors):
//   Verified           = firm website roster AND Bar records both present, counts within tolerance, >= min name-match rate
//   Partially verified = one reliable source (firm roster, Bar records, or a count the firm states), or the two conflict
//   Estimated          = only third-party / indirect evidence (Justia listing count, earlier unverified AI extraction)
//   Missing            = no reliable count
const cfg = $('Enrichment Config').first().json;
const ev = $('Add Search Evidence').all().map(function (i) { return i.json; });
const ai = $input.all().map(function (i) { return i.json; });
let bar = [];
try { bar = $('Read Bar Roster').all().map(function (i) { return i.json; }).filter(function (j) { return j && j.full_name; }); } catch (e) { bar = []; }
const now = new Date().toISOString();
const today = now.slice(0, 10);
const P_ID = cfg.rpa_insurance_defense, P_GEN = cfg.rpa_general_small_firm, SP = cfg.sponsor_rpa;
const SUFFIX = /\b(esq|esquire|jd|j\.d|llm|ll\.m|jr|sr|ii|iii|iv|pa|p\.a|bcs|b\.c\.s|mr|mrs|ms|dr|hon|cpa|mba|phd)\b\.?/gi;
function normName(raw) {
  let s = String(raw || '').replace(/\(.*?\)/g, ' ').replace(/[“”"]/g, ' ').trim();
  if (s.indexOf(',') > 0) {
    const segs = s.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
    const rest = segs.slice(1).join(' ').replace(SUFFIX, ' ').trim();
    if (rest && !/^(esq|jr|sr|ii|iii|iv|p\.?a\.?)\.?$/i.test(segs[1] || '')) s = rest + ' ' + segs[0];
  }
  s = s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(SUFFIX, ' ').replace(/\b(attorney|atty|lawyer|counselor|counsel|partner|founder)\b/g, ' ').replace(/[^a-z' -]/g, ' ').replace(/\s+/g, ' ').trim();
  const parts = s.split(' ').filter(function (p) { return p.replace(/[^a-z]/g, '').length > 1; });
  if (parts.length < 2) return null;
  const first = parts[0].replace(/[^a-z]/g, ''), last = parts[parts.length - 1].replace(/[^a-z]/g, '');
  return { key: first.charAt(0) + '|' + last, first: first, last: last };
}
function firmKey(n) {
  return String(n || '').toLowerCase().replace(/&/g, ' and ').replace(/^the\s+/, '').replace(/\b(law offices? of|law firm|law group|attorneys? at law|attorneys|lawyers|llp|l\.l\.p|llc|l\.l\.c|pllc|p\.l\.l\.c|p\.a|pa|p\.c|pc|p\.l|pl|chartered|ltd)\b\.?/g, ' ')
    .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}
function firmMatch(a, b) { if (!a || !b) return false; if (a === b) return true; const s = a.length < b.length ? a : b, l = a.length < b.length ? b : a; return s.length >= 6 && l.indexOf(s) === 0; }
function money(n) { return n >= 1e6 ? '$' + (n / 1e6).toFixed(1) + 'M' : '$' + Math.round(n / 1e3) + 'K'; }
function num(v) { const n = Number(String(v == null ? '' : v).replace(/[^0-9.]/g, '')); return isFinite(n) && n > 0 ? n : 0; }
// Third-party pages only count when they are lawyer directories or the Bar (a random blog or another firm's site does not).
const TRUSTED = /(^|\.)(avvo\.com|martindale\.com|lawyers\.com|justia\.com|superlawyers\.com|bestlawyers\.com|findlaw\.com|floridabar\.org|gabar\.org|ncbar\.gov|scbar\.org|vsb\.org|linkedin\.com)$/i;
// Reviewer-checked counts (set in Enrichment Config > manual_overrides) win over anything scraped.
const OVR = cfg.manual_overrides || {};
const barStates = {};
bar.forEach(function (b) { barStates[String(b.state || '').toUpperCase()] = true; });
const out = ev.map(function (f, i) {
  const a = ai[i] || {};
  const o = a.output || a;
  const aiOk = !!(a.output && !a.error);
  const names = [], seenK = {}, excluded = [], searchNames = [], searchUrls = [], rejected = [];
  (Array.isArray(o.attorneys) ? o.attorneys : []).forEach(function (x) {
    if (!x || x.is_attorney === false) return;
    if (/\b(retired|in memoriam|deceased|emeritus|former)\b/i.test(String(x.name || '') + ' ' + String(x.title || ''))) { excluded.push(String(x.name).trim()); return; }
    const nn = normName(x.name);
    if (!nn || seenK[nn.key]) return;
    seenK[nn.key] = true;
    const src = String(x.source_url || x.profile_url || '');
    const hostM = src.match(/^https?:\/\/([^\/?#:]+)/i);
    const host = hostM ? hostM[1].replace(/^www\./i, '').toLowerCase() : '';
    if (host && host !== f.domain && host.slice(-f.domain.length - 1) !== '.' + f.domain) {
      if (TRUSTED.test(host)) { searchNames.push(String(x.name).trim()); if (searchUrls.indexOf(src) < 0) searchUrls.push(src); }
      else if (rejected.indexOf(host) < 0) rejected.push(host);
      return;
    }
    names.push({ name: String(x.name).trim(), key: nn.key, title: x.title || '', url: x.profile_url || x.source_url || '' });
  });
  const W = names.length;
  const S = searchNames.length;
  const stated = num(o.stated_attorney_count);
  const fk = firmKey(f.company_name);
  const barRows = bar.filter(function (b) {
    return String(b.state || '').toUpperCase() === f.state && firmMatch(b.firm_key || firmKey(b.firm_name), fk) && !/inactive|deceased|retired|suspend|disbar|delinquent|resign|revok/i.test(String(b.member_status || ''));
  });
  const barK = {};
  barRows.forEach(function (b) { const nn = normName(b.full_name); if (nn) barK[nn.key] = b; });
  const B = Object.keys(barK).length;
  const matched = names.filter(function (n) { return barK[n.key]; }).map(function (n) { return n.name; });
  const webOnly = names.filter(function (n) { return !barK[n.key]; }).map(function (n) { return n.name; });
  const barOnly = Object.keys(barK).filter(function (k) { return !seenK[k]; }).map(function (k) { return barK[k].full_name; });
  const D = Number(f.directory_attorney_count) || 0;
  const prior = num(f.prior_attorney_count);
  const tol = Math.max(1, Math.round((Number(cfg.agreement_tolerance_pct) || 15) / 100 * Math.max(W, B, 1)));
  const notes = [];
  let status, count = null, method, conf = 0, lo = null, hi = null, conflict = false, usedDefault = false;
  if (W > 0 && B > 0) {
    const rate = matched.length / W;
    if (Math.abs(W - B) <= tol && rate >= (Number(cfg.min_name_match_rate) || 0.6)) {
      status = 'Verified'; count = W; conf = Math.round(80 + 20 * rate);
      method = 'Firm website roster agrees with Bar records (' + matched.length + ' of ' + W + ' names matched)';
    } else {
      status = 'Partially verified'; count = W; conf = 50; conflict = true;
      method = 'Firm website roster used; Bar records conflict';
      notes.push('Website lists ' + W + ', Bar shows ' + B + ' active members under this firm name; ' + matched.length + ' names matched');
    }
    lo = Math.min(W, B); hi = Math.max(W, B);
  } else if (W > 0 && o.roster_page_found !== false) {
    status = 'Partially verified'; count = W; conf = o.roster_appears_complete ? 65 : 50; lo = W; hi = o.roster_appears_complete ? W : Math.round(W * 1.25);
    method = 'Firm website attorney roster (single source)';
    if (!o.roster_appears_complete) notes.push('Roster may be incomplete (pagination, office filter or partial list)');
    if (stated && Math.abs(stated - W) > tol) { notes.push('Website text states about ' + stated + ' attorneys but the roster lists ' + W); conf -= 10; conflict = true; hi = Math.max(hi, stated); }
  } else if (B > 0) {
    status = 'Partially verified'; count = B; conf = 60; lo = B; hi = B; method = 'Bar records only (firm-name match)';
  } else if (stated > 0) {
    status = 'Partially verified'; count = stated; conf = 45; lo = stated; hi = o.stated_is_lower_bound ? Math.round(stated * 1.25) : stated;
    method = 'Attorney count stated on the firm website' + (o.stated_is_lower_bound ? ' (lower bound)' : '');
  } else if (W > 0) {
    status = 'Estimated'; count = W; conf = 35; lo = W; hi = Math.round(W * 1.5);
    method = 'Attorney names found on firm pages, but no roster page (likely incomplete)';
  } else if (S > 0) {
    status = 'Estimated'; count = S; conf = 25; lo = S; hi = Math.round(S * 1.5) + 1;
    method = 'Attorney names found only in Google search results (third-party, lower bound)';
  } else if (D > 0 || prior > 0) {
    status = 'Estimated'; count = Math.max(D, prior); conf = 30; lo = count; hi = Math.round(count * 1.5);
    method = D >= prior ? 'Justia directory listing count (third-party, lower bound)' : 'Earlier AI extraction from the firm website (unverified)';
  } else if (cfg.fill_missing_with_default) {
    const dflt = cfg.default_small_firm || { low: 1, base: 2, high: 3 };
    status = 'Estimated'; count = dflt.base; lo = dflt.low; hi = dflt.high; conf = 10; usedDefault = true;
    method = 'PLACEHOLDER: no attorneys named in any source; small-firm default ' + dflt.low + '-' + dflt.high + ' attorneys - confirm in review';
  } else {
    status = 'Missing'; method = 'No reliable count found'; conf = 0;
  }
  // A lower-bound estimate must never drop below a count we already had (e.g. 5 attorneys shown as 1).
  if (status === 'Estimated' && !usedDefault && count !== null && Math.max(prior, D) > count) {
    notes.push('Kept earlier/directory count of ' + Math.max(prior, D) + ' (new evidence only found ' + count + ')');
    count = Math.max(prior, D); lo = Math.max(lo || 0, count); hi = Math.max(hi || 0, count);
  }
  if (rejected.length) notes.push('Ignored names from non-directory sites (may be a different firm): ' + rejected.join(', '));
  const ov = OVR[f.company_id];
  if (ov) {
    usedDefault = false; conflict = false;
    if (ov.count === null || ov.count === undefined) { status = 'Missing'; count = null; lo = hi = null; conf = 0; }
    else { status = 'Verified'; count = ov.count; lo = ov.low || ov.count; hi = ov.high || ov.count; conf = 90; }
    method = 'Reviewer-checked (' + (ov.by || 'team') + ', ' + (ov.date || '') + '): ' + (ov.note || '');
  }
  if (D > 0 && count && D > count * 1.25) notes.push('Justia lists ' + D + ' attorneys, more than the count used');
  if (prior > 0 && count && Math.abs(prior - count) > tol && status !== 'Estimated') notes.push('Previous sheet value was ' + prior);
  if (!barStates[f.state]) notes.push(f.state === 'GA'
    ? 'Bar check pending: Georgia Bar has no bulk/API access and its terms bar automated collection - check names at gabar.org/member-directory'
    : 'Bar check pending: load the Florida Bar membership data file (public-records request) into TrueGrit_Bar_Roster');
  if (excluded.length) notes.push('Not counted (retired/former): ' + excluded.join('; '));
  if (!f.has_evidence) notes.push('Could not retrieve the firm website or roster page');
  if (!aiOk) notes.push('AI roster extraction failed' + (a.error ? ': ' + String(a.error.message || a.error).slice(0, 120) : ''));
  const sources = [];
  if (W > 0) sources.push({ type: 'Firm website roster', url: (f.roster_urls || [])[0] || f.website, count: W, quote: names.slice(0, 25).map(function (n) { return n.name; }).join('; ') });
  if (B > 0) sources.push({ type: 'Bar records (' + f.state + ')', url: barRows[0].source_url || '', count: B, quote: Object.keys(barK).slice(0, 25).map(function (k) { return barK[k].full_name; }).join('; ') });
  if (stated > 0) sources.push({ type: 'Firm website (stated size)', url: o.stated_count_source_url || f.website, count: stated, quote: String(o.stated_count_quote || '').slice(0, 300) });
  if (ov && ov.source) sources.unshift({ type: 'Reviewer check', url: ov.source, count: count, quote: ov.note || '' });
  if (S > 0) sources.push({ type: 'Lawyer directory via Google search (third-party)', url: searchUrls[0] || '', count: S, quote: searchNames.slice(0, 25).join('; ') });
  if (usedDefault) sources.push({ type: 'Placeholder default (no evidence)', url: '', count: count, quote: 'No attorney names found on the website or in search results' });
  if (D > 0) sources.push({ type: 'Justia Lawyer Directory (third-party, unofficial)', url: f.directory_profile_url || 'https://www.justia.com/lawyers', count: D, quote: 'Listed attorneys found at this firm' });
  // Revenue
  const reported = String(f.prior_revenue_status || '').toLowerCase() === 'reported';
  const insFocus = /strong|moderate/i.test(String(f.insurance_band || ''));
  const prof = insFocus ? P_ID : P_GEN;
  let rev = { basis: reported ? 'Reported' : (count ? 'Modeled estimate' : 'Missing'), low: null, base: null, high: null, display: reported ? String(f.prior_revenue) : '', formula: '', confidence: 'n/a', sponsor: '' };
  if (usedDefault) rev = { basis: 'Missing', low: null, base: null, high: null, display: '', formula: 'Not modeled: attorney count is a placeholder', confidence: 'n/a', sponsor: '' };
  else if (!reported && count) {
    rev.low = Math.round((lo || count) * prof.low); rev.base = Math.round(count * prof.base); rev.high = Math.round((hi || count) * prof.high);
    rev.display = money(rev.low) + '-' + money(rev.high) + ' (base ' + money(rev.base) + ', modeled)';
    rev.formula = 'revenue = attorneys x revenue per attorney | low ' + (lo || count) + ' x ' + money(prof.low) + ' = ' + money(rev.low) + ' | base ' + count + ' x ' + money(prof.base) + ' = ' + money(rev.base) + ' | high ' + (hi || count) + ' x ' + money(prof.high) + ' = ' + money(rev.high);
    rev.confidence = usedDefault ? 'Placeholder' : status === 'Verified' ? 'Medium' : status === 'Partially verified' ? 'Low' : 'Very low';
    if (usedDefault) rev.display = rev.display.replace('modeled)', 'modeled from placeholder count)');
    rev.sponsor = 'Sponsor rule of thumb ' + money(SP.low) + '-' + money(SP.high) + ' per attorney gives ' + money(count * SP.low) + '-' + money(count * SP.high);
  } else if (reported) { rev.confidence = 'High'; }
  const fitQueued = /High Fit|Moderate Fit|Insufficient/.test(f.final_fit) || f.already_queued;
  const needsReview = status !== 'Verified' && (status !== 'Partially verified' || conflict || conf < 55 || /High Fit|Moderate Fit/.test(f.final_fit));
  const reason = usedDefault ? 'Placeholder count - no attorneys named anywhere' : status === 'Missing' ? 'No attorney count found' : status === 'Estimated' ? 'Only third-party / unverified attorney count' : conflict ? 'Attorney-count sources conflict' : 'Bar cross-check still needed for attorney count';
  return { json: {
    f: f, run_id: f.run_id, status: status, count: count, lo: lo, hi: hi, conf: Math.max(0, conf), method: method, notes: notes, sources: sources,
    W: W, B: B, D: D, stated: stated, matched: matched, web_only: webOnly, bar_only: barOnly, names: names.map(function (n) { return n.name; }),
    rev: rev, profile_label: prof.label, profile_source: prof.source, ins_focus: insFocus,
    needs_review: (needsReview || usedDefault) && !(ov && status === 'Verified'), used_default: usedDefault, search_names: searchNames, queue_it: (needsReview || usedDefault) && fitQueued, review_reason: reason, ai_ok: aiOk, ai_notes: o.notes || '', checked_at: now, today: today,
  } };
});
return out;
