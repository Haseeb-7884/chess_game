// Turns constants/legal.json (the single source of the in-app legal texts) into the public web pages Google Play asks
// for: a Privacy Policy link, an account-deletion link, and the terms the in-app sign-up points to.
//
//   node tools/legal/generate.js            writes public/privacy.html, terms.html, community-rules.html,
//                                           delete-account.html and credits.html
//   node tools/legal/generate.js --check    writes nothing; exits 1 if the files in public/ are out of date
//
// `npm run build:web` runs this first, so the pages in dist/ always match the app. Edit constants/legal.json, never the HTML.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', '..');
const legal = JSON.parse(fs.readFileSync(path.join(root, 'constants', 'legal.json'), 'utf8'));
const outDir = path.join(root, 'public');

const PAGES = [
  { id: 'privacy', file: 'privacy.html', nav: 'Privacy Policy' },
  { id: 'terms', file: 'terms.html', nav: 'Terms of Use' },
  { id: 'rules', file: 'community-rules.html', nav: 'Community Rules' },
  { id: 'deletion', file: 'delete-account.html', nav: 'Delete account' },
  { id: 'credits', file: 'credits.html', nav: 'Credits' },
];

const m = legal.meta;
const TOKENS = { APP: m.appName, DEV: m.developer, EMAIL: m.supportEmail, MINAGE: String(m.minAge), UPDATED: m.updated };
const fill = (t) => t.replace(/\{\{([A-Z]+)\}\}/g, (w, k) => (k in TOKENS ? TOKENS[k] : w));
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Plain text -> HTML: escape, then make the support address a mailto link.
const html = (t) => esc(fill(t)).split(esc(m.supportEmail)).join(`<a href="mailto:${esc(m.supportEmail)}">${esc(m.supportEmail)}</a>`);
const slug = (t) => fill(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const CSS = `
:root{color-scheme:light dark;--bg:#F5F3EE;--surface:#fff;--text:#1C1A38;--muted:#4b4968;--accent:#8A5D00;--border:rgba(28,26,56,.14)}
@media (prefers-color-scheme:dark){:root{--bg:#14122B;--surface:#201C3D;--text:#F4F1FF;--muted:#c4bfe0;--accent:#E8B84A;--border:rgba(244,241,255,.16)}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.65 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.wrap{max-width:760px;margin:0 auto;padding:24px 20px 64px}
header{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding-bottom:16px;border-bottom:1px solid var(--border)}
header a.brand{color:var(--text);font-weight:800;letter-spacing:.5px;text-decoration:none;font-size:20px}
nav{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:14px}nav a{color:var(--accent);text-decoration:none;font-weight:600}nav a[aria-current=page]{text-decoration:underline}
h1{font-size:30px;line-height:1.2;margin:28px 0 6px}h2{font-size:20px;margin:30px 0 8px}
.updated{color:var(--muted);font-size:13px;text-transform:uppercase;letter-spacing:.5px;font-weight:700;margin:0 0 14px}
p{margin:0 0 12px}ul{margin:0 0 12px;padding-left:22px}li{margin-bottom:6px}
a{color:var(--accent)}
.card{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:16px 18px;margin:18px 0}
.btn{display:inline-block;background:var(--accent);color:var(--bg);padding:12px 18px;border-radius:12px;font-weight:800;text-decoration:none}
footer{margin-top:40px;padding-top:16px;border-top:1px solid var(--border);color:var(--muted);font-size:14px}
`.replace(/\n/g, '');

function page(p) {
  const doc = legal.docs[p.id];
  const title = fill(doc.title);
  const sections = doc.sections
    .map((s) => {
      const body = (s.body || []).map((x) => `<p>${html(x)}</p>`).join('');
      const list = s.list && s.list.length ? `<ul>${s.list.map((x) => `<li>${html(x)}</li>`).join('')}</ul>` : '';
      return `<section id="${slug(s.title)}"><h2>${html(s.title)}</h2>${body}${list}</section>`;
    })
    .join('\n');
  const nav = PAGES.map((n) => `<a href="/${n.file}"${n.id === p.id ? ' aria-current="page"' : ''}>${esc(n.nav)}</a>`).join('');
  const deleteCta =
    p.id === 'deletion'
      ? `<div class="card"><p><strong>Request deletion by email</strong></p><p>Write from the address you signed up with, and include your username.</p><p><a class="btn" href="mailto:${esc(m.supportEmail)}?subject=${encodeURIComponent(`Delete my ${m.appName} account`)}">Email ${esc(m.supportEmail)}</a></p></div>`
      : '';
  const updated = p.id === 'credits' ? '' : `<p class="updated">Last updated ${esc(m.updated)}</p>`;
  const description = `${title} for ${m.appName}.`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} – ${esc(m.appName)}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="index,follow">
<style>${CSS}</style>
</head>
<body>
<div class="wrap">
<header><a class="brand" href="/">${esc(m.appName)}</a><nav aria-label="Legal">${nav}</nav></header>
<main>
<h1>${esc(title)}</h1>
${updated}
<p>${html(doc.intro)}</p>
${deleteCta}
${sections}
</main>
<footer>Made by ${esc(m.developer)}. Questions: <a href="mailto:${esc(m.supportEmail)}">${esc(m.supportEmail)}</a>. <a href="/">Back to ${esc(m.appName)}</a></footer>
</div>
</body>
</html>
`;
}

const check = process.argv.includes('--check');
let stale = 0;
for (const p of PAGES) {
  const target = path.join(outDir, p.file);
  const next = page(p);
  if (check) {
    const current = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null;
    if (current !== next) {
      console.error(`[legal] public/${p.file} is out of date. Run: npm run build:legal`);
      stale++;
    }
  } else {
    fs.writeFileSync(target, next);
    console.log(`[legal] wrote public/${p.file}`);
  }
}
if (check) process.exit(stale ? 1 : 0);
