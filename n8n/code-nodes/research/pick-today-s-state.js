// Discovery boost: every 30 minutes, search one new (state, city) slice, then research up to 40 new firms.
// Each slice is searched exactly once, so total SerpApi use is capped (about 360 searches for the whole boost).
// Cities searched before only get the 3 new phrases; new cities get all 7. States alternate run to run.
// After the boost (plus a few backlog-drain runs) it goes back to one state per weekday at 5 AM.
const EPOCH = Date.parse('2026-12-02T19:30:00Z');   // first boost run: 12:30 PM Phoenix, Dec 2
const SLOT_MS = 30 * 60 * 1000;
const OLD_Q = ['insurance defense law firm', 'insurance defense litigation attorneys', 'workers compensation defense attorneys', 'liability defense law firm'];
const NEW_Q = ['civil litigation defense attorneys', 'medical malpractice defense law firm', 'premises liability defense attorneys'];
const SEEN = {   // cities already searched with the 4 original phrases
  FL: ['Miami', 'Fort Lauderdale', 'West Palm Beach', 'Tampa', 'St. Petersburg', 'Orlando', 'Jacksonville', 'Tallahassee', 'Naples', 'Sarasota'],
  GA: ['Atlanta', 'Marietta', 'Alpharetta', 'Savannah', 'Augusta', 'Macon', 'Columbus'],
  NC: ['Charlotte', 'Raleigh', 'Durham', 'Greensboro', 'Winston-Salem', 'Wilmington', 'Asheville', 'Cary', 'Fayetteville', 'High Point'],
  SC: ['Columbia', 'Charleston', 'Greenville', 'Spartanburg', 'Myrtle Beach', 'Rock Hill', 'Florence', 'Mount Pleasant', 'Hilton Head Island'],
  VA: ['Richmond', 'Virginia Beach', 'Norfolk', 'Fairfax', 'Alexandria', 'Roanoke'],
};
const NEW_CITIES = {
  FL: ['Boca Raton', 'Coral Gables', 'Fort Myers', 'Lakeland', 'Gainesville'],
  GA: ['Duluth', 'Roswell', 'Lawrenceville', 'Athens', 'Gainesville', 'Valdosta', 'Brunswick', 'Albany'],
  NC: ['Greenville', 'Concord', 'Hickory', 'Gastonia', 'Chapel Hill'],
  SC: ['Summerville', 'Lexington', 'Anderson', 'Aiken', 'Beaufort', 'Sumter'],
  VA: ['Arlington', 'Tysons', 'Reston', 'Chesapeake', 'Newport News', 'Charlottesville', 'Fredericksburg', 'Lynchburg', 'Harrisonburg'],
};
const STATES = ['FL', 'GA', 'NC', 'SC', 'VA'];
const perState = {};
STATES.forEach(function (st) {
  perState[st] = SEEN[st].map(function (c) { return { state: st, city: c, queries: NEW_Q }; })
    .concat(NEW_CITIES[st].map(function (c) { return { state: st, city: c, queries: OLD_Q.concat(NEW_Q) }; }));
});
const plan = [];
for (let i = 0; i < 15; i++) STATES.forEach(function (st) { if (perState[st][i]) plan.push(perState[st][i]); });
// Expansion (Dec 2, 8 PM Phoenix): bigger-city coverage and sharper phrases, interleaved with the rest of the boost
// from slot 17 (9:00 PM Phoenix) on. Slots before 17 keep the original plan, so nothing already run shifts.
// 1) Deep pass on the largest legal markets with practice-specific defense phrases (Richmond first).
// 2) Large cities not searched yet, with the three phrases that found the most insurance-defense firms.
const DEEP_Q = ['product liability defense law firm', 'trucking transportation defense attorneys', 'professional liability defense law firm'];
const CORE_Q = ['insurance defense law firm', 'insurance defense litigation attorneys', 'civil litigation defense attorneys'];
const DEEP = { VA: ['Richmond', 'Virginia Beach', 'Norfolk'], FL: ['Miami', 'Tampa', 'Orlando', 'Jacksonville'], GA: ['Atlanta'], NC: ['Charlotte', 'Raleigh'], SC: ['Columbia', 'Charleston', 'Greenville'] };
const BIG_NEW = {
  VA: ['Glen Allen', 'Henrico', 'Midlothian', 'Hampton', 'Portsmouth', 'Suffolk', 'Williamsburg', 'Leesburg', 'Manassas', 'Winchester'],
  FL: ['Hollywood', 'Pembroke Pines', 'Clearwater', 'Pensacola', 'Daytona Beach', 'Melbourne', 'Port St. Lucie', 'Cape Coral', 'Ocala'],
  GA: ['Sandy Springs', 'Decatur', 'Johns Creek', 'Kennesaw', 'Warner Robins', 'Rome'],
  NC: ['Jacksonville', 'Huntersville', 'Mooresville', 'Apex', 'Wake Forest', 'Burlington'],
  SC: ['North Charleston', 'Goose Creek', 'Greer', 'Orangeburg'],
};
const EXP_ORDER = ['VA', 'FL', 'GA', 'NC', 'SC'];
const expPer = {};
EXP_ORDER.forEach(function (st) {
  expPer[st] = (DEEP[st] || []).map(function (c) { return { state: st, city: c, queries: DEEP_Q, tag: 'deep pass' }; })
    .concat((BIG_NEW[st] || []).map(function (c) { return { state: st, city: c, queries: CORE_Q, tag: 'new city' }; }));
});
const EXP = [];
for (let i = 0; i < 20; i++) EXP_ORDER.forEach(function (st) { if (expPer[st][i]) EXP.push(expPer[st][i]); });
const S0 = 17;
const rest = plan.slice(S0);
const seq = [];
for (let i = 0; i < Math.max(EXP.length, rest.length); i++) {
  if (EXP[i]) seq.push(Object.assign({ label_prefix: 'Expansion ' + (i + 1) + '/' + EXP.length + ' (' + EXP[i].tag + ')' }, EXP[i]));
  if (rest[i]) seq.push(Object.assign({ label_prefix: 'Discovery boost ' + (S0 + i + 1) + '/' + plan.length }, rest[i]));
}
const total = S0 + seq.length;
// Drain runs: research whatever the boost found but could not fit, at 1 search each.
const DRAIN = 10;
const now = Date.now();
const slot = Math.round((now - EPOCH) / SLOT_MS);
const started_at = new Date(now).toISOString();
if (slot >= 0 && slot < S0) {
  const p = plan[slot];
  return [{ json: { request: { mode: 'rotation', state: p.state, city: p.city, queries: p.queries, limit: 40, places: 30, label: 'Discovery boost ' + (slot + 1) + '/' + plan.length + ': ' + p.city + ', ' + p.state, started_at: started_at } } }];
}
if (slot >= S0 && slot < total) {
  const p = seq[slot - S0];
  return [{ json: { request: { mode: 'rotation', state: p.state, city: p.city, queries: p.queries, limit: 40, places: 30, label: p.label_prefix + ': ' + p.city + ', ' + p.state, started_at: started_at } } }];
}
if (slot >= total && slot < total + DRAIN) {
  const st = STATES[(slot - total) % STATES.length];
  return [{ json: { request: { mode: 'rotation', state: st, city: SEEN[st][0], queries: [OLD_Q[0]], limit: 40, places: 5, label: 'Boost backlog drain: ' + st, started_at: started_at } } }];
}
// Boost finished (or not started): normal schedule, one state per weekday at 5 AM Phoenix.
const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Phoenix', weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false }).formatToParts(new Date(now));
const get = function (t) { const x = parts.find(function (q) { return q.type === t; }); return x ? x.value : ''; };
const ROTA = { Mon: 'FL', Tue: 'GA', Wed: 'NC', Thu: 'SC', Fri: 'VA' };
const day = get('weekday'), hour = Number(get('hour')), minute = Number(get('minute'));
if (!ROTA[day] || hour !== 5 || minute >= 30) return [];
return [{ json: { request: { mode: 'rotation', state: ROTA[day], city: '', queries: [], limit: 40, places: 30, label: 'Weekday rotation: ' + ROTA[day], started_at: started_at } } }];
