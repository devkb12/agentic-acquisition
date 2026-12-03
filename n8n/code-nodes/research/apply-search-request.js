// Narrow one run to a single request, keeping the saved scoring and settings.
// The request comes from the dashboard (On-demand Search) or the scheduled rotation / discovery boost.
let t = {};
try { t = $('On-demand Search (from dashboard)').first().json || {}; } catch (e) { t = {}; }
if (!t.request && !t.state) { try { t = $("Pick Today's State").first().json || {}; } catch (e) { t = {}; } }
const req = t.request || t;
const row = $input.first().json || {};
let v = {};
try { v = JSON.parse(row.value_json || '{}'); } catch (e) { v = {}; }
const st = String(req.state || '').toUpperCase().slice(0, 2);
const city = String(req.city || '').slice(0, 60).trim();
const maxQ = req.mode === 'rotation' ? 8 : 3;
const queries = (Array.isArray(req.queries) ? req.queries : []).map(function (q) { return String(q).slice(0, 120).trim(); }).filter(Boolean).slice(0, maxQ);
v.run = Object.assign({}, v.run || {});
v.run.states = [st];
v.run.discovery_locations = Object.assign({}, v.run.discovery_locations || {});
if (city) v.run.discovery_locations[st] = [city];
if (queries.length) v.run.search_queries = queries;
v.run.limit_per_state = Math.max(1, Math.min(40, Number(req.limit) || 15));
v.run.maps_places_per_search = Math.max(5, Math.min(30, Number(req.places) || 20));
// Justia directory pages have failed on every run since November; one page keeps the check without the wasted time.
v.run.justia_max_pages = 1;
v.run.demo_mode = false;
v.run.skip_researched = req.mode === 'firm' ? false : true;
return [{ json: Object.assign({}, row, { value_json: JSON.stringify(v), on_demand: req }) }];
