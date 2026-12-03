// From each homepage, find the firm's own attorney roster page(s). Same-domain links only; falls back to /attorneys/.
const cfg = $('Enrichment Config').first().json;
const firms = $('Select Firms to Enrich').all();
const maxPages = Number(cfg.max_roster_pages) || 2;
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
const out = [];
$input.all().forEach(function (it, i) {
  const f = firms[i] ? firms[i].json : null;
  if (!f) return;
  const html = String(it.json.data || it.json.body || '');
  const links = [];
  const re = /<a\b[^>]*href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html))) {
    const abs = resolveUrl(m[1], f.website);
    if (!abs || hostOf(abs) !== f.domain) continue;
    const text = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
    const path = pathOf(abs).toLowerCase();
    let score = 0;
    if (/^\/(our-)?(attorneys|lawyers|people|professionals|team|our-team|attorney-profiles|meet-the-team|our-people|meet-our-attorneys|our-firm\/attorneys)\/?$/.test(path)) score += 3;
    if (/\b(attorneys|lawyers|our team|our people|professionals|meet the team|our attorneys|meet our attorneys)\b/.test(text)) score += 2;
    if (/blog|news|practice|contact|career|privacy|result|verdict|testimonial|review|\.pdf|\.jpg|\.png/.test(path)) score -= 3;
    if (score >= 2) links.push({ url: abs, score: score });
  }
  links.sort(function (a, b) { return b.score - a.score; });
  const pages = [];
  links.forEach(function (l) { if (pages.indexOf(l.url) < 0 && pages.length < maxPages) pages.push(l.url); });
  let guessed = false;
  if (!pages.length && originOf(f.website)) { pages.push(originOf(f.website) + '/attorneys/'); guessed = true; }
  pages.forEach(function (p) { out.push({ json: { company_id: f.company_id, firm_index: i, url: p, guessed_url: guessed } }); });
});
return out;
