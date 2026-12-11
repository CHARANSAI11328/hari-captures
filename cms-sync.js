'use strict';

/*
 * HARI CAPTURES — Non-destructive CMS Live Sync
 * Leaves all existing HTML, CSS, and studio.js untouched.
 * - Always adds a subtle "Admin" link in the footer pointing to admin.html
 * - When supabase-config.js is configured, syncs live content from Supabase
 */
(() => {
  const $ = sel => document.querySelector(sel);
  const $$ = sel => Array.from(document.querySelectorAll(sel));

  // 1. Add subtle Admin link to footer (without touching any HTML files)
  function ensureFooterAdminLink() {
    const footer = $('footer');
    if (!footer || footer.querySelector('a[href="admin.html"]')) return;
    const link = document.createElement('a');
    link.href = 'admin.html';
    link.textContent = 'Admin';
    link.style.opacity = '0.72';
    link.style.fontSize = '0.78rem';
    footer.append(link);
  }

  ensureFooterAdminLink();

  if (!window.HC_IS_CONFIGURED || !window.HC_IS_CONFIGURED()) return;

  const cfg = window.HC_SUPABASE_CONFIG;
  const baseUrl = cfg.url.replace(/\/+$/, '');
  const headers = {
    apikey: cfg.anonKey,
    'Content-Type': 'application/json'
  };
  if (cfg.anonKey.indexOf('sb_publishable_') !== 0) {
    headers.Authorization = `Bearer ${cfg.anonKey}`;
  }

  async function sbGet(table, query) {
    const res = await fetch(`${baseUrl}/rest/v1/${table}?${query}`, { headers });
    if (!res.ok) throw new Error(`Supabase GET ${table} failed: ${res.status}`);
    return res.json();
  }

  async function sbPost(table, body) {
    const res = await fetch(`${baseUrl}/rest/v1/${table}`, {
      method: 'POST',
      headers: { ...headers, Prefer: 'return=minimal' },
      body: JSON.stringify(body)
    });
    if (!res.ok) throw new Error(`Supabase POST ${table} failed: ${res.status}`);
  }

  function getYouTubeId(url) {
    try {
      const u = new URL(url);
      if (u.hostname.includes('youtu.be')) return u.pathname.slice(1).split('/')[0];
      if (u.hostname.includes('youtube.com')) {
        if (u.pathname.startsWith('/shorts/')) return u.pathname.split('/')[2];
        if (u.pathname.startsWith('/embed/')) return u.pathname.split('/')[2];
        return u.searchParams.get('v');
      }
    } catch {}
    return '';
  }

  function getVimeoId(url) {
    try {
      const u = new URL(url);
      if (u.hostname.includes('vimeo.com')) {
        const m = u.pathname.match(/\/(\d+)/);
        return m ? m[1] : '';
      }
    } catch {}
    return '';
  }

  function isDirectVideo(url) {
    return /\.(mp4|webm|mov|m4v|ogg)(\?.*)?$/i.test(url || '');
  }

  function getThumb(item) {
    if (item.kind === 'photo') return item.url;
    if (item.thumbnail_url) return item.thumbnail_url;
    const yt = getYouTubeId(item.url);
    if (yt) return `https://img.youtube.com/vi/${yt}/hqdefault.jpg`;
    return '';
  }

  function applySettings(s) {
    if (!s) return;

    // Footer across all pages
    const footer = $('footer');
    if (footer) {
      const locSpan = footer.querySelector('span');
      if (locSpan && s.footer_label) locSpan.textContent = s.footer_label;
      const insta = footer.querySelector('a[href*="instagram.com"]');
      if (insta && s.instagram_url) insta.href = s.instagram_url;
      const tel = footer.querySelector('a[href^="tel:"]');
      if (tel && s.phone) tel.href = `tel:${s.phone}`;
    }

    // Intro video on index.html
    const intro = $('#intro');
    if (intro) {
      if (!s.intro_enabled && intro.open) {
        intro.close();
      }
      const v = intro.querySelector('video');
      if (v && s.intro_video_url) {
        v.dataset.src = s.intro_video_url;
      }
    }

    // Hero on index.html
    const hero = $('.hero > div');
    if (hero) {
      const sm = hero.querySelector('small');
      const h1 = hero.querySelector('h1');
      const p = hero.querySelector('p');
      if (sm && s.hero_eyebrow) sm.textContent = s.hero_eyebrow;
      if (h1 && (s.hero_title || s.hero_title_em)) {
        h1.innerHTML = '';
        h1.append(document.createTextNode(s.hero_title || ''));
        h1.append(document.createElement('br'));
        const em = document.createElement('em');
        em.textContent = s.hero_title_em || '';
        h1.append(em);
      }
      if (p && s.hero_description) p.textContent = s.hero_description;
    }

    // Homepage bio section
    const bioHome = $('.bio:not(.about)');
    if (bioHome) {
      const sm = bioHome.querySelector('small');
      const h2 = bioHome.querySelector('h2');
      const p = bioHome.querySelector('p');
      const img = bioHome.querySelector('img');
      if (sm && s.about_eyebrow) sm.textContent = s.about_eyebrow;
      if (h2 && s.about_title) h2.textContent = s.about_title;
      if (p && s.about_summary) p.textContent = s.about_summary;
      if (img && s.about_portrait_url) img.src = s.about_portrait_url;
    }

    // About page
    const bioAbout = $('.bio.about');
    if (bioAbout) {
      const sm = bioAbout.querySelector('small');
      const p = bioAbout.querySelector('p');
      const img = bioAbout.querySelector('img');
      if (sm && s.location) sm.textContent = s.location;
      if (p && s.about_full) p.textContent = s.about_full;
      if (img && s.about_portrait_url) img.src = s.about_portrait_url;
    }

    // Enquire contact links
    const telLink = $('main a[href^="tel:"]');
    if (telLink && s.phone) {
      telLink.href = `tel:${s.phone}`;
      if (s.phone_display) telLink.textContent = s.phone_display;
    }
    const mailLink = $('main a[href^="mailto:"]');
    if (mailLink && s.email) {
      mailLink.href = `mailto:${s.email}`;
      mailLink.textContent = s.email;
    }
  }

  function applyPortfolio(categories, media) {
    const gallery = $('.gallery');
    const viewer = $('#viewer');
    if (!gallery || !viewer) return;
    if (!media.length) return;

    // Build filter buttons from categories
    const filtersWrap = $('.filters');
    const catNames = categories.length
      ? categories.map(c => c.name)
      : Array.from(new Set(media.map(m => m.category)));

    if (filtersWrap) {
      filtersWrap.innerHTML = '';
      const allBtn = document.createElement('button');
      allBtn.dataset.filter = 'All work';
      allBtn.setAttribute('aria-pressed', 'true');
      allBtn.textContent = 'All work';
      filtersWrap.append(allBtn);

      for (const name of catNames) {
        const b = document.createElement('button');
        b.dataset.filter = name;
        b.setAttribute('aria-pressed', 'false');
        b.textContent = name;
        filtersWrap.append(b);
      }
    }

    // Build media cards (photos & videos)
    gallery.innerHTML = '';
    const buttons = media.map(item => {
      const btn = document.createElement('button');
      btn.className = 'photo';
      btn.dataset.category = item.category;
      btn.dataset.kind = item.kind;
      btn.style.position = 'relative';

      const thumb = getThumb(item);
      if (item.kind === 'photo' || thumb) {
        const img = document.createElement('img');
        img.loading = 'lazy';
        img.src = item.kind === 'photo' ? item.url : thumb;
        img.alt = item.alt_text || item.title;
        btn.append(img);
      } else if (isDirectVideo(item.url)) {
        const vid = document.createElement('video');
        vid.muted = true;
        vid.playsInline = true;
        vid.preload = 'metadata';
        vid.src = item.url;
        vid.style.width = '100%';
        vid.style.maxHeight = '520px';
        vid.style.objectFit = 'cover';
        vid.style.display = 'block';
        vid.style.background = '#15110e';
        btn.append(vid);
      } else {
        const box = document.createElement('div');
        box.style.cssText = 'aspect-ratio:4/3;display:grid;place-items:center;background:#15110e;color:#dbb577;font-size:1.1rem;padding:24px';
        box.textContent = '▶ Watch Video';
        btn.append(box);
      }

      if (item.kind === 'video') {
        const badge = document.createElement('i');
        badge.setAttribute('aria-hidden', 'true');
        badge.textContent = '▶';
        badge.style.cssText = 'position:absolute;top:14px;right:14px;width:36px;height:36px;display:grid;place-items:center;border-radius:50%;background:rgba(17,16,15,.82);color:#dbb577;font-style:normal;border:1px solid #dbb577;font-size:13px';
        btn.append(badge);
      }

      const span = document.createElement('span');
      span.textContent = item.title;
      btn.append(span);

      btn._hcItem = item;
      gallery.append(btn);
      return btn;
    });

    // Wire filtering + lightbox for both photos & videos
    const filterButtons = $$('[data-filter]');
    const figure = viewer.querySelector('figure');
    const caption = viewer.querySelector('figcaption');
    let visible = buttons;
    let current = 0;

    function clearVideoSlot() {
      const old = figure.querySelector('.hc-viewer-video');
      if (old) old.remove();
    }

    function applyFilter(category) {
      visible = buttons.filter(b => category === 'All work' || b.dataset.category === category);
      buttons.forEach(b => { b.hidden = !visible.includes(b); });
      filterButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.filter === category)));
      gallery.classList.toggle('all', category === 'All work');
    }

    const params = new URLSearchParams(location.search);
    const chosen = params.get('collection');
    applyFilter(filterButtons.some(b => b.dataset.filter === chosen) ? chosen : 'All work');
    filterButtons.forEach(b => { b.onclick = () => applyFilter(b.dataset.filter); });

    function display(offset) {
      if (!visible.length) return;
      current = (current + offset + visible.length) % visible.length;
      const item = visible[current]._hcItem;
      const imgEl = figure.querySelector('img');
      clearVideoSlot();

      if (item.kind === 'photo') {
        imgEl.hidden = false;
        imgEl.src = item.url;
        imgEl.alt = item.alt_text || item.title;
      } else {
        imgEl.hidden = true;
        const yt = getYouTubeId(item.url);
        const vm = getVimeoId(item.url);
        let slot;
        if (yt) {
          slot = document.createElement('iframe');
          slot.src = `https://www.youtube.com/embed/${yt}?autoplay=1`;
          slot.allow = 'autoplay; fullscreen; picture-in-picture';
          slot.allowFullscreen = true;
          slot.style.cssText = 'width:min(88vw,960px);aspect-ratio:16/9;border:0;display:block;margin:auto;background:#000';
        } else if (vm) {
          slot = document.createElement('iframe');
          slot.src = `https://player.vimeo.com/video/${vm}?autoplay=1`;
          slot.allow = 'autoplay; fullscreen; picture-in-picture';
          slot.allowFullscreen = true;
          slot.style.cssText = 'width:min(88vw,960px);aspect-ratio:16/9;border:0;display:block;margin:auto;background:#000';
        } else if (isDirectVideo(item.url)) {
          slot = document.createElement('video');
          slot.src = item.url;
          slot.controls = true;
          slot.autoplay = true;
          slot.playsInline = true;
          slot.style.cssText = 'max-width:92vw;max-height:74vh;display:block;margin:auto;background:#000';
        } else {
          slot = document.createElement('a');
          slot.href = item.url;
          slot.target = '_blank';
          slot.rel = 'noopener';
          slot.className = 'button';
          slot.textContent = 'Open video in new tab ↗';
        }
        slot.classList.add('hc-viewer-video');
        figure.insertBefore(slot, caption);
      }

      caption.textContent = `${item.title} · ${current + 1} / ${visible.length}`;
    }

    buttons.forEach(b => {
      b.onclick = () => {
        current = visible.indexOf(b);
        display(0);
        viewer.showModal();
      };
    });
    const closeBtn = viewer.querySelector('.close');
    if (closeBtn) closeBtn.onclick = () => { clearVideoSlot(); viewer.close(); };
    viewer.onclose = clearVideoSlot;
    const prevBtn = $('#prev'), nextBtn = $('#next');
    if (prevBtn) prevBtn.onclick = () => display(-1);
    if (nextBtn) nextBtn.onclick = () => display(1);
    viewer.onkeydown = e => {
      if (e.key === 'ArrowRight') display(1);
      if (e.key === 'ArrowLeft') display(-1);
    };
  }

  function applyServices(services) {
    if (!services.length) return;

    const list = $('.serviceList');
    if (list) {
      list.innerHTML = '';
      for (const s of services) {
        const article = document.createElement('article');
        article.className = 'revealing';
        const h2 = document.createElement('h2');
        h2.textContent = s.name;
        const p = document.createElement('p');
        p.textContent = s.description;
        const a = document.createElement('a');
        a.href = `enquire.html?event=${encodeURIComponent(s.name)}`;
        a.textContent = `Enquire about ${s.name.toLowerCase()} ↗`;
        article.append(h2, p, a);
        list.append(article);
      }
    }

    const bookingSelect = $('#booking select[name="event"]');
    if (bookingSelect) {
      const current = new URLSearchParams(location.search).get('event') || bookingSelect.value;
      bookingSelect.innerHTML = '';
      for (const s of services) {
        const opt = document.createElement('option');
        opt.textContent = s.name;
        opt.value = s.name;
        bookingSelect.append(opt);
      }
      if ([...bookingSelect.options].some(o => o.value === current)) bookingSelect.value = current;
    }
  }

  function applyReviews(reviews) {
    const published = $('#published');
    const reviewForm = $('#review');
    if (!published || !reviewForm) return;

    published.innerHTML = '';
    if (!reviews.length) {
      published.textContent = 'Approved client reviews will appear here.';
    } else {
      for (const item of reviews) {
        const article = document.createElement('article');
        const head = document.createElement('p');
        head.textContent = `${item.name} · ${item.rating}/5`;
        const msg = document.createElement('p');
        msg.textContent = item.message;
        article.append(head, msg);
        published.append(article);
      }
    }

    const submitBtn = reviewForm.querySelector('button');
    if (submitBtn) submitBtn.textContent = 'Submit for review';

    reviewForm.onsubmit = async e => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(reviewForm));
      if (submitBtn) submitBtn.disabled = true;
      try {
        await sbPost('reviews', {
          name: (data.name || '').trim(),
          rating: Number(data.rating),
          message: (data.message || '').trim(),
          state: 'pending'
        });
        const status = $('.status');
        if (status) status.textContent = 'Thank you. Hari will read your review before publishing it.';
        reviewForm.reset();
        $$('.star').forEach(s => s.classList.remove('selected'));
      } catch {
        const status = $('.status');
        if (status) status.textContent = 'Your review could not be saved. Please try again.';
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    };
  }

  async function sync() {
    try {
      const [settingsRows, categories, media, services, reviews] = await Promise.all([
        sbGet('site_settings', 'id=eq.1&select=*').catch(() => []),
        sbGet('portfolio_categories', 'is_visible=eq.true&order=sort_order.asc,id.asc&select=*').catch(() => []),
        sbGet('media_items', 'is_visible=eq.true&order=sort_order.asc,id.desc&select=*').catch(() => []),
        sbGet('services', 'is_visible=eq.true&order=sort_order.asc,id.asc&select=*').catch(() => []),
        $('#published') ? sbGet('reviews', 'state=eq.approved&order=id.desc&select=name,rating,message').catch(() => []) : Promise.resolve([])
      ]);

      if (settingsRows && settingsRows[0]) applySettings(settingsRows[0]);
      applyPortfolio(categories || [], media || []);
      applyServices(services || []);
      if ($('#published')) applyReviews(reviews || []);
    } catch {
      // Silently fall back to existing static site content
    }
  }

  sync();
})();
