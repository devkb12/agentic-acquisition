// Re-score every researched firm with the latest data and the saved scoring settings.
// Why: firms are first scored during research, before the attorney-count workflow validates their size, and before any
// change to the scoring weights. This recomputes the same 7-factor model and hard gates as the research workflow
// ("Acquisition Fit Score"), using the validated attorney count, and returns only firms whose score or fit changed.
// The AI judgments (practice fit, plaintiff/criminal side, B2B focus) are reused as-is; nothing is invented.
const settingsRow = ($('Read Scoring Settings').first() || {}).json || {};
let v = {};
try { v = JSON.parse(settingsRow.value_json || '{}'); } catch (e) { v = {}; }
const S = v.scoring || {};
const W = Object.assign({ insurance_defense: 30, geography: 15, b2b: 15, size: 15, history: 10, strategic: 10, completeness: 5 }, S.weights || {});
const T = Object.assign({ high: 70, moderate: 45, min_coverage: 40 }, S.thresholds || {});
const SP = Object.assign({ acc_min: 10, acc_max: 400, pref_min: 10, pref_max: 400, partial: 0.6, outside: 0.3, exclude_outside: false }, S.size || {});
const HP = Object.assign({ pref_min: 10, acc_min: 5, partial: 0.5, outside: 0.2 }, S.history || {});
const STATES = ((v.run || {}).states && (v.run || {}).states.length) ? v.run.states : ['FL', 'GA', 'NC', 'SC', 'VA'];
const HIGH_MIN_INS = (T.high_min_insurance !== undefined && T.high_min_insurance !== null) ? +T.high_min_insurance : 0.6;
const now = new Date().toISOString();
const runId = 'rescore-' + $execution.id;

function rows(name) { try { return $(name).all().map(function (i) { return i.json; }).filter(function (r) { return r && r.company_id; }); } catch (e) { return []; } }
function num(x) { if (x === null || x === undefined || x === '') return null; const n = Number(String(x).replace(/,/g, '')); return isFinite(n) && n > 0 ? n : null; }
function r1(x) { return Math.round(x * 10) / 10; }
function sizeFactor(att, s) {
  if (att === null) return null;
  const amin = +s.acc_min, amax = +s.acc_max, pmin = Math.max(+s.pref_min, amin), pmax = Math.min(+s.pref_max, amax);
  if (att >= pmin && att <= pmax) return 1;
  if (att < amin || att > amax) return +s.outside;
  const span = att < pmin ? (pmin - amin) : (amax - pmax), dist = att < pmin ? (pmin - att) : (att - pmax);
  return span <= 0 ? +s.partial : 1 - (1 - s.partial) * (dist / span);
}
const leads = {}; rows('Read Company_Leads').forEach(function (r) { leads[r.company_id] = r; });
const queue = {}; rows('Read Review_Queue').forEach(function (r) { queue[r.company_id] = r; });
const stats = { firms: 0, skipped_no_breakdown: 0, changed: 0, fit_changed: 0, newly_queued: 0, size_from_validated_count: 0, size_screen_capped: 0, size_screen_low: 0 };
const out = [];

rows('Read AI_Analysis').forEach(function (a) {
  const L = leads[a.company_id];
  if (!L || String(a.data_mode || L.data_mode) !== 'LIVE') return;
  let bd = null;
  try { bd = JSON.parse(a.score_breakdown_json || 'null'); } catch (e) { bd = null; }
  if (!Array.isArray(bd) || !bd.length) { stats.skipped_no_breakdown++; return; }
  stats.firms++;
  const old = {}; bd.forEach(function (c) { old[c.key] = c; });
  function factor(key) { const c = old[key]; return (c && c.scored && c.max > 0 && c.points !== null) ? Math.max(0, Math.min(1, c.points / c.max)) : null; }
  const comps = [];
  function add(key, label, f, note) { const max = +W[key] || 0; comps.push({ key: key, label: label, max: max, points: f === null ? null : r1(max * f), scored: f !== null, note: note }); }

  const insF = factor('insurance_defense');
  add('insurance_defense', 'Insurance-defense practice fit', insF, (old.insurance_defense || {}).note || 'From research');
  add('geography', 'Target-state geography', STATES.indexOf(L.state || a.state) > -1 ? 1 : 0, 'State: ' + (L.state || a.state));
  add('b2b', 'B2B client focus', factor('b2b'), (old.b2b || {}).note || 'From research');
  const validated = num(L.verified_attorney_count) !== null ? num(L.verified_attorney_count) : num(L.attorney_count_validated);
  const att = validated !== null ? validated : num(L.attorney_count);
  if (validated !== null) stats.size_from_validated_count++;
  const szf = sizeFactor(att, SP);
  add('size', 'Firm size (attorneys)', szf, att === null ? 'Attorney count unknown'
    : 'Attorneys: ' + att + (validated !== null ? ' (' + (L.attorney_count_status || 'validated') + ' count)' : ' (research estimate)') + '; preferred ' + SP.pref_min + '-' + SP.pref_max + ', acceptable ' + SP.acc_min + '-' + SP.acc_max);
  const yrs = num(L.years_in_operation);
  add('history', 'Operating history', yrs === null ? factor('history') : (yrs >= HP.pref_min ? 1 : yrs >= HP.acc_min ? +HP.partial : +HP.outside), yrs === null ? 'Year founded unknown' : 'Years in operation: ' + yrs);
  add('strategic', 'Evidence-backed strategic or succession signals', factor('strategic'), (old.strategic || {}).note || 'No sourced signals found (not treated as negative)');
  add('completeness', 'Data completeness and reliability', factor('completeness'), (old.completeness || {}).note || '');

  const total = comps.reduce(function (s, c) { return s + c.max; }, 0);
  const scored = comps.filter(function (c) { return c.scored && c.max > 0; });
  const observed = r1(scored.reduce(function (s, c) { return s + c.points; }, 0));
  const maxSupported = r1(scored.reduce(function (s, c) { return s + c.max; }, 0));
  const coverage = total > 0 ? Math.round(maxSupported / total * 100) : 0;
  const normalized = maxSupported > 0 ? Math.round(observed / maxSupported * 100) : null;

  // Same hard gates as the research workflow; they only use the AI's evidence-based judgments.
  const missing = String(a.missing_information || '');
  const side = String(a.defense_vs_plaintiff || L.defense_vs_plaintiff || 'Unknown');
  const civil = String(a.civil_vs_criminal || L.civil_vs_criminal || 'Unknown');
  const outsideSize = att !== null && (att < SP.acc_min || att > SP.acc_max);
  const strongIns = insF !== null && insF >= HIGH_MIN_INS;
  let fit, gate = '';
  if (/classification failed/i.test(missing)) { fit = 'Insufficient Information'; gate = 'AI classification failed; waiting for re-research'; }
  else if (side === 'Plaintiff') { fit = 'Low Fit'; gate = 'Disqualifying: predominantly plaintiff-side per website evidence'; }
  else if (civil === 'Criminal') { fit = 'Low Fit'; gate = 'Disqualifying: predominantly criminal practice'; }
  else if (a.insurance_defense_fit === 'None' || a.ai_target_classification === 'Low Fit') { fit = 'Low Fit'; gate = 'Disqualifying: not an insurance-defense / B2B practice per evidence'; }
  else if (SP.exclude_outside && outsideSize) { fit = 'Low Fit'; gate = 'Outside acceptable size range (' + SP.acc_min + '-' + SP.acc_max + ' attorneys)'; }
  else if (coverage < T.min_coverage || normalized === null) fit = 'Insufficient Information';
  else if (normalized >= T.high && side !== 'Both' && strongIns) fit = 'High Fit';
  else if (normalized >= T.high) { fit = 'Moderate Fit'; gate = side === 'Both' ? 'Capped at Moderate: mixed plaintiff/defense practice' : 'Capped at Moderate: insurance-defense evidence is only partial'; }
  else if (normalized >= T.moderate) fit = 'Moderate Fit';
  else fit = 'Low Fit';
  // Size screen (Dec 2): the sponsor screen is 10-400 attorneys, so a firm outside it cannot be High Fit.
  // A verified count outside the screen makes it Low Fit; an estimated count caps it at Moderate for a reviewer to check.
  const attVerified = /^verified$/i.test(String(L.attorney_count_status || '').trim()) || num(L.verified_attorney_count) !== null;
  if (outsideSize && attVerified && (fit === 'High Fit' || fit === 'Moderate Fit')) { fit = 'Low Fit'; gate = 'Outside size screen: verified ' + att + ' attorneys (screen ' + SP.acc_min + '-' + SP.acc_max + ')'; stats.size_screen_low++; }
  else if (outsideSize && fit === 'High Fit') { fit = 'Moderate Fit'; gate = 'Capped at Moderate: estimated ' + att + ' attorneys is outside the ' + SP.acc_min + '-' + SP.acc_max + ' size screen - verify headcount'; stats.size_screen_capped++; }
  const display = coverage < T.min_coverage ? Math.round(observed / total * 100) : normalized;

  const oldFit = String(a.final_fit || '');
  const oldScore = Number(a.normalized_score);
  const changed = fit !== oldFit || display !== oldScore || Math.abs(observed - Number(a.acquisition_score || 0)) > 0.05 || coverage !== Number(a.evidence_coverage_pct);
  if (!changed) return;
  stats.changed++;
  if (fit !== oldFit) stats.fit_changed++;

  let next;
  if (fit === 'Insufficient Information') next = 'Collect more evidence and rerun classification.';
  else if (fit === 'Low Fit') next = 'Deprioritize; archive unless a human reviewer sees a reason to revisit.';
  else next = 'Human reviewer: verify practice mix and firm size from primary sources, confirm leadership/ownership structure via public registries, and research revenue range from credible sources. Do not contact the firm until TrueGrit/VIMANA approves.';
  const note = 'Rescored ' + now.slice(0, 10) + ': ' + (fit !== oldFit ? oldFit + ' -> ' + fit + ', ' : '') + 'score ' + (isNaN(oldScore) ? 'n/a' : oldScore) + ' -> ' + display
    + (att !== null ? '; size uses ' + att + ' attorneys' + (validated !== null ? ' (' + (L.attorney_count_status || 'validated') + ')' : '') : '') + (gate ? '; ' + gate : '');
  const explanation = 'Observed ' + observed + ' of ' + maxSupported + ' scoreable points (evidence coverage ' + coverage + '% of the ' + total + '-point model; normalized ' + (normalized === null ? 'n/a' : normalized + '/100') + '). '
    + comps.map(function (c) { return c.label + ': ' + (c.scored ? c.points + '/' + c.max : 'unscored (' + c.note + ')'); }).join(' | ') + '. Scoring profile: ' + (v.profile_name || 'Default (provisional)') + '. Rescored automatically.';

  const q = queue[a.company_id];
  const queueRow = (fit === 'High Fit' || fit === 'Moderate Fit') && !q ? {
    company_id: a.company_id, company_name: a.company_name, state: a.state, website: L.website || '', final_fit: fit, acquisition_score: observed,
    evidence_coverage_pct: coverage, data_confidence: a.data_confidence, why_queued: a.ai_reason || '', verification_needed: missing, recommended_next_action: next,
    queue_note: 'Research candidate only - awaiting human review. NOT approved for outreach. Not indicated as for sale.',
    data_mode: 'LIVE', queued_at: now, run_id: runId,
  } : (q && fit !== oldFit ? { company_id: a.company_id, final_fit: fit, acquisition_score: observed, evidence_coverage_pct: coverage } : null);
  if (queueRow && !q) stats.newly_queued++;

  out.push({ json: {
    ai: { company_id: a.company_id, final_fit: fit, acquisition_score: observed, max_supported_points: maxSupported, evidence_coverage_pct: coverage,
      normalized_score: display === null ? 'n/a' : display, score_breakdown_json: JSON.stringify(comps), score_explanation: explanation,
      recommended_next_action: next, rescored_at: now, rescore_note: note },
    lead: { company_id: a.company_id, final_fit: fit, normalized_score: display === null ? 'n/a' : display, rescored_at: now },
    queue: queueRow,
  } });
});
if (out.length) out[0].json._stats = stats;
return out;
