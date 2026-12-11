'use strict';

(() => {
  const $ = sel => document.querySelector(sel);
  const $$ = sel => Array.from(document.querySelectorAll(sel));

  const state = {
    supabase: null,
    session: null,
    section: 'overview',
    media: [],
    categories: [],
    services: [],
    reviews: [],
    settings: null,
    mediaKindFilter: 'all',
    mediaCatFilter: 'all',
    mediaSearch: '',
    reviewStateFilter: 'pending',
    pendingFile: null,
    pendingThumbFile: null
  };

  function toast(message, isError = false) {
    const el = $('#toast');
    el.textContent = message;
    el.classList.toggle('error', isError);
    el.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.hidden = true; }, 3400);
  }

  function esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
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

  function getMediaPreviewUrl(item) {
    if (item.kind === 'photo') return item.url;
    if (item.thumbnail_url) return item.thumbnail_url;
    const yt = getYouTubeId(item.url);
    if (yt) return `https://img.youtube.com/vi/${yt}/hqdefault.jpg`;
    return '';
  }

  function isDirectVideo(url) {
    return /\.(mp4|webm|mov|m4v|ogg)(\?.*)?$/i.test(url || '');
  }

  function sanitizeFilename(name) {
    return (name || 'file').toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  }

  async function uploadToStorage(file, folder) {
    const bucket = window.HC_SUPABASE_CONFIG.bucket || 'studio-media';
    const ext = file.name.includes('.') ? '' : (file.type.startsWith('video/') ? '.mp4' : '.webp');
    const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${sanitizeFilename(file.name)}${ext}`;
    const { error } = await state.supabase.storage.from(bucket).upload(path, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type || undefined
    });
    if (error) throw error;
    const { data } = state.supabase.storage.from(bucket).getPublicUrl(path);
    return { url: data.publicUrl, path };
  }

  async function removeFromStorage(path) {
    if (!path) return;
    const bucket = window.HC_SUPABASE_CONFIG.bucket || 'studio-media';
    await state.supabase.storage.from(bucket).remove([path]).catch(() => {});
  }

  // Navigation
  function showSection(name) {
    state.section = name;
    $$('[data-view]').forEach(el => { el.hidden = el.dataset.view !== name; });
    $$('[data-section]').forEach(btn => {
      if (btn.dataset.section === name) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
    $('#sidebar').classList.remove('open');
    $('#mobileNavBtn').setAttribute('aria-expanded', 'false');
  }

  // Load all CMS data
  async function loadAllData() {
    const sb = state.supabase;
    const [mediaRes, catRes, srvRes, revRes, setRes] = await Promise.all([
      sb.from('media_items').select('*').order('sort_order', { ascending: true }).order('id', { ascending: false }),
      sb.from('portfolio_categories').select('*').order('sort_order', { ascending: true }).order('id', { ascending: true }),
      sb.from('services').select('*').order('sort_order', { ascending: true }).order('id', { ascending: true }),
      sb.from('reviews').select('*').order('id', { ascending: false }),
      sb.from('site_settings').select('*').eq('id', 1).maybeSingle()
    ]);

    if (mediaRes.error) throw mediaRes.error;
    if (catRes.error) throw catRes.error;
    if (srvRes.error) throw srvRes.error;
    if (revRes.error) throw revRes.error;
    if (setRes.error) throw setRes.error;

    state.media = mediaRes.data || [];
    state.categories = catRes.data || [];
    state.services = srvRes.data || [];
    state.reviews = revRes.data || [];
    state.settings = setRes.data || null;

    renderAll();
  }

  function renderAll() {
    renderStats();
    renderCategoryOptions();
    renderMediaGrid();
    renderRecentMedia();
    renderCategories();
    renderServices();
    renderReviews();
    fillSettingsForm();
  }

  function renderStats() {
    const photos = state.media.filter(m => m.kind === 'photo').length;
    const videos = state.media.filter(m => m.kind === 'video').length;
    const pending = state.reviews.filter(r => r.state === 'pending').length;

    $('#statPhotos').textContent = photos;
    $('#statVideos').textContent = videos;
    $('#statCategories').textContent = state.categories.length;
    $('#statServices').textContent = state.services.length;
    $('#statPendingReviews').textContent = pending;
    $('#navMediaCount').textContent = state.media.length;

    const badge = $('#navPendingCount');
    badge.textContent = pending;
    badge.hidden = pending === 0;
  }

  function renderCategoryOptions() {
    const filterSel = $('#mediaCategoryFilter');
    const prev = filterSel.value;
    filterSel.innerHTML = '<option value="all">All categories</option>' +
      state.categories.map(c => `<option value="${esc(c.name)}">${esc(c.name)}</option>`).join('');
    if ([...filterSel.options].some(o => o.value === prev)) filterSel.value = prev;

    const modalSel = $('#m_category');
    const prevM = modalSel.value;
    modalSel.innerHTML = state.categories.map(c => `<option value="${esc(c.name)}">${esc(c.name)}</option>`).join('');
    if ([...modalSel.options].some(o => o.value === prevM)) modalSel.value = prevM;
  }

  function createMediaCardHtml(item, idx, listLen) {
    const preview = getMediaPreviewUrl(item);
    let mediaEl = '';
    if (item.kind === 'photo') {
      mediaEl = `<img loading="lazy" src="${esc(item.url)}" alt="${esc(item.alt_text || item.title)}">`;
    } else if (preview) {
      mediaEl = `<img loading="lazy" src="${esc(preview)}" alt="${esc(item.title)}">`;
    } else if (isDirectVideo(item.url)) {
      mediaEl = `<video muted playsinline preload="metadata" src="${esc(item.url)}"></video>`;
    } else {
      mediaEl = `<div style="display:grid;place-items:center;height:100%;color:#eed5a6;font-size:13px;padding:12px;text-align:center">External Video<br>${esc(item.url).slice(0, 38)}</div>`;
    }

    return `
      <article class="media-card${item.is_visible ? '' : ' is-hidden'}">
        <div class="media-thumb">
          ${mediaEl}
          <span class="media-kind-badge">${item.kind === 'video' ? '▶ Video' : 'Photo'}</span>
          <span class="media-cat-badge">${esc(item.category)}</span>
        </div>
        <div class="media-body">
          <div class="media-title" title="${esc(item.title)}">${esc(item.title)}</div>
          <div class="media-meta">
            <span>${item.source_type === 'external' ? 'Link / Path' : 'Uploaded'}</span>
            ${item.is_featured ? '<span class="pill ok">Featured</span>' : ''}
            ${item.is_visible ? '' : '<span class="pill warn">Hidden</span>'}
          </div>
          <div class="media-actions">
            <button class="btn btn-ghost btn-sm" type="button" data-move-media="${item.id}" data-dir="-1" ${idx === 0 ? 'disabled' : ''} title="Move earlier">↑</button>
            <button class="btn btn-ghost btn-sm" type="button" data-move-media="${item.id}" data-dir="1" ${idx === listLen - 1 ? 'disabled' : ''} title="Move later">↓</button>
            <button class="btn btn-ghost btn-sm" type="button" data-edit-media="${item.id}">Edit</button>
            <button class="btn btn-ghost btn-sm" type="button" data-toggle-media="${item.id}">${item.is_visible ? 'Hide' : 'Show'}</button>
            <button class="btn btn-danger btn-sm" type="button" data-delete-media="${item.id}">Delete</button>
          </div>
        </div>
      </article>
    `;
  }

  function renderRecentMedia() {
    const grid = $('#recentMediaGrid');
    const items = state.media.slice(0, 4);
    if (!items.length) {
      grid.innerHTML = '<div class="empty" style="grid-column:1/-1">No photos or videos yet. Click “+ Add Photo / Video” to upload your first item.</div>';
      return;
    }
    grid.innerHTML = items.map((item, idx) => createMediaCardHtml(item, idx, items.length)).join('');
  }

  function renderMediaGrid() {
    const grid = $('#mediaGrid');
    const q = state.mediaSearch.trim().toLowerCase();
    const filtered = state.media.filter(item => {
      if (state.mediaKindFilter !== 'all' && item.kind !== state.mediaKindFilter) return false;
      if (state.mediaCatFilter !== 'all' && item.category !== state.mediaCatFilter) return false;
      if (q && !(item.title + ' ' + item.category + ' ' + item.url).toLowerCase().includes(q)) return false;
      return true;
    });

    if (!filtered.length) {
      grid.innerHTML = '<div class="empty" style="grid-column:1/-1">No matching media items found.</div>';
      return;
    }
    grid.innerHTML = filtered.map((item, idx) => createMediaCardHtml(item, idx, filtered.length)).join('');
  }

  function renderCategories() {
    const wrap = $('#categoriesList');
    if (!state.categories.length) {
      wrap.innerHTML = '<div class="empty">No categories yet. Add one above.</div>';
      return;
    }
    wrap.innerHTML = state.categories.map((cat, idx) => {
      const count = state.media.filter(m => m.category === cat.name).length;
      return `
        <div class="list-row${cat.is_visible ? '' : ' is-hidden'}">
          <div class="row-main">
            <strong>${esc(cat.name)} ${cat.is_visible ? '' : '<span class="pill warn">Hidden</span>'}</strong>
            <p>${count} media item${count === 1 ? '' : 's'}</p>
          </div>
          <div class="row-actions">
            <button class="btn btn-ghost btn-sm" type="button" data-move-cat="${cat.id}" data-dir="-1" ${idx === 0 ? 'disabled' : ''}>↑</button>
            <button class="btn btn-ghost btn-sm" type="button" data-move-cat="${cat.id}" data-dir="1" ${idx === state.categories.length - 1 ? 'disabled' : ''}>↓</button>
            <button class="btn btn-ghost btn-sm" type="button" data-rename-cat="${cat.id}">Rename</button>
            <button class="btn btn-ghost btn-sm" type="button" data-toggle-cat="${cat.id}">${cat.is_visible ? 'Hide' : 'Show'}</button>
            <button class="btn btn-danger btn-sm" type="button" data-delete-cat="${cat.id}">Delete</button>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderServices() {
    const wrap = $('#servicesList');
    if (!state.services.length) {
      wrap.innerHTML = '<div class="empty">No services yet. Click “+ Add Service” to create one.</div>';
      return;
    }
    wrap.innerHTML = state.services.map((srv, idx) => `
      <div class="list-row${srv.is_visible ? '' : ' is-hidden'}">
        <div class="row-main">
          <strong>${esc(srv.name)} ${srv.is_visible ? '' : '<span class="pill warn">Hidden</span>'}</strong>
          <p>${esc(srv.description)}</p>
        </div>
        <div class="row-actions">
          <button class="btn btn-ghost btn-sm" type="button" data-move-srv="${srv.id}" data-dir="-1" ${idx === 0 ? 'disabled' : ''}>↑</button>
          <button class="btn btn-ghost btn-sm" type="button" data-move-srv="${srv.id}" data-dir="1" ${idx === state.services.length - 1 ? 'disabled' : ''}>↓</button>
          <button class="btn btn-ghost btn-sm" type="button" data-edit-srv="${srv.id}">Edit</button>
          <button class="btn btn-ghost btn-sm" type="button" data-toggle-srv="${srv.id}">${srv.is_visible ? 'Hide' : 'Show'}</button>
          <button class="btn btn-danger btn-sm" type="button" data-delete-srv="${srv.id}">Delete</button>
        </div>
      </div>
    `).join('');
  }

  function renderReviews() {
    const wrap = $('#reviewsList');
    const items = state.reviews.filter(r => state.reviewStateFilter === 'all' || r.state === state.reviewStateFilter);
    if (!items.length) {
      wrap.innerHTML = `<div class="empty">No ${esc(state.reviewStateFilter)} reviews.</div>`;
      return;
    }
    wrap.innerHTML = items.map(r => {
      const stars = '★'.repeat(r.rating) + '☆'.repeat(5 - r.rating);
      const pillClass = r.state === 'approved' ? 'ok' : (r.state === 'rejected' ? 'bad' : 'warn');
      return `
        <article class="review-card">
          <div class="review-head">
            <div>
              <strong>${esc(r.name)}</strong>
              <span class="stars" aria-label="${r.rating} out of 5 stars" style="margin-left:8px">${stars}</span>
            </div>
            <span class="pill ${pillClass}">${esc(r.state)}</span>
          </div>
          <p style="margin:0;line-height:1.6">${esc(r.message)}</p>
          <div class="row-actions">
            ${r.state !== 'approved' ? `<button class="btn btn-sm" type="button" data-review-action="approved" data-review-id="${r.id}">Approve</button>` : ''}
            ${r.state !== 'rejected' ? `<button class="btn btn-ghost btn-sm" type="button" data-review-action="rejected" data-review-id="${r.id}">Reject</button>` : ''}
            <button class="btn btn-danger btn-sm" type="button" data-delete-review="${r.id}">Delete</button>
          </div>
        </article>
      `;
    }).join('');
  }

  function fillSettingsForm() {
    const s = state.settings;
    if (!s) return;
    const fields = [
      'hero_eyebrow', 'location', 'hero_title', 'hero_title_em', 'hero_description',
      'about_eyebrow', 'about_title', 'about_summary', 'about_full', 'about_portrait_url',
      'phone', 'phone_display', 'whatsapp', 'email', 'instagram_url', 'footer_label', 'intro_video_url'
    ];
    fields.forEach(k => {
      const el = $(`#s_${k}`);
      if (el) el.value = s[k] ?? '';
    });
    $('#s_intro_enabled').checked = Boolean(s.intro_enabled);
  }

  // Media Modal Helpers
  function syncMediaModalFields() {
    const kind = $('#m_kind').value;
    const source = $('#m_source').value;
    const isEdit = Boolean($('#m_id').value);

    $('#m_uploadWrap').hidden = source !== 'upload';
    $('#m_urlWrap').hidden = source !== 'external';
    $('#m_thumbWrap').hidden = kind !== 'video';
    $('#m_fileInput').accept = kind === 'video' ? 'video/mp4,video/webm,video/quicktime' : 'image/*';
    $('#m_dropLabel').textContent = kind === 'video'
      ? 'Click or drag & drop a video file here'
      : 'Click or drag & drop a photo here';
    $('#m_dropHint').textContent = kind === 'video'
      ? (isEdit ? 'Leave empty to keep current video file' : 'Supports MP4, WebM, MOV')
      : (isEdit ? 'Leave empty to keep current image file' : 'Supports JPG, PNG, WebP, AVIF');
  }

  function openMediaModal(defaultKind = 'photo', existing = null) {
    state.pendingFile = null;
    state.pendingThumbFile = null;
    $('#m_fileInput').value = '';
    $('#m_thumbInput').value = '';
    $('#m_fileSelected').textContent = '';

    $('#mediaModalTitle').textContent = existing ? 'Edit Media' : (defaultKind === 'video' ? 'Add Video' : 'Add Photo');
    $('#m_id').value = existing ? existing.id : '';
    $('#m_kind').value = existing ? existing.kind : defaultKind;
    $('#m_source').value = existing ? existing.source_type : 'upload';
    $('#m_url').value = existing ? existing.url : '';
    $('#m_thumb_url').value = existing ? (existing.thumbnail_url || '') : '';
    $('#m_title').value = existing ? existing.title : '';
    if (existing && [...$('#m_category').options].some(o => o.value === existing.category)) {
      $('#m_category').value = existing.category;
    } else if ($('#m_category').options.length) {
      $('#m_category').selectedIndex = 0;
    }
    $('#m_visible').checked = existing ? Boolean(existing.is_visible) : true;
    $('#m_featured').checked = existing ? Boolean(existing.is_featured) : false;

    syncMediaModalFields();
    $('#mediaModal').showModal();
  }

  function openServiceModal(existing = null) {
    $('#serviceModalTitle').textContent = existing ? 'Edit Service' : 'Add Service';
    $('#srv_id').value = existing ? existing.id : '';
    $('#srv_name').value = existing ? existing.name : '';
    $('#srv_desc').value = existing ? existing.description : '';
    $('#srv_visible').checked = existing ? Boolean(existing.is_visible) : true;
    $('#serviceModal').showModal();
  }

  // Event wiring
  function bindEvents() {
    // Login
    $('#loginForm').onsubmit = async e => {
      e.preventDefault();
      if (!state.supabase) {
        $('#loginError').textContent = 'Supabase is not configured yet. Add your URL and Anon Key in supabase-config.js.';
        return;
      }
      const btn = $('#loginBtn');
      btn.disabled = true;
      $('#loginError').textContent = '';
      try {
        const email = $('#loginEmail').value.trim();
        const password = $('#loginPassword').value;
        const { data, error } = await state.supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        state.session = data.session;
        enterApp();
      } catch (err) {
        $('#loginError').textContent = err.message || 'Sign in failed.';
      } finally {
        btn.disabled = false;
      }
    };

    // Logout
    $('#logoutBtn').onclick = async () => {
      await state.supabase.auth.signOut();
      state.session = null;
      $('#appView').hidden = true;
      $('#loginView').hidden = false;
      toast('Signed out.');
    };

    // Sidebar nav
    $$('[data-section]').forEach(btn => {
      btn.onclick = () => showSection(btn.dataset.section);
    });
    $$('[data-jump]').forEach(btn => {
      btn.onclick = () => showSection(btn.dataset.jump);
    });
    $('#mobileNavBtn').onclick = () => {
      const open = $('#sidebar').classList.toggle('open');
      $('#mobileNavBtn').setAttribute('aria-expanded', String(open));
    };

    $('#refreshAllBtn').onclick = async () => {
      try {
        await loadAllData();
        toast('Data refreshed.');
      } catch (err) {
        toast(err.message || 'Failed to refresh.', true);
      }
    };

    // Close modals
    $$('[data-close-modal]').forEach(btn => {
      btn.onclick = () => document.getElementById(btn.dataset.closeModal).close();
    });

    // Open media modal buttons
    $$('[data-open-media-modal]').forEach(btn => {
      btn.onclick = () => openMediaModal(btn.dataset.openMediaModal);
    });

    $('#m_kind').onchange = syncMediaModalFields;
    $('#m_source').onchange = syncMediaModalFields;

    // Dropzone
    const dz = $('#m_dropzone');
    dz.onclick = () => $('#m_fileInput').click();
    dz.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#m_fileInput').click(); } };
    dz.ondragover = e => { e.preventDefault(); dz.classList.add('drag'); };
    dz.ondragleave = () => dz.classList.remove('drag');
    dz.ondrop = e => {
      e.preventDefault();
      dz.classList.remove('drag');
      const file = e.dataTransfer.files[0];
      if (file) {
        state.pendingFile = file;
        $('#m_fileSelected').textContent = `Selected: ${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)`;
        if (!$('#m_title').value.trim()) $('#m_title').value = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
      }
    };
    $('#m_fileInput').onchange = e => {
      const file = e.target.files[0];
      if (file) {
        state.pendingFile = file;
        $('#m_fileSelected').textContent = `Selected: ${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)`;
        if (!$('#m_title').value.trim()) $('#m_title').value = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
      }
    };
    $('#m_thumbInput').onchange = e => {
      const file = e.target.files[0];
      if (file) {
        state.pendingThumbFile = file;
        $('#m_thumb_url').value = `[Will upload: ${file.name}]`;
      }
    };

    // Save media
    $('#mediaForm').onsubmit = async e => {
      e.preventDefault();
      const saveBtn = $('#m_saveBtn');
      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving…';
      try {
        const id = $('#m_id').value ? Number($('#m_id').value) : null;
        const existing = id ? state.media.find(m => m.id === id) : null;
        const kind = $('#m_kind').value;
        const source_type = $('#m_source').value;
        const title = $('#m_title').value.trim();
        const category = $('#m_category').value;
        const is_visible = $('#m_visible').checked;
        const is_featured = $('#m_featured').checked;

        let url = existing ? existing.url : '';
        let storage_path = existing ? (existing.storage_path || '') : '';
        let thumbnail_url = existing ? (existing.thumbnail_url || '') : '';
        let thumb_storage_path = existing ? (existing.thumb_storage_path || '') : '';

        if (source_type === 'upload') {
          if (state.pendingFile) {
            const uploaded = await uploadToStorage(state.pendingFile, kind === 'video' ? 'videos' : 'photos');
            if (storage_path) await removeFromStorage(storage_path);
            url = uploaded.url;
            storage_path = uploaded.path;
          } else if (!existing) {
            throw new Error('Please choose a file to upload.');
          }
        } else {
          url = $('#m_url').value.trim();
          if (!url) throw new Error('Please enter a valid URL.');
        }

        if (kind === 'video') {
          if (state.pendingThumbFile) {
            const th = await uploadToStorage(state.pendingThumbFile, 'thumbnails');
            if (thumb_storage_path) await removeFromStorage(thumb_storage_path);
            thumbnail_url = th.url;
            thumb_storage_path = th.path;
          } else {
            const val = $('#m_thumb_url').value.trim();
            if (!val.startsWith('[Will upload:')) thumbnail_url = val;
          }
        }

        const payload = {
          kind,
          source_type,
          title,
          alt_text: title,
          category,
          url,
          thumbnail_url,
          storage_path,
          thumb_storage_path,
          is_visible,
          is_featured
        };

        if (id) {
          const { error } = await state.supabase.from('media_items').update(payload).eq('id', id);
          if (error) throw error;
          toast('Media updated.');
        } else {
          const maxOrder = state.media.reduce((max, m) => Math.max(max, m.sort_order || 0), 0);
          payload.sort_order = maxOrder + 1;
          const { error } = await state.supabase.from('media_items').insert(payload);
          if (error) throw error;
          toast('Media added to portfolio.');
        }

        $('#mediaModal').close();
        await loadAllData();
      } catch (err) {
        toast(err.message || 'Could not save media.', true);
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Save Media';
      }
    };

    // Media filters
    $$('[data-media-kind]').forEach(btn => {
      btn.onclick = () => {
        state.mediaKindFilter = btn.dataset.mediaKind;
        $$('[data-media-kind]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
        renderMediaGrid();
      };
    });
    $('#mediaCategoryFilter').onchange = e => { state.mediaCatFilter = e.target.value; renderMediaGrid(); };
    $('#mediaSearch').oninput = e => { state.mediaSearch = e.target.value; renderMediaGrid(); };

    // Review tabs
    $$('[data-review-state]').forEach(btn => {
      btn.onclick = () => {
        state.reviewStateFilter = btn.dataset.reviewState;
        $$('[data-review-state]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
        renderReviews();
      };
    });

    // Category add
    $('#categoryForm').onsubmit = async e => {
      e.preventDefault();
      const name = $('#catNameInput').value.trim();
      if (!name) return;
      try {
        const maxOrder = state.categories.reduce((max, c) => Math.max(max, c.sort_order || 0), 0);
        const { error } = await state.supabase.from('portfolio_categories').insert({ name, sort_order: maxOrder + 1, is_visible: true });
        if (error) throw error;
        $('#catNameInput').value = '';
        toast('Category added.');
        await loadAllData();
      } catch (err) {
        toast(err.message || 'Could not add category.', true);
      }
    };

    // Service add/save
    $('#addServiceBtn').onclick = () => openServiceModal();
    $('#serviceForm').onsubmit = async e => {
      e.preventDefault();
      const btn = $('#srv_saveBtn');
      btn.disabled = true;
      try {
        const id = $('#srv_id').value ? Number($('#srv_id').value) : null;
        const payload = {
          name: $('#srv_name').value.trim(),
          description: $('#srv_desc').value.trim(),
          is_visible: $('#srv_visible').checked
        };
        if (id) {
          const { error } = await state.supabase.from('services').update(payload).eq('id', id);
          if (error) throw error;
          toast('Service updated.');
        } else {
          const maxOrder = state.services.reduce((max, s) => Math.max(max, s.sort_order || 0), 0);
          payload.sort_order = maxOrder + 1;
          const { error } = await state.supabase.from('services').insert(payload);
          if (error) throw error;
          toast('Service added.');
        }
        $('#serviceModal').close();
        await loadAllData();
      } catch (err) {
        toast(err.message || 'Could not save service.', true);
      } finally {
        btn.disabled = false;
      }
    };

    // Settings upload helpers
    $('#portraitUploadInput').onchange = async e => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        toast('Uploading portrait…');
        const up = await uploadToStorage(file, 'site');
        $('#s_about_portrait_url').value = up.url;
        toast('Portrait uploaded. Click “Save Changes” to apply.');
      } catch (err) {
        toast(err.message || 'Portrait upload failed.', true);
      }
    };

    $('#introUploadInput').onchange = async e => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        toast('Uploading intro video…');
        const up = await uploadToStorage(file, 'site');
        $('#s_intro_video_url').value = up.url;
        toast('Intro video uploaded. Click “Save Changes” to apply.');
      } catch (err) {
        toast(err.message || 'Intro video upload failed.', true);
      }
    };

    // Save settings
    $('#settingsForm').onsubmit = async e => {
      e.preventDefault();
      const btn = $('#saveSettingsBtn');
      btn.disabled = true;
      try {
        const payload = {
          id: 1,
          hero_eyebrow: $('#s_hero_eyebrow').value.trim(),
          location: $('#s_location').value.trim(),
          hero_title: $('#s_hero_title').value.trim(),
          hero_title_em: $('#s_hero_title_em').value.trim(),
          hero_description: $('#s_hero_description').value.trim(),
          about_eyebrow: $('#s_about_eyebrow').value.trim(),
          about_title: $('#s_about_title').value.trim(),
          about_summary: $('#s_about_summary').value.trim(),
          about_full: $('#s_about_full').value.trim(),
          about_portrait_url: $('#s_about_portrait_url').value.trim(),
          phone: $('#s_phone').value.trim(),
          phone_display: $('#s_phone_display').value.trim(),
          whatsapp: $('#s_whatsapp').value.replace(/\D/g, ''),
          email: $('#s_email').value.trim(),
          instagram_url: $('#s_instagram_url').value.trim(),
          footer_label: $('#s_footer_label').value.trim(),
          intro_enabled: $('#s_intro_enabled').checked,
          intro_video_url: $('#s_intro_video_url').value.trim(),
          updated_at: new Date().toISOString()
        };
        const { error } = await state.supabase.from('site_settings').upsert(payload);
        if (error) throw error;
        toast('Site settings saved & published.');
        await loadAllData();
      } catch (err) {
        toast(err.message || 'Could not save settings.', true);
      } finally {
        btn.disabled = false;
      }
    };

    // Delegated actions
    document.addEventListener('click', async e => {
      const btn = e.target.closest('button');
      if (!btn) return;

      try {
        // Media actions
        if (btn.dataset.editMedia) {
          const item = state.media.find(m => m.id === Number(btn.dataset.editMedia));
          if (item) openMediaModal(item.kind, item);
        } else if (btn.dataset.toggleMedia) {
          const item = state.media.find(m => m.id === Number(btn.dataset.toggleMedia));
          if (!item) return;
          const { error } = await state.supabase.from('media_items').update({ is_visible: !item.is_visible }).eq('id', item.id);
          if (error) throw error;
          toast(item.is_visible ? 'Hidden from website.' : 'Now visible on website.');
          await loadAllData();
        } else if (btn.dataset.deleteMedia) {
          const item = state.media.find(m => m.id === Number(btn.dataset.deleteMedia));
          if (!item || !confirm(`Delete “${item.title}”?`)) return;
          const { error } = await state.supabase.from('media_items').delete().eq('id', item.id);
          if (error) throw error;
          await removeFromStorage(item.storage_path);
          await removeFromStorage(item.thumb_storage_path);
          toast('Media deleted.');
          await loadAllData();
        } else if (btn.dataset.moveMedia) {
          const id = Number(btn.dataset.moveMedia);
          const dir = Number(btn.dataset.dir);
          const idx = state.media.findIndex(m => m.id === id);
          const targetIdx = idx + dir;
          if (idx < 0 || targetIdx < 0 || targetIdx >= state.media.length) return;
          const a = state.media[idx], b = state.media[targetIdx];
          await Promise.all([
            state.supabase.from('media_items').update({ sort_order: b.sort_order }).eq('id', a.id),
            state.supabase.from('media_items').update({ sort_order: a.sort_order }).eq('id', b.id)
          ]);
          await loadAllData();
        }

        // Category actions
        else if (btn.dataset.renameCat) {
          const cat = state.categories.find(c => c.id === Number(btn.dataset.renameCat));
          if (!cat) return;
          const next = prompt('New category name:', cat.name);
          if (!next || next.trim() === cat.name) return;
          const clean = next.trim();
          const { error } = await state.supabase.from('portfolio_categories').update({ name: clean }).eq('id', cat.id);
          if (error) throw error;
          await state.supabase.from('media_items').update({ category: clean }).eq('category', cat.name);
          toast('Category renamed.');
          await loadAllData();
        } else if (btn.dataset.toggleCat) {
          const cat = state.categories.find(c => c.id === Number(btn.dataset.toggleCat));
          if (!cat) return;
          const { error } = await state.supabase.from('portfolio_categories').update({ is_visible: !cat.is_visible }).eq('id', cat.id);
          if (error) throw error;
          await loadAllData();
        } else if (btn.dataset.deleteCat) {
          const cat = state.categories.find(c => c.id === Number(btn.dataset.deleteCat));
          if (!cat || !confirm(`Delete category “${cat.name}”?`)) return;
          const { error } = await state.supabase.from('portfolio_categories').delete().eq('id', cat.id);
          if (error) throw error;
          toast('Category deleted.');
          await loadAllData();
        } else if (btn.dataset.moveCat) {
          const id = Number(btn.dataset.moveCat);
          const dir = Number(btn.dataset.dir);
          const idx = state.categories.findIndex(c => c.id === id);
          const targetIdx = idx + dir;
          if (idx < 0 || targetIdx < 0 || targetIdx >= state.categories.length) return;
          const a = state.categories[idx], b = state.categories[targetIdx];
          await Promise.all([
            state.supabase.from('portfolio_categories').update({ sort_order: b.sort_order }).eq('id', a.id),
            state.supabase.from('portfolio_categories').update({ sort_order: a.sort_order }).eq('id', b.id)
          ]);
          await loadAllData();
        }

        // Service actions
        else if (btn.dataset.editSrv) {
          const srv = state.services.find(s => s.id === Number(btn.dataset.editSrv));
          if (srv) openServiceModal(srv);
        } else if (btn.dataset.toggleSrv) {
          const srv = state.services.find(s => s.id === Number(btn.dataset.toggleSrv));
          if (!srv) return;
          const { error } = await state.supabase.from('services').update({ is_visible: !srv.is_visible }).eq('id', srv.id);
          if (error) throw error;
          await loadAllData();
        } else if (btn.dataset.deleteSrv) {
          const srv = state.services.find(s => s.id === Number(btn.dataset.deleteSrv));
          if (!srv || !confirm(`Delete service “${srv.name}”?`)) return;
          const { error } = await state.supabase.from('services').delete().eq('id', srv.id);
          if (error) throw error;
          toast('Service deleted.');
          await loadAllData();
        } else if (btn.dataset.moveSrv) {
          const id = Number(btn.dataset.moveSrv);
          const dir = Number(btn.dataset.dir);
          const idx = state.services.findIndex(s => s.id === id);
          const targetIdx = idx + dir;
          if (idx < 0 || targetIdx < 0 || targetIdx >= state.services.length) return;
          const a = state.services[idx], b = state.services[targetIdx];
          await Promise.all([
            state.supabase.from('services').update({ sort_order: b.sort_order }).eq('id', a.id),
            state.supabase.from('services').update({ sort_order: a.sort_order }).eq('id', b.id)
          ]);
          await loadAllData();
        }

        // Review actions
        else if (btn.dataset.reviewAction) {
          const id = Number(btn.dataset.reviewId);
          const nextState = btn.dataset.reviewAction;
          const { error } = await state.supabase.from('reviews').update({ state: nextState }).eq('id', id);
          if (error) throw error;
          toast(`Review marked ${nextState}.`);
          await loadAllData();
        } else if (btn.dataset.deleteReview) {
          const id = Number(btn.dataset.deleteReview);
          if (!confirm('Permanently delete this review?')) return;
          const { error } = await state.supabase.from('reviews').delete().eq('id', id);
          if (error) throw error;
          toast('Review deleted.');
          await loadAllData();
        }
      } catch (err) {
        toast(err.message || 'Action failed.', true);
      }
    });
  }

  async function enterApp() {
    $('#loginView').hidden = true;
    $('#appView').hidden = false;
    $('#adminEmailLabel').textContent = state.session?.user?.email || 'Admin';
    showSection('overview');
    try {
      await loadAllData();
    } catch (err) {
      toast(err.message || 'Could not load data from Supabase.', true);
    }
  }

  async function init() {
    bindEvents();
    if (!window.HC_IS_CONFIGURED || !window.HC_IS_CONFIGURED() || !window.supabase) {
      $('#setupBanner').hidden = false;
      return;
    }
    const cfg = window.HC_SUPABASE_CONFIG;
    state.supabase = window.supabase.createClient(cfg.url, cfg.anonKey);
    const { data } = await state.supabase.auth.getSession();
    if (data && data.session) {
      state.session = data.session;
      enterApp();
    }
  }

  init();
})();
