// Combine homepage + roster pages per firm into one evidence block, plus the profile links found on them.
const cfg = $('Enrichment Config').first().json;
const firms = $('Select Firms to Enrich').all().map(function (i) { return i.json; });
const homes = $('Fetch Homepage').all();
const reqs = $('Find Roster Pages').all().map(function (i) { return i.json; });
const pages = $input.all();
const maxChars = Number(cfg.max_chars_per_page) || 14000;
function originOf(u) { const m = String(u || '').match(/^(https?:\/\/[^\/?#]+)/i); return m ? m[1] : ''; }
function hostOf(u) { const m = String(u || '').match(/^https?:\/\/([^\/?#:]+)/i); return m ? m[1].replace(/^www\./i, '').toLowerCase() : ''; }
function pathOf(u) { const m = String(u || '').match(/^https?:\/\/[^\/?#]+([^?#]*)/i); return m && m[1] ? m[1] : '/'; }
function resolveUrl(href, base) {
  href = String(href || '').trim().replace(/&amp;/g, '&');
  if (!href || /^(mailto|tel|javascript|data|sms):/i.test(href)) return '';
  if (/^https?:\/\//i.test(href)) return href.split('#')[0];
  if (href.indexOf('//') === 0) return 'https:' + href.split('#')[0];
  const o = originOf(base);
  if (!o) return '';
  if (href.charAt(0) === '/') return (o + href).split('#')[0];
  const p = pathOf(base);
  return (o + p.replace(/[^\/]*$/, '') + href).split('#')[0];
}
function strip(h) {
  return String(h || '').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>|<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|li|h[1-6]|tr|a|span)>/gi, '\n').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;|&#8217;|&rsquo;/g, "'").replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
}
function profileLinks(h, base) {
  const out = [];
  const re = /<a\b[^>]*href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(String(h || '')))) {
    const abs = resolveUrl(m[1], base);
    if (!abs) continue;
    const p = abs.toLowerCase();
    const t = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (/\/(attorneys?|lawyers?|people|professionals?|team|our-team|bios?|attorney-profiles?|our-attorneys)\/[a-z0-9][a-z0-9-]+\/?$/.test(p) && t && t.length < 70) out.push(t + ' -> ' + abs);
  }
  return out;
}
function bodyOf(j) { return String((j && (j.data || j.body)) || ''); }
function ok(j) { const sc = Number(j.statusCode) || 0; return sc >= 200 && sc < 400 && bodyOf(j).length > 300; }
let fetchErrors = 0;
const byFirm = {};
pages.forEach(function (p, i) {
  const r = reqs[i];
  if (!r) return;
  const good = ok(p.json);
  if (!good && !r.guessed_url) fetchErrors += 1;
  (byFirm[r.company_id] = byFirm[r.company_id] || []).push({ url: r.url, ok: good, body: good ? bodyOf(p.json) : '' });
});
homes.forEach(function (h) { if (!ok(h.json)) fetchErrors += 1; });
const pagesFetched = homes.length + pages.length;
return firms.map(function (f, i) {
  const h = homes[i] ? homes[i].json : {};
  const parts = [], links = [], urls = [];
  (byFirm[f.company_id] || []).forEach(function (pg) {
    if (!pg.ok) return;
    parts.push('=== PAGE: ' + pg.url + ' ===\n' + strip(pg.body).slice(0, maxChars));
    profileLinks(pg.body, pg.url).forEach(function (l) { links.push(l); });
    urls.push(pg.url);
  });
  if (ok(h)) {
    parts.push('=== PAGE: ' + f.website + ' ===\n' + strip(bodyOf(h)).slice(0, 6000));
    profileLinks(bodyOf(h), f.website).forEach(function (l) { links.push(l); });
    urls.push(f.website);
  }
  const uniq = links.filter(function (l, k) { return links.indexOf(l) === k; }).slice(0, 200);
  return { json: Object.assign({}, f, {
    evidence_text: parts.join('\n\n').slice(0, 45000), profile_links_text: uniq.join('\n'), roster_urls: urls, has_evidence: parts.length > 0,
    run_pages_fetched: pagesFetched, run_fetch_errors: fetchErrors,
  }) };
});
