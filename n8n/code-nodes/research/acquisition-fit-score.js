const cfg = $('Run Configuration').first().json;
const W = cfg.weights, T = cfg.thresholds;
const SP = cfg.size_pref || { acc_min: 10, acc_max: 400, pref_min: 10, pref_max: 400, partial: 0.6, outside: 0.3, exclude_outside: false };
const HP = cfg.history_pref || { pref_min: 10, acc_min: 5, partial: 0.5, outside: 0.2 };
const r = $json;
const ent = r.enrichment || {};
const comps = [];
function round1(x) { return Math.round(x * 10) / 10; }
function add(key, label, max, pts, note) { comps.push({ key: key, label: label, max: max, points: pts === null ? null : round1(pts), scored: pts !== null, note: note }); }
// Size credit (same curve as the dashboard): 100% in the preferred band, tapering to partial at the edge of the acceptable band, outside credit beyond it.
function sizeFactor(att, s) {
  if (att === null || att === undefined) return null;
  const amin = +s.acc_min, amax = +s.acc_max, pmin = Math.max(+s.pref_min, amin), pmax = Math.min(+s.pref_max, amax);
  if (att >= pmin && att <= pmax) return 1;
  if (att < amin || att > amax) return +s.outside;
  const span = att < pmin ? (pmin - amin) : (amax - pmax), dist = att < pmin ? (pmin - att) : (att - pmax);
  return span <= 0 ? +s.partial : 1 - (1 - s.partial) * (dist / span);
}

// 1. Insurance-defense practice fit (AI, evidence-grounded) blended with the sponsor keyword scorecard
const idf = r.insurance_defense_fit;
const aiF = idf === 'Strong' ? 1 : idf === 'Partial' ? 0.5 : idf === 'None' ? 0 : null;
const SB = cfg.scorecard_bands || { strong: 15, moderate: 5 };
const sc = r.insurance_score;
const scF = (sc === null || sc === undefined) ? null : sc >= SB.strong ? 1 : sc >= SB.moderate ? 0.6 : sc >= 0 ? 0.2 : 0;
const insF = aiF === null ? scF : scF === null ? aiF : (aiF + scF) / 2;
add('insurance_defense', 'Insurance-defense practice fit', W.insurance_defense, insF === null ? null : W.insurance_defense * insF,
  'AI assessment: ' + idf + '; keyword scorecard: ' + (sc === null || sc === undefined ? 'n/a' : sc + ' (' + r.insurance_band + ')'));
// 2. Geography
const states = cfg.states || ['FL', 'GA'];
add('geography', 'Target-state geography', W.geography, states.indexOf(r.state) > -1 ? W.geography : 0, 'State: ' + r.state);
// 3. B2B focus
const b = r.b2b_focus;
add('b2b', 'B2B client focus', W.b2b, b === 'Primarily B2B/Insurers' ? W.b2b : b === 'Mixed' ? W.b2b * 0.5 : b === 'Primarily Consumer' ? 0 : null, 'AI assessment: ' + b);
// 4. Size (attorney count against the preferred / acceptable bands)
const att = r.attorney_count;
const szf = sizeFactor(att, SP);
add('size', 'Firm size (attorneys)', W.size, szf === null ? null : W.size * szf,
  att === null || att === undefined ? 'Attorney count unknown' : 'Attorneys: ' + att + ' (preferred ' + SP.pref_min + '-' + SP.pref_max + ', acceptable ' + SP.acc_min + '-' + SP.acc_max + ')');
// 5. Operating history
const yrs = r.years_in_operation;
add('history', 'Operating history', W.history, (yrs === null || yrs === undefined) ? null : W.history * (yrs >= HP.pref_min ? 1 : yrs >= HP.acc_min ? HP.partial : HP.outside),
  (yrs === null || yrs === undefined) ? 'Year founded unknown' : 'Years in operation: ' + yrs);
// 6. Evidence-backed strategic / succession signals (only signals that carry a source URL and a quote)
const sigs = (ent.evidence_backed_signals || []).filter(function (s) { return s && s.source_url && s.evidence_quote; });
add('strategic', 'Evidence-backed strategic or succession signals', W.strategic, sigs.length >= 2 ? W.strategic : sigs.length === 1 ? W.strategic * 0.5 : null,
  sigs.length ? sigs.length + ' sourced signal(s)' : 'No sourced signals found (not treated as negative)');
// 7. Data completeness and reliability
const checks = [r.website, r.phone, r.address, r.year_founded, r.attorney_count, r.employee_count, r.revenue,
  (r.leadership || []).length, (r.offices || []).length, (r.practice_areas || []).length, r.organization_type];
const have = checks.filter(function (v) { return v !== null && v !== undefined && v !== '' && v !== 0; }).length;
const share = have / checks.length;
add('completeness', 'Data completeness and reliability', W.completeness, W.completeness * share * (r.data_mode === 'LIVE' ? 1 : 0.5), have + ' of ' + checks.length + ' key fields known');

const totalPossible = comps.reduce(function (s, c) { return s + c.max; }, 0);
const scored = comps.filter(function (c) { return c.scored && c.max > 0; });
const observed = round1(scored.reduce(function (s, c) { return s + c.points; }, 0));
const maxSupported = round1(scored.reduce(function (s, c) { return s + c.max; }, 0));
const coveragePct = totalPossible > 0 ? Math.round(maxSupported / totalPossible * 100) : 0;
const normalized = maxSupported > 0 ? Math.round(observed / maxSupported * 100) : null;

// Classification with hard gates
const risks = [];
let fit;
const HIGH_MIN_INS = (T.high_min_insurance !== undefined && T.high_min_insurance !== null) ? +T.high_min_insurance : 0.6;
const mixedSide = r.defense_vs_plaintiff === 'Both';
const strongIns = insF !== null && insF >= HIGH_MIN_INS;
const outsideSize = att !== null && att !== undefined && (att < SP.acc_min || att > SP.acc_max);
if (r.classification_error) { fit = 'Insufficient Information'; risks.push('AI classification failed'); }
else if (r.defense_vs_plaintiff === 'Plaintiff') { fit = 'Low Fit'; risks.push('Disqualifying: predominantly plaintiff-side per website evidence (sponsor criterion: defense, not plaintiff)'); }
else if (r.civil_vs_criminal === 'Criminal') { fit = 'Low Fit'; risks.push('Disqualifying: predominantly criminal practice (sponsor criterion: civil, not criminal)'); }
else if (idf === 'None' || r.target_classification === 'Low Fit') { fit = 'Low Fit'; risks.push('Disqualifying: not an insurance-defense / B2B practice per evidence'); }
else if (SP.exclude_outside && outsideSize) { fit = 'Low Fit'; risks.push('Outside acceptable size range (' + SP.acc_min + '-' + SP.acc_max + ' attorneys)'); }
else if (coveragePct < T.min_coverage || normalized === null) { fit = 'Insufficient Information'; }
// v3 (evaluation-driven, Nov 11): High Fit now also requires (a) strong insurance-defense evidence and (b) not a mixed
// plaintiff/defense practice. Tests N02/A05 and live firms (HD Law Partners, Neblett, Jimerson Birr, Murphy & Ellis) showed
// that size/geography/completeness points could lift partial-fit or mixed-side firms over the High threshold.
else if (normalized >= T.high && !mixedSide && strongIns) fit = 'High Fit';
else if (normalized >= T.high) {
  fit = 'Moderate Fit';
  if (mixedSide) risks.push('Capped at Moderate: mixed plaintiff/defense practice (AI: Both) - reviewer must verify the share of insurer-side work');
  if (!strongIns) risks.push('Capped at Moderate: insurance-defense evidence is only partial (practice-fit factor ' + (insF === null ? 'n/a' : Math.round(insF * 100) + '%') + ' < ' + Math.round(HIGH_MIN_INS * 100) + '% required for High)');
}
else if (normalized >= T.moderate) fit = 'Moderate Fit';
else fit = 'Low Fit';
// Size screen (Dec 2): the sponsor screen is 10-400 attorneys. A firm outside it cannot be High Fit.
// Verified count outside the screen -> Low Fit. Estimated count -> capped at Moderate and flagged for the reviewer.
const attVerified = /^verified$/i.test(String(r.attorney_count_status || '').trim());
if (outsideSize && attVerified && (fit === 'High Fit' || fit === 'Moderate Fit')) { fit = 'Low Fit'; risks.push('Outside size screen: verified ' + att + ' attorneys (screen ' + SP.acc_min + '-' + SP.acc_max + ')'); }
else if (outsideSize && fit === 'High Fit') { fit = 'Moderate Fit'; risks.push('Capped at Moderate: estimated ' + att + ' attorneys is outside the ' + SP.acc_min + '-' + SP.acc_max + ' size screen - verify headcount'); }

// v3: below the minimum evidence coverage the score is shown unscaled (points / full model) so a firm with an unreadable
// website no longer displays ~82/100 on 20% coverage (test X04). Firms above the coverage floor are unchanged.
const displayScore = (coveragePct < T.min_coverage) ? Math.round(observed / totalPossible * 100) : normalized;
const conf = r.confidence_score || 0;
const dataConfidence = (r.data_mode !== 'LIVE') ? 'Low (sample/demo data - not verified)' : (coveragePct >= 75 && conf >= 0.7) ? 'High' : (coveragePct >= 50 && conf >= 0.5) ? 'Medium' : 'Low';

const positives = [];
scored.forEach(function (c) { if (c.points >= c.max * 0.75 && c.max > 0) positives.push(c.label + ' (' + c.points + '/' + c.max + '): ' + c.note); });
sigs.forEach(function (s) { positives.push('Signal (' + s.type + '): ' + s.signal + ' [' + s.source_url + ']'); });
(r.potential_risks || []).forEach(function (x) { risks.push(x); });
if (r.enrichment_status === 'failed') risks.push('Enrichment step failed');

const unscored = comps.filter(function (c) { return !c.scored; }).map(function (c) { return 'Unscored: ' + c.label; });
const missing = Array.from(new Set((r.missing_information || []).concat(unscored)));
if (!r.revenue) missing.push('Revenue (unknown - attorney count needed for estimate)');

let next;
if (fit === 'Insufficient Information') next = 'Collect more evidence (' + (missing.slice(0, 3).join('; ') || 'website and registry data') + ') and rerun classification.';
else if (fit === 'Low Fit') next = 'Deprioritize; archive unless a human reviewer sees a reason to revisit.';
else next = 'Human reviewer: verify practice mix and firm size from primary sources, confirm leadership/ownership structure via public registries, and research revenue range from credible sources. Do not contact the firm until TrueGrit/VIMANA approves.';

const explanation = 'Observed ' + observed + ' of ' + maxSupported + ' scoreable points (evidence coverage ' + coveragePct + '% of the ' + totalPossible + '-point model; normalized ' + (normalized === null ? 'n/a' : normalized + '/100') + '). ' +
  comps.map(function (c) { return c.label + ': ' + (c.scored ? c.points + '/' + c.max : 'unscored (' + c.note + ')'); }).join(' | ') + '. Scoring profile: ' + (cfg.profile_name || 'Default (provisional)') + ' (adjustable on the dashboard).';

const out = Object.assign({}, r, {
  acquisition_score: observed, max_supported_points: maxSupported, evidence_coverage_pct: coveragePct, normalized_score: displayScore,
  score_basis: coveragePct < T.min_coverage ? 'unscaled (evidence coverage below ' + T.min_coverage + '%)' : 'normalized over scoreable factors',
  final_fit: fit, data_confidence: dataConfidence, score_breakdown: comps, positive_indicators: positives, risk_factors: risks,
  all_missing_information: missing, score_explanation: explanation, recommended_next_action: next,
  review_required: (fit === 'High Fit' || fit === 'Moderate Fit'),
  run_id: String($execution.id), scored_at: new Date().toISOString(), scoring_profile: cfg.profile_name || 'Default (provisional)',
});
return { json: out };
