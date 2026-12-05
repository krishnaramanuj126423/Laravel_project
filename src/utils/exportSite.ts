import JSZip from 'jszip';
import type { ClientWebsite, DynamicSection } from '../types/cms';

function escapeHtml(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function getPaletteForWebsite(website: ClientWebsite) {
  const isDark = website.themeConfig.surfaceMode === 'dark';
  const accents: Record<string, { primary: string; soft: string }> = {
    cobalt: { primary: '#1d4ed8', soft: '#eff6ff' },
    emerald: { primary: '#047857', soft: '#ecfdf5' },
    amber: { primary: '#b45309', soft: '#fffbeb' },
    slate: { primary: '#0f172a', soft: '#f1f5f9' },
    terracotta: { primary: '#c2410c', soft: '#fff7ed' },
  };
  const accent = accents[website.themeConfig.accentColor] || accents.cobalt;
  return {
    isDark,
    bg: isDark ? '#0b0f17' : '#ffffff',
    surface: isDark ? '#111827' : '#f8fafc',
    border: isDark ? '#1f2937' : '#e2e8f0',
    text: isDark ? '#f8fafc' : '#0f172a',
    muted: isDark ? '#94a3b8' : '#475569',
    accent: accent.primary,
    accentSoft: accent.soft,
  };
}

/**
 * Generates a complete, self-contained interactive HTML5 website if the website
 * does not already store custom AI-generated HTML (`content.generatedHtml`).
 */
export function buildStandaloneHtmlForWebsite(website: ClientWebsite): string {
  const { content, themeConfig } = website;
  if (content.generatedHtml && content.generatedHtml.trim().length > 120) {
    return content.generatedHtml;
  }

  const p = getPaletteForWebsite(website);
  const radius =
    themeConfig.cornerStyle === 'sharp'
      ? '0px'
      : themeConfig.cornerStyle === 'soft'
      ? '18px'
      : '10px';

  const renderDynamicHtml = (sec: DynamicSection): string => {
    if (sec.visible === false) return '';
    if (sec.type === 'metrics') {
      return `
      <section class="section">
        <div class="container">
          <h2>${escapeHtml(sec.heading)}</h2>
          <p class="sub">${escapeHtml(sec.subheading)}</p>
          <div class="grid-3">
            ${sec.items
              .map(
                (it) => `<div class="card">
                <div class="metric">${escapeHtml(it.badgeOrValue || '—')}</div>
                <h3>${escapeHtml(it.title)}</h3>
                <p>${escapeHtml(it.description)}</p>
              </div>`
              )
              .join('')}
          </div>
        </div>
      </section>`;
    }

    if (sec.type === 'showcase') {
      const cats = Array.from(
        new Set(sec.items.map((i) => (i.category || '').trim()).filter(Boolean))
      );
      return `
      <section class="section alt" id="showcase">
        <div class="container">
          <div class="sec-head">
            <div>
              <h2>${escapeHtml(sec.heading)}</h2>
              <p class="sub">${escapeHtml(sec.subheading)}</p>
            </div>
            ${
              cats.length > 0
                ? `<div class="filter-bar" data-filter-group="${escapeHtml(sec.id)}">
                  <button class="filter-btn active" data-cat="All">All</button>
                  ${cats
                    .map(
                      (c) =>
                        `<button class="filter-btn" data-cat="${escapeHtml(c)}">${escapeHtml(c)}</button>`
                    )
                    .join('')}
                </div>`
                : ''
            }
          </div>
          <div class="grid-3" data-filter-grid="${escapeHtml(sec.id)}">
            ${sec.items
              .map(
                (it) => `<article class="card" data-item-cat="${escapeHtml(it.category || 'Featured')}">
                <div class="meta-row"><span>${escapeHtml(it.category || 'Featured')}</span><span>${escapeHtml(it.badgeOrValue || '')}</span></div>
                <h3>${escapeHtml(it.title)}</h3>
                <p>${escapeHtml(it.description)}</p>
              </article>`
              )
              .join('')}
          </div>
        </div>
      </section>`;
    }

    if (sec.type === 'pricing') {
      return `
      <section class="section" id="plans">
        <div class="container">
          <h2>${escapeHtml(sec.heading)}</h2>
          <p class="sub">${escapeHtml(sec.subheading)}</p>
          <div class="grid-3">
            ${sec.items
              .map(
                (it) => `<div class="card flex-col">
                <div>
                  <h3>${escapeHtml(it.title)}</h3>
                  ${it.subtitle ? `<p class="muted-sm">${escapeHtml(it.subtitle)}</p>` : ''}
                  <div class="price">${escapeHtml(it.badgeOrValue || 'Custom')}</div>
                  <p>${escapeHtml(it.description)}</p>
                </div>
                <a href="#contact" class="btn btn-primary" style="margin-top:20px;text-align:center;">Select ${escapeHtml(it.title)}</a>
              </div>`
              )
              .join('')}
          </div>
        </div>
      </section>`;
    }

    if (sec.type === 'faq') {
      return `
      <section class="section" id="faq">
        <div class="container narrow">
          <h2>${escapeHtml(sec.heading)}</h2>
          <p class="sub">${escapeHtml(sec.subheading)}</p>
          <div class="faq-list">
            ${sec.items
              .map(
                (it) => `<details class="faq-item">
                <summary>${escapeHtml(it.title)}</summary>
                <p>${escapeHtml(it.description)}</p>
              </details>`
              )
              .join('')}
          </div>
        </div>
      </section>`;
    }

    if (sec.type === 'testimonials') {
      return `
      <section class="section alt">
        <div class="container">
          <h2>${escapeHtml(sec.heading)}</h2>
          <p class="sub">${escapeHtml(sec.subheading)}</p>
          <div class="grid-2">
            ${sec.items
              .map(
                (it) => `<blockquote class="card">
                <p>“${escapeHtml(it.description)}”</p>
                <footer><strong>${escapeHtml(it.title)}</strong>${it.subtitle ? ` · ${escapeHtml(it.subtitle)}` : ''}</footer>
              </blockquote>`
              )
              .join('')}
          </div>
        </div>
      </section>`;
    }

    return `
    <section class="section alt">
      <div class="container callout-box">
        <div>
          <h2>${escapeHtml(sec.heading)}</h2>
          <p class="sub">${escapeHtml(sec.items[0]?.description || sec.subheading)}</p>
        </div>
        <a href="#contact" class="btn btn-primary">${escapeHtml(sec.items[0]?.badgeOrValue || content.heroCtaLabel)}</a>
      </div>
    </section>`;
  };

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(content.companyName)} — ${escapeHtml(content.tagline)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&family=Fraunces:opsz,wght@9..144,600&family=Plus+Jakarta+Sans:wght@600;700&display=swap" rel="stylesheet" />
  <style>
    :root { --bg: ${p.bg}; --surface: ${p.surface}; --border: ${p.border}; --text: ${p.text}; --muted: ${p.muted}; --accent: ${p.accent}; --radius: ${radius}; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html { scroll-behavior: smooth; }
    body { font-family: 'DM Sans', system-ui, sans-serif; background: var(--bg); color: var(--text); line-height: 1.6; }
    h1, h2, h3 { font-family: '${themeConfig.typographyStyle === 'editorial' ? 'Fraunces' : 'Plus Jakarta Sans'}', sans-serif; line-height: 1.15; letter-spacing: -0.02em; }
    .container { max-width: 1140px; margin: 0 auto; padding: 0 24px; }
    .narrow { max-width: 820px; }
    .notice { background: var(--accent); color: #fff; text-align: center; padding: 8px 16px; font-size: 13px; }
    header { border-bottom: 1px solid var(--border); padding: 18px 0; position: sticky; top: 0; background: var(--bg); z-index: 20; }
    .nav-wrap { display: flex; align-items: center; justify-content: space-between; gap: 24px; }
    .brand { font-weight: 700; font-size: 18px; }
    nav { display: flex; gap: 24px; font-size: 14px; color: var(--muted); }
    nav a { color: inherit; text-decoration: none; }
    nav a:hover { color: var(--text); }
    .btn { display: inline-block; padding: 11px 20px; border-radius: var(--radius); font-size: 14px; font-weight: 600; text-decoration: none; cursor: pointer; border: 1px solid transparent; transition: opacity .15s, transform .15s; }
    .btn:hover { opacity: .92; transform: translateY(-1px); }
    .btn-primary { background: var(--accent); color: #fff; }
    .btn-ghost { border-color: var(--border); color: var(--text); background: transparent; }
    .hero { padding: 72px 0; display: grid; gap: 40px; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); align-items: center; }
    .hero h1 { font-size: clamp(32px, 4.5vw, 48px); margin: 12px 0 18px; }
    .tagline { color: var(--accent); font-size: 14px; font-weight: 600; }
    .hero-sub { color: var(--muted); font-size: 17px; max-width: 540px; margin-bottom: 28px; }
    .hero-actions { display: flex; gap: 12px; flex-wrap: wrap; }
    .hero-img { width: 100%; border-radius: var(--radius); border: 1px solid var(--border); aspect-ratio: 16/10; object-fit: cover; display: block; }
    .section { padding: 64px 0; border-top: 1px solid var(--border); }
    .section.alt { background: var(--surface); }
    .section h2 { font-size: 28px; margin-bottom: 8px; }
    .sub { color: var(--muted); font-size: 15px; margin-bottom: 28px; }
    .grid-3 { display: grid; gap: 20px; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); }
    .grid-2 { display: grid; gap: 24px; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); }
    .card { border: 1px solid var(--border); background: var(--bg); padding: 24px; border-radius: var(--radius); }
    .card h3 { font-size: 18px; margin: 8px 0; }
    .card p { color: var(--muted); font-size: 14px; }
    .metric { font-size: 32px; font-weight: 700; color: var(--accent); }
    .price { font-size: 26px; font-weight: 700; color: var(--accent); margin: 14px 0 8px; }
    .meta-row { display: flex; justify-content: space-between; font-size: 12px; color: var(--muted); }
    .sec-head { display: flex; justify-content: space-between; align-items: flex-end; flex-wrap: wrap; gap: 16px; margin-bottom: 24px; }
    .sec-head .sub { margin-bottom: 0; }
    .filter-bar { display: flex; gap: 6px; padding: 4px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--bg); }
    .filter-btn { background: transparent; border: none; color: var(--muted); padding: 6px 12px; font-size: 13px; border-radius: var(--radius); cursor: pointer; }
    .filter-btn.active { background: var(--accent); color: #fff; }
    .faq-list { border: 1px solid var(--border); border-radius: var(--radius); overflow: hidden; }
    .faq-item { border-bottom: 1px solid var(--border); background: var(--bg); padding: 16px 20px; }
    .faq-item:last-child { border-bottom: none; }
    .faq-item summary { font-weight: 600; cursor: pointer; }
    .faq-item p { margin-top: 10px; color: var(--muted); font-size: 14px; }
    .callout-box { border: 1px solid var(--border); background: var(--bg); padding: 32px; border-radius: var(--radius); display: flex; justify-content: space-between; align-items: center; gap: 20px; flex-wrap: wrap; }
    form.card { display: grid; gap: 14px; }
    input, textarea { width: 100%; padding: 10px 12px; border-radius: var(--radius); border: 1px solid var(--border); background: var(--bg); color: var(--text); font-family: inherit; }
    footer.site-footer { border-top: 1px solid var(--border); padding: 28px 0; text-align: center; font-size: 13px; color: var(--muted); }
    @media (max-width: 720px) { nav { display: none; } }
  </style>
</head>
<body>
  ${content.announcementText ? `<div class="notice">${escapeHtml(content.announcementText)}</div>` : ''}
  <header>
    <div class="container nav-wrap">
      <div class="brand">${escapeHtml(content.companyName)}</div>
      <nav>
        <a href="#about">About</a>
        <a href="#services">Services</a>
        <a href="#contact">Contact</a>
      </nav>
      <a href="#contact" class="btn btn-primary">${escapeHtml(content.heroCtaLabel)}</a>
    </div>
  </header>
  <main>
    <section class="container hero">
      <div>
        <div class="tagline">${escapeHtml(content.tagline)}</div>
        <h1>${escapeHtml(content.heroHeadline)}</h1>
        <p class="hero-sub">${escapeHtml(content.heroSubheadline)}</p>
        <div class="hero-actions">
          <a href="#contact" class="btn btn-primary">${escapeHtml(content.heroCtaLabel)}</a>
          <a href="#services" class="btn btn-ghost">Explore Offerings</a>
        </div>
      </div>
      <div>
        <img class="hero-img" src="${escapeHtml(content.heroImageUrl)}" alt="${escapeHtml(content.companyName)}" />
      </div>
    </section>

    <section class="section alt" id="about">
      <div class="container grid-2">
        <div>
          <p class="tagline">About ${escapeHtml(content.companyName)}</p>
          <h2>${escapeHtml(content.aboutHeading)}</h2>
        </div>
        <p style="color:var(--muted);font-size:16px;">${escapeHtml(content.aboutBody)}</p>
      </div>
    </section>

    <section class="section" id="services">
      <div class="container">
        <h2>Core Services</h2>
        <p class="sub">Tailored solutions delivered with direct specialist support.</p>
        <div class="grid-3">
          ${content.services
            .map(
              (s, i) => `<article class="card">
              <div class="meta-row"><span>0${i + 1}.</span><span>${escapeHtml(s.highlight)}</span></div>
              <h3>${escapeHtml(s.title)}</h3>
              <p>${escapeHtml(s.description)}</p>
            </article>`
            )
            .join('')}
        </div>
      </div>
    </section>

    ${website.siteMode === 'dynamic' ? content.dynamicSections.map(renderDynamicHtml).join('') : ''}

    <section class="section alt" id="contact">
      <div class="container grid-2">
        <div>
          <h2>Contact ${escapeHtml(content.companyName)}</h2>
          <p class="sub">Reach us directly during standard business hours.</p>
          <p style="margin-bottom:8px;"><strong>Email:</strong> ${escapeHtml(content.contact.email)}</p>
          <p style="margin-bottom:8px;"><strong>Phone:</strong> ${escapeHtml(content.contact.phone)}</p>
          <p style="margin-bottom:8px;"><strong>Address:</strong> ${escapeHtml(content.contact.address)}</p>
          <p><strong>Hours:</strong> ${escapeHtml(content.contact.businessHours)}</p>
        </div>
        <form class="card" id="contactForm">
          <h3>Send a Message</h3>
          <input type="text" required placeholder="Your Name" />
          <input type="email" required placeholder="Email Address" />
          <textarea rows="4" required placeholder="How can we help?"></textarea>
          <button type="submit" class="btn btn-primary">Send Inquiry</button>
          <p id="formNotice" style="display:none;color:var(--accent);font-size:13px;">Thank you! Your inquiry has been recorded.</p>
        </form>
      </div>
    </section>
  </main>
  <footer class="site-footer">
    <div class="container">${escapeHtml(content.footerNote)}</div>
  </footer>
  <script>
    document.querySelectorAll('[data-filter-group]').forEach(function(bar) {
      var id = bar.getAttribute('data-filter-group');
      var grid = document.querySelector('[data-filter-grid="' + id + '"]');
      bar.querySelectorAll('.filter-btn').forEach(function(btn) {
        btn.addEventListener('click', function() {
          bar.querySelectorAll('.filter-btn').forEach(function(b){ b.classList.remove('active'); });
          btn.classList.add('active');
          var cat = btn.getAttribute('data-cat');
          grid.querySelectorAll('[data-item-cat]').forEach(function(card) {
            card.style.display = (cat === 'All' || card.getAttribute('data-item-cat') === cat) ? '' : 'none';
          });
        });
      });
    });
    var form = document.getElementById('contactForm');
    if (form) {
      form.addEventListener('submit', function(e) {
        e.preventDefault();
        var notice = document.getElementById('formNotice');
        if (notice) notice.style.display = 'block';
        form.reset();
      });
    }
  </script>
</body>
</html>`;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1500);
}

/**
 * Exports a complete deployable website package as a `.zip` file:
 * - index.html (self-contained, responsive, interactive)
 * - assets/* (bundled local photography so index.html works offline & on any host)
 * - README.md (client deployment guide)
 */
export async function exportWebsiteAsZip(website: ClientWebsite): Promise<void> {
  const zip = new JSZip();
  let html = buildStandaloneHtmlForWebsite(website);

  // Find local asset paths referenced in HTML (e.g. /src/assets/images/foo.jpg)
  const assetMatches = Array.from(
    new Set(html.match(/\/src\/assets\/images\/[a-zA-Z0-9_.-]+/g) || [])
  );

  if (website.content.heroImageUrl?.startsWith('/src/assets/images/')) {
    if (!assetMatches.includes(website.content.heroImageUrl)) {
      assetMatches.push(website.content.heroImageUrl);
    }
  }

  const assetsFolder = zip.folder('assets');
  for (const assetPath of assetMatches) {
    try {
      const resp = await fetch(assetPath);
      if (resp.ok) {
        const buf = await resp.arrayBuffer();
        const filename = assetPath.split('/').pop() || 'hero.jpg';
        assetsFolder?.file(filename, buf);
        html = html.split(assetPath).join(`./assets/${filename}`);
      }
    } catch {
      // Leave path intact if unavailable
    }
  }

  zip.file('index.html', html);
  zip.file(
    'README.md',
    `# ${website.content.companyName} — Client Website Package\n\n` +
      `Slug: /${website.slug}\n` +
      `Mode: ${website.siteMode === 'dynamic' ? 'Dynamic & Interactive' : 'Standard'}\n\n` +
      `## How to Launch\n` +
      `1. Double-click \`index.html\` to preview locally in any browser.\n` +
      `2. Upload this entire folder (including \`index.html\` and \`assets/\`) to Netlify Drop, Vercel, Cloudflare Pages, GitHub Pages, or any standard web host.\n`
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(blob, `${website.slug || 'website'}-package.zip`);
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Renders a smooth HD (1280x720) multi-scene animated showcase video (.webm)
 * directly in the browser using HTML5 Canvas + MediaRecorder.
 */
export async function exportWebsiteAsVideo(
  website: ClientWebsite,
  onProgress?: (percent: number, stageLabel: string) => void
): Promise<void> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error(
      'Video recording is not supported in this browser environment.'
    );
  }

  const width = 1280;
  const height = 720;
  const fps = 30;
  const durationSec = 10;
  const totalFrames = fps * durationSec;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas for video export.');
  }

  onProgress?.(5, 'Loading brand media...');
  const heroImg = await loadImageSafe(website.content.heroImageUrl);
  const p = getPaletteForWebsite(website);

  const mimeCandidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  const selectedMime =
    mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';

  const stream = canvas.captureStream(fps);
  const recorder = new MediaRecorder(stream, {
    mimeType: selectedMime,
    videoBitsPerSecond: 3_500_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const stopPromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: selectedMime }));
    };
    recorder.onerror = () => {
      reject(new Error('Failed during video encoding.'));
    };
  });

  recorder.start(250);

  const { content } = website;
  const firstMetrics = content.dynamicSections.find(
    (s) => s.type === 'metrics'
  );
  const interactiveList =
    content.interactiveFeatures && content.interactiveFeatures.length > 0
      ? content.interactiveFeatures
      : content.dynamicSections.map((s) => s.heading);

  const renderFrame = (frameIndex: number) => {
    const t = frameIndex / totalFrames; // 0 -> 1
    // Base backdrop
    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, width, height);

    // Subtle top accent bar
    ctx.fillStyle = p.accent;
    ctx.fillRect(0, 0, width, 6);

    // Top persistent header
    ctx.fillStyle = p.text;
    ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(content.companyName, 64, 54);

    ctx.fillStyle = p.muted;
    ctx.font = '500 15px "JetBrains Mono", monospace';
    const slugText = `/${website.slug} · Client Handover Preview`;
    const slugW = ctx.measureText(slugText).width;
    ctx.fillText(slugText, width - 64 - slugW, 54);

    ctx.strokeStyle = p.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(64, 76);
    ctx.lineTo(width - 64, 76);
    ctx.stroke();

    // Progress bar at very bottom
    ctx.fillStyle = p.border;
    ctx.fillRect(0, height - 4, width, 4);
    ctx.fillStyle = p.accent;
    ctx.fillRect(0, height - 4, width * t, 4);

    if (t < 0.3) {
      // SCENE 1: Hero Showcase
      const localT = Math.min(1, t / 0.3);
      const slideY = (1 - Math.min(1, localT * 2.2)) * 22;

      ctx.save();
      ctx.globalAlpha = Math.min(1, localT * 2.5);

      ctx.fillStyle = p.accent;
      ctx.font = '600 16px "DM Sans", system-ui, sans-serif';
      ctx.fillText(content.tagline.slice(0, 68), 64, 158 + slideY);

      ctx.fillStyle = p.text;
      ctx.font = '700 44px "Plus Jakarta Sans", system-ui, sans-serif';
      const headLines = wrapLines(ctx, content.heroHeadline, 540, 3);
      headLines.forEach((line, idx) => {
        ctx.fillText(line, 64, 218 + idx * 54 + slideY);
      });

      ctx.fillStyle = p.muted;
      ctx.font = '400 19px "DM Sans", system-ui, sans-serif';
      const subLines = wrapLines(ctx, content.heroSubheadline, 520, 4);
      subLines.forEach((line, idx) => {
        ctx.fillText(
          line,
          64,
          218 + headLines.length * 54 + 22 + idx * 28 + slideY
        );
      });

      // CTA Pill Button
      const btnY = 515 + slideY;
      ctx.fillStyle = p.accent;
      drawRoundedRect(ctx, 64, btnY, 230, 48, 10);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 16px "DM Sans", system-ui, sans-serif';
      ctx.fillText(content.heroCtaLabel.slice(0, 22), 90, btnY + 30);

      // Hero image right frame with smooth Ken Burns zoom
      const imgX = 656;
      const imgY = 128;
      const imgW = 560;
      const imgH = 448;
      ctx.save();
      drawRoundedRect(ctx, imgX, imgY, imgW, imgH, 16);
      ctx.clip();
      if (heroImg) {
        const scale = 1 + localT * 0.08;
        const dw = imgW * scale;
        const dh = imgH * scale;
        ctx.drawImage(
          heroImg,
          imgX - (dw - imgW) / 2,
          imgY - (dh - imgH) / 2,
          dw,
          dh
        );
      } else {
        ctx.fillStyle = p.surface;
        ctx.fillRect(imgX, imgY, imgW, imgH);
        ctx.fillStyle = p.accent;
        ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(content.companyName, imgX + 40, imgY + 220);
      }
      ctx.restore();
      ctx.restore();
    } else if (t < 0.62) {
      // SCENE 2: Story & Services Grid
      const localT = Math.min(1, (t - 0.3) / 0.32);
      ctx.save();
      ctx.globalAlpha = Math.min(1, localT * 3);

      ctx.fillStyle = p.accent;
      ctx.font = '600 15px "DM Sans", sans-serif';
      ctx.fillText('BRAND STORY & CAPABILITIES', 64, 134);

      ctx.fillStyle = p.text;
      ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
      const aboutTitleLines = wrapLines(ctx, content.aboutHeading, 1080, 2);
      aboutTitleLines.forEach((l, i) => ctx.fillText(l, 64, 178 + i * 40));

      ctx.fillStyle = p.muted;
      ctx.font = '400 18px "DM Sans", sans-serif';
      const bodyLines = wrapLines(ctx, content.aboutBody, 1080, 2);
      bodyLines.forEach((l, i) =>
        ctx.fillText(l, 64, 186 + aboutTitleLines.length * 40 + i * 26)
      );

      // 3 Service Cards
      const services = content.services.slice(0, 3);
      const cardW = 362;
      const gap = 27;
      const startY = 338;
      services.forEach((srv, idx) => {
        const cardDelay = idx * 0.14;
        const cardAlpha = Math.max(0, Math.min(1, (localT - cardDelay) * 3));
        const cx = 64 + idx * (cardW + gap);
        const cy = startY + (1 - cardAlpha) * 20;

        ctx.save();
        ctx.globalAlpha = cardAlpha;
        ctx.fillStyle = p.surface;
        drawRoundedRect(ctx, cx, cy, cardW, 270, 14);
        ctx.fill();
        ctx.strokeStyle = p.border;
        ctx.stroke();

        ctx.fillStyle = p.accent;
        ctx.font = '600 14px "JetBrains Mono", monospace';
        ctx.fillText(`0${idx + 1} · ${srv.highlight || 'Service'}`, cx + 26, cy + 40);

        ctx.fillStyle = p.text;
        ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
        const sTitle = wrapLines(ctx, srv.title, cardW - 52, 2);
        sTitle.forEach((l, li) => ctx.fillText(l, cx + 26, cy + 84 + li * 28));

        ctx.fillStyle = p.muted;
        ctx.font = '400 16px "DM Sans", sans-serif';
        const sDesc = wrapLines(ctx, srv.description, cardW - 52, 4);
        sDesc.forEach((l, li) =>
          ctx.fillText(l, cx + 26, cy + 104 + sTitle.length * 28 + li * 24)
        );
        ctx.restore();
      });

      ctx.restore();
    } else {
      // SCENE 3: Interactive Experience & Client Handover Closing
      const localT = Math.min(1, (t - 0.62) / 0.38);
      ctx.save();
      ctx.globalAlpha = Math.min(1, localT * 3);

      ctx.fillStyle = p.accent;
      ctx.font = '600 15px "DM Sans", sans-serif';
      ctx.fillText('INTERACTIVE ARCHITECTURE & CLIENT HANDOVER', 64, 134);

      ctx.fillStyle = p.text;
      ctx.font = '700 34px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(
        content.designArchetype || 'Bespoke Interactive Web Experience',
        64,
        180
      );

      // Left panel: Interactive Highlights or Metrics
      ctx.fillStyle = p.surface;
      drawRoundedRect(ctx, 64, 224, 560, 390, 16);
      ctx.fill();
      ctx.strokeStyle = p.border;
      ctx.stroke();

      ctx.fillStyle = p.text;
      ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Interactive Modules Included', 94, 272);

      const itemsToDraw =
        interactiveList.length > 0
          ? interactiveList.slice(0, 4)
          : (firstMetrics?.items.map(
              (m) => `${m.badgeOrValue || ''} — ${m.title}`
            ) || ['Responsive Layout', 'Interactive Inquiry Flow']);

      itemsToDraw.forEach((feat, idx) => {
        const fy = 324 + idx * 66;
        ctx.fillStyle = p.accent;
        drawRoundedRect(ctx, 94, fy - 18, 10, 24, 4);
        ctx.fill();
        ctx.fillStyle = p.text;
        ctx.font = '500 18px "DM Sans", sans-serif';
        const lines = wrapLines(ctx, feat, 460, 2);
        lines.forEach((l, li) => ctx.fillText(l, 120, fy + li * 22));
      });

      // Right panel: Contact & Launch Ready Card
      ctx.fillStyle = p.accent;
      drawRoundedRect(ctx, 656, 224, 560, 390, 16);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Ready for Launch', 696, 286);

      ctx.font = '400 18px "DM Sans", sans-serif';
      ctx.fillText(`Email: ${content.contact.email}`, 696, 352);
      ctx.fillText(`Phone: ${content.contact.phone}`, 696, 392);
      const addrLines = wrapLines(
        ctx,
        `Location: ${content.contact.address}`,
        480,
        2
      );
      addrLines.forEach((l, li) => ctx.fillText(l, 696, 432 + li * 26));
      ctx.fillText(`Hours: ${content.contact.businessHours}`, 696, 504);

      ctx.font = '600 15px "JetBrains Mono", monospace';
      ctx.fillText(`Live Slug: /?site=${website.slug}`, 696, 568);

      ctx.restore();
    }
  };

  for (let f = 0; f < totalFrames; f++) {
    renderFrame(f);
    if (f % 10 === 0) {
      const pct = Math.min(95, Math.round(10 + (f / totalFrames) * 85));
      onProgress?.(pct, 'Rendering showcase video...');
    }
    await new Promise((r) => setTimeout(r, Math.round(1000 / fps)));
  }

  onProgress?.(98, 'Finalizing MP4/WebM file...');
  recorder.stop();
  const videoBlob = await stopPromise;
  onProgress?.(100, 'Video ready');
  triggerBlobDownload(videoBlob, `${website.slug || 'website'}-showcase.webm`);
}
