// Site review page (/site-review/): an internal map of the site for the client.
// Unlinked, not in the sitemap, noindex + X-Robots-Tag (vercel.json) + robots.txt Disallow.
// Everything here is computed from the pages the build just emitted, so it stays current.
import fs from 'node:fs';
import path from 'node:path';
import { esc, html, icon } from './lib.mjs';
import { layout } from './layout.mjs';

// ── page parsing ──
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&#39;|&rsquo;|’/g, '’').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');
const textOf = (s) => decode(s.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const between = (s, a, b) => { const i = s.indexOf(a); if (i < 0) return ''; const j = s.indexOf(b, i); return j < 0 ? '' : s.slice(i, j); };

function linksIn(fragment) {
  const out = [];
  const re = /<a\s[^>]*?href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g;
  let m;
  while ((m = re.exec(fragment))) {
    const href = decode(m[1]);
    if (!href.startsWith('/') || href.startsWith('//') || href.startsWith('/assets/')) continue;
    const [pathPart, rest = ''] = href.split('#')[0].split('?');
    const label = textOf(m[2]) || (m[0].match(/aria-label="([^"]+)"/) || [])[1] || '';
    out.push({ to: pathPart || '/', query: rest, label });
  }
  return out;
}

const FIXED_NAMES = {
  '/': 'Home', '/machines/': 'All machines', '/industries/': 'All industries', '/blog/': 'Blog (all guides)',
  '/services/': 'Service & support', '/financing/': 'Financing', '/about/': 'About', '/contact/': 'Contact / request a quote',
  '/thank-you/': 'Thank-you page', '/search/': 'Search results', '/404/': 'Page not found (404)', '/machine-finder/': 'Machine Finder',
  '/catalog/': 'Catalog', '/privacy/': 'Privacy policy', '/accessibility/': 'Accessibility', '/case-studies/': 'Case studies',
};
const FORM_INFO = {
  contact: { name: 'Full quote / service form', where: 'Contact page', asks: 'Name, email, phone, company; then optional details — request type, product, package, output, timeline, machines of interest, message.' },
  footer: { name: 'Footer quick form', where: 'Bottom of most pages', asks: 'First name, last name, email, phone. A checkbox carries what was typed to the full contact form.' },
  product: { name: 'Machine page “Talk to a specialist”', where: 'Every machine page (with financing pitch)', asks: 'Name, email, phone, what you’re packaging (optional). The machine is attached to the lead.' },
  category: { name: 'Category page “Talk to a specialist”', where: 'Every machine category page (with financing pitch)', asks: 'Name, email, phone, what you’re packaging (optional).' },
  services: { name: 'Service request quick form', where: 'Service page', asks: 'Name, email, phone, machine/issue (optional).' },
  about: { name: 'About page quick form', where: 'About page', asks: 'Name, email, phone, what you’re packaging (optional).' },
};

function parse(p) {
  const h = p.html;
  const title = decode((h.match(/<title>([^<]*)<\/title>/) || [])[1] || '').replace(/\s*[|–—-]\s*WrapSense.*$/i, '');
  const h1 = textOf((h.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || '');
  const main = between(h, '<main', '</main>');
  const forms = [...new Set([...h.matchAll(/name="form_location" value="([^"]+)"/g)].map((m) => m[1]))];
  if (h.includes('data-lead-form')) forms.unshift('contact');
  const robots = (h.match(/<meta name="robots" content="([^"]+)"/) || [])[1] || '';
  // Readable name: the page's own heading (the <title> is the longer search-engine version).
  const name = FIXED_NAMES[p.path] || (h1 && h1.length < 70 ? h1 : title || h1);
  return { ...p, title: name, seoTitle: title, h1, links: linksIn(main), forms, noindex: robots.includes('noindex') };
}

// ── sections ──
const SECTIONS = [
  ['home', 'Home'], ['machines', 'Machines'], ['categories', 'Machine categories'], ['products', 'Machine pages'],
  ['industries', 'Industries'], ['blog', 'Blog & buying guides'], ['company', 'Company'], ['contact', 'Contact & leads'],
  ['other', 'Catalog, legal & utility'], ['hidden', 'Hidden / internal'],
];
function sectionOf(p) {
  const u = p.path;
  if (p.internal) return 'hidden';
  if (u === '/') return 'home';
  if (u === '/machines/') return 'machines';
  if (u.startsWith('/machines/')) return u.split('/').filter(Boolean).length === 2 ? 'categories' : 'products';
  if (u.startsWith('/industries/')) return 'industries';
  if (u.startsWith('/blog/') || u.startsWith('/case-studies/')) return 'blog';
  if (['/services/', '/financing/', '/about/'].includes(u)) return 'company';
  if (['/contact/', '/thank-you/'].includes(u)) return 'contact';
  return 'other';
}

// Typical visitor journeys. Each step names the page and how the visitor gets to it;
// every hop is checked against the real links on the built pages.
const JOURNEYS = [
  { title: 'Browse by machine type', who: 'Knows roughly what kind of machine they need.', steps: [
    ['/', 'Lands on the home page'], ['/machines/stick-pack-sachet-machines/', 'Machines menu → a category'],
    ['/machines/stick-pack-sachet-machines/quickstick-eco/', 'Picks a model'], ['/thank-you/', '“Talk to a specialist” form → Send'] ] },
  { title: 'Browse by package', who: 'Knows the package they want (pouch, stick pack, bottle…).', steps: [
    ['/', '“Select By Type” grid on the home page'], ['/machines/premade-pouch-machines/', 'Package tile → matching category'],
    ['/contact/', '“Request a quote” in the footer, or the form’s “Tell us about your packaging needs” box'], ['/thank-you/', 'Full form → Send'] ] },
  { title: 'Browse by industry', who: 'Thinks in terms of their product (coffee, snacks, supplements…).', steps: [
    ['/industries/', 'Industries menu'], ['/industries/coffee-tea/', 'Their industry page: machines + a typical line'],
    ['/contact/', '“Request a quote” (industry pre-filled)'], ['/thank-you/', 'Send'] ] },
  { title: 'Research first', who: 'Comparing options or budgeting before talking to sales.', steps: [
    ['/blog/', 'Search result or Blog link in the footer'], ['/blog/packaging-machine-cost/', 'Reads a buying guide'],
    ['/contact/', 'Guide links / side panel → contact'], ['/thank-you/', 'Send'] ] },
  { title: 'Financing', who: 'Wants to know what it costs per month.', steps: [
    ['/financing/', 'Financing in the main menu (or “Financing options” on any machine page)'], ['/contact/', 'Calculator / apply → contact'], ['/thank-you/', 'Send'] ] },
  { title: 'Existing customer needs service', who: 'Already owns a WrapSense machine.', steps: [
    ['/services/', 'Service in the main menu'], ['/thank-you/', 'Service quick form → Send'] ] },
];

export function siteReviewPage(built, { root }) {
  const pages = built.map((p) => parse({ ...p, internal: p.path === '/machine-finder/' }));
  const byPath = Object.fromEntries(pages.map((p) => [p.path, p]));
  const home = byPath['/'];
  const headerLinks = linksIn(between(home.html, '<header', '</header>'));
  const footerLinks = linksIn(between(home.html, '<footer', '</footer>'));
  const navTargets = new Set([...headerLinks, ...footerLinks].map((l) => l.to));

  // inbound links (page content only — the menu and footer are listed separately)
  const inbound = {};
  for (const p of pages) for (const l of p.links) if (l.to !== p.path) (inbound[l.to] ||= new Map()).set(p.path, l.label);
  const exists = (u) => !!byPath[u];

  let redirects = [];
  try { redirects = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8')).redirects || []; } catch { /* none */ }

  const grouped = SECTIONS.map(([id, name]) => [id, name, pages.filter((p) => sectionOf(p) === id).sort((a, b) => a.path.localeCompare(b.path))]);
  const pub = pages.filter((p) => p.sitemap);
  const leadPages = (tag) => pages.filter((p) => p.forms.includes(tag) && !p.internal);
  const orphans = pages.filter((p) => p.sitemap && p.path !== '/' && !inbound[p.path] && !navTargets.has(p.path));

  const link = (u, label) => (u === '/404/' ? html`<span>${esc(label || u)}</span>` : html`<a href="${esc(u)}">${esc(label || u)}</a>`);
  const nameOf = (u) => (byPath[u] ? byPath[u].title : u);

  // A hop counts if the page links there in its content, through the menu/footer when the step says so,
  // or (for the thank-you page) if the page has a form.
  const hop = (from, to, how) => pages.find((p) => p.path === from)?.links.some((l) => l.to === to)
    || (/menu|footer/i.test(how) && navTargets.has(to))
    || (to === '/thank-you/' && byPath[from]?.forms.length > 0);

  const body = html`
<section class="page-hero sr-hero"><div class="container">
  <p class="eyebrow">Internal · not linked from the site · hidden from search engines</p>
  <h1 class="page-hero__title">Site map review</h1>
  <p class="page-hero__lead">How the WrapSense website fits together: every page, how visitors move between them, where each link goes and where leads come from. This page rebuilds itself with the site, so it always matches what’s live.</p>
  <ul class="sr-stats" role="list">
    <li><strong>${pub.length}</strong><span>public pages</span></li>
    <li><strong>${pages.filter((p) => sectionOf(p) === 'products').length}</strong><span>machine pages</span></li>
    <li><strong>${pages.filter((p) => sectionOf(p) === 'categories').length}</strong><span>machine categories</span></li>
    <li><strong>${Object.keys(FORM_INFO).length}</strong><span>lead forms</span></li>
    <li><strong>${redirects.length}</strong><span>old-site redirects</span></li>
  </ul>
  <nav class="sr-toc" aria-label="On this page"><a href="#structure">Structure</a><a href="#navigation">Menus</a><a href="#journeys">Visitor journeys</a><a href="#leads">Lead forms</a><a href="#directory">Page directory</a><a href="#redirects">Redirects</a><a href="#hidden">Hidden pages</a></nav>
</div></section>

<section class="section" id="structure" aria-labelledby="sr-structure"><div class="container">
  <h2 id="sr-structure" class="section-title">How the site is organized</h2>
  <p class="section-lead">Each box is a section of the site. Machines go three levels deep: All Machines → a category → a machine.</p>
  <div class="sr-tree">
    <div class="sr-node sr-node--root">${link('/', 'Home')}<span>Hero, package-type grid, machine families, footer form</span></div>
    <ul class="sr-branches" role="list">
      <li class="sr-node"><strong>${link('/machines/', 'Machines')}</strong>
        <ul role="list">${grouped.find((g) => g[0] === 'categories')[2].map((c) => {
          const kids = pages.filter((p) => sectionOf(p) === 'products' && p.path.startsWith(c.path));
          return html`<li><details><summary>${esc(c.title)} <span class="sr-count">${kids.length}</span></summary><ul role="list">${kids.map((k) => `<li>${link(k.path, k.title)}</li>`)}</ul></details></li>`;
        })}${pages.filter((p) => sectionOf(p) === 'products' && !pages.some((c) => sectionOf(c) === 'categories' && p.path.startsWith(c.path))).map((k) => html`<li class="sr-muted">${link(k.path, k.title)} <span class="sr-tag">no category page</span></li>`)}</ul></li>
      <li class="sr-node"><strong>${link('/industries/', 'Industries')}</strong>
        <ul role="list">${pages.filter((p) => sectionOf(p) === 'industries' && p.path !== '/industries/').map((p) => `<li>${link(p.path, p.title)}</li>`)}</ul></li>
      <li class="sr-node"><strong>${link('/blog/', 'Blog & buying guides')}</strong>
        <details><summary>${pages.filter((p) => p.path.startsWith('/blog/') && p.path !== '/blog/').length} articles</summary><ul role="list">${pages.filter((p) => p.path.startsWith('/blog/') && p.path !== '/blog/').map((p) => `<li>${link(p.path, p.title)}</li>`)}</ul></details></li>
      <li class="sr-node"><strong>Company</strong><ul role="list"><li>${link('/services/', 'Service & support')}</li><li>${link('/financing/', 'Financing')}</li><li>${link('/about/', 'About')}</li><li>${link('/catalog/', 'Catalog (PDF)')}</li></ul></li>
      <li class="sr-node"><strong>${link('/contact/', 'Contact')}</strong><ul role="list"><li>Every form → ${link('/thank-you/', 'Thank-you page')}</li><li>${link('/privacy/', 'Privacy')} · ${link('/accessibility/', 'Accessibility')}</li><li>${link('/search/', 'Search results')}</li></ul></li>
    </ul>
  </div>
</div></section>

<section class="section section--alt" id="navigation" aria-labelledby="sr-nav"><div class="container">
  <h2 id="sr-nav" class="section-title">Menus on every page</h2>
  <p class="section-lead">These links appear on every page, so every page can reach them in one click.</p>
  <div class="sr-cols">
    <div class="sr-card"><h3 class="h3">Top menu</h3><ol class="sr-list">${dedupe(headerLinks).map((l) => html`<li>${link(l.to, l.label)}${exists(l.to) ? '' : ' <span class="sr-tag sr-tag--warn">missing</span>'}</li>`)}</ol></div>
    <div class="sr-card"><h3 class="h3">Footer</h3><ol class="sr-list sr-list--cols">${dedupe(footerLinks).map((l) => html`<li>${link(l.to, l.label)}</li>`)}</ol></div>
  </div>
</div></section>

<section class="section" id="journeys" aria-labelledby="sr-journeys"><div class="container">
  <h2 id="sr-journeys" class="section-title">Typical visitor journeys</h2>
  <p class="section-lead">The main paths from arriving to sending a request. A green check means the link between those two steps exists on the live pages.</p>
  <div class="sr-journeys">${JOURNEYS.map((j) => html`<article class="sr-journey">
    <h3 class="h3">${esc(j.title)}</h3><p class="sr-who">${esc(j.who)}</p>
    <ol class="sr-flow" role="list">${j.steps.map(([u, how], i) => html`<li class="sr-step">
      ${i ? `<span class="sr-arrow ${hop(j.steps[i - 1][0], u, how) ? 'is-ok' : 'is-bad'}" aria-label="${hop(j.steps[i - 1][0], u, how) ? 'Linked' : 'Link missing'}">${icon(hop(j.steps[i - 1][0], u, how) ? 'check' : 'close')}</span>` : ''}
      <span class="sr-step__how">${esc(how)}</span>${link(u, nameOf(u))}</li>`)}</ol>
  </article>`)}</div>
</div></section>

<section class="section section--alt" id="leads" aria-labelledby="sr-leads"><div class="container">
  <h2 id="sr-leads" class="section-title">Where leads come from</h2>
  <p class="section-lead">Every form sends to the same place (HubSpot) and then shows the ${link('/thank-you/', 'thank-you page')}. Each lead is tagged with the form it came from, so you can see which ones bring in requests.</p>
  <div class="table-wrap"><table class="sr-table">
    <thead><tr><th scope="col">Form</th><th scope="col">Tag in HubSpot</th><th scope="col">Asks for</th><th scope="col">On</th></tr></thead>
    <tbody>${Object.entries(FORM_INFO).map(([tag, f]) => { const on = leadPages(tag); return html`<tr><th scope="row">${esc(f.name)}<span class="sr-sub">${esc(f.where)}</span></th><td><code>${esc(tag === 'contact' ? 'contact page' : tag)}</code></td><td>${esc(f.asks)}</td><td>${on.length === 1 ? link(on[0].path, on[0].title) : `${on.length} pages`}</td></tr>`; })}</tbody>
  </table></div>
  <p class="fine">Every form also has two spam guards: a hidden trap field and a 3-second minimum before it can be sent.</p>
</div></section>

<section class="section" id="directory" aria-labelledby="sr-dir"><div class="container">
  <h2 id="sr-dir" class="section-title">Page directory</h2>
  <p class="section-lead">Every page with what it links to and what links to it. Open a page to see its connections. Menu and footer links are left out here, since every page has them.</p>
  <div class="sr-filter" data-sr-filter>
    <label class="field"><span class="visually-hidden">Filter pages</span><input type="search" placeholder="Filter by page name or URL…" data-sr-q></label>
    <div class="sr-chips" role="group" aria-label="Section">${[['all', 'All']].concat(SECTIONS.map(([id, n]) => [id, n])).filter(([id]) => id === 'all' || grouped.find((g) => g[0] === id)[2].length).map(([id, n], i) => `<button type="button" class="sr-chip" data-sr-sec="${id}" aria-pressed="${i === 0}">${esc(n)}</button>`).join('')}</div>
    <p class="sr-status" role="status" data-sr-status></p>
  </div>
  ${grouped.filter((g) => g[2].length).map(([id, name, list]) => html`<div class="sr-group" data-sr-group="${id}">
    <h3 class="h3 sr-group__title">${esc(name)} <span class="sr-count">${list.length}</span></h3>
    ${list.map((p) => {
      const out = dedupeTo(p.links.filter((l) => l.to !== p.path));
      const inc = [...(inbound[p.path] || new Map()).keys()].filter((u) => u !== p.path);
      return html`<details class="sr-page" data-sr-item data-sr-text="${esc((p.title + ' ' + p.path).toLowerCase())}">
      <summary><span class="sr-page__title">${esc(p.title)}</span><span class="sr-page__url">${esc(p.path)}</span>
        <span class="sr-page__meta">${p.sitemap ? '' : '<span class="sr-tag">not in sitemap</span>'}${p.noindex ? '<span class="sr-tag">hidden from Google</span>' : ''}${p.forms.length ? `<span class="sr-tag sr-tag--form">${p.forms.length} form${p.forms.length > 1 ? 's' : ''}</span>` : ''}<span class="sr-tag">${out.length} out · ${inc.length} in</span></span></summary>
      <div class="sr-page__body">
        <p>${link(p.path, 'Open page ↗')}</p>
        <div class="sr-cols">
          <div><h4>Links to (${out.length})</h4>${out.length ? `<ul class="sr-list">${out.map((l) => `<li>${link(l.to, nameOf(l.to))}${l.query ? ` <span class="sr-sub">?${esc(l.query)}</span>` : ''}${l.label && l.label !== nameOf(l.to) ? ` <span class="sr-sub">“${esc(l.label.slice(0, 60))}”</span>` : ''}${exists(l.to) ? '' : ' <span class="sr-tag sr-tag--warn">missing</span>'}</li>`).join('')}</ul>` : '<p class="sr-muted">Only the menu and footer.</p>'}</div>
          <div><h4>Linked from (${inc.length})</h4>${inc.length ? `<ul class="sr-list">${inc.sort().map((u) => `<li>${link(u, nameOf(u))}</li>`).join('')}</ul>` : `<p class="sr-muted">${navTargets.has(p.path) ? 'Reached from the menu / footer only.' : 'No links from other pages.'}</p>`}</div>
        </div>
        ${p.forms.length ? `<p><strong>Forms:</strong> ${p.forms.map((f) => esc(FORM_INFO[f]?.name || f)).join(' · ')}</p>` : ''}
      </div>
    </details>`;
    })}
  </div>`)}
  ${orphans.length ? html`<p class="sr-warn">${orphans.length} public page${orphans.length > 1 ? 's are' : ' is'} not linked from any other page or the menu: ${orphans.map((p) => link(p.path, p.title)).join(', ')}.</p>` : '<p class="sr-ok">Every public page is linked from at least one other page or the menu.</p>'}
</div></section>

<section class="section section--alt" id="redirects" aria-labelledby="sr-redir"><div class="container">
  <h2 id="sr-redir" class="section-title">Old website addresses</h2>
  <p class="section-lead">${redirects.length} addresses from the old WordPress site forward visitors (and Google) to the matching new page, so old links and bookmarks keep working.</p>
  <details class="sr-page"><summary><span class="sr-page__title">Show all ${redirects.length} redirects</span></summary>
    <div class="table-wrap"><table class="sr-table"><thead><tr><th scope="col">Old address</th><th scope="col">Now goes to</th></tr></thead>
    <tbody>${redirects.map((r) => html`<tr><td><code>${esc(r.source)}</code></td><td>${exists(r.destination.split('#')[0]) ? link(r.destination, nameOf(r.destination.split('#')[0])) : `<code>${esc(r.destination)}</code>`}</td></tr>`)}</tbody></table></div>
  </details>
</div></section>

<section class="section" id="hidden" aria-labelledby="sr-hidden"><div class="container">
  <h2 id="sr-hidden" class="section-title">Hidden and internal pages</h2>
  <p class="section-lead">These pages exist but aren’t linked from the public site, aren’t in the sitemap, and tell search engines not to index them. Anyone with the exact address can still open them.</p>
  <ul class="sr-list">${pages.filter((p) => !p.sitemap).map((p) => html`<li>${link(p.path, p.title)} <span class="sr-sub">${esc(HIDDEN_WHY[p.path] || (p.path.startsWith('/case-studies/') ? 'Draft case study — hidden until published.' : ''))}</span></li>`)}<li>${link('/site-review/', 'Site map review')} <span class="sr-sub">${esc(HIDDEN_WHY['/site-review/'])}</span></li></ul>
</div></section>`;

  return layout({
    path: '/site-review/',
    title: 'Site Map Review (internal)',
    description: 'Internal map of the WrapSense website.',
    body,
    noindex: 'all',
    footerCta: false,
    scripts: ['site-review.js'],
  });
}

const HIDDEN_WHY = {
  '/machine-finder/': 'Internal tool: product + package + output → suggested machines and line. Hand-off fills in the contact form.',
  '/site-review/': 'This page.',
  '/thank-you/': 'Shown after any form is sent.',
  '/search/': 'Site search results.',
  '/404/': 'Shown for addresses that don’t exist.',
};

function dedupe(list) { const seen = new Set(); return list.filter((l) => { const k = l.to + '|' + l.label; if (seen.has(k) || !l.label) return false; seen.add(k); return true; }); }
function dedupeTo(list) { const seen = new Set(); return list.filter((l) => { const k = l.to + '?' + l.query; if (seen.has(k)) return false; seen.add(k); return true; }); }
