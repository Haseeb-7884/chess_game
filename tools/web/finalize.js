// Runs right after `expo export --platform web` (the `npm run build:web` script does both).
//
//  1. Fills in the public address of the site (SITE_URL) in the link-preview tags, because WhatsApp, iMessage, X and
//     LinkedIn only accept an absolute https:// address for the preview picture. No SITE_URL -> the picture tags are
//     removed (the rest of the preview, title and text, still works).
//  2. Checks that the export really contains everything a browser needs (bundle, manifest, icons, share image, SPA
//     redirect) and stops the build with a clear message when something is missing.
//
// Usage:  SITE_URL=https://play.example.com npm run build:web      (Windows cmd: set SITE_URL=https://... && npm run build:web)
const fs = require('fs');
const path = require('path');

const dist = path.join(__dirname, '..', '..', 'dist');
const fail = (msg) => {
  console.error(`\n[build:web] ${msg}\n`);
  process.exit(1);
};

const indexPath = path.join(dist, 'index.html');
if (!fs.existsSync(indexPath)) fail('dist/index.html is missing. Run "expo export --platform web" first (npm run build:web does it for you).');

let html = fs.readFileSync(indexPath, 'utf8');

const raw = (process.env.SITE_URL || '').trim().replace(/\/+$/, '');
const siteUrl = /^https?:\/\/[^\s/]+(\/[^\s]*)?$/i.test(raw) ? raw : '';
if (raw && !siteUrl) fail(`SITE_URL "${raw}" is not a full web address. Use something like https://play.example.com`);

if (html.includes('%SITE_URL%')) {
  if (siteUrl) {
    html = html.split('%SITE_URL%').join(siteUrl);
  } else {
    // Without an absolute address there is no usable preview picture: drop the picture tags and use the small text card.
    html = html
      .split('\n')
      .filter((line) => !line.includes('%SITE_URL%') && !line.includes('property="og:image:'))
      .join('\n')
      .replace('content="summary_large_image"', 'content="summary"');
    console.log('[build:web] SITE_URL not set: link previews will have a title and text but no picture. Set SITE_URL to get the picture.');
  }
  fs.writeFileSync(indexPath, html);
}

const problems = [];
const need = (rel, why) => {
  if (!fs.existsSync(path.join(dist, rel))) problems.push(`dist/${rel} is missing (${why})`);
};
if (!/<script src="\/_expo\/static\/js\/web\/[^"]+\.js"/.test(html)) problems.push('index.html has no app bundle <script> tag');
if (!/<link rel="manifest" href="\/manifest\.json"/.test(html)) problems.push('index.html does not link manifest.json');
if (!/<meta name="description" content="[^"]+"/.test(html)) problems.push('index.html has no description meta tag (app.json -> expo.web.description)');
if (!/<meta name="theme-color" content="#[0-9A-Fa-f]{6}"/.test(html)) problems.push('index.html has no theme-color meta tag (app.json -> expo.web.themeColor)');
if ((html.match(/<meta name="description"/g) || []).length > 1) problems.push('index.html has more than one description meta tag');
need('manifest.json', 'install manifest');
need('og-image.jpg', 'link-preview picture');
need('_redirects', 'SPA fallback for Netlify / Cloudflare Pages');
need('robots.txt', 'robots file');
need('apple-touch-icon.png', 'iPhone home-screen icon');
for (const f of ['privacy.html', 'terms.html', 'community-rules.html', 'delete-account.html', 'credits.html']) {
  need(f, 'public legal page that Google Play links to (npm run build:legal)');
}
if (fs.existsSync(path.join(dist, 'manifest.json'))) {
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(dist, 'manifest.json'), 'utf8'));
    for (const icon of manifest.icons || []) need(icon.src.replace(/^\//, ''), 'manifest icon');
  } catch (e) {
    problems.push(`dist/manifest.json is not valid JSON (${e.message})`);
  }
}
if (siteUrl && !html.includes(`content="${siteUrl}/og-image.jpg"`)) problems.push('og:image was not filled in');
if (problems.length) fail(`The web export is incomplete:\n  - ${problems.join('\n  - ')}`);

console.log(`[build:web] OK - dist/ is ready to host${siteUrl ? ` at ${siteUrl}` : ''} (${fs.readdirSync(dist).length} top-level files).`);
