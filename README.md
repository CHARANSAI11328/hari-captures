# Hari Captures — Photography & Films Website + Admin CMS

A luxury editorial photography & films website for **Hari Captures** (Bapatla, Andhra Pradesh), paired with a full **Admin CMS Portal** powered by **Supabase** (Postgres, Storage, and Auth).

## Features

### Public Website
- **Editorial Design**: Warm ivory, obsidian, and antique gold palette with *Cormorant Garamond* and *Inter* typography.
- **Logo Intro Splash**: Animated brand intro video on first visit (respects `prefers-reduced-motion` and can be toggled from the CMS).
- **Dynamic Portfolio**: Category filtering (`All work`, `Weddings`, `Half-saree`, `Family`, plus any custom categories) with a keyboard- and swipe-friendly lightbox supporting **both photos and videos** (uploaded MP4/WebM, YouTube, Vimeo, and Instagram Reels).
- **Services Page**: Live service listings linked directly to pre-filled booking enquiries.
- **About Page**: Photographer story, portrait, and workflow steps.
- **Client Reviews**: Public review submission form with moderation — only approved reviews appear on the site.
- **Enquiry Form**: Pre-fills celebration type and routes straight to WhatsApp with a formatted message.

### Admin CMS Portal (`/admin`)
Accessible via the subtle **Admin** link in the footer or directly at `/admin`:
- **Single Admin Authentication** powered by Supabase Auth (Email & Password).
- **Dashboard Overview** with live counts for photos, videos, categories, services, and pending reviews.
- **Photos & Videos Manager**: Drag-and-drop uploads directly to Supabase Storage (`studio-media`), external video links (YouTube / Vimeo / Instagram), custom thumbnails, reordering, featured/visibility toggles, search, and category filters.
- **Categories Manager**: Create, rename (auto-updates linked media), reorder, hide/show, and delete categories.
- **Services Manager**: Add, edit, reorder, hide/show, and delete offerings.
- **Reviews Moderation**: Filter by `Pending`, `Approved`, `Rejected`, or `All`; approve, reject, or delete submissions.
- **Site & Contact Controls**: Edit hero headlines, bio & portrait (with direct upload), phone, WhatsApp, email, Instagram URL, footer label, and intro video toggle/upload.

> **Non-Destructive Architecture:** All original HTML pages (`index.html`, `portfolio.html`, `services.html`, `about.html`, `reviews.html`, `enquire.html`), `studio.css`, and `studio.js` remain untouched. `cms-sync.js` is injected cleanly at serve time (`studio.py` locally) and at build time (`build.mjs` on Vercel).

## Project Structure

```text
.
├── index.html, portfolio.html, services.html, about.html, reviews.html, enquire.html
├── studio.css / studio.js      # Public site styles & interactions
├── admin.html / admin.css / admin.js  # Admin CMS portal
├── cms-sync.js                 # Non-destructive live sync layer + footer Admin link
├── supabase-config.js          # Supabase Project URL & publishable key
├── supabase-setup.sql          # Full Postgres schema, RLS policies, Storage bucket & seed data
├── SUPABASE-SETUP.md           # Quick setup checklist
├── studio.py                   # Local Python server (with /admin alias & script injection)
├── Start Hari Captures.cmd     # One-click Windows launcher
├── build.mjs                   # Zero-dependency Vercel build script (outputs public/)
├── vercel.json                 # Vercel build & /admin rewrite config
├── images/                     # Studio photography & brand logo
└── logo-intro/hc-intro.mp4     # Brand reveal intro video
```

## Local Development

1. Run **Start Hari Captures.cmd** (or execute `python studio.py`).
2. Visit the website at `http://127.0.0.1:8765`.
3. Open the Admin CMS at `http://127.0.0.1:8765/admin`.

## Deployment (Vercel)

This project deploys as a fast, zero-dependency static site on Vercel:
- **Build Command**: `node build.mjs`
- **Output Directory**: `public`
- **Rewrites**: `/admin` → `/admin.html`

## Supabase Setup

1. Run `supabase-setup.sql` in your Supabase SQL Editor (creates tables, RLS policies, `studio-media` bucket, and seed data).
2. Create your single admin login in **Authentication → Users → Add user** (enable **Auto Confirm User**, and disable public sign-ups in Auth settings).
3. Ensure `supabase-config.js` contains your Project URL and publishable key.

See [`SUPABASE-SETUP.md`](SUPABASE-SETUP.md) for the full checklist.

## Contact

- **Studio**: Hari Captures — Bapatla, Andhra Pradesh
- **Instagram**: [@hari.captures](https://www.instagram.com/hari.captures/)
- **Phone / WhatsApp**: +91 91004 75964
- **Email**: harixdits@gmail.com
