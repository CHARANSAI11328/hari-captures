'use strict';
const $ = selector => document.querySelector(selector);
const $$ = selector => Array.from(document.querySelectorAll(selector));
const params = new URLSearchParams(location.search);
const menu = $('.menu');
menu.onclick = () => menu.setAttribute('aria-expanded', $('#nav').classList.toggle('open'));
const intro = $('#intro');
if (intro) {
  let played = false;
  try { played = sessionStorage.getItem('hc-intro') === 'seen'; } catch {}
  if (!played && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const video = intro.querySelector('video');
    const finish = () => {
      if (!intro.open || intro.classList.contains('leaving')) return;
      intro.classList.add('leaving');
      setTimeout(() => { video.pause(); intro.close(); }, 400);
    };
    intro.showModal();
    try { sessionStorage.setItem('hc-intro','seen'); } catch {}
    intro.querySelector('button').onclick = finish;
    intro.onclose = () => video.pause();
    video.onended = video.onerror = finish;
    video.src = video.dataset.src;
    video.play().catch(finish);
    setTimeout(finish, 8500);
  }
}
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add('revealing');
      observer.unobserve(entry.target);
    }
  }));
  $$('.card, .serviceList article, .bio>div').forEach(el => observer.observe(el));
}
const viewer = $('#viewer');
if (viewer) {
  const photos = $$('.photo');
  const filters = $$('[data-filter]');
  let visible = photos, current = 0;
  function filter(category) {
    visible = photos.filter(p => category === 'All work' || p.dataset.category === category);
    photos.forEach(p => p.hidden = !visible.includes(p));
    filters.forEach(b => b.setAttribute('aria-pressed', b.dataset.filter === category));
    $('.gallery').classList.toggle('all', category === 'All work');
  }
  const chosen = params.get('collection');
  filter(filters.some(b => b.dataset.filter === chosen) ? chosen : 'All work');
  filters.forEach(b => b.onclick = () => filter(b.dataset.filter));
  function display(offset) {
    current = (current + offset + visible.length) % visible.length;
    const img = visible[current].querySelector('img');
    $('figure img').src = img.src;
    $('figure img').alt = img.alt;
    $('figcaption').textContent = img.alt + ' · ' + (current + 1) + ' / ' + visible.length;
  }
  photos.forEach(p => p.onclick = () => {
    current = visible.indexOf(p); display(0); viewer.showModal();
  });
  $('.close').onclick = () => viewer.close();
  $('#prev').onclick = () => display(-1);
  $('#next').onclick = () => display(1);
  viewer.onkeydown = e => {
    if (e.key === 'ArrowRight') display(1);
    if (e.key === 'ArrowLeft') display(-1);
  };
  let start;
  viewer.ontouchstart = e => { start = e.touches.length === 1 ? e.touches[0].clientX : null; };
  viewer.ontouchend = e => {
    if (start == null) return;
    const distance = e.changedTouches[0].clientX - start;
    if (Math.abs(distance) > 55) display(distance < 0 ? 1 : -1);
    start = null;
  };
}
const booking = $('#booking');
const whatsapp = message => 'https://wa.me/919100475964?text=' + encodeURIComponent(message);
if (booking) {
  const select = booking.elements.event;
  if (Array.from(select.options).some(o => o.value === params.get('event'))) select.value = params.get('event');
  booking.onsubmit = e => {
    e.preventDefault();
    const f = new FormData(booking);
    const lines = ['Hello Hari, I’d like to enquire about ' + f.get('event') + '.', 'Name: ' + f.get('name')];
    for (const [key,label] of [['date','Date'],['venue','Venue'],['notes','Notes']]) {
      if (f.get(key).trim()) lines.push(label + ': ' + f.get(key).trim());
    }
    location.href = whatsapp(lines.join('\n'));
  };
}
const review = $('#review');
if (review) {
  const stars = $$('.star');
  const paint = () => stars.forEach((s,i) => s.classList.toggle('selected', i < Number(new FormData(review).get('rating'))));
  review.onchange = paint;
  const published = $('#published');
  let connected = false;
  async function loadReviews() {
    try {
      if (location.protocol === 'file:') throw Error();
      const response = await fetch('api/reviews');
      if (!response.ok) throw Error();
      const reviews = await response.json();
      if (!Array.isArray(reviews)) throw Error();
      connected = true;
      if (!reviews.length) published.textContent = 'Approved client reviews will appear here.';
      for (const item of reviews) {
        const article = document.createElement('article');
        for (const text of [item.name + ' · ' + item.rating + '/5', item.message]) {
          const p = document.createElement('p'); p.textContent = text; article.append(p);
        }
        published.append(article);
      }
    } catch {
      review.querySelector('button').textContent = 'Share review on WhatsApp ↗';
    }
  }
  loadReviews();
  review.onsubmit = async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(review));
    if (!connected) {
      location.href = whatsapp('Client review from ' + data.name + ' · ' + data.rating + '/5\n' + data.message + '\nI agree to publication of this review and my display name.');
      return;
    }
    const button = review.querySelector('button'); button.disabled = true;
    try {
      const response = await fetch('api/reviews',{method:'POST', headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
      if (!response.ok) throw Error();
      $('.status').textContent = 'Thank you. Hari will read your review before publishing it.';
      review.reset(); paint();
    } catch { $('.status').textContent = 'Your review could not be saved. Please try again.'; }
    finally { button.disabled = false; }
  };
}