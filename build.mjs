import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'public');
const CMS_INJECT = '<script defer src="supabase-config.js"></script><script defer src="cms-sync.js"></script></body>';

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

// Copy HTML files (inject CMS sync into public copies only; source files remain untouched)
for (const file of fs.readdirSync(ROOT)) {
  if (file.endsWith('.html')) {
    let html = fs.readFileSync(path.join(ROOT, file), 'utf8');
    if (file !== 'admin.html' && !html.includes('cms-sync.js')) {
      html = html.replace('</body>', CMS_INJECT);
    }
    fs.writeFileSync(path.join(OUT, file), html, 'utf8');
  }
}

// Copy static assets
for (const file of ['studio.css', 'studio.js', 'admin.css', 'admin.js', 'cms-sync.js', 'supabase-config.js']) {
  const src = path.join(ROOT, file);
  if (fs.existsSync(src)) fs.copyFileSync(src, path.join(OUT, file));
}

// Copy images/
const imgSrc = path.join(ROOT, 'images');
const imgOut = path.join(OUT, 'images');
if (fs.existsSync(imgSrc)) {
  fs.mkdirSync(imgOut, { recursive: true });
  for (const file of fs.readdirSync(imgSrc)) {
    if (/\.(webp|jpe?g|png|avif)$/i.test(file)) {
      fs.copyFileSync(path.join(imgSrc, file), path.join(imgOut, file));
    }
  }
}

// Copy intro video only
const introSrc = path.join(ROOT, 'logo-intro', 'hc-intro.mp4');
if (fs.existsSync(introSrc)) {
  const introOut = path.join(OUT, 'logo-intro');
  fs.mkdirSync(introOut, { recursive: true });
  fs.copyFileSync(introSrc, path.join(introOut, 'hc-intro.mp4'));
}

console.log('Built public/ directory successfully.');
